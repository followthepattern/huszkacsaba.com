import { Vector3 as V, Ray, Sphere, MathUtils } from 'three';
import { STEP, GRAVITY, SKY, mapFor, BOT_SPEED } from './maps.js';
export { STEP, GRAVITY } from './maps.js';

export const EYE = 1.57,
  LASER_RANGE = 240,
  MAX_HEALTH = 100,
  LIMIT = 15,
  RELOAD = 0.44;
export const clamp = MathUtils.clamp;
const rand = (a, b) => a + Math.random() * (b - a);

export function floorAt(pos, extra = 0, ceiling = pos.y + 0.01, map = SKY) {
  const { decks, pillars, obstacles } = map;
  let top = -Infinity;
  for (const d of decks)
    if (d.pos.y <= ceiling && (pos.x - d.pos.x) ** 2 + (pos.z - d.pos.z) ** 2 < (d.r + extra) ** 2)
      top = Math.max(top, d.pos.y);
  for (const { min, max } of obstacles) {
    if (
      max.y <= ceiling &&
      pos.x >= min.x - extra &&
      pos.x <= max.x + extra &&
      pos.z >= min.z - extra &&
      pos.z <= max.z + extra
    )
      top = Math.max(top, max.y);
  }
  for (const p of pillars)
    if (p.pos.y + p.height <= ceiling && (pos.x - p.pos.x) ** 2 + (pos.z - p.pos.z) ** 2 < (p.r + extra) ** 2)
      top = Math.max(top, p.pos.y + p.height);
  return top;
}

const moveDir = new V();
function slide(body, c, r) {
  let dx = body.pos.x - c.x,
    dz = body.pos.z - c.z,
    len = dx * dx + dz * dz;
  if (len >= r * r || len === 0) return;
  len = Math.sqrt(len);
  dx /= len;
  dz /= len;
  body.pos.x += dx * (r - len);
  body.pos.z += dz * (r - len);
  const dot = Math.min(0, body.vel.x * dx + body.vel.z * dz);
  body.vel.x -= dot * dx;
  body.vel.z -= dot * dz;
}
export function move(body, wish, jump, dt, event) {
  const { pos, vel, map } = body;
  const { pillars, decks, pads } = map;
  body.padTime = Math.max(0, body.padTime - dt);
  const onFloor = body.ground;
  if (onFloor && jump) {
    body.ground = false;
    vel.y = 8.5;
    event('jump', body);
  }
  let speed = Math.hypot(vel.x, vel.z);
  if (body.ground && speed > 0) {
    const friction = Math.max(0, 1 - (7.5 * dt * Math.max(3, speed)) / speed);
    vel.x *= friction;
    vel.z *= friction;
  }
  // Limit acceleration along the desired heading. Air strafes preserve lateral momentum.
  const input = Math.min(1, wish.length());
  moveDir.copy(wish).normalize();
  const wanted = (body.id === 0 ? 10.3 : BOT_SPEED) * input;
  const room = wanted - vel.dot(moveDir);
  if (room > 0)
    vel.addScaledVector(
      moveDir,
      Math.min(room, wanted * dt * (body.ground ? 12 : body.padTime > 0 ? 0.14 : 1.65))
    );
  speed = Math.hypot(vel.x, vel.z);
  // Long launch arcs may exceed normal strafe speed until touchdown.
  const maxSpeed = body.padTime > 0 ? 34 : 20;
  if (speed > maxSpeed) {
    vel.x *= maxSpeed / speed;
    vel.z *= maxSpeed / speed;
  }
  const previous = pos.y;
  vel.y -= GRAVITY * dt;
  pos.addScaledVector(vel, dt);
  for (const p of pillars) {
    if (previous < p.pos.y + p.height - 0.01 && pos.y + 1.8 > p.pos.y) slide(body, p.pos, p.r + 0.34);
  }
  for (const d of decks) {
    if (previous < d.pos.y - 0.06 && pos.y > d.pos.y - 3.1) slide(body, d.pos, d.r + 0.31);
  }
  // Resolve the sides and underside of upper walkways and the perimeter.
  for (const { min, max } of map.obstacles) {
    if (previous >= max.y - 0.045 || pos.y + 1.92 <= min.y) continue;
    if (pos.x < min.x - 0.34 || pos.x > max.x + 0.34 || pos.z < min.z - 0.34 || pos.z > max.z + 0.34)
      continue;
    if (previous + 1.92 <= min.y && vel.y > 0) {
      pos.y = min.y - 1.92;
      vel.y = 0;
      continue;
    }
    const dx = Math.min(pos.x - min.x, max.x - pos.x),
      dz = Math.min(pos.z - min.z, max.z - pos.z);
    const axis = dx < dz ? 'x' : 'z';
    const side = pos[axis] < (min[axis] + max[axis]) * 0.5 ? -1 : 1;
    pos[axis] = side === -1 ? min[axis] - 0.34 : max[axis] + 0.34;
    if (vel[axis] * side < 0) vel[axis] = 0;
  }
  const floor = floorAt(pos, 0.2, previous + 0.045, map);
  body.ground = vel.y <= 0 && pos.y <= floor;
  if (body.ground) {
    if (!onFloor) event('land', body, -vel.y);
    pos.y = floor;
    vel.y = 0;
    body.padTime = 0;
    for (const p of pads)
      if (p.pos.distanceToSquared(pos) < 1.55 ** 2) {
        body.padTime = p.time;
        body.ground = false;
        vel.copy(p.vel);
        // Start from the pad's own position in the horizontal plane so entry speed
        // and the approach angle don't change which platform the arc reaches.
        vel.x += (p.pos.x - pos.x) / p.time;
        vel.z += (p.pos.z - pos.z) / p.time;
        event('launch', body, p);
        break;
      }
  }
}

const ray = new Ray(),
  contact = new V(),
  hitSphere = new Sphere();
const hitZones = [
  { height: 1.67, radius: 0.28, head: true },
  { height: 1.08, radius: 0.496, head: false },
  { height: 0.5, radius: 0.4, head: false },
];
function wallDistance(origin, dir, { obstacles, cylinders }) {
  let near = LASER_RANGE;
  ray.set(origin, dir);
  for (const box of obstacles)
    if (ray.intersectBox(box, contact)) near = Math.min(near, origin.distanceTo(contact));
  const a = 1 - dir.y ** 2;
  for (const { p, r, low, high } of cylinders) {
    const x = origin.x - p.x,
      z = origin.z - p.z;
    const b = x * dir.x + z * dir.z,
      c = x * x + z * z - r * r;
    const det = b * b - a * c;
    if (det < 0 || (a < 1e-10 && c > 0)) continue;
    const root = Math.sqrt(det);
    const first = a < 1e-10 ? -Infinity : (-b - root) / a;
    const last = a < 1e-10 ? Infinity : (-b + root) / a;
    let entry = -Infinity,
      exit = Infinity;
    if (Math.abs(dir.y) > 1e-8) {
      entry = ((dir.y < 0 ? high : low) - origin.y) / dir.y;
      exit = ((dir.y < 0 ? low : high) - origin.y) / dir.y;
    } else if (origin.y < low || origin.y > high) continue;
    const t = Math.max(first, entry);
    if (t > 0 && t <= Math.min(last, exit)) near = Math.min(near, t);
  }
  return near;
}

export const eye = (body) => body.pos.clone().add(new V(0, EYE, 0));
export const forward = (yaw, pitch = 0) =>
  new V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
export function trace(origin, dir, players, ignore) {
  let distance = wallDistance(origin, dir, ignore?.map ?? SKY),
    target = null,
    critical = false;
  for (const body of players) {
    if (body === ignore || body.dead || body.pos.y < -3) continue;
    for (const zone of hitZones) {
      hitSphere.center.copy(body.pos);
      hitSphere.center.y += zone.height;
      hitSphere.radius = zone.radius;
      if (!ray.intersectSphere(hitSphere, contact)) continue;
      const d = contact.distanceTo(origin);
      if (d < distance) {
        target = body;
        distance = d;
        critical = zone.head;
      }
    }
  }
  return { target, critical, distance, point: origin.clone().addScaledVector(dir, distance) };
}

export class Match {
  constructor(event, settings) {
    this.event = event;
    this.map = mapFor(settings.map);
    this.settings = settings;
    this.time = 0;
    this.winner = null;
    this.players = ['You', 'Vex', 'Nova', 'Jett', 'Echo'].map((name, id) => ({
      id,
      map: this.map,
      name,
      pos: new V(),
      vel: new V(),
      wish: new V(),
      score: 0,
      shots: 0,
      hits: 0,
      deaths: 0,
      yaw: 0,
      pitch: 0,
      dead: 0,
    }));
    this.me = this.players[0];
    for (const p of this.players) this.spawn(p, this.map.starts[p.id], true);
  }
  spawn(p, index, first = false) {
    const { nodes } = this.map;
    if (index === undefined) {
      let best = -1;
      const opponents = this.players.filter((b) => b !== p && !b.dead);
      for (let i = 0; i < nodes.length; i++) {
        const d = nodes[i].pos;
        // Favor safe respawns within a few seconds of another player.
        const distance = Math.min(...opponents.map((b) => b.pos.distanceTo(d)));
        const nearby = p.id === 0 ? distance < 45 : this.me.pos.distanceTo(d) < 48;
        const score = Math.min(distance, 24) + rand(0, 6) + (nearby ? 3.5 : 0);
        if (score > best) {
          best = score;
          index = i;
        }
      }
    }
    p.pos.copy(nodes[index].pos);
    p.vel.set(0, 0, 0);
    p.wish.set(0, 0, 0);
    p.health = MAX_HEALTH;
    p.dead = 0;
    p.ground = true;
    p.padTime = 0;
    p.shield = first ? 0 : 0.8;
    p.yaw = index ? Math.atan2(p.pos.x, p.pos.z) : Math.PI;
    p.pitch = 0;
    p.cool = p.id ? rand(1.4, 2.2) : 0;
    p.node = index;
    p.lastNode = -1;
    p.next = null;
    p.wait = rand(0.3, 1.3);
    p.think = 0;
    p.target = null;
    p.hop = rand(0.3, 2);
    p.routeTime = 0;
    p.charge = 0;
    if (!first) this.event('spawn', p);
  }
  die(victim, attacker, critical = false) {
    victim.dead = victim.id ? 1.8 : 1.45;
    victim.deaths++;
    victim.health = 0;
    if (attacker) attacker.score++;
    this.event('frag', victim, attacker, critical);
    if (attacker?.score >= LIMIT) this.winner = attacker;
  }
  fire(p, dir) {
    const origin = eye(p);
    const shot = trace(origin, dir, this.players, p);
    p.shots++;
    p.shield = 0;
    const target = shot.target;
    this.event('shot', p, shot);
    if (!target || target.shield > 0) return;
    p.hits++;
    shot.damage = Math.min(target.health, shot.critical ? MAX_HEALTH : 50);
    target.health -= shot.damage;
    this.event('hit', target, p, shot);
    if (target.health === 0) this.die(target, p, shot.critical);
  }
  chooseRoute(p) {
    const { routes: graph, nodes, cost } = this.map;
    const routes = graph[p.node];
    p.routeTime = 0;
    // Alternate pressure and patrols. Bots only take aim with line of sight.
    if (!this.me.dead && p.pos.distanceTo(this.me.pos) > 30 && Math.random() < (p.target ? 0.46 : 0.83)) {
      const goal = nodes.reduce(
        (i, d, j) =>
          d.pos.distanceToSquared(this.me.pos) < nodes[i].pos.distanceToSquared(this.me.pos) ? j : i,
        0
      );
      const time = (r) => cost[p.node][r.to] + cost[r.to][goal];
      p.next = routes.reduce((a, b) => (time(a) < time(b) ? a : b));
      return;
    }
    const onward = routes.filter((r) => r.to !== p.lastNode);
    const options = onward.length && Math.random() < 0.86 ? onward : routes;
    p.next = options[Math.floor(Math.random() * options.length)];
  }
  bot(p, dt) {
    const { nodes } = this.map;
    const hard = this.settings.skill === 2;
    p.wait -= dt;
    p.think -= dt;
    p.hop -= dt;
    p.routeTime += dt;
    if (!p.next && p.wait <= 0) this.chooseRoute(p);
    const dest = p.next?.pos || nodes[p.node].pos;
    p.wish.copy(dest).sub(p.pos).setY(0);
    const length = p.wish.length();
    // Shed sideways momentum before jumping onto a narrow crossing.
    let aligned = true;
    if (p.next && !p.next.dir) {
      const start = nodes[p.node].pos;
      const across = Math.abs(dest.z - start.z) > Math.abs(dest.x - start.x) ? 'x' : 'z';
      aligned = Math.abs(p.wish[across]) < 1.25 && Math.abs(p.vel[across]) < 1.6;
      p.wish[across] *= 3;
    }
    if (!p.next && length < 2) {
      const a = this.time * 2 + p.id * 4;
      p.wish.x += Math.cos(a) * 1.7;
      p.wish.z += Math.sin(a) * 1.7;
    }
    if (p.next && !p.next.dir && length < 1.6 && Math.abs(p.pos.y - dest.y) < 1.9) {
      p.routeTime = 0;
      p.lastNode = p.node;
      p.node = p.next.to ?? nodes.findIndex((d) => d.pos === dest);
      p.next = null;
      p.wait = rand(0.6, 2.1);
    }
    if (p.ground && (p.routeTime > 7 || (p.pos.y < nodes[p.node].pos.y - 2 && !p.next?.drop))) {
      p.node = nodes.reduce(
        (i, d, j) => (d.pos.distanceTo(p.pos) < nodes[i].pos.distanceTo(p.pos) ? j : i),
        0
      );
      p.next = null;
      p.wait = 0.3;
      p.routeTime = 0;
    }
    p.wish.multiplyScalar(1.5).clampLength(0, 1);
    if (p.padTime > 0) p.wish.set(0, 0, 0);
    const jump = p.hop <= 0 && p.ground && !!p.next && !p.next.dir && !p.next.drop && aligned && length > 5.5;
    if (jump) p.hop = rand(1.1, 3.3);
    const origin = eye(p);
    if (p.think <= 0 || p.target?.dead) {
      p.think = rand(0.18, 0.37);
      let best = Infinity;
      p.target = null;
      for (const b of this.players) {
        if (b === p || b.dead || b.shield > 0 || b.pos.y < 0) continue;
        const dir = eye(b).sub(origin);
        const d = dir.length();
        const rank = (d + rand(1, 10)) * (b.id === 0 ? 0.81 : 1);
        if (rank < best && wallDistance(origin, dir.normalize(), this.map) >= d - 0.3) {
          best = rank;
          p.target = b;
        }
      }
    }
    if (p.target) {
      const dir = eye(p.target).sub(origin);
      dir.y -= 0.53;
      const d = dir.length();
      p.yaw = Math.atan2(-dir.x, -dir.z);
      p.pitch = Math.asin(dir.y / d);
      if (p.cool <= 0 && this.settings.skill > 0) {
        const direct = Math.random() < (hard ? 0.55 : 0.25);
        const jitter = direct ? 0.22 : Math.max(0.78, d * (hard ? 0.055 : 0.085));
        dir.add(new V(rand(-1, 1), rand(-0.8, 1), rand(-1, 1)).multiplyScalar(jitter));
        this.fire(p, dir.normalize());
        p.cool = hard ? rand(0.75, 1.5) : rand(1.15, 2.25);
      }
    } else if (length > 0.1) {
      p.yaw = Math.atan2(-p.wish.x, -p.wish.z);
      p.pitch = 0;
    }
    return jump;
  }
  step(input, dt = STEP) {
    if (this.winner) return;
    this.time += dt;
    for (const p of this.players) {
      if (p.dead) {
        p.dead = Math.max(0, p.dead - dt);
        if (!p.dead) this.spawn(p);
        continue;
      }
      p.cool = Math.max(0, p.cool - dt);
      p.shield = Math.max(0, p.shield - dt);
      let jump;
      if (p.id === 0) {
        p.wish.set(input.x, 0, -input.y).applyAxisAngle(up, p.yaw);
        jump = input.jump;
        if (input.fire && !p.cool) {
          this.fire(p, forward(p.yaw, p.pitch));
          p.cool = RELOAD;
        }
      } else jump = this.bot(p, dt);
      if (this.winner) break;
      move(p, p.wish, jump, dt, (type, b, arg) => {
        if (type === 'launch' && b.id) {
          b.lastNode = b.node;
          b.node = arg.to;
          b.next = null;
          b.wait = arg.time + rand(0.35, 1.75);
          b.routeTime = 0;
        }
        this.event(type, b, arg);
      });
      if (p.pos.y < this.map.fall) this.die(p, null);
    }
  }
}
const up = new V(0, 1, 0);

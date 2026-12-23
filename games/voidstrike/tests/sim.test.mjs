import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 as V } from 'three';
import { Match, STEP, move, trace, forward, eye, floorAt, LIMIT, LASER_RANGE } from '../src/sim.js';
import { SKY, KEEP } from '../src/maps.js';
const { decks, pads } = SKY;
const idle = { x: 0, y: 0, jump: false, fire: false };
const noop = () => {};
const match = () => new Match(noop, { skill: 0 });
const keepMatch = () => new Match(noop, { skill: 0, map: 'keep' });
test('both maps have connected routes across their expanded footprint', () => {
  assert.equal(SKY.decks.length, 25);
  assert.equal(SKY.bridges.length, 16);
  assert.equal(SKY.pads.length, 48);
  assert.equal(KEEP.pits.length, 12);
  for (const map of [SKY, KEEP]) {
    for (const axis of ['x', 'z']) {
      const positions = map.nodes.map((n) => n.pos[axis]);
      assert.ok(Math.max(...positions) - Math.min(...positions) > 100);
    }
    for (const row of map.cost) assert.ok(row.every(Number.isFinite));
    const m = new Match(noop, { skill: 0, map: map.id });
    const p = m.players[1];
    for (const [from, exits] of map.routes.entries()) {
      for (const route of exits) {
        if (route.dir) continue;
        m.spawn(p, from);
        const wish = route.pos.clone().sub(p.pos).setY(0).normalize();
        for (let n = 0; n < 6 / STEP && p.pos.distanceTo(route.pos) > 0.5; n++) {
          move(p, wish, false, STEP, noop);
          if (p.pos.y < map.fall) break;
        }
        assert.ok(
          p.ground && p.pos.distanceTo(route.pos) <= 0.5,
          map.name + ' route ' + from + ' to ' + route.to
        );
      }
    }
  }
});
test('lasers can reach an opponent across the outer stations and far galleries', () => {
  for (const m of [match(), keepMatch()]) {
    const p = m.me,
      bot = m.players[1];
    const distance = m.map === SKY ? 72 : 62;
    p.pos.set(0, 0, distance);
    bot.pos.set(0, 0, -distance);
    const hit = trace(eye(p), forward(0), [p, bot], p);
    assert.ok(hit.target === bot && hit.critical && hit.distance > 120);
  }
});
test('off-center launches on the outer circuit tolerate held strafe input', () => {
  for (const pad of SKY.pads) {
    const p = match().me;
    const wish = new V(-pad.dir.z, 0, pad.dir.x);
    p.pos.copy(pad.pos).addScaledVector(wish, 1.5);
    move(p, wish, false, STEP, noop);
    assert.ok(p.padTime);
    for (let n = 0; n < 250 && !p.ground; n++) move(p, wish, false, STEP, noop);
    const deck = decks[pad.to];
    assert.ok(p.ground && p.pos.y === deck.pos.y && p.pos.distanceTo(deck.pos) < deck.r);
  }
});
test('all spawn and route points have a floor, exits, and room to stand', () => {
  for (const map of [SKY, KEEP]) {
    const m = new Match(noop, { skill: 0, map: map.id });
    for (const [i, node] of map.nodes.entries()) {
      assert.ok(map.routes[i].length);
      assert.equal(floorAt(node.pos, 0, undefined, map), node.pos.y);
      m.spawn(m.me, i);
      move(m.me, new V(), false, STEP, noop);
      assert.ok(m.me.ground && m.me.pos.equals(node.pos), map.name + ' node ' + i);
    }
  }
});
test('all Ember Keep pads reach their galleries from rest and on the run', () => {
  assert.equal(KEEP.pads.length, 18);
  for (const pad of KEEP.pads) {
    for (const running of [false, true]) {
      const p = keepMatch().me;
      p.pos.copy(running ? KEEP.nodes[pad.from].pos : pad.pos);
      const wish = pad.pos.clone().sub(p.pos).normalize();
      let launched;
      for (let n = 0; n < 340; n++) {
        move(p, wish, false, STEP, (type, body, actual) => {
          if (type === 'launch') launched = actual;
        });
        if (launched && p.ground) break;
      }
      assert.equal(launched, pad);
      assert.ok(
        p.ground && p.pos.distanceTo(KEEP.nodes[pad.to].pos) < 3,
        'miss ' + pad.to + ' at ' + p.pos.toArray()
      );
    }
  }
});
test('Ember Keep bridge provides cover overhead and an open path underneath', () => {
  const m = keepMatch(),
    p = m.me,
    bot = m.players[3];
  p.pos.set(0, 0, -10);
  bot.pos.set(0, 5.5, -10);
  assert.equal(floorAt(p.pos, 0, undefined, m.map), 0);
  assert.equal(floorAt(bot.pos, 0, undefined, m.map), 5.5);
  const up = trace(eye(p), new V(0, 1, 0), m.players, p);
  assert.equal(up.target, null);
  assert.ok(Math.abs(up.point.y - 4.4) < 0.001);
  bot.pos.set(0, 0, -14);
  assert.equal(trace(eye(p), forward(0), m.players, p).target, bot);
  p.pos.set(0, 0, 0);
  assert.equal(trace(eye(p), new V(0, 1, 0), [], p).distance, LASER_RANGE);
});
test('striking the underside of a bridge stops the ascent without pushing the player sideways', () => {
  const p = keepMatch().me;
  p.pos.set(0, 2.4, -10);
  p.ground = false;
  p.vel.set(0, 15, 0);
  move(p, new V(), false, STEP, noop);
  assert.equal(p.vel.y, 0);
  move(p, new V(), false, STEP, noop);
  assert.ok(p.vel.y < 0);
  assert.equal(p.pos.z, -10);
  assert.equal(p.pos.x, 0);
});
test('the fortress walls stop movement and lava triggers a safe respawn', () => {
  const m = keepMatch(),
    p = m.me;
  p.pos.set(KEEP.width / 2 - 2, 0, 0);
  for (let i = 0; i < 120; i++) m.step({ ...idle, x: 1 });
  assert.ok(p.pos.x > KEEP.width / 2 - 1 && p.pos.x < KEEP.width / 2);
  p.pos.set(11, 0, 8);
  p.vel.set(0, 0, 0);
  for (let i = 0; i < 260; i++) m.step(idle);
  assert.equal(p.deaths, 1);
  assert.ok(p.ground && !p.dead && p.health === 100);
});
test('all launch paths clear the cover and land on the intended deck', () => {
  for (const pad of pads) {
    const p = match().me;
    p.pos.copy(pad.pos);
    move(p, new V(), false, STEP, noop);
    assert.ok(p.padTime);
    for (let i = 0; i < 240 && !p.ground; i++) move(p, new V(), false, STEP, noop);
    assert.ok(
      p.ground && p.pos.distanceTo(decks[pad.to].pos) < decks[pad.to].r - 1,
      'miss ' + pad.from + ' to ' + pad.to
    );
  }
});
test('bots can turn onto every bridge after a diagonal launch to the hub', () => {
  for (const pad of pads.filter((p) => p.to === 0)) {
    for (let exit = 1; exit <= 4; exit++) {
      const m = match();
      const bot = m.players[1];
      bot.pos.copy(pad.pos);
      bot.node = pad.from;
      bot.next = pad;
      m.step(idle);
      assert.ok(bot.padTime);
      for (let i = 0; i < 2 / STEP && !bot.ground; i++) m.step(idle);
      assert.ok(bot.ground && bot.node === 0);

      // Take the next route immediately, with all the landing momentum.
      bot.next = { pos: decks[exit].pos };
      bot.hop = 0;
      for (let i = 0; i < 6 / STEP && bot.node !== exit; i++) {
        m.step(idle);
        assert.ok(bot.pos.y >= 0, 'fell on route ' + pad.from + ' via hub to ' + exit);
      }
      assert.equal(bot.node, exit);
    }
  }
});
test('run, jump, preserve momentum in air, and brake on landing', () => {
  const m = match(),
    p = m.me;
  for (let i = 0; i < 60; i++) m.step({ ...idle, y: 1 });
  assert.ok(p.vel.z < -10);
  m.step({ ...idle, jump: true });
  for (let i = 0; i < 50; i++) m.step(idle);
  assert.ok(p.pos.y > 1.3 && p.vel.z < -10);
  for (let i = 0; i < 80; i++) m.step(idle);
  assert.ok(p.ground && p.vel.length() < 0.05);
});
test('laser traces nearest target, critical hits and solid cover', () => {
  const m = match(),
    p = m.me,
    v = m.players[1],
    dir = forward(0);
  assert.equal(trace(eye(p), dir, m.players, p).target, v);
  m.fire(p, dir);
  assert.ok(v.dead);
  assert.equal(p.score, 1);
  const cover = SKY.pillars[0].pos;
  p.pos.copy(cover).z += 4;
  v.pos.copy(cover).z -= 4;
  v.dead = 0;
  assert.equal(trace(eye(p), dir, m.players, p).target, null);
});
test('practice bots move, never shoot, and take two body hits', () => {
  const m = match(),
    p = m.me,
    v = m.players[1];
  m.fire(p, forward(0, -0.027));
  assert.equal(v.health, 50);
  m.fire(p, forward(0, -0.027));
  assert.ok(v.dead);
  for (let i = 0; i < 2400; i++) m.step(idle);
  assert.ok(m.players.slice(1).every((b) => !b.shots && b.pos.length() > 0));
});
test('falling respawns, scoring ends the round', () => {
  const m = match(),
    p = m.me;
  p.pos.x = 50;
  for (let i = 0; i < 340; i++) m.step(idle);
  assert.equal(p.deaths, 1);
  assert.equal(p.health, 100);
  p.score = LIMIT - 1;
  m.die(m.players[1], p);
  assert.equal(m.winner, p);
});
test('fixed steps produce the same path at different display rates', () => {
  function run(rate) {
    const m = match();
    let remaining = 0;
    for (let i = 0; i < rate; i++) {
      remaining += 1 / rate;
      while (remaining > STEP - 1e-10) {
        m.step({ ...idle, y: 1, jump: true });
        remaining -= STEP;
      }
    }
    return m.me.pos;
  }
  for (const hz of [30, 60, 90, 144]) assert.ok(run(hz).distanceTo(run(120)) < 1e-6);
});
test('launches work on foot at running speed with forward held', () => {
  for (const pad of pads) {
    const p = match().me;
    p.pos.copy(decks[pad.from].pos);
    let launched = false;
    for (let n = 0; n < 310; n++) {
      move(p, pad.dir, false, STEP, (type) => {
        if (type === 'launch') launched = true;
      });
      if (launched && p.ground) break;
    }
    assert.ok(
      launched && p.ground && p.pos.distanceTo(decks[pad.to].pos) < decks[pad.to].r,
      'bad run ' + pad.from + ' to ' + pad.to
    );
  }
});
test('bot lasers use the same head and body damage against players and bots', () => {
  for (const id of [0, 2]) {
    for (const headshot of [true, false]) {
      const events = [];
      const m = new Match((...args) => events.push(args), { skill: 1 });
      const shooter = m.players[1],
        victim = m.players[id];
      victim.pos.set(0, 0, 8);
      const dir = forward(Math.PI, headshot ? 0 : -0.07);
      m.fire(shooter, dir);
      assert.equal(victim.health, headshot ? 0 : 50);
      assert.equal(events[1][3].critical, headshot);
      assert.equal(events[1][3].damage, headshot ? 100 : 50);
      if (!headshot) {
        assert.equal(victim.dead, 0);
        assert.equal(shooter.score, 0);
        m.fire(shooter, dir);
      }
      assert.equal(victim.health, 0);
      assert.ok(victim.dead);
      assert.equal(shooter.score, 1);
      const frag = events.at(-1);
      assert.equal(frag[0], 'frag');
      assert.equal(frag[3], headshot);
    }
  }
});

test('headshots respect spawn shields and only drain remaining HP', () => {
  const events = [];
  const m = new Match((...args) => events.push(args), { skill: 1 });
  const shooter = m.players[1];
  m.spawn(m.me, 1);
  m.fire(shooter, forward(Math.PI));
  assert.equal(m.me.health, 100);
  assert.equal(shooter.hits, 0);
  assert.ok(!events.some(([type]) => type === 'hit'));
  m.me.shield = 0;
  m.fire(shooter, forward(Math.PI, -0.027));
  m.fire(shooter, forward(Math.PI));
  const hits = events.filter(([type]) => type === 'hit').map((e) => e[3]);
  assert.deepEqual(
    hits.map((shot) => shot.damage),
    [50, 50]
  );
  assert.equal(hits[1].critical, true);
  assert.equal(m.me.health, 0);
});

import * as T from 'three';
import { arena } from './arena.js';
import { enemy, laser } from './models.js';
import { glow, mesh, group, cyan, orange, up } from './mesh.js';
import { clamp, eye, trace, forward, RELOAD, EYE } from './sim.js';
import { mapFor, KEEP } from './maps.js';

const V = T.Vector3;
function fx(scene) {
  const beams = [],
    sparks = [],
    impacts = [];
  const cylinder = new T.CylinderGeometry(1, 1, 1, 6);
  const piece = new T.OctahedronGeometry(1);
  const mat = (color, opacity) =>
    new T.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
  const ripple = new T.RingGeometry(0.963, 1, 64);
  for (let i = 0; i < 4; i++) {
    const root = group(scene);
    const ring = mesh(root, ripple, mat(cyan, 1));
    const echo = mesh(root, ripple, mat(cyan, 1));
    const core = glow(root, cyan, 0, 0, 0, 1);
    const flare = glow(root, 0xffefb5, 0, 0, 0, 1);
    root.visible = false;
    impacts.push({ root, ring, echo, core, flare, age: 1 });
  }
  for (let i = 0; i < 12; i++) {
    const root = group(scene);
    const inner = mesh(root, cylinder, mat(0xffffff, 1));
    const outer = mesh(root, cylinder, mat(cyan, 0.65));
    const bloom = mesh(root, cylinder, mat(cyan, 0.21));
    const hit = glow(scene, cyan, 0, 0, 0, 1.42);
    root.visible = hit.visible = false;
    beams.push({ root, inner, outer, bloom, hit, life: 0 });
  }
  for (let i = 0; i < 144; i++) {
    const m = mesh(scene, piece, mat(orange, 1));
    m.visible = false;
    sparks.push({ m, v: new V(), life: 0 });
  }
  let si = 0,
    bi = 0;
  function burst(pos, count, color, scale = 1) {
    for (let i = 0; i < count; i++) {
      const s = sparks[si++ % sparks.length];
      s.life = (0.1 + Math.random() * 0.32) * scale;
      s.v.randomDirection().multiplyScalar(1 + Math.random() * 6);
      s.v.y += 1;
      s.m.position.copy(pos);
      s.m.visible = true;
      s.m.material.color.set(Math.random() > 0.3 ? color : 0xffffff);
      s.m.quaternion.setFromUnitVectors(up, s.v.clone().normalize());
    }
  }
  function beam(start, end, ally) {
    const b = beams[bi++ % beams.length];
    const dir = end.clone().sub(start),
      len = dir.length(),
      color = ally ? cyan : orange;
    b.life = 0.218;
    b.root.visible = b.hit.visible = true;
    b.root.position.copy(start).lerp(end, 0.5);
    b.root.quaternion.setFromUnitVectors(up, dir.normalize());
    b.root.scale.y = len;
    b.outer.material.color.set(color);
    b.bloom.material.color.set(color);
    b.hit.position.copy(end).addScaledVector(dir, -0.08);
    b.hit.material.color.set(color);
    if (len < 115) burst(end, 14, color);
  }
  function finish(p, point, color, critical) {
    const effect = impacts[p.id - 1];
    effect.age = 0;
    effect.critical = critical;
    effect.root.visible = true;
    effect.root.position.copy(point);
    for (const m of [effect.ring, effect.echo, effect.core]) m.material.color.set(color);
    effect.flare.visible = effect.echo.visible = critical;
    burst(point, critical ? 58 : 30, color, critical ? 1.65 : 1.26);
  }
  function update(dt, camera) {
    for (const effect of impacts) {
      const { root, ring, echo, core, flare, critical } = effect;
      if (!root.visible) continue;
      effect.age += dt;
      const t = effect.age / (critical ? 0.48 : 0.34);
      if (t >= 1) {
        root.visible = false;
        continue;
      }
      root.quaternion.copy(camera.quaternion);
      const radius = (critical ? 1.78 : 1.1) * (1 - (1 - t) ** 3);
      ring.scale.setScalar(radius);
      ring.material.opacity = (1 - t) ** 2;
      echo.scale.setScalar(radius * 0.71);
      echo.material.opacity = (1 - t) ** 3;
      core.scale.setScalar((critical ? 3.8 : 2.4) * (1 - t));
      core.material.opacity = 1.4 * (1 - t) ** 3;
      flare.scale.set(radius * 6, 0.34 * (1 - t), 1);
      flare.material.opacity = 1.65 * (1 - t) ** 3;
    }
    for (const b of beams)
      if (b.life > 0) {
        b.life -= dt;
        if (b.life <= 0) {
          b.root.visible = b.hit.visible = false;
          continue;
        }
        const f = b.life / 0.218;
        b.inner.scale.set(0.019 * f, 1, 0.019 * f);
        b.outer.scale.set(0.046 * f, 1, 0.046 * f);
        b.bloom.scale.set(0.115 * f, 1, 0.115 * f);
        b.inner.material.opacity = f * 1.6;
        b.outer.material.opacity = f * 0.82;
        b.bloom.material.opacity = f * 0.21;
        b.hit.material.opacity = f * 0.94;
      }
    for (const s of sparks)
      if (s.life > 0) {
        s.life -= dt;
        if (s.life <= 0) {
          s.m.visible = false;
          continue;
        }
        s.v.y -= 12 * dt;
        s.m.position.addScaledVector(s.v, dt);
        const f = Math.min(1, s.life * 4);
        s.m.scale.set(0.026 * f, 0.114 * f, 0.026 * f);
        s.m.material.opacity = f;
      }
  }
  return { beam, burst, finish, update };
}

export class View {
  constructor(canvas, settings, touch = false) {
    this.settings = settings;
    this.touch = touch;
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }));
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    this.levels = new Map();
    this.actors = new T.Group();
    this.camera = new T.PerspectiveCamera(70, 1, 0.05, 280);
    this.loadMap(mapFor(settings.map));
    this.gun = laser();
    this.models = Array.from({ length: 4 }, (_, i) => enemy(this.actors, i));
    this.fx = fx(this.actors);
    this.resize();
    this.reset();
  }
  loadMap(map) {
    if (this.map === map) return;
    if (!this.levels.has(map)) {
      const scene = new T.Scene();
      this.levels.set(map, { scene, world: arena(scene, map) });
    }
    const { scene, world } = this.levels.get(map);
    this.map = map;
    this.world = world;
    this.scene = scene;
    scene.add(this.actors);
    this.renderer.shadowMap.needsUpdate = true;
  }
  reset() {
    this.land =
      this.recoil =
      this.kick =
      this.boost =
      this.zoom =
      this.roll =
      this.bob =
      this.step =
      this.sway =
        0;
    this.deathAge = 0;
    this.headshot = false;
    this.fx.update(1, this.camera);
  }
  resize() {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55, 1920 / innerWidth));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
  }
  onEvent(type, p, arg, detail) {
    if (type === 'shot') {
      const muzzle = eye(p);
      if (!p.id) {
        const q = new T.Quaternion().setFromEuler(new T.Euler(p.pitch, p.yaw, 0, 'YXZ'));
        const r = this.camera.aspect,
          scale = Math.tan(T.MathUtils.degToRad(this.camera.fov) * 0.5);
        muzzle.add(
          new V(
            ((0.228 - 0.09 * this.zoom) * Math.min(1, r / 0.95) * scale) / 0.625,
            (-0.226 * scale) / 0.625,
            -1.74
          ).applyQuaternion(q)
        );
        this.recoil = 1;
        this.kick = 0.014;
      } else {
        muzzle.copy(this.models[p.id - 1].shoot(p));
      }
      this.fx.beam(muzzle, arg.point, !p.id);
    }
    if (type === 'hit' && p.id && p.health === 0) {
      const color = detail.critical ? 0xffb52c : arg.id ? orange : cyan;
      this.models[p.id - 1].finish(p, arg, detail.critical, color);
      this.fx.finish(p, detail.point, color, detail.critical);
    }
    if (type === 'spawn' && p.id) this.fx.burst(p.pos, 20, cyan);
    if (!p.id) {
      if (type === 'spawn') this.reset();
      if (type === 'launch') this.boost = 1;
      if (type === 'land') this.land = Math.min(arg / 19, 1);
      if (type === 'hit') this.kick = 0.034;
      if (type === 'frag') {
        this.deathAge = 0;
        this.headshot = detail;
        this.fallSide =
          arg && Math.sin(p.yaw + Math.atan2(arg.pos.x - p.pos.x, p.pos.z - arg.pos.z)) < 0 ? -1 : 1;
      }
    }
  }
  render(match, dt, zoom, intro = 0) {
    const { renderer, camera, scene, gun, settings } = this;
    const p = match.me,
      t = match.time;
    const aspect = camera.aspect;
    const motion = +settings.motion;
    const damp = (a, b, speed) => T.MathUtils.damp(a, b, speed, dt);
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const walk = p.ground ? Math.min(1, speed / 10) : 0;
    this.zoom = damp(this.zoom, zoom ? 1 : 0, 17);
    this.boost = damp(this.boost, 0, 2.1);
    this.kick = damp(this.kick, 0, 18);
    this.land = damp(this.land, 0, 12);
    this.sway = damp(this.sway, 0, 9);
    this.recoil = damp(this.recoil, 0, 13);
    this.bob = damp(this.bob, walk, 9);
    this.step += dt * speed * 1.45;
    const side = p.vel.x * Math.cos(p.yaw) - p.vel.z * Math.sin(p.yaw);
    this.roll = damp(this.roll, clamp(-side * 0.0025, -0.043, 0.043), 9);
    const sway = Math.sin(this.step) * 0.016 * this.bob;
    const bob = Math.cos(this.step * 2) * 0.012 * this.bob;
    const speedFov = this.touch ? 0 : motion * (this.boost * 12 + this.bob * 3);
    const fov = settings.fov + speedFov - this.zoom * 33;
    camera.fov =
      (2 *
        Math.atan(Math.tan(T.MathUtils.degToRad(fov / 2)) / Math.max(1.24, Math.min(aspect, 1.85))) *
        180) /
      Math.PI;
    camera.updateProjectionMatrix();
    camera.position.copy(p.pos);
    camera.position.y += EYE + motion * (bob * 2.35 - this.land * 0.16);
    camera.rotation.set(p.pitch + motion * this.kick, p.yaw, this.roll * motion, 'YXZ');
    if (intro > 0) {
      const k = intro * intro * (3 - 2 * intro);
      camera.position.addScaledVector(match.map.intro, k);
      camera.rotation.set(
        (match.map === KEEP ? -0.56 : -0.41) * k,
        -0.413 * k,
        -0.065 * Math.sin(Math.PI * k),
        'YXZ'
      );
    }
    if (p.dead) {
      this.deathAge += dt;
      const k = T.MathUtils.smoothstep(this.deathAge, 0, this.headshot ? 0.34 : 0.52);
      if (p.pos.y < -5) {
        camera.position.set(0, 11, 30);
        camera.rotation.set(-0.34, 0, 0, 'YXZ');
      } else {
        camera.position.y -= 1.24 * k;
        camera.rotation.z = this.fallSide * (this.headshot ? 0.51 : 0.34) * k * motion;
        camera.rotation.x += motion * (this.headshot ? 0.22 : 0.08) * Math.sin(Math.PI * k);
      }
    }
    this.models.forEach((model, i) => model.update(match.players[i + 1], dt, camera));
    this.fx.update(dt, camera);
    this.world(t, camera);
    renderer.clear();
    renderer.render(scene, camera);
    if (!p.dead && intro <= 0) {
      renderer.clearDepth();
      gun.update(
        t,
        aspect,
        p.cool / RELOAD,
        this.recoil,
        (sway + this.sway) * motion - 0.118 * Math.max(0, 1.2 - aspect),
        (0.003 * Math.sin(t * 2.85) + bob - clamp(p.vel.y * 0.0015, -0.027, 0.023)) * motion,
        this.roll * 1.6 * motion,
        this.zoom,
        this.land * 0.068 * motion
      );
      renderer.render(gun.scene, gun.camera);
    }
    return trace(eye(p), forward(p.yaw, p.pitch), match.players, p).target;
  }
}

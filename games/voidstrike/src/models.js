import * as T from 'three';
import {
  box,
  tube,
  group,
  glow,
  mesh,
  paint,
  ink,
  dark,
  steel,
  silver,
  white,
  orange,
  cyan,
  tau,
  bake,
  lights,
} from './mesh.js';
import { floorAt, GRAVITY, clamp } from './sim.js';
import { buildArmor } from './armor.js';

// A faceted housing with an octagonal cross section, aligned along local Z.
function shell(root, c, x, y, z, w, h, d, bevel = 0.23, taper = 1) {
  const b = Math.min(w, h) * bevel,
    X = w / 2,
    Y = h / 2;
  const corners = [
    [-X + b, -Y],
    [X - b, -Y],
    [X, -Y + b],
    [X, Y - b],
    [X - b, Y],
    [-X + b, Y],
    [-X, Y - b],
    [-X, -Y + b],
  ];
  const pts = [],
    faces = [];
  for (const [a, b] of corners) pts.push(a, b, d / 2, a * taper, b * taper, -d / 2);
  for (let i = 0; i < 8; i++) {
    const j = i * 2,
      k = (j + 2) % 16;
    faces.push(j, j + 1, k, k, j + 1, k + 1);
    if (i > 0 && i < 7) faces.push(0, j, k, 1, k + 1, j + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  geo.setIndex(faces);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return mesh(root, flat, paint(c), x, y, z);
}
export function laser() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(64, 1, 0.025, 4);
  lights(scene, true);
  const body = group(scene),
    core = group(body);
  const sleeve = (color, z, r, d, glow = false, n = 12) => {
    const m = tube(core, color, 0, 0, z, r, d, n, r, glow);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const housing = (color, z, w, h, d, b = 0.24, taper = 1) => shell(core, color, 0, 0, z, w, h, d, b, taper);
  // Projector nose and illuminated inner column.
  housing(ink, -0.67, 0.205, 0.211, 0.21, 0.25, 0.78);
  housing(silver, -0.723, 0.21, 0.198, 0.053);
  housing(ink, -0.69, 0.214, 0.212, 0.021);
  sleeve(cyan, -0.633, 0.13, 0.025, true, 8);
  housing(white, -0.467, 0.252, 0.248, 0.29, 0.26, 0.9);
  housing(ink, -0.307, 0.266, 0.253, 0.046);
  housing(steel, -0.275, 0.23, 0.234, 0.038);
  sleeve(ink, -0.247, 0.111, 0.045);
  sleeve(0x03cffe, -0.023, 0.085, 0.444, true);
  sleeve(0x8cffff, -0.018, 0.083, 0.46, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau;
    box(
      core,
      0xbfffff,
      Math.cos(a) * 0.084,
      Math.sin(a) * 0.084,
      -0.014,
      0.009,
      0.009,
      0.42,
      true
    ).rotation.z = a;
  }
  for (const z of [-0.22, -0.159, 0.062, 0.141]) {
    sleeve(ink, z, 0.104, 0.029);
    sleeve(silver, z - 0.009, 0.105, 0.006);
    sleeve(cyan, z + 0.016, 0.092, 0.008, true);
  }
  for (const side of [-1, 1]) {
    const x = side * 0.114;
    shell(core, dark, x, -0.022, -0.043, 0.056, 0.136, 0.67);
    shell(core, white, x, 0.054, -0.057, 0.059, 0.066, 0.67, 0.2, 0.77);
    box(core, cyan, x, 0.087, -0.081, 0.019, 0.005, 0.433, true);
    shell(core, ink, side * 0.091, 0.093, -0.479, 0.026, 0.067, 0.196);
    for (let i = 0; i < 5; i++) {
      const z = -0.539 + i * 0.036;
      box(core, ink, side * 0.118, 0.022, z, 0.021, 0.108, 0.019).rotation.x = 0.36;
    }
    shell(core, orange, x, 0.008, -0.36, 0.039, 0.127, 0.046);
    box(core, 0x1d2536, side * 0.08, 0.117, -0.354, 0.025, 0.02, 0.026);
    box(core, cyan, side * 0.08, 0.129, -0.35, 0.014, 0.006, 0.02, true);
  }
  box(core, ink, 0, 0.112, -0.475, 0.092, 0.026, 0.27);
  box(core, cyan, 0, 0.127, -0.48, 0.032, 0.006, 0.227, true);
  box(core, dark, 0, 0.143, -0.382, 0.047, 0.039, 0.041);
  box(core, 0xaaffff, 0, 0.148, -0.36, 0.014, 0.018, 0.003, true);
  // Rear ceramic shroud, recessed energy readout and vents.
  housing(ink, 0.211, 0.29, 0.279, 0.136);
  housing(orange, 0.226, 0.301, 0.285, 0.032);
  housing(white, 0.363, 0.337, 0.298, 0.226, 0.25, 0.92);
  housing(ink, 0.49, 0.35, 0.302, 0.044);
  housing(silver, 0.543, 0.359, 0.29, 0.058);
  shell(core, steel, 0, 0.137, 0.321, 0.16, 0.051, 0.172);
  shell(core, ink, 0, 0.153, 0.324, 0.133, 0.029, 0.153);
  const bars = [];
  for (let i = 0; i < 6; i++)
    bars.push(box(body, cyan, 0, 0.169, 0.265 + i * 0.023, 0.095, 0.006, 0.014, true));
  for (let i = 0; i < 4; i++) {
    const z = 0.31 + i * 0.041;
    const vent = shell(core, dark, -0.133, 0.12, z, 0.051, 0.016, 0.024);
    vent.rotation.z = 0.78;
  }
  shell(core, ink, 0, -0.12, -0.14, 0.161, 0.106, 0.64);
  shell(core, dark, -0.083, -0.163, -0.31, 0.26, 0.15, 0.23).rotation.z = -0.55;
  shell(core, white, -0.137, -0.17, -0.321, 0.176, 0.153, 0.15).rotation.z = -0.65;
  for (let i = 0; i < 4; i++)
    shell(core, ink, -0.142, -0.104, -0.436 + i * 0.052, 0.085, 0.077, 0.047).rotation.z = 0.62;
  const charge = glow(body, 0x05dbff, -0.039, 0.111, -0.02, 0.58, 0.34, 0.33);
  const flash = glow(body, cyan, 0, 0.04, -0.79, 0.65, 0.65, 0);
  bake(core);
  return {
    scene,
    camera,
    update(t, aspect, cool, recoil, sway, bob, shift, zoom, land) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      body.position.set(
        0.353 + sway - 0.09 * zoom,
        -0.365 + bob - land - 0.045 * zoom,
        -0.973 + 0.098 * recoil
      );
      body.rotation.set(0.108 + 0.073 * recoil, 0.152, -0.06 + shift, 'YXZ');
      charge.material.opacity = 0.19 + 0.06 * Math.sin(t * 7) + recoil * 0.35;
      flash.material.opacity = recoil * 1.35;
      bars.forEach(
        (bar, i) => (bar.material = paint(i < 6 - Math.ceil(cool * 5.99) ? 0x72ffff : dark, true))
      );
    },
  };
}

// Two-link leg solve, with the boot planted independently of the knee bend.
// Targets are local to the opponent, so strafing and retreating work as well as running.
function stepLeg(leg, phase, speed, lateral, forward, airborne, pelvis) {
  const { hip, knee, ankle, side } = leg;
  const swing = Math.sin(phase),
    recovery = Math.max(0, Math.cos(phase));
  const x = side * 0.09 + lateral * swing * 0.155;
  const z = side * 0.123 * (1 - speed) - forward * swing * 0.405 + airborne * (side === 1 ? 0.26 : -0.21);
  const lift = 0.255 * speed * recovery ** 1.65 + airborne * (side === 1 ? 0.135 : 0.235);
  const down = pelvis - 0.099 - lift;
  const d2 = x * x + down * down + z * z;
  const thigh = 0.445,
    shin = 0.425;
  const bend = Math.acos(clamp((d2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
  const tilt = Math.atan2(-z, Math.hypot(x, down));
  const roll = Math.atan2(x, down);
  const theta = tilt + Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend));
  hip.position.y = pelvis;
  hip.rotation.set(theta, 0, roll, 'ZXY');
  knee.rotation.x = -bend;
  ankle.rotation.set(bend - theta - 0.42 * recovery * speed - 0.35 * airborne, -side * 0.12, -roll, 'XZY');
}

export function enemy(scene, index) {
  const { root, torso, head, armRig, legs, visor, muzzle, jets } = buildArmor(scene, index);
  const marker = group(scene);
  const mark = glow(marker, 0xff3519, 0, 0, 0, 0.63, 0.43, 0.42);
  const chevron = new T.Shape();
  chevron.moveTo(-0.12, 0.068);
  chevron.lineTo(0, 0.01);
  chevron.lineTo(0.12, 0.068);
  chevron.lineTo(0.12, 0.003);
  chevron.lineTo(0, -0.072);
  chevron.lineTo(-0.12, 0.003);
  chevron.closePath();
  const badge = new T.ShapeGeometry(chevron);
  const arrow = mesh(marker, badge, paint(0xff5124, true));
  mesh(marker, badge, paint(0x261126, true), 0, -0.006, -0.003).scale.set(1.17, 1.3, 1);
  const shadow = mesh(
    scene,
    new T.CircleGeometry(0.54, 24),
    new T.MeshBasicMaterial({ color: 0x101427, transparent: true, opacity: 0.58, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  // Keep the shared arena materials untouched while this particular bot breaks up.
  const fallen = new T.MeshLambertMaterial({ vertexColors: true, alphaHash: true });
  const panels = [];
  root.traverse((m) => {
    if (m.isMesh && m.material.vertexColors) panels.push([m, m.material]);
  });
  let stride = index * 1.72,
    yaw = null,
    airborne = 0,
    landing = 0,
    wasFlying = false,
    clock = index * 1.4,
    flash = 0,
    fall = null;
  const rotation = new T.Quaternion(),
    pivot = new T.Vector3();
  function tumble(dt, map) {
    const f = fall;
    f.age += dt;
    const t = f.age;
    if (t >= 0.95) {
      root.visible = shadow.visible = false;
      return;
    }
    // Pivot around the pelvis, preserving momentum from the jump or launch pad.
    const amount = T.MathUtils.smoothstep(t, 0, f.critical ? 0.39 : 0.49);
    const snap = Math.sin(Math.PI * Math.min(1, t / 0.32));
    const angle = 1.53 * amount + (f.critical ? 0.26 : 0.1) * snap;
    const oldY = f.center.y;
    f.velocity.y -= GRAVITY * dt;
    f.center.addScaledVector(f.velocity, dt);
    const floor = floorAt(f.center, 0, oldY, map);
    const clearance = 0.29 + 0.61 * Math.cos(angle);
    if (f.center.y < floor + clearance) {
      f.center.y = floor + clearance;
      f.velocity.multiplyScalar(Math.exp(-dt * 9));
      f.velocity.y = 0;
    }
    rotation.setFromAxisAngle(f.axis, angle);
    root.rotation.set(0, f.yaw + f.spin * amount, 0);
    root.quaternion.premultiply(rotation);
    pivot.set(0, 0.9, 0).applyQuaternion(root.quaternion);
    root.position.copy(f.center).sub(pivot);
    torso.rotation.x = f.pitch * (1 - amount) + 0.23 * snap;
    head.rotation.x = (f.critical ? 0.85 : 0.25) * snap;
    for (const { hip, knee, ankle, side } of legs) {
      hip.rotation.set(0.16 + snap * (side < 0 ? 0.84 : -0.26), 0, side * (0.14 + 0.24 * snap), 'ZXY');
      knee.rotation.x = -0.24 - 0.67 * snap;
      ankle.rotation.x = -0.25;
    }
    armRig.rotation.x = 0.27 * snap - 0.36 * amount;
    const fade = T.MathUtils.smoothstep(t, 0.56, 0.95);
    fallen.opacity = 1 - fade;
    fallen.emissiveIntensity = 1.7 * Math.exp(-t * 18) + fade * 1.4;
    shadow.visible = Number.isFinite(floor);
    if (shadow.visible) {
      shadow.position.set(f.center.x, floor + 0.027, f.center.z);
      shadow.material.opacity = ((1 - fade) * 0.46) / (1 + f.center.y - floor);
    }
  }
  return {
    finish(p, attacker, critical, color) {
      const direction = p.pos.clone().sub(attacker.pos).setY(0);
      if (direction.lengthSq() < 0.001) direction.z = 1;
      direction.normalize();
      fall = {
        age: 0,
        critical,
        yaw: p.yaw,
        pitch: torso.rotation.x,
        center: p.pos.clone().add(new T.Vector3(0, 0.9, 0)),
        velocity: p.vel
          .clone()
          .multiplyScalar(0.52)
          .addScaledVector(direction, critical ? 4.9 : 3.2),
        axis: new T.Vector3(direction.z, 0, -direction.x),
        spin: (Math.random() - 0.5) * (critical ? 2.8 : 1.3),
      };
      fall.velocity.y = clamp(fall.velocity.y, -5, 5) + (critical ? 4.3 : 2);
      fallen.emissive.set(color);
      for (const [part] of panels) part.material = fallen;
      marker.visible = visor.visible = muzzle.visible = false;
      for (const jet of jets) jet.material.opacity = 0;
      flash = 0;
    },
    shoot(p) {
      flash = 0.13;
      root.position.copy(p.pos);
      root.rotation.y = yaw = p.yaw;
      torso.rotation.x = -0.046 + p.pitch * 0.29;
      armRig.rotation.x = p.pitch - torso.rotation.x;
      return muzzle.getWorldPosition(new T.Vector3());
    },
    update(p, dt, camera) {
      marker.visible = !p.dead;
      if (p.dead && fall) return tumble(dt, p.map);
      root.visible = shadow.visible = !p.dead;
      if (p.dead) {
        yaw = null;
        return;
      }
      if (fall) {
        fall = null;
        for (const [part, material] of panels) part.material = material;
        visor.visible = muzzle.visible = true;
        root.rotation.set(0, 0, 0);
        head.rotation.x = 0;
        yaw = null;
        wasFlying = false;
        landing = airborne = 0;
      }
      clock += dt;
      flash = Math.max(0, flash - dt);
      muzzle.material.opacity = flash * 9;
      root.position.copy(p.pos);
      if (yaw === null || !dt) yaw = p.yaw;
      const delta = p.yaw - yaw;
      yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 17));
      root.rotation.y = yaw;
      const speed = Math.hypot(p.vel.x, p.vel.z);
      const pace = Math.min(1, speed / 7.7);
      const onFoot = pace * (1 - airborne);
      if (wasFlying && p.ground) landing = 1;
      wasFlying = !p.ground;
      airborne = T.MathUtils.damp(airborne, p.ground ? 0 : 1, 19, dt);
      landing = T.MathUtils.damp(landing, 0, 10, dt);
      const side = (p.vel.x * Math.cos(yaw) - p.vel.z * Math.sin(yaw)) / Math.max(7.7, speed);
      const ahead = (-p.vel.z * Math.cos(yaw) - p.vel.x * Math.sin(yaw)) / Math.max(7.7, speed);
      stride += dt * speed * 1.98;
      const pelvis = 0.91 - 0.047 * onFoot - 0.125 * landing - 0.043 * onFoot * Math.sin(stride) ** 2;
      for (const leg of legs) {
        stepLeg(
          leg,
          stride + (leg.side > 0 ? Math.PI : 0),
          onFoot,
          side * (1 - airborne),
          ahead * (1 - airborne),
          airborne,
          pelvis
        );
      }
      torso.position.y = pelvis + 0.026 * onFoot + 0.009 * Math.sin(clock * 3);
      torso.rotation.x = clamp(-0.052 - 0.07 * ahead + 0.23 * p.pitch, -0.2, 0.18) + 0.14 * flash;
      torso.rotation.z = -side * 0.11 + 0.044 * onFoot * Math.sin(stride);
      head.rotation.x = p.pitch * 0.56 - torso.rotation.x * 0.54;
      head.rotation.y = clamp(Math.sin(p.yaw - yaw) * 0.5, -0.4, 0.4);
      armRig.position.z = flash * 0.45;
      armRig.rotation.x = p.pitch - torso.rotation.x + flash * 0.72;
      armRig.rotation.y = -0.052 * onFoot * Math.cos(stride);
      marker.position.copy(p.pos);
      marker.position.y += 2.16;
      if (camera) {
        marker.quaternion.copy(camera.quaternion);
        const size = clamp(camera.position.distanceTo(marker.position) * 0.071, 0.63, 2.1);
        marker.scale.setScalar(size);
        marker.position.y += 0.092 * (size - 1);
      }
      mark.visible = !p.shield;
      arrow.material = paint(p.shield ? 0x48f8ff : 0xff4820, true);
      for (const jet of jets) jet.material.opacity = airborne * (0.87 + 0.13 * Math.sin(clock * 38));
      const floor = floorAt(p.pos, 0, p.pos.y + 0.01, p.map);
      shadow.visible = Number.isFinite(floor);
      if (shadow.visible) {
        shadow.position.set(p.pos.x, floor + 0.027, p.pos.z);
        shadow.material.opacity = 0.55 / (1 + 0.24 * (p.pos.y - floor));
      }
    },
  };
}

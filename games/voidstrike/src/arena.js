import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import sky from '../assets/orbit.webp';
import { SKY, MAP_SCALE } from './maps.js';
import { keep } from './keep.js';
import {
  box,
  tube,
  group,
  glow,
  mesh,
  halo,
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
  texture,
  lights,
} from './mesh.js';
import { deckPaint, bridgePaint, padPaint } from './surfaces.js';

function space(scene) {
  const bg = new T.TextureLoader().load(sky);
  bg.colorSpace = T.SRGBColorSpace;
  bg.wrapS = T.RepeatWrapping;
  const dome = mesh(
    scene,
    new T.SphereGeometry(320, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { space: { value: bg } },
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform sampler2D space;
      varying vec3 direction;
      void main(){
        vec3 d=normalize(direction);
        float a=atan(d.x,-d.z);
        float u=fract(0.512+a/6.2831853+0.04*sin(a));
        float v=clamp(.377+asin(d.y)/3.141593*1.22,0.,1.);
        vec3 c=texture2D(space,vec2(.055+u*.945,v)).rgb;
        if(u>.945) c=mix(c,texture2D(space,vec2(u-.945,v)).rgb,smoothstep(.945,1.,u));
        c=mix(vec3(.003,.007,.032),c,smoothstep(.0,.13,v)*(1.-smoothstep(.945,1.,v)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    })
  );
  dome.renderOrder = -10;
  const rocks = group(scene);
  for (let i = 0; i < 320; i++) {
    const size = 0.1 + Math.pow(Math.random(), 3) * 2.5;
    const r = 111 + Math.random() * 85,
      a = Math.random() * tau;
    const geo = new T.DodecahedronGeometry(size, i % 5 ? 0 : 1);
    const pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j);
      const n = 1 + 0.25 * Math.sin(x * 5 + y * 3 + z);
      pos.setXYZ(j, x * n, y * n, z * n);
    }
    geo.computeVertexNormals();
    const m = mesh(
      rocks,
      geo,
      paint(i % 2 ? 0x25283d : 0x101830),
      r * Math.sin(a),
      Math.sin(a * 3) * 10 + Math.random() * 48 - 34,
      r * Math.cos(a)
    );
    m.rotation.set(a, i * 13, 1.3);
    m.scale.y = 0.35 + Math.random();
  }
  bake(rocks);
  const pts = [];
  for (let i = 0; i < 3000; i++) {
    const d = new T.Vector3().randomDirection().multiplyScalar(300);
    pts.push(...d.toArray());
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const stars = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xc2e8ff,
      size: 0.23,
      transparent: true,
      opacity: 0.66,
      blending: T.AdditiveBlending,
    })
  );
  scene.add(stars);
  return (camera) => {
    dome.position.copy(camera.position);
    stars.position.copy(camera.position);
  };
}

function deck(level, { pos, r, tier }, index, material) {
  const root = group(level, ...pos.toArray());
  const accent = tier === 'summit' ? 0xb181ff : tier === 'station' ? 0xff7629 : cyan;
  const count = index ? 16 : 24;
  tube(root, ink, 0, -1.05, 0, r, 2, count, r * 0.95);
  tube(root, steel, 0, -0.16, 0, r + 0.04, 0.29, 64);
  tube(root, dark, 0, -2.16, 0, r * 0.91, 1.18, count, r * 0.66);
  tube(root, accent, 0, -2.76, 0, r * 0.62, 0.14, count, r * 0.62, true);
  tube(root, ink, 0, -3.23, 0, r * 0.67, 0.9, count, r * 0.4);
  tube(root, steel, 0, -4, 0, r * 0.42, 1.5, count, r * 0.1);
  tube(root, cyan, 0, -5, 0, 0.2, 1.4, 8, 0.01, true);
  glow(root, cyan, 0, -4.8, 0, 2, 4, 0.6);
  mesh(root, new T.CircleGeometry(r, 96), material).rotation.x = -Math.PI / 2;
  for (let j = 0; j < count; j++) {
    const a = (tau * (j + 0.5)) / count;
    const side = group(root);
    side.rotation.y = a;
    const w = 2 * r * Math.sin(Math.PI / count);
    box(side, j % 3 ? steel : silver, 0, -0.98, r * 0.962, w * 0.92, 1.12, 0.47).rotation.x = 0.12;
    box(side, dark, 0, -0.96, r * 0.98, w * 0.65, 0.64, 0.41);
    box(side, j % 2 ? accent : 0x6da6c4, 0, -0.85, r * 0.98 + 0.215, w * 0.6, 0.14, 0.012, true);
    if (j % 2) {
      box(side, ink, 0, -1.99, r * 0.86, w * 0.16, 2.4, 0.31).rotation.x = 0.42;
      box(side, j % 4 === 1 ? orange : silver, 0, -1.28, r * 0.95, w * 0.16, 1.3, 0.55).rotation.x = 0.18;
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8;
    halo(root, accent, 0, 0.012, 0, r * 0.875, r * 0.893, true, a + 0.04, 0.17);
  }
  if (!index) {
    halo(root, cyan, 0, 0.016, 0, 1.84 * MAP_SCALE, 1.93 * MAP_SCALE);
    halo(root, cyan, 0, 0.016, 0, 4.96 * MAP_SCALE, 5.02 * MAP_SCALE);
  }
}
function bridge(level, b, material) {
  const root = group(level, ...b.pos.toArray());
  root.rotation.y = b.angle;
  const { w, length: l } = b;
  box(root, ink, 0, -0.57, 0, w, 1.07, l);
  mesh(root, new T.PlaneGeometry(w, l), material, 0, -0.003, 0).rotation.x = -Math.PI / 2;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.08);
    box(root, steel, x, -0.18, 0, 0.21, 0.42, l);
    box(root, cyan, x, 0.036, 0, 0.092, 0.03, l - 0.24, true);
    for (let j = -2; j <= 2; j++) {
      box(root, dark, (s * w) / 2, -0.68, j * l * 0.19, 0.39, 0.78, l * 0.17);
      box(root, silver, (s * w) / 2, -0.2, j * l * 0.19, 0.34, 0.3, 0.29);
    }
  }
}

function pillar(level, { pos, r, height: h, angle }, index) {
  const root = group(level, ...pos.toArray());
  root.rotation.y = angle;
  const body = tube(root, ink, 0, h * 0.5, 0, r * 0.81, h, 8, r);
  body.rotation.y = Math.PI / 8;
  for (const sign of [-1, 1]) {
    box(root, silver, sign * r * 0.64, h * 0.48, 0, 0.32 * r, h * 0.94, r * 1.27).rotation.z = sign * 0.04;
    box(root, steel, sign * r * 0.75, h * 0.44, 0, 0.22 * r, h * 0.9, r * 0.98);
    box(root, cyan, sign * r * 0.87, h * 0.5, 0, 0.024, h * 0.46, 0.11, true);
    box(root, dark, 0, h * 0.5, sign * r * 0.83, 1.1 * r, h * 0.84, r * 0.22);
    box(root, index % 4 === 3 ? orange : steel, 0, h * 0.65, sign * r * 0.965, 1.03 * r, h * 0.46, r * 0.075);
    for (const s of [-1, 1])
      box(root, white, s * r * 0.15, h * 0.66, sign * r * 1.018, 0.14 * r, 0.67 * r, 0.02, true).rotation.z =
        -s * 0.49;
    box(root, cyan, 0, h * 0.31, sign * r * 0.976, r * 0.67, 0.075, 0.05, true);
    for (let j = 0; j < 4; j++)
      box(root, steel, 0, h * 0.12 + 0.095 * j, sign * r * 0.954, 0.67 * r, 0.04, 0.05);
  }
  tube(root, steel, 0, 0.12, 0, r + 0.19, 0.24, 8);
  tube(root, silver, 0, h - 0.11, 0, r * 0.84, 0.23, 8);
  if (index % 4 === 3) {
    for (let j = -1; j <= 1; j++) {
      const hh = j === 0 ? 3.5 : 1.75;
      tube(root, steel, j * 0.58, h + hh * 0.5, 0, 0.08, hh, 6, 0.22);
      tube(root, orange, j * 0.58, h + hh, 0, 0.073, 0.18, 6, 0.073, true);
      glow(root, orange, j * 0.58, h + hh + 0.03, 0, 0.9, 0.9, 0.65);
    }
  }
}

function station(scene, level, { pos, r }, i) {
  const a = (i * Math.PI) / 2;
  const gate = group(level, ...pos.toArray());
  gate.rotation.y = a;
  const label = texture(
    512,
    (c, w, h) => {
      c.fillStyle = '#121c38';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ff5a24';
      for (let j = 0; j < 4; j++)
        for (const dir of [-1, 1]) {
          c.save();
          c.translate(w / 2 + dir * (126 + 31 * j), h / 2);
          c.transform(dir, 0, -0.35 * dir, 1, 0, 0);
          c.fillRect(-10, -47, 19, 94);
          c.restore();
        }
      c.font = 'italic 900 126px sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#e7fcff';
      c.fillText('0' + (i + 1), w / 2, 125);
    },
    160
  );
  box(gate, steel, 0, 7.44, 6, 14, 3.54, 0.9);
  for (const s of [-1, 1]) {
    box(gate, ink, s * 6.2, 7.44, 6, 1.2, 4.2, 1.22);
    box(gate, orange, s * 6.2, 7.44, 5.36, 0.42, 3.35, 0.1, true);
    box(gate, orange, 0, 7.44 + s * 1.83, 6, 11.3, 0.16, 1, true);
  }
  mesh(
    gate,
    new T.PlaneGeometry(11, 3.38),
    new T.MeshBasicMaterial({ map: label }),
    0,
    7.44,
    5.52
  ).rotation.y = Math.PI;
  const mast = group(scene, pos.x + (r - 0.7) * Math.sin(a), 0, pos.z + (r - 0.7) * Math.cos(a));
  mast.rotation.y = a;
  tube(mast, dark, 0, 4, 0, 0.065, 8, 10, 0.11);
  tube(mast, orange, 0, 8.05, 0, 0.09, 0.16, 8, 0.08, true);
  glow(mast, orange, 0, 8.12, 0, 0.86, 0.86, 0.78);
  const geo = new T.PlaneGeometry(5, 1.62, 24, 2);
  geo.translate(2.5, 0, 0);
  const vertices = geo.attributes.position;
  const fabric = mesh(
    mast,
    geo,
    new T.MeshLambertMaterial({ color: 0xff501a, emissive: 0x841503, side: T.DoubleSide }),
    0,
    6.94,
    0
  );
  return (t) => {
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      vertices.setZ(i, 0.1 * x * Math.sin(x * 2.15 - t * 4.9 + a + vertices.getY(i) * 0.45));
    }
    vertices.needsUpdate = true;
    geo.computeVertexNormals();
    fabric.rotation.z = -0.12 + 0.05 * Math.sin(t * 2 + a);
  };
}

function skyCircuit(scene, level, { decks, bridges, pillars }) {
  const skyUpdate = space(scene);
  const hub = deckPaint(true),
    deckMat = deckPaint(),
    bridgeMat = bridgePaint();
  decks.forEach((d, i) => deck(level, d, i, i === 0 ? hub : deckMat));
  bridges.forEach((b) => bridge(level, b, bridgeMat));
  pillars.forEach((p, i) => pillar(level, p, i));
  const flags = decks.filter((d) => d.tier === 'station').map((d, i) => station(scene, level, d, i));
  return (t, camera) => {
    skyUpdate(camera);
    for (const update of flags) update(t);
  };
}
// Draw all instances of a fixed textured surface (pads, bridges, decks)
// together. Keep the animated rings and flags separate.
function batchSurfaces(level) {
  const surfaces = new Map();
  level.updateWorldMatrix(true, true);
  level.traverse((m) => {
    if (!m.isMesh || !m.material.map) return;
    if (!surfaces.has(m.material)) surfaces.set(m.material, []);
    surfaces.get(m.material).push(m);
  });
  for (const [material, parts] of surfaces) {
    if (parts.length < 2) continue;
    const geometry = mergeGeometries(parts.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld)));
    for (const part of parts) part.removeFromParent();
    mesh(level, geometry, material);
  }
}
export function arena(scene, map = SKY) {
  lights(scene);
  const sun = scene.children.find((m) => m.isDirectionalLight);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const span = 108;
  Object.assign(sun.shadow.camera, {
    left: -span,
    right: span,
    bottom: -span,
    top: span,
    near: 0.1,
    far: 270,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.036;
  sun.shadow.bias = -0.00015;
  const level = group(scene);
  const updateWorld = map === SKY ? skyCircuit(scene, level, map) : keep(scene, level, map);
  sun.position.setLength(135);
  const padMat = padPaint();
  const flux = [];
  const { pads } = map;
  for (const p of pads) {
    const root = group(level, ...p.pos.toArray());
    root.rotation.y = Math.atan2(-p.dir.x, -p.dir.z);
    tube(root, ink, 0, 0.053, 0, 1.61, 0.12, 32, 1.77);
    tube(root, cyan, 0, 0.099, 0, 1.625, 0.049, 32, 1.625, true);
    mesh(root, new T.CircleGeometry(1.59, 48), padMat, 0, 0.125, 0).rotation.x = -Math.PI / 2;
    const g = glow(root, cyan, 0, 0.25, 0, 4.6, 2.2, 0.35);
    const ring = halo(root, cyan, 0, 0.15, 0, 1.46, 1.48);
    ring.material = new T.MeshBasicMaterial({
      transparent: true,
      color: cyan,
      depthWrite: false,
      side: T.DoubleSide,
    });
    flux.push((t) => {
      const phase = (t * 1.45) % 1;
      g.material.opacity = 0.29 + Math.sin(t * 7) * 0.09;
      ring.position.y = 0.17 + phase * 0.6;
      ring.material.opacity = (1 - phase) * 0.75;
    });
  }
  batchSurfaces(level);
  bake(level);
  level.traverse((m) => {
    if (m.isMesh && m.material.isMeshLambertMaterial) m.castShadow = m.receiveShadow = true;
  });
  return (t, camera) => {
    updateWorld(t, camera);
    for (const update of flux) update(t);
  };
}

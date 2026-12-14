import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ink = 0x141d33,
  dark = 0x23304b,
  steel = 0x445470,
  silver = 0x8497b1,
  white = 0xe0e4e6,
  orange = 0xff4a17,
  cyan = 0x24eeff;
export const up = new T.Vector3(0, 1, 0);
export const tau = Math.PI * 2;
const lit = new T.MeshLambertMaterial({ vertexColors: true });
const unlit = new T.MeshBasicMaterial({ vertexColors: true });
const square = new T.BoxGeometry();
const paints = new Map();

export function paint(color, glow = false) {
  const key = color + (glow ? 0x1000000 : 0);
  if (!paints.has(key))
    paints.set(key, glow ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color }));
  return paints.get(key);
}
export function attach(parent, item, x = 0, y = 0, z = 0) {
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}
export function group(...args) {
  return attach(args[0], new T.Group(), ...args.slice(1));
}
export function mesh(parent, geo, mat, ...pos) {
  return attach(parent, new T.Mesh(geo, mat), ...pos);
}
export function box(parent, color, x, y, z, w, h, d, glow = false) {
  const m = mesh(parent, square, paint(color, glow), x, y, z);
  m.scale.set(w, h, d);
  return m;
}
export function tube(parent, color, x, y, z, r, h, n = 12, bottom = r, glow = false) {
  const geo = new T.CylinderGeometry(r, bottom, h, n);
  return mesh(parent, geo, paint(color, glow), x, y, z);
}
export function halo(parent, color, x, y, z, inner, outer, glow = true, start = 0, length = tau) {
  const m = mesh(parent, new T.RingGeometry(inner, outer, 96, 1, start, length), paint(color, glow), x, y, z);
  m.rotation.x = -Math.PI / 2;
  return m;
}
// Bake small surface details into a pair of shared vertex-color meshes.
export function bake(root) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  for (const basic of [true, false]) {
    const parts = [],
      removed = [];
    root.traverse((m) => {
      if (
        !m.isMesh ||
        m.material.map ||
        !!m.material.isMeshBasicMaterial !== basic ||
        m.material.vertexColors ||
        m.material.transparent
      )
        return;
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) m.material.color.toArray(colors, i);
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      geo.deleteAttribute('uv');
      parts.push(geo);
      removed.push(m);
    });
    if (parts.length) {
      for (const m of removed) m.removeFromParent();
      mesh(root, mergeGeometries(parts), basic ? unlit : lit);
    }
  }
  return root;
}
export function texture(size, draw, height = size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  draw(canvas.getContext('2d'), size, height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
const glowMap = texture(128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.14, '#ffffff8a');
  g.addColorStop(0.48, '#ffffff30');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
export function glow(parent, color, x, y, z, w, h = w, opacity = 0.5) {
  const mat = new T.SpriteMaterial({
    map: glowMap,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const sprite = attach(parent, new T.Sprite(mat), x, y, z);
  sprite.scale.set(w, h, 1);
  return sprite;
}
export function lights(scene, view = false) {
  scene.add(new T.HemisphereLight(0xfff7fa, 0x8293ff, view ? 1.95 : 1.75));
  const sun = new T.DirectionalLight(0xffc19b, 2.4);
  sun.position.set(-32, 35, -20);
  scene.add(sun);
  const rim = new T.DirectionalLight(0x82d6ff, 1.22);
  rim.position.set(7, 4, 8);
  scene.add(rim);
}

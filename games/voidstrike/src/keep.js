import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, tube, group, glow, mesh, halo, texture, tau, bake } from './mesh.js';

const iron = 0x272533,
  basalt = 0x49404a,
  stone = 0x78615d,
  bronze = 0xb2703a;
const gold = 0xebaa56,
  flame = 0xff7623,
  blood = 0x940e23;

// Hand-cut blocks with mortar seams and worn, bevelled edges. The projections
// below tile this texture in world units on all six sides of the masonry.
function masonry(floor) {
  const tile = texture(512, (c, s) => {
    c.fillStyle = '#221d29';
    c.fillRect(0, 0, s, s);
    const h = floor ? 128 : 64;
    for (let j = 0; j < s / h; j++)
      for (let i = -1; i < 4; i++) {
        const x = i * 128 + (!floor && j % 2 ? 64 : 0),
          y = j * h;
        const shade = Math.floor(Math.random() * 17);
        const n = (floor ? 86 : 69) + shade;
        const g = c.createLinearGradient(x, y, x + 72, y + h);
        g.addColorStop(0, `rgb(${n + 15},${n + 6},${n + 7})`);
        g.addColorStop(1, `rgb(${n},${n - 9},${n - 6})`);
        c.fillStyle = g;
        c.fillRect(x + 1, y + 1, 125, h - 3);
        c.fillStyle = '#dfb89377';
        c.fillRect(x + 2, y + 2, 123, 2);
        c.fillRect(x + 2, y + 3, 1, h - 6);
        c.fillStyle = '#110d18a0';
        c.fillRect(x + 3, y + h - 4, 122, 3);
        c.fillRect(x + 124, y + 5, 2, h - 7);
        for (let k = 0; k < 110; k++) {
          c.fillStyle = k % 2 ? '#fff5de10' : '#16152614';
          c.fillRect(x + Math.random() * 124, y + Math.random() * h, Math.random() * 21, Math.random() * 6);
        }
      }
    const pixels = c.getImageData(0, 0, s, s);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grit = (Math.random() - 0.5) * 24;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += grit;
    }
    c.putImageData(pixels, 0, 0);
  });
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  return new T.MeshLambertMaterial({ map: tile });
}

function structure(level, map) {
  for (const floor of [true, false]) {
    const pieces = [];
    for (const { center, size, kind } of map.blocks) {
      if ((kind === 'floor' || kind === 'gallery') !== floor) continue;
      const geo = new T.BoxGeometry(...size.toArray()).translate(...center.toArray());
      const { normal, position, uv } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i),
          y = position.getY(i),
          z = position.getZ(i);
        uv.setXY(i, (normal.getX(i) ? z : x) / 8, (normal.getY(i) ? z : y) / 8);
      }
      pieces.push(geo);
    }
    mesh(level, mergeGeometries(pieces), masonry(floor));
  }
  for (const { kind, center, size } of map.blocks) {
    if (kind !== 'gallery') continue;
    const frame = group(level, center.x, center.y + size.y / 2, center.z);
    const side = size.z > size.x;
    if (side) frame.rotation.y = Math.PI / 2;
    const w = side ? size.z : size.x,
      depth = side ? size.x : size.z;
    for (const sign of [-1, 1]) {
      if (Math.abs((side ? center.x : center.z) + (sign * depth) / 2) === (side ? map.width : map.depth) / 2)
        continue;
      const edge = (sign * depth) / 2;
      for (const [y, h, material, out] of [
        [-0.94, 0.36, iron, 0.12],
        [-0.65, 0.12, bronze, 0.14],
        [-0.39, 0.38, basalt, 0.11],
        [-0.09, 0.18, stone, 0.18],
      ]) {
        box(frame, material, 0, y, edge, w, h, out * 2);
      }
      box(frame, bronze, 0, 0.012, edge - sign * 0.26, w, 0.025, 0.11);
      box(frame, iron, 0, 0.012, edge - sign * 0.48, w, 0.026, 0.26);
      for (let j = -w / 2 + 1; j < w / 2; j += 2) {
        box(frame, iron, j, -0.56, edge, 0.24, 1.05, 0.41);
        box(frame, gold, j, -0.43, edge, 0.14, 0.14, 0.46, true).rotation.z = Math.PI / 4;
        box(frame, flame, j, 0.034, edge - sign * 0.48, 1.6, 0.02, 0.055, true);
      }
    }
  }
}

function column(level, { pos, r, height: h }) {
  const root = group(level, ...pos.toArray());
  const high = h > 5;
  tube(root, iron, 0, h / 2, 0, r * 0.91, h, 10);
  for (let i = 0; i < 10; i++) {
    const face = group(root);
    face.rotation.y = (tau * i) / 10;
    box(face, i % 2 ? stone : basalt, 0, h * 0.5, r * 0.86, r * 0.5, h - 0.65, 0.18);
    for (const y of high ? [2.15, 8.5, 12] : [2.15]) {
      box(face, iron, 0, y, r * 0.94, 0.31, 1.8, 0.12);
      box(face, i % 2 ? bronze : flame, 0, y, r * 0.995, 0.092, 1.38, 0.05, true);
    }
  }
  const rings = high ? [0.22, 0.65, 3.8, 5.4, 6.1, 9.85, 13.4, 13.9] : [0.22, 0.65, h - 0.63, h - 0.19];
  for (let i = 0; i < rings.length; i++) {
    const y = rings[i];
    tube(root, i % 2 ? basalt : iron, 0, y, 0, r * (i % 2 ? 1.06 : 1.13), 0.41, 10);
    tube(root, i % 2 ? bronze : gold, 0, y + 0.14, 0, r * (i % 2 ? 1.09 : 1.15), 0.065, 10);
  }
  if (high) {
    tube(root, iron, 0, h + 1.52, 0, 0.01, 2.9, 8, r);
    tube(root, gold, 0, h + 2.95, 0, 0.04, 0.45, 8, 0.16, true);
  } else {
    tube(root, iron, 0, h, 0, 1.06, 0.08, 16);
    halo(root, flame, 0, h + 0.05, 0, 0.71, 0.83);
    glow(root, flame, 0, h + 0.12, 0, 2.2, 0.7, 0.5);
  }
}

// Stone voussoirs and an inner bronze rim above the upper gallery.
function arch(root, x, y, z, width, rise, depth) {
  const n = 20;
  const point = (i) => {
    const a = (Math.PI * i) / n;
    return [width * 0.5 * Math.cos(a), rise * Math.sin(a)];
  };
  for (let i = 0; i < n; i++) {
    const [xa, ya] = point(i),
      [xb, yb] = point(i + 1);
    const section = group(root, x + (xa + xb) / 2, y + (ya + yb) / 2, z);
    section.rotation.z = Math.atan2(yb - ya, xb - xa);
    const w = Math.hypot(xb - xa, yb - ya);
    box(section, i % 2 ? basalt : stone, 0, 0, 0, w * 1.07, 0.83, depth);
    box(section, iron, 0, 0.42, 0, w * 1.05, 0.21, depth + 0.12);
    box(section, bronze, 0, 0.52, 0, w, 0.075, depth + 0.18);
    if (i === 9 || i === 10) box(section, gold, 0, 0, 0, w * 0.95, 1.22, depth + 0.28);
  }
}

function banner(root, x, y, z, length) {
  const pole = group(root, x, y, z);
  box(pole, bronze, 0, 0, 0, 3.45, 0.12, 0.17);
  box(pole, blood, 0, -length * 0.5, 0, 2.77, length, 0.09);
  for (const s of [-1, 1]) {
    box(pole, gold, 1.22 * s, -length * 0.5, 0.056, 0.046, length, 0.035);
    box(pole, 0xe14427, 0.64 * s, -length * 0.5, 0.054, 0.12, length, 0.032);
    box(pole, gold, 0.42 * s, -length * 0.42, 0.105, 0.23, 1.95, 0.095, true).rotation.z = -s * 0.44;
    box(pole, blood, 0.68 * s, -length, 0.02, 1.03, 1.03, 0.04).rotation.z = Math.PI / 4;
  }
  box(pole, 0xffd485, 0, -length * 0.36, 0.124, 0.43, 0.43, 0.06, true).rotation.z = Math.PI / 4;
}

function windowGrille(root, x, y, z, w, h) {
  box(root, iron, x, y, z, w + 0.6, h + 0.5, 0.25);
  box(root, 0xff4616, x, y, z + 0.158, w, h, 0.14, true);
  for (let i = 0; i <= 6; i++) {
    const xx = x + w * (i / 6 - 0.5);
    box(root, iron, xx, y, z + 0.27, 0.14, h + 0.24, 0.19);
  }
  for (const s of [-1, 1]) box(root, bronze, x, y + s * h * 0.41, z + 0.31, w + 0.31, 0.11, 0.14);
  glow(root, flame, x, y, z + 0.45, w * 1.36, h * 1.1, 0.36);
}

function watchtower(level, { center, size }) {
  const tower = group(level, center.x, 0, center.z);
  const color = center.z < 0 ? flame : 0x42dcff;
  for (const y of [0.5, 5.5, 13, 16.75]) {
    box(tower, iron, 0, y, 0, size.x + 0.56, 0.61, size.z + 0.56);
    box(tower, bronze, 0, y + 0.34, 0, size.x + 0.68, 0.14, size.z + 0.68);
  }
  for (let i = 0; i < 4; i++) {
    const side = group(tower);
    side.rotation.y = (i * Math.PI) / 2;
    const z = (i % 2 ? size.x : size.z) / 2;
    for (const x of [-1, 0, 1]) {
      box(side, iron, x, 9.3, z, 0.72, 5.65, 0.3);
      box(side, color, x, 9.3, z + 0.18, 0.23, 4.87, 0.14, true);
      box(side, iron, x, 2.95, z, 0.66, 3.54, 0.26);
      box(side, flame, x, 2.95, z + 0.14, 0.21, 2.98, 0.14, true);
    }
    box(side, basalt, 0, 14.95, z, 1.53, 1.53, 0.39).rotation.z = Math.PI / 4;
    box(side, color, 0, 14.95, z + 0.22, 0.78, 0.78, 0.12, true).rotation.z = Math.PI / 4;
  }
  tube(tower, iron, 0, 21, 0, 0.1, 8, 4, 4.4).rotation.y = Math.PI / 4;
  tube(tower, bronze, 0, 24.5, 0, 0.19, 2, 4, 0.72).rotation.y = Math.PI / 4;
  tube(tower, color, 0, 25.9, 0, 0.036, 0.98, 4, 0.34, true);
  glow(tower, color, 0, 25.9, 0, 3.6, 3.6, 0.72);
}

function battlements(level, map) {
  for (const b of map.blocks) if (b.kind === 'tower') watchtower(level, b);
  for (let k = 0; k < 4; k++) {
    const side = group(level);
    side.rotation.y = k * Math.PI * 0.5;
    const w = k % 2 ? map.depth : map.width,
      z = -(k % 2 ? map.width : map.depth) / 2;
    for (const y of [0.26, 4.35, 5.62, 13.25, 15.92]) {
      box(side, iron, 0, y, z, w, 0.53, 0.55);
      box(side, bronze, 0, y + 0.18, z, w, 0.09, 0.63);
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * (w / 13);
      if (i !== 0 || k % 2) {
        windowGrille(side, x, 9.75, z, 2.18, 5.13);
        arch(side, x, 12.35, z, 2.9, 1.45, 0.63);
      }
      windowGrille(side, x, 2.05, z, 2.56, 2.41);
      for (const s of [-1, 1]) {
        const xx = x + s * 2.85;
        box(side, basalt, xx, 8, z, 0.8, 16, 0.65);
        for (const y of [1, 5.55, 13.8, 16]) box(side, bronze, xx, y, z, 1.1, 0.32, 0.88);
        tube(side, iron, xx, 17.42, z, 0.02, 2.7, 4, 0.78);
      }
      if (i % 2 !== 0) banner(side, x + 1.95, 13, z + 0.58, 5.7);
    }
    for (let i = 0; i < 52; i++) box(side, basalt, ((i - 25.5) * w) / 52, 16.56, z - 0.8, 1.5, 1.4, 2.2);
  }
  for (const s of [-1, 1]) {
    for (const [x, columns] of map.arcades) {
      const flank = group(level, s * x, 0, 0);
      flank.rotation.y = (-s * Math.PI) / 2;
      for (let i = 1; i < columns.length; i++) {
        const left = columns[i - 1],
          right = columns[i];
        arch(flank, (right + left) / 2, 10.05, 0, right - left, 4.35, 1.32);
      }
      for (const z of columns) if (Math.abs(z) > 15) banner(flank, z, 13.35, 1.62, 6.2);
    }
    const gate = group(level, 0, 0, s * 27);
    gate.rotation.y = s > 0 ? Math.PI : 0;
    arch(gate, 0, 10.2, 0, 17, 4.85, 1.5);
    for (const x of [-8.5, 8.5]) banner(gate, x, 13.25, 1.54, 6.1);
  }
}

function furnaceSky(scene) {
  scene.background = new T.Color(0x7d3443);
  scene.fog = new T.FogExp2(0x8e4751, 0.0048);
  const sky = mesh(
    scene,
    new T.SphereGeometry(290, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
    float hash(vec2 p){return fract(sin(dot(mod(p,177.),vec2(12.718,87.139)))*4537.1);}
    float noise(vec2 p){
      vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),a.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),a.x),a.y);
    }
    void main(){
      vec3 d=normalize(v);
      vec2 uv=2.6*d.xz/max(.06,d.y+.13);
      float n=0.,scale=.54;
      for(int i=0;i<5;i++){n+=noise(uv)*scale;uv=mat2(1.7,-1.2,1.2,1.7)*uv;scale*=.52;}
      vec3 dusk=mix(vec3(1.,.165,.038),vec3(.08,.013,.072),smoothstep(.0,.85,d.y));
      vec3 col=mix(dusk,vec3(.025,.008,.038),smoothstep(.27,.79,n));
      col+=vec3(.78,.21,.035)*smoothstep(.57,.85,1.-n);
      vec3 haze=mix(vec3(.048,.014,.032),vec3(.62,.094,.02),smoothstep(-.43,.04,d.y));
      col=mix(haze,col,smoothstep(-.105,.075,d.y));
      float r=distance(d,normalize(vec3(.29,.50,-1.)));
      col+=vec3(1.,.33,.06)*.037/max(.015,abs(r-.098));
      col=mix(vec3(.015,.006,.02),col,smoothstep(.092,.099,r));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    })
  );
  sky.renderOrder = -10;
  const skyline = group(scene);
  for (let i = 0; i < 65; i++) {
    const a = (tau * i) / 65,
      r = 98 + ((i * 19) % 36);
    const tower = group(skyline, r * Math.cos(a), 0, r * Math.sin(a));
    const h = 24 + Math.sin(i * 17) * 7 + ((i * 37) % 22);
    box(tower, 0x231727, 0, h / 2, 0, 6, h, 6);
    box(tower, iron, 0, h, 0, 7, 1, 7);
    tube(tower, 0x221829, 0, h + 4, 0, 0.06, 8, 4, 4.7);
    for (let j = 0; j < 4; j++) {
      const wall = group(tower);
      wall.rotation.y = (j * Math.PI) / 2;
      for (const x of [-1, 1]) box(wall, flame, x, h - 3, 3.04, 0.43, 2.1, 0.14, true);
    }
  }
  bake(skyline);
  return sky;
}

function lava(scene, level, { width, depth, pits }) {
  const mat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time;
    varying vec3 v;
    void main(){
      vec2 p=v.xy;
      float t=time*.52;
      float a=sin(p.x*3.+t+sin(2.2*p.y))+sin(p.y*2.+t+sin(p.x*3.1))+.4*sin(7.*p.x+sin(5.*p.y+t));
      float crust=smoothstep(.35,1.55,abs(a));
      vec3 col=mix(vec3(1.,.29,.006),vec3(.43,.007,.002),crust);
      col+=vec3(.5,.53,.075)*(1.-smoothstep(.03,.16,abs(a)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  });
  mesh(scene, new T.PlaneGeometry(width, depth), mat, 0, -1.53, 0).rotation.x = -Math.PI / 2;
  const geo = new T.BufferGeometry();
  const points = [];
  for (const { x, z, w, d } of pits) {
    for (const sign of [-1, 1]) {
      const edge = x + (sign * w) / 2;
      box(level, iron, edge, -0.23, z, 0.34, 0.5, d);
      box(level, flame, edge, 0.016, z, 0.092, 0.03, d, true);
      box(level, bronze, edge, -0.35, z, 0.38, 0.16, d);
      box(level, iron, x, -0.18, z + (sign * d) / 2, w, 0.4, 0.32);
      box(level, flame, x, 0.028, z + (sign * d) / 2, w, 0.026, 0.097, true);
    }
    for (let j = -1; j <= 1; j++) glow(level, 0xff4814, x, -0.93, z + (j * d) / 3, w * 1.5, 4, 0.75);
    for (let i = 0; i < 42; i++) {
      points.push(
        x + (Math.random() - 0.5) * (w - 0.6),
        Math.random() * 4 - 1.3,
        z + (Math.random() - 0.5) * (d - 0.7)
      );
    }
  }
  const pos = new T.Float32BufferAttribute(points, 3);
  geo.setAttribute('position', pos);
  const embers = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xffbb55,
      size: 0.065,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(embers);
  return (t) => {
    mat.uniforms.time.value = t;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, ((points[i * 3 + 1] + 1.3 + t * (0.65 + (i % 5) * 0.2)) % 4) - 1.3);
      pos.setX(i, points[i * 3] + 0.19 * Math.sin(t + i));
    }
    pos.needsUpdate = true;
  };
}

function seal(level, scene, depth) {
  // The same inlaid sun motif appears on the floor and the northern gate.
  for (const [r, w, col] of [
    [5.28, 0.43, iron],
    [5.16, 0.06, gold],
    [4.72, 0.1, bronze],
    [3.58, 0.24, iron],
    [3.45, 0.055, flame],
    [1.84, 0.12, gold],
  ]) {
    halo(level, col, 0, 0.025, 0, r, r + w, col !== iron);
  }
  for (let i = 0; i < 32; i++) {
    const ray = group(level);
    ray.rotation.y = (i * tau) / 32;
    box(ray, i % 4 ? bronze : gold, 0, 0.036, 4.2, i % 4 ? 0.065 : 0.21, 0.028, i % 4 ? 0.52 : 0.94, true);
    if (!(i % 4)) {
      const tri = mesh(
        ray,
        new T.ConeGeometry(0.54, 1.35, 4),
        new T.MeshBasicMaterial({ color: bronze }),
        0,
        0.04,
        2.61
      );
      tri.rotation.x = Math.PI / 2;
      tri.scale.z = 0.018;
    }
  }
  tube(level, iron, 0, 0.009, 0, 1.84, 0.042, 32);
  for (const s of [-1, 1]) box(level, flame, 0.42 * s, 0.053, 0, 0.36, 0.027, 2, true).rotation.y = -s * 0.48;

  const wheels = [];
  for (const s of [-1, 1]) {
    const gate = group(scene, 0, 10.1, s * (depth / 2 - 0.55));
    gate.rotation.y = s > 0 ? Math.PI : 0;
    const accent = s > 0 ? 0x4af2ff : 0xff6515;
    const crest = group(gate);
    crest.rotation.x = Math.PI / 2;
    tube(crest, iron, 0, 0, 0, 4.24, 0.32, 48);
    for (const [r, w, col] of [
      [4, 0.15, bronze],
      [3.5, 0.1, accent],
      [2.5, 0.3, bronze],
      [1.95, 0.13, accent],
    ])
      halo(crest, col, 0, 0.21, 0, r, r + w);
    const wheel = group(gate, 0, 0, 0.23);
    for (let i = 0; i < 16; i++) {
      const ray = group(wheel);
      ray.rotation.z = (i * tau) / 16;
      box(ray, gold, 0, 3.02, 0, 0.18, i % 2 ? 0.54 : 1.28, 0.18, true);
      if (!(i % 2)) box(ray, accent, 0, 1.69, 0, 0.43, 0.43, 0.14, true).rotation.z = Math.PI / 4;
    }
    bake(wheel);
    bake(crest);
    const crystal = mesh(
      gate,
      new T.OctahedronGeometry(1.25),
      new T.MeshBasicMaterial({ color: accent }),
      0,
      0,
      0.5
    );
    crystal.scale.set(0.73, 1.2, 0.73);
    wheels.push({ wheel, crystal, s });
    glow(gate, accent, 0, 0, 1.1, 8, 8, 0.53);
  }
  return (t) => {
    for (const { wheel, crystal, s } of wheels) {
      wheel.rotation.z = t * 0.1 * s;
      crystal.rotation.y = t;
      crystal.position.y = Math.sin(t * 1.9) * 0.13;
    }
  };
}

export function keep(scene, level, map) {
  const sky = furnaceSky(scene);
  const hemisphere = scene.children.find((m) => m.isHemisphereLight);
  const [sun, rim] = scene.children.filter((m) => m.isDirectionalLight);
  hemisphere.color.setHex(0xffddd8);
  hemisphere.groundColor.setHex(0xb382a1);
  hemisphere.intensity = 1.56;
  sun.color.setHex(0xffbd82);
  sun.position.set(-19, 46, -12);
  rim.color.setHex(0xbaaaff);
  rim.intensity = 0.93;
  structure(level, map);
  map.pillars.forEach((p) => column(level, p));
  battlements(level, map);
  const burn = lava(scene, level, map),
    turn = seal(level, scene, map.depth);
  return (t, camera) => {
    sky.position.copy(camera.position);
    turn(t);
    burn(t);
  };
}

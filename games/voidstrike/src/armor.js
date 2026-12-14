import * as T from 'three';
import { bake, box, glow, group, mesh, paint, tube, tau } from './mesh.js';

const rubber = 0x101523,
  carbon = 0x202838,
  metal = 0x49556b,
  trim = 0x92a6bd,
  glass = 0x050b1b;
const profiles = [
  { suit: 0xff3926, panel: 0xffede0, light: 0xff4218, hot: 0xffeb9c, style: 'blade' },
  { suit: 0xeeeef1, panel: 0xff920d, light: 0xff8e00, hot: 0xfffacb, style: 'core' },
  { suit: 0x008bea, panel: 0xbaffff, light: 0x00dfff, hot: 0xc9ffff, style: 'wing' },
  { suit: 0xb438ff, panel: 0xff58a6, light: 0xff1695, hot: 0xffd5ec, style: 'crown' },
];

// Sections are specified bottom to top as [height, half-width, half-depth, depth offset].
// Changing the profiles gives the ceramic plates a beveled edge and curved silhouette.
function loft(parent, color, x, y, z, sections, n = 12, exponent = 0.76, lit = false) {
  const vertices = [],
    indices = [];
  const shape = (v) => Math.sign(v) * Math.pow(Math.abs(v), exponent);
  for (const [h, w, d, offset = 0] of sections) {
    for (let i = 0; i < n; i++) {
      const angle = (i * tau) / n;
      vertices.push(shape(Math.sin(angle)) * w, h, offset - shape(Math.cos(angle)) * d);
    }
  }
  const last = (sections.length - 1) * n;
  for (let base = 0; base < last; base += n)
    for (let i = 0; i < n; i++) {
      const a = base + i,
        b = base + ((i + 1) % n);
      indices.push(a, a + n, b, b, a + n, b + n);
    }
  for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, last, last + i + 1, last + i);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return mesh(parent, flat, paint(color, lit), x, y, z);
}

const sphere = new T.SphereGeometry(1, 12, 8);
function joint(parent, color, x, y, z, w, h = w, d = w, lit = false) {
  const piece = mesh(parent, sphere, paint(color, lit), x, y, z);
  piece.scale.set(w, h, d);
  return piece;
}
function axle(parent, side, x, y, z, r, color = metal) {
  tube(parent, carbon, side * x, y, z, r, 0.034, 12).rotation.z = Math.PI / 2;
  tube(parent, color, side * (x + 0.019), y, z, r * 0.73, 0.016, 12).rotation.z = Math.PI / 2;
  tube(parent, rubber, side * (x + 0.03), y, z, r * 0.37, 0.01, 6).rotation.z = Math.PI / 2;
}

// The luminous strips actually wrap around the face. The center dip and arc
// distinguish the four masks even when their armor is in shadow.
function strip(head, color, h, width, rise, extent, depth, lit = true) {
  const vertices = [],
    indices = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 8 - 1,
      a = u * extent,
      mid = h + rise * Math.abs(u);
    for (const dy of [-width, width])
      vertices.push(0.17 * Math.sin(a), mid + dy, -0.054 - depth * Math.cos(a));
    const j = i * 2;
    if (i) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(head, geo, paint(color, lit));
}
function helmet(torso, p) {
  const { suit, panel, light, hot, style } = p;
  const head = group(torso, 0, 0.634, -0.026);
  loft(
    head,
    carbon,
    0,
    0,
    0,
    [
      [-0.015, 0.08, 0.105, -0.022],
      [0.036, 0.136, 0.152, -0.024],
      [0.16, 0.172, 0.181],
      [0.264, 0.156, 0.168],
      [0.333, 0.096, 0.117],
    ],
    16,
    0.94
  );
  loft(
    head,
    suit,
    0,
    0,
    0,
    [
      [0.136, 0.164, 0.183],
      [0.221, 0.183, 0.207],
      [0.272, 0.163, 0.191],
      [0.328, 0.12, 0.143, 0.018],
      [0.351, 0.063, 0.078, 0.018],
    ],
    16,
    0.86
  );
  // Jaw and recessed glass shield
  loft(
    head,
    glass,
    0,
    0,
    -0.055,
    [
      [0.007, 0.053, 0.104, -0.041],
      [0.074, 0.133, 0.161, -0.012],
      [0.165, 0.17, 0.184],
      [0.237, 0.159, 0.165],
    ],
    16,
    0.93
  );
  loft(
    head,
    metal,
    0,
    0,
    -0.182,
    [
      [0.008, 0.042, 0.024],
      [0.043, 0.071, 0.036],
      [0.09, 0.055, 0.048],
    ],
    8
  );
  for (let i = 0; i < 3; i++)
    box(head, rubber, 0, 0.04 + i * 0.016, -0.218 - i * 0.003, 0.081 - i * 0.009, 0.008, 0.01);
  const rise = style === 'blade' ? 0.075 : style === 'wing' ? -0.011 : 0.029;
  strip(head, glass, 0.149, 0.046, rise, 1.32, 0.196, false);
  strip(head, light, 0.147, 0.025, rise, 1.26, 0.2);
  strip(head, hot, 0.147, 0.008, rise, 1.18, 0.203);
  for (const s of [-1, 1]) {
    const cheek = loft(
      head,
      suit,
      s * 0.124,
      0.072,
      -0.118,
      [
        [-0.049, 0.022, 0.054],
        [-0.008, 0.044, 0.077],
        [0.04, 0.04, 0.063, 0.025],
        [0.102, 0.021, 0.051, 0.056],
      ],
      8
    );
    cheek.rotation.z = -s * 0.39;
    axle(head, s, 0.169, 0.154, 0.02, 0.081, panel);
    box(head, panel, s * 0.085, 0.269, -0.152, 0.036, 0.101, 0.022).rotation.set(-0.84, 0, s * 0.23);
    if (style === 'blade' || style === 'wing') {
      const vane = loft(
        head,
        style === 'wing' ? panel : suit,
        s * 0.153,
        0.232,
        0.053,
        [
          [-0.053, 0.042, 0.081],
          [0.047, 0.031, 0.071, 0.04],
          [style === 'wing' ? 0.119 : 0.076, 0.012, 0.02, 0.125],
        ],
        8
      );
      vane.rotation.z = -s * 0.18;
    }
    if (style === 'crown') {
      const prong = loft(
        head,
        panel,
        s * 0.131,
        0.263,
        0,
        [
          [-0.066, 0.042, 0.094],
          [0.06, 0.029, 0.052, 0.044],
          [0.133, 0.008, 0.012, 0.091],
        ],
        8
      );
      prong.rotation.z = -s * 0.32;
    }
  }
  if (style === 'core') {
    for (const [r, z, c] of [
      [0.084, -0.242, carbon],
      [0.067, -0.253, trim],
      [0.058, -0.26, light],
      [0.038, -0.271, hot],
    ]) {
      tube(head, c, 0, 0.155, z, r, 0.02, 16, r, c === light || c === hot).rotation.x = Math.PI / 2;
    }
  } else if (style === 'wing') {
    strip(head, light, 0.2, 0.009, -0.017, 1.09, 0.194);
    box(head, hot, 0, 0.107, -0.254, 0.021, 0.091, 0.012, true);
  } else if (style === 'crown') {
    for (const s of [-1, 0, 1])
      joint(head, hot, s * 0.068, 0.209, -0.243 + 0.019 * Math.abs(s), 0.017, 0.02, 0.012, true);
  }
  box(head, light, 0, 0.189, 0.196, 0.14, 0.016, 0.012, true);
  bake(head);
  const visor = glow(head, light, 0, 0.153, -0.288, 0.65, 0.25, 0.76);
  return { head, visor };
}

function cuirass(torso, p) {
  const { suit, panel, light, hot, style } = p;
  const chest = group(torso);
  loft(chest, rubber, 0, 0, 0, [
    [-0.085, 0.14, 0.104],
    [0.023, 0.203, 0.151],
    [0.15, 0.167, 0.125],
    [0.414, 0.27, 0.174],
    [0.542, 0.21, 0.122],
  ]);
  for (let i = 0; i < 3; i++) {
    loft(chest, carbon, 0, 0.097 + 0.059 * i, 0, [
      [0, 0.165, 0.141],
      [0.05, 0.184, 0.15],
      [0.06, 0.178, 0.14],
    ]);
    box(chest, metal, 0, 0.125 + i * 0.059, -0.15, 0.108, 0.015, 0.013);
  }
  loft(chest, metal, 0, 0, 0, [
    [-0.013, 0.216, 0.159],
    [0.057, 0.211, 0.157],
  ]);
  box(chest, rubber, 0, 0.023, -0.163, 0.169, 0.092, 0.03);
  box(chest, light, 0, 0.024, -0.181, 0.082, 0.021, 0.012, true);
  loft(chest, suit, 0, 0, 0, [
    [0.213, 0.154, 0.145],
    [0.284, 0.214, 0.18],
    [0.412, 0.285, 0.202],
    [0.492, 0.264, 0.17],
    [0.546, 0.184, 0.126],
  ]);
  for (const s of [-1, 1]) {
    const plate = loft(
      chest,
      panel,
      s * 0.138,
      0.407,
      -0.118,
      [
        [-0.07, 0.062, 0.047, -0.036],
        [0.017, 0.116, 0.066, -0.029],
        [0.082, 0.102, 0.049, 0.004],
        [0.1, 0.063, 0.041, 0.016],
      ],
      8
    );
    plate.rotation.z = s * 0.31;
    box(chest, carbon, s * 0.12, 0.301, -0.164, 0.136, 0.023, 0.042).rotation.z = s * 0.38;
    box(chest, metal, s * 0.195, 0.049, -0.068, 0.068, 0.107, 0.116).rotation.z = s * 0.22;
    const vent = group(chest, s * 0.163, 0.345, 0.158);
    vent.rotation.x = 0.07;
    loft(
      vent,
      carbon,
      0,
      0,
      0,
      [
        [-0.202, 0.048, 0.051],
        [-0.141, 0.088, 0.087],
        [0.149, 0.092, 0.096],
        [0.209, 0.067, 0.067],
      ],
      8
    );
    tube(vent, metal, 0, -0.159, 0, 0.101, 0.072, 10, 0.074);
    tube(vent, light, 0, -0.198, 0, 0.068, 0.022, 10, 0.061, true);
    for (let i = 0; i < 3; i++) box(vent, light, 0, 0.003 + i * 0.041, 0.1, 0.1, 0.017, 0.014, true);
    box(vent, suit, s * 0.068, 0.046, 0.048, 0.072, 0.237, 0.094);
    if (style === 'wing' || style === 'crown') {
      const fin = loft(
        vent,
        style === 'wing' ? suit : carbon,
        0,
        0.192,
        0.042,
        [
          [-0.087, 0.053, 0.071],
          [0.041, 0.051, 0.075],
          [style === 'wing' ? 0.206 : 0.134, 0.018, 0.036, 0.076],
        ],
        8
      );
      fin.rotation.z = -s * 0.45;
    }
    // Raised shoulder caps with a contrasting band.
    const cap = group(chest, s * 0.332, 0.448, 0.005);
    cap.rotation.z = -s * 0.24;
    if (style === 'core') cap.scale.setScalar(1.13);
    if (style === 'wing') cap.scale.setScalar(0.91);
    joint(cap, rubber, 0, -0.05, 0, 0.121, 0.137, 0.134);
    loft(
      cap,
      suit,
      0,
      0,
      0,
      [
        [-0.097, 0.143, 0.162],
        [0.026, 0.156, 0.182],
        [0.115, 0.11, 0.128],
        [0.138, 0.061, 0.084],
      ],
      10
    );
    loft(
      cap,
      panel,
      0,
      0,
      0,
      [
        [-0.067, 0.151, 0.172],
        [-0.025, 0.156, 0.18],
      ],
      10
    );
    axle(cap, s, 0.143, -0.016, 0, 0.059);
    box(cap, light, 0, 0.033, -0.18, 0.098, 0.016, 0.016, true);
  }
  tube(chest, carbon, 0, 0.557, 0, 0.189, 0.069, 12, 0.166);
  tube(chest, metal, 0, 0.593, 0, 0.188, 0.014, 12);
  tube(chest, rubber, 0, 0.621, 0, 0.11, 0.084, 12);
  for (const [r, z, c] of [
    [0.085, -0.2, carbon],
    [0.058, -0.22, metal],
    [0.042, -0.233, light],
    [0.024, -0.243, hot],
  ]) {
    tube(chest, c, 0, 0.394, z, r, 0.022, 6, r, c === light || c === hot).rotation.x = Math.PI / 2;
  }
  loft(
    chest,
    suit,
    0,
    0.331,
    0.197,
    [
      [-0.163, 0.049, 0.074],
      [-0.046, 0.078, 0.084],
      [0.168, 0.079, 0.077],
    ],
    8
  );
  box(chest, light, 0, 0.39, 0.277, 0.034, 0.187, 0.016, true);
  bake(chest);
}

// Orient a tapered sleeve along a joint-to-joint segment, in torso coordinates.
function sleeve(parent, from, to, color, r1, r2) {
  const start = new T.Vector3(...from),
    delta = new T.Vector3(...to).sub(start);
  const length = delta.length();
  const part = group(parent, ...from);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  loft(
    part,
    color,
    0,
    0,
    0,
    [
      [0, r1, r1],
      [0.14 * length, r1 * 1.1, r1 * 1.1],
      [0.77 * length, r2 * 1.13, r2 * 1.13],
      [length, r2, r2],
    ],
    10
  );
  return part;
}
function arms(torso, p) {
  const rig = group(torso, 0, 0.406, 0);
  const hands = group(rig, 0, -0.406, 0);
  for (const s of [-1, 1]) {
    const elbow = s === 1 ? [0.395, 0.102, 0.016] : [-0.365, 0.116, -0.25];
    const wrist = s === 1 ? [0.174, 0.256, -0.285] : [-0.009, 0.276, -0.589];
    sleeve(hands, [s * 0.325, 0.412, 0], elbow, rubber, 0.087, 0.079);
    joint(hands, metal, ...elbow, 0.089);
    const guard = sleeve(hands, elbow, wrist, carbon, 0.083, 0.061);
    loft(
      guard,
      p.suit,
      0,
      0,
      0,
      [
        [0.048, 0.079, 0.084],
        [0.087, 0.105, 0.112],
        [0.221, 0.084, 0.093],
        [0.253, 0.062, 0.073],
      ],
      10
    );
    tube(guard, p.panel, 0, 0.194, 0, 0.092, 0.032, 10);
    tube(guard, metal, 0, 0.279, 0, 0.074, 0.032, 10);
    joint(hands, rubber, ...wrist, 0.081, 0.099, 0.098);
    for (let i = 0; i < 4; i++) {
      const finger = box(
        hands,
        metal,
        wrist[0] + s * 0.054,
        wrist[1] - 0.057 + i * 0.033,
        wrist[2] - 0.034,
        0.05,
        0.024,
        0.094
      );
      finger.rotation.y = s * 0.39;
    }
  }
  // Slim, side-lit energy projector to keep the silhouette clear from the front.
  const emitter = group(hands, 0.154, 0.374, -0.318);
  emitter.rotation.y = 0.172;
  function barrel(c, z, r, length, emissive = false) {
    tube(emitter, c, 0, 0, z, r, length, 8, r, emissive).rotation.x = Math.PI / 2;
  }
  barrel(carbon, -0.077, 0.106, 0.5);
  barrel(p.light, -0.295, 0.08, 0.23, true);
  for (const z of [-0.247, -0.373, -0.432]) barrel(rubber, z, 0.105, 0.036);
  barrel(p.suit, -0.515, 0.116, 0.15);
  barrel(metal, -0.592, 0.106, 0.025);
  barrel(rubber, -0.623, 0.087, 0.06);
  barrel(p.light, -0.658, 0.056, 0.013, true);
  barrel(p.hot, -0.668, 0.031, 0.011, true);
  box(emitter, metal, 0, 0.092, -0.286, 0.062, 0.034, 0.502);
  box(emitter, carbon, 0, 0.128, -0.068, 0.071, 0.061, 0.14);
  box(emitter, p.light, 0, 0.119, -0.436, 0.032, 0.018, 0.15, true);
  for (const s of [-1, 1]) {
    box(emitter, p.panel, s * 0.097, 0, -0.058, 0.033, 0.125, 0.297);
    for (let i = 0; i < 4; i++)
      box(emitter, carbon, s * 0.116, 0.008, -0.15 + i * 0.045, 0.015, 0.07, 0.018).rotation.x = 0.32;
  }
  const muzzle = glow(emitter, p.light, 0, 0, -0.695, 0.86, 0.86, 0);
  bake(hands);
  return { arms: rig, muzzle };
}

function leg(root, s, p) {
  const hip = group(root, s * 0.137, 0.9, 0);
  joint(hip, rubber, 0, -0.031, 0, 0.115, 0.127, 0.123);
  loft(hip, carbon, 0, 0, 0, [
    [-0.446, 0.073, 0.086],
    [-0.309, 0.094, 0.116],
    [-0.132, 0.119, 0.133],
    [-0.04, 0.102, 0.11],
  ]);
  loft(
    hip,
    p.suit,
    s * 0.014,
    0,
    0,
    [
      [-0.36, 0.083, 0.094, -0.01],
      [-0.27, 0.108, 0.124],
      [-0.133, 0.118, 0.145],
      [-0.087, 0.093, 0.132],
    ],
    10
  );
  loft(
    hip,
    p.panel,
    s * 0.014,
    0,
    0,
    [
      [-0.306, 0.111, 0.128],
      [-0.261, 0.115, 0.14],
    ],
    10
  );
  box(hip, carbon, s * 0.123, -0.164, 0, 0.037, 0.179, 0.104).rotation.z = s * 0.085;
  box(hip, p.light, s * 0.145, -0.143, 0, 0.012, 0.077, 0.034, true);
  bake(hip);

  const knee = group(hip, 0, -0.445, 0);
  joint(knee, rubber, 0, 0, 0, 0.096, 0.105, 0.107);
  axle(knee, s, 0.093, 0, 0, 0.071);
  loft(
    knee,
    metal,
    0,
    0,
    -0.086,
    [
      [-0.112, 0.067, 0.039],
      [-0.021, 0.096, 0.072],
      [0.07, 0.086, 0.057],
      [0.104, 0.061, 0.017],
    ],
    8
  );
  box(knee, p.light, 0, 0.01, -0.156, 0.084, 0.018, 0.011, true);
  loft(knee, carbon, 0, 0, 0, [
    [-0.434, 0.058, 0.068],
    [-0.258, 0.076, 0.084],
    [-0.147, 0.087, 0.102, 0.008],
    [-0.046, 0.072, 0.077],
  ]);
  loft(
    knee,
    p.suit,
    0,
    0,
    0,
    [
      [-0.353, 0.076, 0.085],
      [-0.204, 0.108, 0.119],
      [-0.096, 0.11, 0.138, 0.011],
      [-0.061, 0.086, 0.112],
    ],
    10
  );
  loft(
    knee,
    p.panel,
    0,
    -0.21,
    -0.087,
    [
      [-0.104, 0.028, 0.028],
      [0.072, 0.053, 0.045],
      [0.1, 0.04, 0.031],
    ],
    8
  );
  tube(knee, rubber, 0, -0.373, 0, 0.088, 0.071, 10);
  bake(knee);

  const ankle = group(knee, 0, -0.425, 0);
  loft(
    ankle,
    rubber,
    0,
    0,
    -0.051,
    [
      [-0.099, 0.098, 0.189],
      [-0.059, 0.11, 0.201],
      [0.02, 0.101, 0.186],
      [0.096, 0.074, 0.092, 0.052],
    ],
    10,
    0.57
  );
  loft(
    ankle,
    metal,
    0,
    0,
    -0.116,
    [
      [-0.048, 0.113, 0.151],
      [-0.009, 0.11, 0.15],
      [0.043, 0.087, 0.084, 0.03],
    ],
    10,
    0.56
  );
  box(ankle, p.panel, 0, -0.006, 0.141, 0.129, 0.052, 0.033);
  bake(ankle);
  return { hip, knee, ankle, side: s };
}

const ceramic = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x535363, shininess: 27 });
export function buildArmor(scene, index) {
  const p = profiles[index];
  const root = group(scene),
    torso = group(root, 0, 0.901, 0);
  cuirass(torso, p);
  const { head, visor } = helmet(torso, p);
  const { arms: armRig, muzzle } = arms(torso, p);
  const legs = [leg(root, -1, p), leg(root, 1, p)];
  root.traverse((m) => {
    if (m.isMesh && m.material.isMeshLambertMaterial) m.material = ceramic;
  });
  const jets = [-1, 1].map((s) => glow(torso, p.light, s * 0.163, 0.035, 0.2, 0.28, 0.84, 0));
  return { root, torso, head, visor, armRig, muzzle, legs, jets };
}

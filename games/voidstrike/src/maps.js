import { Vector3 as V, Box3 } from 'three';
export const GRAVITY = 24,
  STEP = 1 / 120;

function launch(nodes, from, to, pos, time, inset = 0) {
  const end = nodes[to].pos;
  const dir = end.clone().sub(pos).setY(0).normalize();
  const vel = end.clone().addScaledVector(dir, -inset).sub(pos).divideScalar(time);
  vel.y += (GRAVITY * (time + STEP)) / 2;
  return { pos, vel, dir, from, to, time };
}

function solid(kind, x, top, z, w, h, d) {
  const center = new V(x, top - h / 2, z),
    size = new V(w, h, d);
  return { kind, center, size, bounds: new Box3().setFromCenterAndSize(center, size) };
}

function finish(map) {
  const { nodes, decks, pillars, pads, edges, blocks } = map;
  const routes = nodes.map(() => []);
  for (const [from, to, drop] of edges) {
    routes[from].push({ pos: nodes[to].pos, to, drop });
    if (!drop) routes[to].push({ pos: nodes[from].pos, to: from });
  }
  for (const p of pads) routes[p.from].push(p);
  const cylinders = [
    ...pillars.map(({ pos: p, r, height }) => ({ p, r, low: p.y, high: p.y + height })),
    ...decks.map(({ pos: p, r }) => ({ p, r, low: p.y - 2.5, high: p.y })),
  ];
  return { ...map, routes, cylinders, obstacles: blocks.map((b) => b.bounds) };
}

// Expand horizontal spaces without scaling the players, cover, or vertical jump heights.
export const MAP_SCALE = 1.375;
const point = (r, a, y = 0) => new V(r * Math.sin(a), y, r * Math.cos(a));

// One source for rendering, collision, launch vectors and bot routes.
function makeSky() {
  const decks = [{ pos: new V(), r: 10.4 }],
    bridges = [],
    pads = [],
    pillars = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    decks.push({ pos: point(21, a), r: 6.25 });
    bridges.push({ pos: point(12.5, a), angle: a, w: i % 2 ? 4.7 : 5.7, length: 7 });
  }
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2;
    decks.push({ pos: point(i % 2 ? 24 : 22, a, i % 2 ? 6.6 : 4.2), r: 5.25 });
    pillars.push({ pos: point(7.7, a), r: 1.04, height: i % 2 ? 2.45 : 3.25, angle: a });
    for (let side of [-1, 1]) {
      const angle = (i * Math.PI) / 2;
      pillars.push({
        pos: point(24.2, angle).add(point(side * 3.35, angle + Math.PI / 2)),
        r: 0.83,
        height: 3.9,
        angle,
      });
    }
    pillars.push({
      pos: decks.at(-1).pos.clone().add(point(3.85, a)),
      r: 1.04,
      height: i % 2 ? 6.4 : 5,
      angle: a,
    });
  }
  for (const { pos } of [...decks, ...bridges, ...pillars]) {
    pos.x *= MAP_SCALE;
    pos.z *= MAP_SCALE;
  }
  for (const d of decks) d.r *= MAP_SCALE;
  for (const b of bridges) {
    b.w *= MAP_SCALE;
    b.length *= MAP_SCALE;
  }

  function pad(from, to, offset, time) {
    const start = decks[from].pos;
    const dir = decks[to].pos.clone().sub(start).setY(0).normalize();
    const pos = start.clone().addScaledVector(dir, offset * MAP_SCALE);
    pads.push(launch(decks, from, to, pos, time, to === 0 ? 3.2 * MAP_SCALE : 0));
  }
  for (let i = 0; i < 4; i++) {
    pad(i + 1, i + 5, 4.35, 1.35);
    pad(i + 1, ((i + 3) % 4) + 5, 4.35, 1.35);
    pad(i + 5, 0, 3.15, 1.48);
  }
  const blocks = bridges.map((b) => {
    const vertical = Math.abs(b.pos.z) > 1;
    return solid('bridge', b.pos.x, 0, b.pos.z, vertical ? b.w : b.length, 1, vertical ? b.length : b.w);
  });
  return finish({
    id: 'sky',
    name: 'Sky Circuit',
    nodes: decks,
    decks,
    bridges,
    pads,
    pillars,
    blocks,
    edges: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
    starts: [1, 0, 6, 3, 4],
    fall: -13,
    hazard: 'space',
    intro: new V(-15, 17, 14).multiplyScalar(MAP_SCALE),
  });
}

// An open lower court surrounded by two-storey arcades. The two gaps in
// the floor on either side of the nave expose the furnace under the keep.
function makeKeep() {
  const upper = 5.5;
  const blocks = [],
    pillars = [],
    pads = [];
  const slab = (x, z, w, d) => blocks.push(solid('floor', x, 0, z, w, 3, d));
  const balcony = (x, z, w, d) => blocks.push(solid('gallery', x, upper, z, w, 1.1, d));
  slab(0, 0, 18, 60);
  for (const s of [-1, 1]) {
    slab(19.5 * s, 0, 13, 60);
    slab(11 * s, 0, 4, 7);
    for (const z of [-22, 22]) slab(11 * s, z, 4, 16);
    balcony(21 * s, 0, 10, 60);
    balcony(0, 25 * s, 32, 10);
    blocks.push(solid('wall', 27 * s, 16, 0, 2, 19, 64), solid('wall', 0, 16, 31 * s, 52, 19, 2));
    for (const z of [-19, -6, 6, 19]) {
      pillars.push({ pos: new V(17 * s, 0, z), r: 1.28, height: 14, angle: 0 });
    }
    for (const x of [-6.4, 6.4]) {
      pillars.push({ pos: new V(x, 0, 21 * s), r: 1.15, height: 14, angle: 0 });
      pillars.push({ pos: new V(x, 0, 6.5 * s), r: 1.28, height: 3.85, angle: 0 });
    }
  }
  balcony(0, -10, 32, 5);
  const nodes = [];
  const node = (x, z, y = 0) => nodes.push({ pos: new V(x, y, z) }) - 1;
  const edges = [];
  const path = (...points) => {
    for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i]]);
  };
  const court = node(0, 0),
    south = node(0, 11),
    north = node(0, -11);
  const front = node(0, 25, upper),
    back = node(0, -25, upper),
    span = node(0, -10, upper);
  path(south, court, north);
  edges.push([span, court, true]);
  const starts = [south, court, back, north];
  const ends = [];
  for (const s of [-1, 1]) {
    const aisle = node(21 * s, 0),
      a = node(21 * s, 25),
      b = node(21 * s, -25);
    ends.push({ a, b });
    path(a, aisle, b);
    path(court, aisle);
    const mid = node(21 * s, 0, upper),
      cross = node(21 * s, -10, upper);
    const highSouth = node(21 * s, 15, upper),
      highNorth = node(21 * s, -15, upper);
    path(front, node(21 * s, 25, upper), highSouth, mid, cross, highNorth, node(21 * s, -25, upper), back);
    path(cross, span);
    edges.push([mid, court, true]);
    pads.push(launch(nodes, south, highSouth, new V(6 * s, 0, 15), 1.25));
    pads.push(launch(nodes, north, highNorth, new V(6 * s, 0, -15), 1.25));
    if (s === -1) starts.push(mid);
  }
  const southGate = node(0, 25),
    northGate = node(0, -25);
  path(ends[0].a, southGate, ends[1].a);
  path(ends[0].b, northGate, ends[1].b);
  pads.push(launch(nodes, south, front, new V(0, 0, 16), 1.12));
  pads.push(launch(nodes, north, back, new V(0, 0, -16), 1.12));
  // The gates share launch pads with the two approaches from the courtyard.
  const keep = finish({
    id: 'keep',
    name: 'Ember Keep',
    nodes,
    edges,
    starts,
    blocks,
    pillars,
    pads,
    decks: [],
    bridges: [],
    fall: -1.55,
    hazard: 'lava',
    intro: new V(-8, 14, 6),
  });
  keep.routes[southGate].push(pads[4]);
  keep.routes[northGate].push(pads[5]);
  return keep;
}

export const SKY = makeSky();
export const KEEP = makeKeep();
export const maps = [SKY, KEEP];
export const mapFor = (id) => maps.find((m) => m.id === id) ?? SKY;

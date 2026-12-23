import { Vector3 as V, Box3 } from 'three';
export const GRAVITY = 24,
  BOT_SPEED = 7.7,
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
  for (const [from, pad] of map.shared ?? []) routes[from].push(pad);
  // Travel times include the run-up and flight. A pad can be the fastest
  // way back into a fight even when its destination is farther away.
  const cost = routes.map((exits, i) => {
    const row = new Float32Array(nodes.length).fill(Infinity);
    row[i] = 0;
    for (const r of exits) row[r.to] = nodes[i].pos.distanceTo(r.pos) / BOT_SPEED + (r.time || 0);
    return row;
  });
  for (let k = 0; k < nodes.length; k++) {
    for (const row of cost) {
      if (!Number.isFinite(row[k])) continue;
      for (let j = 0; j < nodes.length; j++) row[j] = Math.min(row[j], row[k] + cost[k][j]);
    }
  }
  const cylinders = [
    ...pillars.map(({ pos: p, r, height }) => ({ p, r, low: p.y, high: p.y + height })),
    ...decks.map(({ pos: p, r }) => ({ p, r, low: p.y - 2.5, high: p.y })),
  ];
  return { ...map, routes, cost, cylinders, obstacles: blocks.map((b) => b.bounds) };
}

// The central spokes retain the original scale relationships. The outer
// stations form a second circuit, reached by bridge or via the high decks.
export const MAP_SCALE = 1.65;
const point = (r, a, y = 0) => new V(r * Math.sin(a), y, r * Math.cos(a));

function makeSky() {
  const decks = [],
    bridges = [],
    pads = [],
    pillars = [],
    edges = [],
    blocks = [];
  const deck = (pos, r, tier) => decks.push({ pos, r, tier }) - 1;
  function bridge(from, to, w) {
    const start = decks[from],
      end = decks[to];
    const dir = end.pos.clone().sub(start.pos).normalize();
    const length = start.pos.distanceTo(end.pos) - start.r - end.r + 4;
    const pos = start.pos.clone().addScaledVector(dir, start.r - 2 + length / 2);
    const vertical = Math.abs(dir.z) > 0.5;
    bridges.push({ pos, angle: Math.atan2(dir.x, dir.z), w, length });
    blocks.push(solid('bridge', pos.x, pos.y, pos.z, vertical ? w : length, 1, vertical ? length : w));
    edges.push([from, to]);
  }
  function pad(from, to, offset, time) {
    const start = decks[from].pos;
    const dir = decks[to].pos.clone().sub(start).setY(0).normalize();
    const pos = start.clone().addScaledVector(dir, offset);
    pads.push(launch(decks, from, to, pos, time, to === 0 ? 3.2 * MAP_SCALE : 0));
  }
  const cover = (pos, r, height, angle) => pillars.push({ pos, r, height, angle });
  const hub = deck(new V(), 10.4 * MAP_SCALE, 'hub');
  const spokes = [],
    heights = [],
    stations = [],
    corners = [];
  const flanks = [[], [], [], []];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const id = deck(point(21 * MAP_SCALE, a), 6.25 * MAP_SCALE, 'spoke');
    spokes.push(id);
    bridge(hub, id, i % 2 ? 7.8 : 9.4);
    for (const s of [-1, 1])
      cover(point(24.2 * MAP_SCALE, a).add(point(s * 3.35 * MAP_SCALE, a + Math.PI / 2)), 0.97, 4.4, a);
  }
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2;
    const id = deck(point((i % 2 ? 24 : 22) * MAP_SCALE, a, i % 2 ? 6.6 : 4.2), 5.25 * MAP_SCALE, 'high');
    heights.push(id);
    cover(point(7.7 * MAP_SCALE, a), 1.25, i % 2 ? 2.75 : 3.75, a);
    cover(decks[id].pos.clone().add(point(3.85 * MAP_SCALE, a + Math.PI / 2)), 1.04, i % 2 ? 6.4 : 5, a);
    pad(spokes[i], id, 4.35 * MAP_SCALE, 1.35);
    pad(spokes[(i + 1) % 4], id, 4.35 * MAP_SCALE, 1.35);
    pad(id, hub, 3.15 * MAP_SCALE, 1.52);
  }

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const center = point(72, a);
    const station = deck(center, 12.5, 'station');
    stations.push(station);
    bridge(spokes[i], station, 8.4);
    const sign = center.clone().add(point(6, a));
    blocks.push(solid('sign', sign.x, 9.21, sign.z, i % 2 ? 0.9 : 14, 3.54, i % 2 ? 14 : 0.9));
    for (const s of [-1, 1]) {
      const flank = deck(center.clone().add(point(37 * s, a + Math.PI / 2)), 10.75, 'flank');
      bridge(station, flank, 7.8);
      const quadrant = s === 1 ? i : (i + 3) % 4;
      flanks[quadrant].push(flank);
      const high = heights[quadrant];
      pad(high, flank, 5.75, 1.68);
      pad(flank, high, 7, 1.68);
      cover(
        center
          .clone()
          .add(point(6, a))
          .add(point(6 * s, a + Math.PI / 2)),
        1.6,
        6,
        a
      );
      cover(
        center
          .clone()
          .add(point(-5.3, a))
          .add(point(5.3 * s, a + Math.PI / 2)),
        1.18,
        3.4,
        a
      );
      for (const side of [-1, 1]) {
        cover(
          decks[flank].pos
            .clone()
            .add(point(5.7, a))
            .add(point(side * 4.6, a + Math.PI / 2)),
          1.21,
          side === s ? 6.7 : 3.5,
          a
        );
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2;
    const top = point(65 * Math.SQRT2, a, 9.5);
    const corner = deck(top, 10.5, 'summit');
    corners.push(corner);
    for (const flank of flanks[i]) {
      pad(flank, corner, 7, 1.36);
      pad(corner, flank, 6.6, 1.4);
    }
    pad(corner, heights[i], 6.6, 1.8);
    for (const s of [-1, 1])
      cover(
        top
          .clone()
          .add(point(5.8, a))
          .add(point(3.5 * s, a + Math.PI / 2)),
        1.28,
        7.4,
        a
      );
  }
  return finish({
    id: 'sky',
    name: 'Sky Circuit',
    nodes: decks,
    decks,
    bridges,
    pads,
    pillars,
    blocks,
    edges,
    starts: [spokes[0], hub, heights[1], stations[2], corners[3]],
    fall: -13,
    hazard: 'space',
    intro: new V(-47, 76, 71),
    pitch: -0.61,
  });
}

// The keep has two continuous gallery loops over a connected lower floor.
// Use the same rectangular lava cuts for stonework, collision and effects.
function makeKeep() {
  const upper = 5.5,
    width = 120,
    depth = 136;
  const arcades = [
    [21, [-25, -7, 7, 25]],
    [49, [-54, -36, -25, -11, 11, 25, 36, 54]],
  ];
  const blocks = [],
    pillars = [],
    pads = [],
    pits = [],
    nodes = [],
    edges = [];
  const signs = [-1, 1];
  for (const x of signs)
    for (const z of signs) {
      pits.push(
        { x: 11.5 * x, z: 10.5 * z, w: 5, d: 13 },
        { x: 39 * x, z: 17 * z, w: 7, d: 18 },
        { x: 16 * x, z: 47 * z, w: 8, d: 14 }
      );
    }
  // Partition the floor into strips between the holes. Build one slab per
  // uninterrupted stretch so that the floor below each bridge is playable.
  const cuts = [
    ...new Set([-width / 2, width / 2, ...pits.flatMap((p) => [p.x - p.w / 2, p.x + p.w / 2])]),
  ].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1],
      right = cuts[i],
      x = (left + right) / 2;
    const gaps = pits.filter((p) => Math.abs(p.x - x) < p.w / 2).sort((a, b) => a.z - b.z);
    let z = -depth / 2;
    for (const gap of [...gaps, { z: depth / 2, d: 0 }]) {
      const end = gap.z - gap.d / 2;
      if (end > z) blocks.push(solid('floor', x, 0, (end + z) / 2, right - left, 3, end - z));
      z = gap.z + gap.d / 2;
    }
  }
  const gallery = (x, z, w, d) => blocks.push(solid('gallery', x, upper, z, w, 1.1, d));
  const column = (x, z, r = 1.3, height = 14) => pillars.push({ pos: new V(x, 0, z), r, height });
  for (const s of signs) {
    blocks.push(
      solid('wall', (width / 2 + 1) * s, 16, 0, 2, 19, depth + 4),
      solid('wall', 0, 16, (depth / 2 + 1) * s, width, 19, 2)
    );
    gallery(26 * s, 0, 12, 76);
    gallery(0, 32 * s, 40, 12);
    gallery(54 * s, 0, 12, depth);
    gallery(0, 62 * s, 96, 12);
    for (const z of [-32, 0, 32]) gallery(40 * s, z, 16, 7);
    for (const [x, columns] of arcades) for (const z of columns) column(x * s, z, 1.45);
    for (const t of signs) {
      gallery(26 * s, 47 * t, 7, 18);
      column(8.5 * s, 27 * t);
      column(6.7 * s, 7.5 * t, 1.45, 3.85);
      column(21 * s, 57 * t, 1.4);
      column(32 * s, 40 * t, 1.55, 3.85);
      column(32 * s, 53 * t, 1.55, 3.85);
      column(6 * s, 51 * t, 1.3, 3.85);
      blocks.push(
        solid('tower', 39 * s, 17, 17 * t, 4.6, 20, 6),
        solid('tower', 16 * s, 17, 47 * t, 5, 20, 5)
      );
    }
  }
  gallery(0, -10, 40, 7);

  // Reuse intersections when stitching the radial routes to the two loops.
  const positions = new Map();
  function node(x, z, y = 0) {
    const key = [x, y, z].join(',');
    if (!positions.has(key)) positions.set(key, nodes.push({ pos: new V(x, y, z) }) - 1);
    return positions.get(key);
  }
  const high = (x, z) => node(x, z, upper);
  function path(...points) {
    for (let i = 1; i < points.length; i++) edges.push([points[i - 1], points[i]]);
  }
  const court = node(0, 0),
    south = node(0, 16),
    north = node(0, -16);
  path(south, court, north);
  edges.push([high(0, -10), court, true]);
  const shared = [];
  for (const s of signs) {
    const approach = node(0, 16 * s),
      gate = node(0, 32 * s);
    path(gate, node(0, 46 * s), node(0, 62 * s));
    const gatePad = launch(nodes, approach, high(0, 32 * s), new V(0, 0, 20 * s), 1.32);
    pads.push(gatePad);
    shared.push([gate, gatePad]);
    path(court, node(26 * s, 0), node(40 * s, 0), node(54 * s, 0));
    path(high(0, -10), high(26 * s, -10), high(26 * s, 0), high(54 * s, 0));
    edges.push([high(26 * s, 0), court, true]);
    for (const t of signs) {
      const x = 26 * s,
        outer = 54 * s,
        z = 32 * t,
        far = 62 * t;
      path(node(0, z), node(x, z), node(40 * s, z), node(outer, z));
      path(node(0, far), node(x, far), node(40 * s, far), node(outer, far));
      path(node(x, 0), node(x, z), node(x, 46 * t), node(x, far));
      path(node(outer, 0), node(outer, z), node(outer, 46 * t), node(outer, far));
      path(node(x, 46 * t), node(40 * s, 46 * t), node(outer, 46 * t));
      path(node(40 * s, 46 * t), node(40 * s, far));
      path(high(0, z), high(x, z), high(outer, z));
      path(high(0, far), high(8 * s, far), high(x, far), high(40 * s, far), high(outer, far));
      path(high(x, far), high(x, z), high(x, 20 * t), high(x, t === -1 ? -10 : 0));
      path(high(outer, 0), high(outer, 6 * t), high(outer, z), high(outer, 42 * t), high(outer, far));
      edges.push([high(40 * s, far), node(40 * s, 46 * t), true]);
      pads.push(
        launch(nodes, node(0, 16 * t), high(x, 20 * t), new V(8 * s, 0, 20 * t), 1.36),
        launch(nodes, node(40 * s, 0), high(outer, 6 * t), new V(40 * s, 0, 6 * t), 1.26),
        launch(nodes, node(40 * s, 46 * t), high(outer, 42 * t), new V(40 * s, 0, 42 * t), 1.26),
        launch(nodes, node(0, 46 * t), high(8 * s, far), new V(8 * s, 0, 46 * t), 1.3)
      );
    }
  }
  return finish({
    id: 'keep',
    name: 'Ember Keep',
    nodes,
    edges,
    starts: [south, court, high(0, -32), north, high(-54, 0)],
    blocks,
    pillars,
    pads,
    pits,
    width,
    depth,
    arcades,
    shared,
    decks: [],
    bridges: [],
    fall: -1.55,
    hazard: 'lava',
    intro: new V(-20, 50, 34),
    pitch: -0.73,
  });
}

export const SKY = makeSky();
export const KEEP = makeKeep();
export const maps = [SKY, KEEP];
export const mapFor = (id) => maps.find((m) => m.id === id) ?? SKY;

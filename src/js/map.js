/* ============================================================
   DUST PROTOCOL — map grid, collision, navigation & 3D world
   ============================================================ */
const FLOOR_RECTS = [
  [18, 41, 29, 46], // T spawn
  [21, 36, 26, 42], // T mid exit
  [20, 12, 27, 17], // Mid avenue (north half, CT side)
  [20, 18, 20, 19], // Mid west alley (bypass around the divider)
  [27, 18, 27, 19], // Mid east alley (bypass around the divider)
  [20, 20, 27, 37], // Mid avenue (south half, market side)
  [17, 21, 30, 29], // Mid market plaza
  [21, 8, 26, 13],  // CT -> mid
  [18, 2, 29, 8],   // CT spawn
  [28, 3, 37, 8],   // CT -> A
  [35, 5, 45, 15],  // A site
  [40, 15, 45, 34], // A long
  [34, 34, 45, 42], // Long corner
  [28, 42, 38, 46], // Bottom right corridor
  [5, 42, 19, 46],  // Bottom left corridor
  [3, 5, 14, 16],   // B site
  [11, 3, 19, 7],   // CT -> B
  [3, 16, 8, 27],   // B tunnel upper
  [8, 20, 13, 27],  // B window room
  [11, 23, 21, 26], // B connector
  [5, 27, 11, 33],  // B tunnel bend
  [4, 33, 8, 43],   // B tunnel lower
  [27, 17, 35, 20], // A catwalk
  [32, 10, 36, 20], // A short stairs
  [26, 31, 42, 33]  // A link (mid -> long)
];

const CRATE_PAIRS = [
  { id: 'A1', tiles: [[41, 7], [42, 7]], dir: 'h', type: 'containerTeal' },
  { id: 'A2', tiles: [[38, 13], [39, 13]], dir: 'h', type: 'stackWood' },
  { id: 'M1', tiles: [[22, 15], [23, 15]], dir: 'h', type: 'containerOlive' },
  { id: 'M2', tiles: [[18, 22], [19, 22]], dir: 'h', type: 'stackArmy' },
  { id: 'M3', tiles: [[28, 26], [29, 26]], dir: 'h', type: 'stackWood' },
  { id: 'L1', tiles: [[42, 21], [43, 21]], dir: 'h', type: 'containerRed' },
  { id: 'LC', tiles: [[36, 37], [37, 37]], dir: 'h', type: 'stackArmy' },
  { id: 'BS1', tiles: [[5, 7], [6, 7]], dir: 'h', type: 'stackArmy' },
  { id: 'BS2', tiles: [[11, 12], [12, 12]], dir: 'h', type: 'stackWood' },
  { id: 'BT1', tiles: [[5, 19], [5, 20]], dir: 'v', type: 'stackWood' },
  { id: 'BB1', tiles: [[7, 29], [8, 29]], dir: 'h', type: 'stackArmy' },
  { id: 'AL1', tiles: [[33, 32], [34, 32]], dir: 'h', type: 'stackWood' },
  { id: 'MK1', tiles: [[26, 22], [27, 22]], dir: 'h', type: 'stackWood' }
];

const CRATE_SINGLES = [
  [44, 11], [36, 9], [25, 18], [21, 35], [41, 29], [44, 16], [43, 39], [32, 44],
  [11, 44], [16, 43], [19, 46], [29, 46], [22, 39], [3, 14], [13, 15], [7, 23],
  [10, 21], [15, 25], [10, 32], [6, 36], [31, 20], [34, 15], [32, 6], [15, 6],
  [24, 10], [19, 2], [28, 2], [38, 31],
  // additional cover added with the 48×48 rebuild (all in wide plazas / site corners, off the main routes)
  [19, 42], [28, 46], [37, 6], [44, 8], [10, 14], [13, 8]
];

const FOUNTAIN = { tiles: [[23, 24], [24, 24], [23, 25], [24, 25]], cx: 0, cz: 2 };
const STALLS = [
  { tiles: [[17, 22], [17, 23]], x: -13, z: -2, alongZ: true, variant: 0 },
  { tiles: [[30, 27], [30, 28]], x: 13, z: 8, alongZ: true, variant: 1 }
];

const GATEWAYS = [
  { x: 0, z: tileEdgeZ(11), span: 12 },    // CT mid gate
  { x: 38, z: tileEdgeZ(25), span: 12 },   // A long gate
  { x: -36, z: tileEdgeZ(19), span: 12 },  // B tunnel gate
  { x: 0, z: tileEdgeZ(40), span: 12 }     // T mid gate
];

const SPAWN_TILES = {
  CT: [[23, 5], [22, 5], [24, 5], [23, 3], [25, 4]],
  T: [[23, 44], [22, 45], [23, 45], [24, 45], [25, 45]]
};
const PLANT_TILES = { A: [40, 9], B: [8, 10] };
const SITE_TILES = {
  A: [[39, 10], [41, 10], [40, 11], [40, 8]],
  B: [[7, 10], [9, 10], [8, 11], [8, 9]]
};
const CT_HOLDS = {
  A: [[37, 11], [42, 12], [35, 8], [41, 18]],
  B: [[7, 12], [12, 9], [8, 13], [14, 17]]
};
// reinforcement spots must be walkable and must cover every holdIdx (0..3) used by CT_HOLDS
const CT_REINFORCE = {
  A: [[37, 8], [39, 12], [38, 9], [42, 15]],
  B: [[12, 10], [9, 12], [14, 12], [13, 13]]
};
const T_HOLDS = {
  A: [[42, 11], [38, 11], [40, 7], [39, 9], [42, 13]],
  B: [[6, 11], [10, 10], [8, 7], [6, 9], [11, 8]]
};
const T_ROUTES = {
  A: [
    [[33, 44], [36, 39], [42, 36], [42, 28], [42, 18], [43, 15], [41, 11]],
    [[23, 39], [23, 34], [23, 28], [23, 21], [20, 20], [20, 16], [24, 16], [28, 18], [34, 18], [35, 14], [37, 11]]
  ],
  B: [
    [[17, 44], [9, 44], [6, 39], [6, 34], [10, 30], [6, 24], [6, 17], [8, 13]],
    [[23, 39], [23, 34], [23, 28], [23, 21], [20, 24], [15, 24], [12, 24], [8, 24], [6, 20], [6, 17], [8, 13]]
  ]
};

/* ---------------- 56×56 expansion (V0.0.2.0) ----------------
   The classic 48×48 layout above is kept verbatim and shifted (+4,+4) tiles into the bigger grid, so every
   existing world coordinate (props, signage, gateways, fountain, stalls) stays valid. New districts are then
   carved around it with absolute tiles in the 56×56 grid. */
const MAP_PAD = 4;
(function expandLayoutTo56() {
  const sh = (t) => [t[0] + MAP_PAD, t[1] + MAP_PAD];
  for (let i = 0; i < FLOOR_RECTS.length; i++) { const r = FLOOR_RECTS[i]; FLOOR_RECTS[i] = [r[0] + MAP_PAD, r[1] + MAP_PAD, r[2] + MAP_PAD, r[3] + MAP_PAD]; }
  for (const p of CRATE_PAIRS) p.tiles = p.tiles.map(sh);
  for (let i = 0; i < CRATE_SINGLES.length; i++) CRATE_SINGLES[i] = sh(CRATE_SINGLES[i]);
  FOUNTAIN.tiles = FOUNTAIN.tiles.map(sh);
  for (const st of STALLS) st.tiles = st.tiles.map(sh);
  for (const k of ['A', 'B']) {
    PLANT_TILES[k] = sh(PLANT_TILES[k]);
    SITE_TILES[k] = SITE_TILES[k].map(sh);
    CT_HOLDS[k] = CT_HOLDS[k].map(sh);
    CT_REINFORCE[k] = CT_REINFORCE[k].map(sh);
    T_HOLDS[k] = T_HOLDS[k].map(sh);
    T_ROUTES[k] = T_ROUTES[k].map(route => route.map(sh));
  }
  SPAWN_TILES.CT = SPAWN_TILES.CT.map(sh);
  SPAWN_TILES.T = SPAWN_TILES.T.map(sh);
})();

// New districts — absolute coordinates in the 56×56 grid (112m × 112m playable city)
FLOOR_RECTS.push(
  [21, 1, 42, 6],    // CT 北庭院: northern rotation lane tying CT spawn, CT→A and CT→B together
  [50, 28, 55, 45],  // A 侧庭院: eastern flank loop between A long and the long corner
  [11, 50, 43, 54],  // T 南巷: southern plaza behind T spawn
  [2, 30, 5, 47],    // B 后巷: western flank route
  [2, 33, 9, 35],    // B 后巷 ↔ B tunnel bend
  [2, 44, 9, 47]     // B 后巷 ↔ bottom-left corridor
);
CRATE_PAIRS.push(
  { id: 'NC1', tiles: [[28, 3], [29, 3]], dir: 'h', type: 'stackArmy' },
  { id: 'AC1', tiles: [[52, 33], [53, 33]], dir: 'h', type: 'stackWood' },
  { id: 'SL1', tiles: [[29, 52], [30, 52]], dir: 'h', type: 'containerOlive' }
);
CRATE_SINGLES.push(
  [24, 4], [34, 2], [39, 4],                        // CT 北庭院
  [51, 38], [54, 43], [53, 29],                     // A 侧庭院
  [15, 51], [23, 53], [37, 51], [41, 53], [19, 52], // T 南巷
  [5, 32], [3, 38], [4, 45]                         // B 后巷
);
STALLS.push({ tiles: [[33, 52], [33, 53]], x: 11, z: 50, alongZ: true, variant: 0 });

// Third flanking routes: A via long corner → A courtyard → A long; B via bottom-left → B back alley → tunnels
T_ROUTES.A.push([[27, 47], [38, 48], [41, 46], [52, 44], [52, 32], [46, 28], [46, 22], [48, 16]]);
T_ROUTES.B.push([[27, 47], [20, 48], [10, 47], [5, 46], [4, 40], [3, 34], [11, 34], [10, 26], [12, 22], [12, 15]]);

let minimapBase = null;
let dustPoints = null;

/* ---------------- grid ---------------- */
function buildGrid() {
  const grid = Array.from({ length: GH }, () => new Array(GW).fill(0));
  for (const [c0, r0, c1, r1] of FLOOR_RECTS)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = 1;
  for (const p of CRATE_PAIRS) for (const [c, r] of p.tiles) grid[r][c] = 2;
  for (const [c, r] of CRATE_SINGLES) grid[r][c] = 2;
  for (const [c, r] of FOUNTAIN.tiles) grid[r][c] = 3;
  for (const s of STALLS) for (const [c, r] of s.tiles) grid[r][c] = 4;
  staticWorld.grid = grid;
  staticWorld.solids = [];
  staticWorld.floorTiles = [];
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) if (grid[r][c] === 1) staticWorld.floorTiles.push({ c, r });
  staticWorld.crateDefs = { pairs: CRATE_PAIRS, singles: CRATE_SINGLES };
  buildBlockers();
}

// Tight physical footprints for obstacles. The navigation grid still treats every obstacle tile as blocked
// for A*, but player movement, bullets and bot line-of-sight use these accurate shapes (no invisible tile walls).
function buildBlockers() {
  const list = [];
  for (const p of CRATE_PAIRS) {
    const a = tileCenter(p.tiles[0][0], p.tiles[0][1]), b = tileCenter(p.tiles[1][0], p.tiles[1][1]);
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2;
    const h = p.dir === 'h';
    const soft = p.type === 'stackWood' || p.type === 'stackArmy';
    // top = visual height of the cover (grenades can fly over it or land on it)
    const top = soft ? (p.type === 'stackWood' ? 3.52 : 3.35) : 2.28;
    list.push({ type: 'box', minX: cx - (h ? 1.87 : 0.94), maxX: cx + (h ? 1.87 : 0.94), minZ: cz - (h ? 0.94 : 1.87), maxZ: cz + (h ? 0.94 : 1.87), pen: soft ? 0.8 : 0, los: true, tag: p.type, top });
  }
  for (const [c, r] of CRATE_SINGLES) {
    const p = tileCenter(c, r);
    // same variant hash as addCrateSingle() so the collider height matches the rendered crate
    const variant = Math.floor(hash2(c * 2.3 + 1.1, r * 3.7 + 0.4) * 4);
    const top = [1.95, 2.04, 2.72, 2.38][variant];
    list.push({ type: 'box', minX: p.x - 0.95, maxX: p.x + 0.95, minZ: p.z - 0.95, maxZ: p.z + 0.95, pen: 0.8, los: true, tag: 'crate', top });
  }
  for (const st of STALLS) {
    const hx = st.alongZ ? 0.93 : 1.86, hz = st.alongZ ? 1.86 : 0.93;
    list.push({ type: 'box', minX: st.x - hx, maxX: st.x + hx, minZ: st.z - hz, maxZ: st.z + hz, pen: 0.8, los: true, tag: 'stall', top: 1.55 });
  }
  list.push({ type: 'circle', x: FOUNTAIN.cx, z: FOUNTAIN.cz, r: 2.1, yMax: 0.98, pen: 0, los: true, losR: 0.82, tag: 'fountain' });
  list.push({ type: 'circle', x: FOUNTAIN.cx, z: FOUNTAIN.cz, r: 0.8, yMax: 2.8, pen: 0, los: true, losR: 0.8, tag: 'fountainPedestal' });
  staticWorld.blockers = list;
  staticWorld.blockerGrid = buildBlockerGrid(list);
  blockerStamp = new Int32Array(list.length);
  blockerStampId = 0;
}

function pointInBlocker(b, x, z, margin = 0, forLos = false) {
  if (b.type === 'box') {
    return x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin;
  }
  const r = (forLos && b.losR !== undefined ? b.losR : b.r) + margin;
  const dx = x - b.x, dz = z - b.z;
  return dx * dx + dz * dz < r * r;
}

/* Spatial hash: tile → blocker indices. Collision, line-of-sight and grenade bounces only test the
   handful of blockers registered in nearby tiles instead of scanning the whole staticWorld.blockers list. */
let blockerStamp = new Int32Array(0);
let blockerStampId = 0;

function buildBlockerGrid(list) {
  const grid = new Array(GW * GH);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    let minX, maxX, minZ, maxZ;
    if (b.type === 'box') { minX = b.minX; maxX = b.maxX; minZ = b.minZ; maxZ = b.maxZ; }
    else { minX = b.x - b.r; maxX = b.x + b.r; minZ = b.z - b.r; maxZ = b.z + b.r; }
    const c0 = clamp(Math.floor(minX / TILE + HALF_W), 0, GW - 1), c1 = clamp(Math.floor(maxX / TILE + HALF_W), 0, GW - 1);
    const r0 = clamp(Math.floor(minZ / TILE + HALF_H), 0, GH - 1), r1 = clamp(Math.floor(maxZ / TILE + HALF_H), 0, GH - 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const k = r * GW + c;
      if (!grid[k]) grid[k] = [];
      grid[k].push(i);
    }
  }
  return grid;
}

function tileAt(c, r) {
  if (c < 0 || r < 0 || c >= GW || r >= GH) return 0;
  return staticWorld.grid[r][c];
}
function isFloor(c, r) { return tileAt(c, r) === 1; }
function isBlocked(c, r) { return tileAt(c, r) !== 1; }
function isBlockedAt(x, z) {
  const c = Math.floor(x / TILE + HALF_W), r = Math.floor(z / TILE + HALF_H);
  return isBlocked(c, r);
}

/* ---------------- A* pathfinding ---------------- */
function findPath(sc, sr, gc, gr) {
  if (isBlocked(sc, sr) || isBlocked(gc, gr)) return null;
  if (sc === gc && sr === gr) return [];
  const W = GW, H = GH;
  const open = [{ c: sc, r: sr, g: 0, f: Math.abs(gc - sc) + Math.abs(gr - sr) }];
  const gScore = new Map();
  const came = new Map();
  const key = (c, r) => r * W + c;
  gScore.set(key(sc, sr), 0);
  const closed = new Uint8Array(W * H);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = key(cur.c, cur.r);
    if (closed[ck]) continue;
    closed[ck] = 1;
    if (cur.c === gc && cur.r === gr) {
      const out = [];
      let k = ck;
      while (k !== key(sc, sr)) {
        out.push({ c: k % W, r: Math.floor(k / W) });
        k = came.get(k);
      }
      out.reverse();
      return out;
    }
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dc, dr] of dirs) {
      const nc = cur.c + dc, nr = cur.r + dr;
      if (isBlocked(nc, nr)) continue;
      const nk = key(nc, nr);
      if (closed[nk]) continue;
      const ng = cur.g + 1;
      if (gScore.has(nk) && ng >= gScore.get(nk)) continue;
      gScore.set(nk, ng);
      came.set(nk, ck);
      open.push({ c: nc, r: nr, g: ng, f: ng + Math.abs(gc - nc) + Math.abs(gr - nr) });
    }
  }
  return null;
}

function planPath(tiles) {
  const out = [];
  for (let i = 0; i < tiles.length - 1; i++) {
    const [ac, ar] = tiles[i], [bc, br] = tiles[i + 1];
    const seg = findPath(ac, ar, bc, br);
    if (seg === null) return null;
    for (const t of seg) out.push(t);
  }
  return out.map(t => {
    const p = tileCenter(t.c, t.r);
    return { c: t.c, r: t.r, x: p.x, z: p.z };
  });
}

function nearestFloorTile(c, r) {
  c = clamp(c, 0, GW - 1); r = clamp(r, 0, GH - 1);
  if (!isBlocked(c, r)) return { c, r };
  for (let rad = 1; rad < 12; rad++) {
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      if (Math.abs(dc) !== rad && Math.abs(dr) !== rad) continue;
      const nc = c + dc, nr = r + dr;
      if (!isBlocked(nc, nr)) return { c: nc, r: nr };
    }
  }
  return { c: GW >> 1, r: GH >> 1 };
}

/* ---------------- collision ---------------- */
function circleBlocked(x, z, r) {
  // solid wall tiles only; crates/stalls/fountain use their real shapes from staticWorld.blockers
  const c0 = Math.floor((x - r) / TILE + HALF_W), c1 = Math.floor((x + r) / TILE + HALF_W);
  const r0 = Math.floor((z - r) / TILE + HALF_H), r1 = Math.floor((z + r) / TILE + HALF_H);
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      if (tileAt(cc, rr) !== 0) continue;
      const minX = tileEdgeX(cc), maxX = minX + TILE;
      const minZ = tileEdgeZ(rr), maxZ = minZ + TILE;
      const nx = clamp(x, minX, maxX), nz = clamp(z, minZ, maxZ);
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r - 1e-6) return true;
    }
  }
  const blockers = staticWorld.blockers || [];
  const grid = staticWorld.blockerGrid;
  if (grid) {
    if (blockerStamp.length !== blockers.length) blockerStamp = new Int32Array(blockers.length);
    const sid = ++blockerStampId;
    const rc0 = Math.max(0, c0), rc1 = Math.min(GW - 1, c1), rr0 = Math.max(0, r0), rr1 = Math.min(GH - 1, r1);
    for (let jr = rr0; jr <= rr1; jr++) for (let jc = rc0; jc <= rc1; jc++) {
      const list = grid[jr * GW + jc];
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const bi = list[k];
        if (blockerStamp[bi] === sid) continue;
        blockerStamp[bi] = sid;
        const b = blockers[bi];
        if (b.type === 'box') {
          const nx = clamp(x, b.minX, b.maxX), nz = clamp(z, b.minZ, b.maxZ);
          const dx = x - nx, dz = z - nz;
          if (dx * dx + dz * dz < r * r - 1e-6) return true;
        } else {
          const dx = x - b.x, dz = z - b.z, br = r + b.r;
          if (dx * dx + dz * dz < br * br - 1e-6) return true;
        }
      }
    }
    return false;
  }
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (b.type === 'box') {
      const nx = clamp(x, b.minX, b.maxX), nz = clamp(z, b.minZ, b.maxZ);
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r - 1e-6) return true;
    } else {
      const dx = x - b.x, dz = z - b.z, rr = r + b.r;
      if (dx * dx + dz * dz < rr * rr - 1e-6) return true;
    }
  }
  return false;
}

// used for grenade bounces: walls + tight obstacle footprints
function blockerTop(b) {
  if (b.top !== undefined) return b.top;
  if (b.yMax !== undefined) return b.yMax;
  return WALL_H;
}

// Height-aware solid test for thrown objects: a grenade flying above a crate / stall / container is NOT blocked,
// only walls (up to WALL_H) and obstacles whose top is above the grenade matter. y defaults to 0 (ground level).
function physicalBlockedAt(x, z, r = 0.06, y = 0) {
  const cc = Math.floor(x / TILE + HALF_W), rr = Math.floor(z / TILE + HALF_H);
  if (tileAt(cc, rr) === 0) return y < WALL_H - 0.05;
  const blockers = staticWorld.blockers || [];
  const grid = staticWorld.blockerGrid;
  if (grid) {
    const c0 = Math.max(0, Math.floor((x - r) / TILE + HALF_W)), c1 = Math.min(GW - 1, Math.floor((x + r) / TILE + HALF_W));
    const r0 = Math.max(0, Math.floor((z - r) / TILE + HALF_H)), r1 = Math.min(GH - 1, Math.floor((z + r) / TILE + HALF_H));
    for (let jr = r0; jr <= r1; jr++) for (let jc = c0; jc <= c1; jc++) {
      const list = grid[jr * GW + jc];
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const b = blockers[list[k]];
        if (b.tag === 'fountainPedestal') continue;
        if (y >= blockerTop(b) - 0.05) continue;      // flying above this obstacle
        if (pointInBlocker(b, x, z, r)) return true;
      }
    }
    return false;
  }
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (b.tag === 'fountainPedestal') continue;
    if (y >= blockerTop(b) - 0.05) continue;
    if (pointInBlocker(b, x, z, r)) return true;
  }
  return false;
}

// Highest obstacle top under a point (0 on open floor; WALL_H inside a wall tile) — lets grenades land on crate tops.
function groundHeightAt(x, z) {
  const cc = Math.floor(x / TILE + HALF_W), rr = Math.floor(z / TILE + HALF_H);
  if (tileAt(cc, rr) === 0) return WALL_H;
  const grid = staticWorld.blockerGrid;
  if (!grid) return 0;
  const list = grid[rr * GW + cc];
  if (!list) return 0;
  const blockers = staticWorld.blockers;
  let h = 0;
  for (let k = 0; k < list.length; k++) {
    const b = blockers[list[k]];
    if (!pointInBlocker(b, x, z, 0.02)) continue;
    const top = blockerTop(b);
    if (top > h) h = top;
  }
  return h;
}

function moveEntity(pos, dx, dz, radius) {
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.22));
  const sx = dx / steps, sz = dz / steps;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0) {
      const nx = pos.x + sx;
      if (!circleBlocked(nx, pos.z, radius)) pos.x = nx; else hit = true;
    }
    if (sz !== 0) {
      const nz = pos.z + sz;
      if (!circleBlocked(pos.x, nz, radius)) pos.z = nz; else hit = true;
    }
  }
  return hit;
}

/* ---------------- line of sight & smoke ---------------- */
function smokeBlocksPoint(x, z) {
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    if (s.t > 0.45 && s.t < s.dur - 0.5) {
      const dx = x - s.pos.x, dz = z - s.pos.z;
      if (dx * dx + dz * dz < s.radius * s.radius) return true;
    }
  }
  return false;
}
function smokeBlocksSeg(x1, z1, x2, z2) {
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    if (s.t > 0.45 && s.t < s.dur - 0.5) {
      const vx = x2 - x1, vz = z2 - z1;
      const len2 = vx * vx + vz * vz || 1;
      let t = ((s.pos.x - x1) * vx + (s.pos.z - z1) * vz) / len2;
      t = clamp(t, 0, 1);
      const px = x1 + vx * t, pz = z1 + vz * t;
      const dx = px - s.pos.x, dz = pz - s.pos.z;
      if (dx * dx + dz * dz < s.radius * s.radius) return true;
    }
  }
  return false;
}

function losClear(x1, z1, x2, z2, ignoreSmoke = false) {
  const dx = x2 - x1, dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 0.24));
  const grid = staticWorld.blockerGrid;
  const blockers = staticWorld.blockers || [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + dx * t, z = z1 + dz * t;
    const cc = Math.floor(x / TILE + HALF_W), rr = Math.floor(z / TILE + HALF_H);
    if (tileAt(cc, rr) === 0) return false;
    if (grid) {
      const list = grid[rr * GW + cc];
      if (list) {
        for (let k = 0; k < list.length; k++) {
          const b = blockers[list[k]];
          if (b.los && pointInBlocker(b, x, z, 0, true)) return false;
        }
      }
    } else {
      for (let bi = 0; bi < blockers.length; bi++) {
        const b = blockers[bi];
        if (!b.los) continue;
        if (pointInBlocker(b, x, z, 0, true)) return false;
      }
    }
  }
  if (!ignoreSmoke && smokes.length && smokeBlocksSeg(x1, z1, x2, z2)) return false;
  return true;
}

/* ---------------- ray vs world ---------------- */
function rayAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ) {
  let tmin = -Infinity, tmax = Infinity, axis = -1, sign = 0;
  if (Math.abs(dx) < 1e-8) { if (ox < minX || ox > maxX) return null; }
  else {
    let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 0; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(dy) < 1e-8) { if (oy < minY || oy > maxY) return null; }
  else {
    let t1 = (minY - oy) / dy, t2 = (maxY - oy) / dy, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 1; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(dz) < 1e-8) { if (oz < minZ || oz > maxZ) return null; }
  else {
    let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = 2; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  const t = tmin >= 0 ? tmin : 0;
  const normal = new THREE.Vector3();
  if (axis === 0) normal.x = sign; else if (axis === 1) normal.y = sign; else if (axis === 2) normal.z = sign;
  return { t, tmax, normal };
}

function rayCylinder(ox, oy, oz, dx, dy, dz, cx, cz, r, yMin, yMax) {
  const rx = ox - cx, rz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-9) return null;
  const bq = 2 * (rx * dx + rz * dz);
  const cq = rx * rx + rz * rz - r * r;
  const disc = bq * bq - 4 * a * cq;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = (-bq - sq) / (2 * a);
  if (t < 0) t = (-bq + sq) / (2 * a);
  if (t < 0) return null;
  const y = oy + dy * t;
  if (y < yMin || y > yMax) return null;
  const nx = (ox + dx * t - cx) / r, nz = (oz + dz * t - cz) / r;
  return { t, normal: new THREE.Vector3(nx, 0, nz).normalize() };
}

// Returns nearest world hit with penetration metadata (t / tmax / normal / solid).
function rayWorld(origin, dir, maxDist = 240) {
  let best = null;
  if (dir.y < -1e-6) {
    const tg = -origin.y / dir.y;
    if (tg > 0.01 && tg < maxDist) best = { t: tg, tmax: tg, normal: new THREE.Vector3(0, 1, 0), pen: 0, penCost: 0, isGround: true, solid: null };
  }
  const solids = staticWorld.solids;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    const hit = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, s.minX, s.minY, s.minZ, s.maxX, s.maxY, s.maxZ);
    if (hit && hit.t > 0.01 && hit.t < (best ? best.t : maxDist) && hit.t < maxDist) {
      best = { t: hit.t, tmax: hit.tmax, normal: hit.normal, pen: s.pen || 0, penCost: s.penCost || 0.8, isGround: false, solid: s };
    }
  }
  // fountain basin + pedestal (cylinder colliders; tighter than tile squares)
  if (typeof FOUNTAIN !== 'undefined') {
    const basin = rayCylinder(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, FOUNTAIN.cx, FOUNTAIN.cz, 2.08, 0, 0.98);
    if (basin && basin.t > 0.01 && basin.t < (best ? best.t : maxDist) && basin.t < maxDist) {
      best = { t: basin.t, tmax: basin.t, normal: basin.normal, pen: 0, penCost: 0.8, isGround: false, solid: null };
    }
    const ped = rayCylinder(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, FOUNTAIN.cx, FOUNTAIN.cz, 0.78, 0.9, 2.9);
    if (ped && ped.t > 0.01 && ped.t < (best ? best.t : maxDist) && ped.t < maxDist) {
      best = { t: ped.t, tmax: ped.t, normal: ped.normal, pen: 0, penCost: 0.8, isGround: false, solid: null };
    }
  }
  if (!best) return null;
  best.point = origin.clone().addScaledVector(dir, best.t);
  return best;
}

/* ---------------- zone names ---------------- */
function inRect(c, r, c0, r0, c1, r1) { return c >= c0 && c <= c1 && r >= r0 && r <= r1; }
function getZoneName(c, r) {
  // new districts of the 56×56 city (absolute coordinates)
  if (inRect(c, r, 21, 1, 42, 6)) return 'CT 北庭院';
  if (inRect(c, r, 50, 28, 55, 45)) return 'A 侧庭院';
  if (inRect(c, r, 11, 50, 43, 54)) return 'T 南巷';
  if (inRect(c, r, 2, 30, 9, 47)) return 'B 后巷';
  c -= MAP_PAD; r -= MAP_PAD;   // legacy zone tables are in the original 48×48 frame
  if (inRect(c, r, 35, 5, 45, 15)) return 'A 爆破点';
  if (inRect(c, r, 3, 5, 14, 16)) return 'B 爆破点';
  if (inRect(c, r, 20, 2, 27, 8)) return 'CT 出生点';
  if (inRect(c, r, 18, 41, 29, 46)) return 'T 出生点';
  if (inRect(c, r, 32, 10, 36, 20) || inRect(c, r, 27, 17, 35, 20)) return 'A 小道';
  if (inRect(c, r, 17, 21, 30, 29)) return '中路集市';
  if (inRect(c, r, 8, 20, 13, 27)) return 'B 窗口房';
  if (inRect(c, r, 11, 23, 21, 26)) return 'B 连接';
  if (inRect(c, r, 26, 31, 42, 33)) return 'A 连接';
  if (inRect(c, r, 40, 15, 45, 34)) return 'A 大道';
  if (inRect(c, r, 34, 34, 45, 42) || inRect(c, r, 28, 42, 38, 46)) return 'A 大道南段';
  if (inRect(c, r, 3, 16, 8, 27) || inRect(c, r, 5, 27, 11, 33) || inRect(c, r, 4, 33, 8, 43)) return 'B 通道';
  if (inRect(c, r, 5, 42, 19, 46)) return 'B 通道南口';
  if (inRect(c, r, 28, 3, 37, 8)) return 'A 警家通道';
  if (inRect(c, r, 11, 3, 19, 7)) return 'B 警家通道';
  if (inRect(c, r, 21, 8, 26, 13)) return '中路北口';
  if (inRect(c, r, 20, 12, 27, 37)) return '中路';
  if (inRect(c, r, 21, 36, 26, 42)) return '中路南口';
  return '沙城战区';
}

/* ============================================================
   STATIC GEOMETRY MERGER
   ============================================================ */
class MeshMerger {
  constructor() { this.buckets = new Map(); }
  add(geo, mat, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const pos = g.attributes.position.array;
    const nor = g.attributes.normal ? g.attributes.normal.array : null;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    let b = this.buckets.get(mat);
    if (!b) { b = { pos: [], nor: [], uv: [] }; this.buckets.set(mat, b); }
    for (let i = 0; i < pos.length; i++) b.pos.push(pos[i]);
    if (nor) for (let i = 0; i < nor.length; i++) b.nor.push(nor[i]);
    if (uv) for (let i = 0; i < uv.length; i++) b.uv.push(uv[i]);
    g.dispose();
  }
  addBox(mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uvScale = 0) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (uvScale) scaleBoxUV(geo, w, h, d, uvScale);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1)
    );
    this.add(geo, mat, m);
    geo.dispose();
  }
  addGeo(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    this.add(geo, mat, m);
    geo.dispose();
  }
  build(parent, castShadow = true, receiveShadow = true) {
    const meshes = [];
    for (const [mat, b] of this.buckets) {
      if (!b.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      if (b.nor.length === b.pos.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      else geo.computeVertexNormals();
      if (b.uv.length / 2 === b.pos.length / 3) geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
      parent.add(mesh); meshes.push(mesh);
    }
    this.buckets.clear();
    return meshes;
  }
}

/* ============================================================
   3D WORLD BUILD
   ============================================================ */
function scaleBoxUV(geo, w, h, d, scale) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [du, dv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * du / scale, uv.getY(idx) * dv / scale);
    }
  }
  uv.needsUpdate = true;
}

function addWallChunk(c0, c1, r, h, mat, solids, mergers) {
  const w = (c1 - c0 + 1) * TILE, d = TILE;
  const cx = (tileEdgeX(c0) + tileEdgeX(c1 + 1)) / 2;
  const cz = tileEdgeZ(r) + TILE / 2;
  mergers.wall.addBox(mat, w, h, d, cx, h / 2, cz, 0, 0, 0, 4);
  mergers.base.addBox(MAT.base, w + 0.12, 0.42, d + 0.12, cx, 0.21, cz);
  mergers.cap.addBox(MAT.trim, w + 0.16, 0.26, d + 0.16, cx, h + 0.02, cz);
  // parapet merlons on taller sections for a richer skyline
  if (h > 6.2 && hash2(c0 * 2.31 + 0.4, r * 3.77 + 0.8) > 0.35) {
    const n = Math.max(2, Math.floor(w / 2.2));
    for (let i = 0; i < n; i++) {
      const mx = cx - w / 2 + 0.7 + i * ((w - 1.4) / Math.max(1, n - 1));
      mergers.cap.addBox(MAT.trimLight, 0.62, 0.42, 0.5, mx, h + 0.36, cz);
    }
  }
  solids.push({ minX: cx - w / 2, maxX: cx + w / 2, minY: 0, maxY: h, minZ: cz - d / 2, maxZ: cz + d / 2, pen: 0, mat: 'stone' });
}

function addGateway(x, z, span, solids) {
  const matA = MAT.trim, matB = MAT.trimLight;
  const hw = span / 2;
  for (const s of [-1, 1]) {
    const px = x + s * (hw - 0.02);
    if (solids) solids.push({ minX: px - 0.3, maxX: px + 0.3, minY: 0, maxY: 5.0, minZ: z - 0.36, maxZ: z + 0.36, pen: 0, mat: 'stone' });
    const pil = addBox(worldGroup, matA, 0.56, 4.6, 0.65, px, 2.3, z);
    pil.castShadow = true; pil.receiveShadow = true;
    // stone base with chamfer + capital
    const base = addBox(worldGroup, matB, 0.8, 0.44, 0.88, px, 0.22, z); base.castShadow = true; base.receiveShadow = true;
    addBox(worldGroup, matA, 0.7, 0.22, 0.78, px, 0.52, z);
    const cap = addBox(worldGroup, matB, 0.8, 0.28, 0.86, px, 4.52, z); cap.castShadow = true; cap.receiveShadow = true;
    addBox(worldGroup, matA, 0.68, 0.16, 0.78, px, 4.74, z);
    const cor = addBox(worldGroup, matB, 0.52, 0.3, 0.58, x + s * (hw - 0.72), 4.2, z);
    cor.castShadow = true;
    // hanging lantern
    addCyl(worldGroup, MAT.dark, 0.012, 0.012, 0.5, px, 3.88, z + 0.48, 0, 0, 0, 6);
    const lamp = addBox(worldGroup, MAT.dark, 0.22, 0.3, 0.22, px, 3.52, z + 0.48);
    addBox(worldGroup, new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb04a, emissiveIntensity: 1.4, roughness: 0.5 }), 0.15, 0.2, 0.15, px, 3.5, z + 0.48);
    lamp.castShadow = true;
  }
  const beam = addBox(worldGroup, matA, span + 0.9, 0.54, 0.78, x, 4.92, z);
  beam.castShadow = true; beam.receiveShadow = true;
  const trim = addBox(worldGroup, matB, span + 1.08, 0.14, 0.9, x, 5.22, z);
  trim.castShadow = true;
  const n = span > 10 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const mx = x + (-hw + 0.7 + i * ((span - 1.4) / (n - 1)));
    const m = addBox(worldGroup, matA, 0.74, 0.44, 0.6, mx, 5.5, z);
    m.castShadow = true;
    addBox(worldGroup, matB, 0.5, 0.12, 0.66, mx, 5.76, z);
  }
  for (const s of [-1, 1]) {
    const brace = addBox(worldGroup, matB, 0.24, 1.15, 0.54, x + s * (hw - 1.18), 4.34, z, 0, 0, s * -0.5);
    brace.castShadow = true;
  }
}

function addCratePair(p, solids) {
  const [t0, t1] = p.tiles;
  const cA = tileCenter(t0[0], t0[1]), cB = tileCenter(t1[0], t1[1]);
  const cx = (cA.x + cB.x) / 2, cz = (cA.z + cB.z) / 2;
  const horizontal = p.dir === 'h';
  const w = horizontal ? 3.74 : 1.86, d = horizontal ? 1.86 : 3.74;
  let maxY = 3.2;
  if (p.type === 'containerTeal' || p.type === 'containerRed' || p.type === 'containerOlive') {
    const mat = p.type === 'containerTeal' ? MAT.containerTeal : (p.type === 'containerRed' ? MAT.containerRed : MAT.containerOlive);
    const box = addBox(worldGroup, mat, w, 2.22, d, cx, 1.11, cz);
    box.castShadow = true; box.receiveShadow = true;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(worldGroup, MAT.metal, 0.2, 0.2, 0.2, cx + sx * (w / 2 - 0.08), 2.17, cz + sz * (d / 2 - 0.08));
      addBox(worldGroup, MAT.metal, 0.2, 0.2, 0.2, cx + sx * (w / 2 - 0.08), 0.11, cz + sz * (d / 2 - 0.08));
    }
    for (let i = -2; i <= 2; i++) addBox(worldGroup, MAT.metal, horizontal ? 0.1 : 1.82, 0.06, horizontal ? 1.82 : 0.1, cx + (horizontal ? i * 0.72 : 0), 2.24, cz + (horizontal ? 0 : i * 0.72));
    // door locking bars on both ends
    for (const sx of [-1, 1]) {
      const ex = cx + sx * (w / 2 + 0.02);
      addBox(worldGroup, MAT.metal, 0.035, 2.0, 0.07, ex, 1.1, cz - 0.45);
      addBox(worldGroup, MAT.metal, 0.035, 2.0, 0.07, ex, 1.1, cz + 0.45);
      addBox(worldGroup, MAT.dark, 0.04, 0.1, 0.46, ex + sx * 0.01, 1.0, cz);
    }
    maxY = 2.28;
  } else if (p.type === 'stackWood') {
    const base = addBox(worldGroup, MAT.wood, w, 1.55, d, cx, 0.775, cz); base.castShadow = true; base.receiveShadow = true;
    const topW = horizontal ? 2.5 : 1.5, topD = horizontal ? 1.5 : 2.5;
    const top = addBox(worldGroup, MAT.wood, topW, 1.25, topD, cx + (horizontal ? 0.25 : 0.03), 2.18, cz + (horizontal ? -0.04 : -0.28), 0, horizontal ? 0.07 : -0.05, 0);
    top.castShadow = true; top.receiveShadow = true;
    const small = addBox(worldGroup, MAT.army, 0.92, 0.72, 0.92, cx + (horizontal ? -0.55 : -0.02), 3.16, cz + (horizontal ? 0.02 : 0.35), 0, 0.28, 0);
    small.castShadow = true;
    maxY = 3.52;
  } else {
    const base = addBox(worldGroup, MAT.army, w, 1.6, d, cx, 0.8, cz); base.castShadow = true; base.receiveShadow = true;
    const top = addBox(worldGroup, MAT.army, horizontal ? 2.65 : 1.5, 1.2, horizontal ? 1.5 : 2.65, cx - (horizontal ? 0.18 : 0.02), 2.2, cz + (horizontal ? 0.03 : 0.18), 0, horizontal ? -0.05 : 0.04, 0);
    top.castShadow = true; top.receiveShadow = true;
    const small = addBox(worldGroup, MAT.metal, 1.0, 0.55, 0.86, cx + (horizontal ? 0.6 : 0.0), 3.08, cz - (horizontal ? 0.0 : 0.42), 0, 0.12, 0);
    small.castShadow = true;
    maxY = 3.35;
  }
  const soft = p.type === 'stackWood' || p.type === 'stackArmy';
  solids.push({ minX: cx - w / 2, maxX: cx + w / 2, minY: 0, maxY, minZ: cz - d / 2, maxZ: cz + d / 2, pen: soft ? 1 : 0, penCost: 0.8, mat: soft ? 'wood' : 'metal' });
}

function addCrateSingle(c, r, idx, solids) {
  const p = tileCenter(c, r);
  const cx = p.x, cz = p.z;
  const variant = Math.floor(hash2(c * 2.3 + 1.1, r * 3.7 + 0.4) * 4);
  let maxY = 1.95;
  if (variant === 0) {
    const b = addBox(worldGroup, MAT.wood, 1.86, 1.9, 1.86, cx, 0.95, cz, 0, 0.02, 0); b.castShadow = true; b.receiveShadow = true;
    addBox(worldGroup, MAT.woodDark, 1.95, 0.1, 1.95, cx, 0.05, cz);
    addBox(worldGroup, MAT.woodDark, 1.95, 0.1, 1.95, cx, 1.86, cz);
    maxY = 1.95;
  } else if (variant === 1) {
    const b = addBox(worldGroup, MAT.army, 1.86, 1.68, 1.86, cx, 0.84, cz); b.castShadow = true; b.receiveShadow = true;
    const t = addBox(worldGroup, MAT.metal, 1.3, 0.34, 1.1, cx + 0.08, 1.85, cz - 0.05, 0, 0.2, 0); t.castShadow = true;
    maxY = 2.04;
  } else if (variant === 2) {
    const b = addBox(worldGroup, MAT.wood, 1.87, 1.28, 1.87, cx, 0.64, cz); b.castShadow = true; b.receiveShadow = true;
    const t = addBox(worldGroup, MAT.wood, 1.42, 0.95, 1.42, cx + 0.04, 1.75, cz - 0.03, 0, 0.22, 0); t.castShadow = true;
    const s = addBox(worldGroup, MAT.army, 0.7, 0.5, 0.7, cx - 0.25, 2.46, cz + 0.2, 0, 0.4, 0); s.castShadow = true;
    maxY = 2.72;
  } else {
    const b = addBox(worldGroup, MAT.army, 1.86, 1.82, 1.86, cx, 0.91, cz, 0, -0.02, 0); b.castShadow = true; b.receiveShadow = true;
    const t = addBox(worldGroup, MAT.wood, 1.0, 0.55, 1.0, cx - 0.15, 2.09, cz + 0.1, 0, 0.35, 0); t.castShadow = true;
    maxY = 2.38;
  }
  solids.push({ minX: cx - 0.95, maxX: cx + 0.95, minY: 0, maxY, minZ: cz - 0.95, maxZ: cz + 0.95, pen: 1, penCost: 0.8, mat: 'wood' });
}

function addGroundDecal(tex, x, z, size, rot = 0, opacity = 0.8) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rot;
  m.position.set(x, 0.018, z);
  m.renderOrder = 2;
  worldGroup.add(m);
  return m;
}

function addWallPlane(tex, x, y, z, w, h, ry, opt = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.0, transparent: !!opt.transparent, side: opt.double ? THREE.DoubleSide : THREE.FrontSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.receiveShadow = false;
  worldGroup.add(m);
  return m;
}

function addAwning(x, y, z, w, d, mat, rotZ = 0, rotX = 0) {
  const m = addBox(worldGroup, mat, w, 0.06, d, x, y, z, rotX, 0, rotZ);
  m.castShadow = true;
  return m;
}

function addPotCluster(x, z, count = 3, seed = 1) {
  const rng = seeded(seed * 77 + 13);
  for (let i = 0; i < count; i++) {
    const px = x + (rng() - 0.5) * 0.75, pz = z + (rng() - 0.5) * 0.75;
    if (rng() < 0.55) {
      const s = 0.75 + rng() * 0.45;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.17 * s, 0.52 * s, 10), MAT.pot);
      pot.position.set(px, 0.26 * s, pz); pot.castShadow = true; worldGroup.add(pot);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24 * s, 0.035 * s, 6, 12), MAT.pot);
      rim.rotation.x = Math.PI / 2; rim.position.set(px, 0.52 * s, pz); worldGroup.add(rim);
    } else {
      const s = 0.75 + rng() * 0.4;
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 10, 8), MAT.sack);
      sack.scale.set(1.15, 0.72, 0.9); sack.position.set(px, 0.21 * s, pz); sack.rotation.y = rng() * 3; sack.castShadow = true; worldGroup.add(sack);
    }
  }
}

function addBarrels(x, z, colors) {
  colors.forEach((c, i) => {
    const b = createBarrelProp(x + (i % 2) * 0.72, z + Math.floor(i / 2) * 0.72, c);
    worldGroup.add(b);
  });
}

function addPalm(x, z, h, s) {
  const palm = createPalm(x, z, h, s);
  scene.add(palm);
}

function addSkyAndLights() {
  const sunDir = new THREE.Vector3(-0.46, 0.58, 0.67).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3778c4) },
      midColor: { value: new THREE.Color(0x96c0e6) },
      horizonColor: { value: new THREE.Color(0xf5dab0) },
      sunColor: { value: new THREE.Color(0xfff2d0) },
      sunDir: { value: sunDir }
    },
    vertexShader: `varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = normalize(wp.xyz - cameraPosition); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.22, h));
        col = mix(col, topColor, smoothstep(0.16, 0.72, h));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * (pow(sd, 900.0) * 2.2 + pow(sd, 60.0) * 0.35 + pow(sd, 8.0) * 0.14);
        if (d.y < 0.0) col = mix(horizonColor, vec3(0.66,0.52,0.36), clamp(-d.y * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(470, 36, 20), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xbdd9ff, 0xb58e60, 1.12);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.5);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -78; sun.shadow.camera.right = 78;
  sun.shadow.camera.top = 78; sun.shadow.camera.bottom = -78;
  sun.shadow.camera.near = 12; sun.shadow.camera.far = 240;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.045;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9ec5ff, 0.34);
  fill.position.set(50, 35, -40);
  scene.add(fill);

  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe9c0, opacity: 0.85 }));
  spr.position.copy(sunDir).multiplyScalar(420);
  spr.scale.set(130, 130, 1);
  scene.add(spr);
}

function addDust() {
  const N = 320;
  const pos = new Float32Array(N * 3);
  const seedArr = [];
  for (let i = 0; i < N; i++) seedArr.push({ x: rand(-24, 24), y: rand(0.3, 8), z: rand(-24, 24), ph: rand(0, 6.28), sp: rand(0.2, 0.6) });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: TEX.dust, size: 0.15, transparent: true, opacity: 0.45, depthWrite: false, color: 0xf6d9ad, sizeAttenuation: true });
  dustPoints = new THREE.Points(geo, mat);
  dustPoints.frustumCulled = false;
  dustPoints.userData.seeds = seedArr;
  scene.add(dustPoints);
}

function updateDust(dt, camPos) {
  if (!dustPoints) return;
  const seeds = dustPoints.userData.seeds;
  const arr = dustPoints.geometry.attributes.position.array;
  for (let i = 0; i < seeds.length; i++) {
    const s = seeds[i];
    s.x += dt * s.sp * 0.5; s.y += Math.sin(G.time * 0.4 + s.ph) * dt * 0.12;
    let dx = ((s.x - camPos.x + 32) % 64 + 64) % 64 - 32;
    let dz = ((s.z - camPos.z + 32) % 64 + 64) % 64 - 32;
    let yy = ((s.y - 0.3) % 7.7 + 7.7) % 7.7 + 0.3;
    arr[i * 3] = camPos.x + dx;
    arr[i * 3 + 1] = yy;
    arr[i * 3 + 2] = camPos.z + dz;
  }
  dustPoints.geometry.attributes.position.needsUpdate = true;
}

function addSkyline() {
  const rng = seeded(4242);
  const merger = new MeshMerger();
  const mats = [MAT.skyline, MAT.skylineDark, MAT.skylineC];
  const plain = MAT.skylinePlain;
  for (let i = 0; i < 76; i++) {
    const ang = (i / 76) * Math.PI * 2 + rng() * 0.07;
    const rad = 104 + rng() * 58;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    const w = 9 + rng() * 10, d = 9 + rng() * 10;
    let h = 5.5 + rng() * 8;
    if (rng() < 0.22) h += 6 + rng() * 6;
    const ry = (rng() - 0.5) * 0.8;
    const mat = mats[Math.floor(rng() * mats.length)];
    merger.addBox(mat, w, h, d, x, h / 2 - 0.2, z, 0, ry, 0);
    merger.addBox(plain, w + 0.6, 0.5, d + 0.6, x, h - 0.02, z, 0, ry, 0);
    if (rng() < 0.32) {
      const r = Math.min(w, d) * 0.27;
      merger.addGeo(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), plain, x, h, z);
      merger.addGeo(new THREE.CylinderGeometry(0.09, 0.13, 1.7, 6), plain, x, h + r + 0.7, z);
    }
    if (rng() < 0.22) {
      const th = h + 6 + rng() * 7;
      const tx = x + w * 0.42, tz = z + d * 0.3;
      merger.addGeo(new THREE.CylinderGeometry(0.85, 1.2, th, 8), plain, tx, th / 2, tz);
      merger.addGeo(new THREE.CylinderGeometry(1.55, 1.2, 0.5, 8), plain, tx, th - 1.2, tz);
      merger.addGeo(new THREE.SphereGeometry(1.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), plain, tx, th, tz);
      merger.addGeo(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 6), plain, tx, th + 1.6, tz);
    }
  }
  // low ridge of dunes / far blocks behind the city
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + rng() * 0.1;
    const rad = 138 + rng() * 42;
    const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
    const w = 18 + rng() * 22, h = 6 + rng() * 12, d = 12 + rng() * 10;
    merger.addBox(matRidge(), w, h, d, x, h / 2 - 0.5, z, 0, rng() * 3, 0);
  }
  merger.build(scene, false, false);
}
let _ridgeMat = null;
function matRidge() {
  if (!_ridgeMat) _ridgeMat = new THREE.MeshStandardMaterial({ color: 0xd2b48c, roughness: 1.0 });
  return _ridgeMat;
}

function addProps() {
  // central fountain
  const fountain = createFountainProp();
  fountain.position.set(FOUNTAIN.cx, 0, FOUNTAIN.cz);
  worldGroup.add(fountain);

  // market stalls
  for (const s of STALLS) {
    const stall = createMarketStall(s.alongZ, s.variant);
    stall.position.set(s.x, 0, s.z);
    worldGroup.add(stall);
    const cx = s.x, cz = s.z, hw = s.alongZ ? 0.95 : 1.9, hd = s.alongZ ? 1.9 : 0.95;
    staticWorld.solids.push({ minX: cx - hw, maxX: cx + hw, minY: 0, maxY: 1.55, minZ: cz - hd, maxZ: cz + hd, pen: 1, penCost: 0.8, mat: 'wood' });
  }

  // awnings, poles, valances
  // B site north market awning
  addAwning(-32, 3.62, -36.75, 8.2, 2.5, MAT.awningRed, 0, 0.1);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.25, -35.7, 1.62, -35.55, 0, 0, 0, 8);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.25, -28.3, 1.62, -35.55, 0, 0, 0, 8);
  addBox(worldGroup, MAT.awningRed, 8.2, 0.3, 0.05, -32, 3.34, -35.52);
  // A site east awning
  addAwning(42.9, 3.52, -27.0, 2.4, 7.0, MAT.awningTeal, 0.11, 0);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.2, 41.85, 1.6, -31.4, 0, 0, 0, 8);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.2, 41.85, 1.6, -22.6, 0, 0, 0, 8);
  addBox(worldGroup, MAT.awningTeal, 0.05, 0.3, 7.0, 41.8, 3.2, -27.0);
  // market west awning
  addAwning(-12.85, 3.48, -1.0, 2.4, 6.0, MAT.awningRed, -0.11, 0);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.15, -11.75, 1.58, -3.6, 0, 0, 0, 8);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.15, -11.75, 1.58, 1.6, 0, 0, 0, 8);
  addBox(worldGroup, MAT.awningRed, 0.05, 0.3, 6.0, -11.7, 3.18, -1.0);
  // market east awning
  addAwning(12.85, 3.48, 9.0, 2.4, 6.0, MAT.awningTeal, 0.11, 0);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.15, 11.75, 1.58, 6.4, 0, 0, 0, 8);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.15, 11.75, 1.58, 11.6, 0, 0, 0, 8);
  addBox(worldGroup, MAT.awningTeal, 0.05, 0.3, 6.0, 11.7, 3.18, 9.0);
  // T spawn awning
  addAwning(-10.85, 3.6, 41.0, 2.4, 5.2, MAT.awningRed, -0.11, 0);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.25, -9.75, 1.62, 38.7, 0, 0, 0, 8);
  addCyl(worldGroup, MAT.pole, 0.055, 0.055, 3.25, -9.75, 1.62, 43.3, 0, 0, 0, 8);

  // lantern strings
  worldGroup.add(createLanternString(-13.9, 1.6, 13.9, 1.6, 4.9, 13, 0.75));
  worldGroup.add(createLanternString(-41.9, -27.0, -18.1, -27.0, 4.85, 11, 0.7));
  worldGroup.add(createLanternString(-11.9, 44.2, 11.9, 44.2, 4.75, 11, 0.65));
  worldGroup.add(createLanternString(-11.9, -41.2, 11.9, -41.2, 4.65, 11, 0.65));
  worldGroup.add(createLanternString(38.0, 17.0, 38.0, 29.0, 4.85, 7, 0.55));
  // V0.0.2.0 new districts: awnings, lantern strings, barrels & pottery
  addAwning(10.85, 3.48, 50.0, 2.4, 6.0, MAT.awningRed, -0.11, 0);
  worldGroup.add(createLanternString(-9, -50.4, 21, -50.4, 4.85, 11, 0.7));
  worldGroup.add(createLanternString(45.3, 13.0, 45.3, 34.0, 4.9, 8, 0.6));
  worldGroup.add(createLanternString(-15, 51.2, 14, 51.2, 4.8, 10, 0.65));
  worldGroup.add(createLanternString(-51.4, 17.0, -51.4, 32.0, 4.7, 6, 0.6));

  // barrels & pots
  addBarrels(-40.6, -36.7, [0x3d5068, 0x7a3b2a, 0x45573f]);
  addBarrels(42.6, -36.7, [0x7a3b2a, 0x3d5068]);
  addBarrels(13.1, -4.9, [0x45573f, 0x3d5068]);
  addBarrels(10.7, 44.6, [0x3d5068, 0x7a3b2a]);
  addPotCluster(-41.0, -10.6, 3, 11);
  addPotCluster(-16.5, -36.9, 3, 12);
  addPotCluster(43.0, -29.5, 2, 13);
  addPotCluster(34.1, -34.1, 3, 14);
  addPotCluster(-10.9, -42.6, 2, 15);
  addPotCluster(10.9, -42.6, 2, 16);
  addPotCluster(14.9, -34.2, 3, 17);
  addPotCluster(-12.3, 12.2, 2, 18);
  addPotCluster(10.8, 12.9, 2, 19);
  addPotCluster(43.0, 32.9, 3, 20);
  // new districts
  addBarrels(8.6, -52.2, [0x3d5068, 0x7a3b2a, 0x45573f]);
  addBarrels(52.0, 37.4, [0x7a3b2a, 0x45573f]);
  addPotCluster(-12.4, -43.4, 3, 31);
  addPotCluster(54.2, 35.4, 3, 32);
  addPotCluster(31.0, 53.2, 2, 33);
  addPotCluster(-51.4, 39.4, 2, 34);
}

/* Merge every opaque static mesh in the world by material — collapses hundreds of small prop meshes into
   one batch per material, which is the single biggest draw-call saver (shadows included). Transparent meshes
   and vertex-coloured meshes are left alone so their sorting / colouring stays intact. */
function mergeStaticWorld(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const victims = [];
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.material || o.userData.noMerge) return;
    const mat = o.material;
    if (Array.isArray(mat) || mat.transparent || mat.vertexColors) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position.array;
    const nor = g.attributes.normal.array;
    const uv = g.attributes.uv ? g.attributes.uv.array : null;
    const n = pos.length / 3;
    let b = buckets.get(mat);
    if (!b) { b = { pos: [], nor: [], uv: [], cast: false, receive: false }; buckets.set(mat, b); }
    for (let i = 0; i < pos.length; i++) b.pos.push(pos[i]);
    for (let i = 0; i < nor.length; i++) b.nor.push(nor[i]);
    if (uv) for (let i = 0; i < n * 2; i++) b.uv.push(uv[i] || 0);
    else for (let i = 0; i < n * 2; i++) b.uv.push(0);
    b.cast = b.cast || o.castShadow; b.receive = b.receive || o.receiveShadow;
    g.dispose();
    victims.push(o);
  });
  for (const o of victims) if (o.parent) o.parent.remove(o);
  // drop groups that are now empty
  const empties = [];
  root.traverse(o => { if (o !== root && o.isGroup && o.children.length === 0) empties.push(o); });
  for (const o of empties) if (o.parent) o.parent.remove(o);
  for (const [mat, b] of buckets) {
    if (!b.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
}

function buildWorld() {
  worldGroup = new THREE.Group();
  scene.add(worldGroup);
  staticWorld.solids = [];
  const solids = staticWorld.solids;

  // outer desert ground
  const desertMat = new THREE.MeshStandardMaterial({ color: 0xc7a274, roughness: 1.0 });
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(820, 820), desertMat);
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.04; outer.receiveShadow = true;
  scene.add(outer);

  // map floor with detailed tiling
  const reps = GW * TILE / 4;
  const floorTex = TEX.floor.clone(); floorTex.needsUpdate = true; floorTex.repeat.set(reps, reps);
  const floorBump = TEX.floorBump.clone(); floorBump.needsUpdate = true; floorBump.repeat.set(reps, reps);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, bumpMap: floorBump, bumpScale: 0.045, roughness: 0.96 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GW * TILE, GH * TILE), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.0; floor.receiveShadow = true;
  worldGroup.add(floor);

  // boundary walls (merged by material for performance)
  const grid = staticWorld.grid;
  const isBoundary = (c, r) => {
    if (c < 0 || r < 0 || c >= GW || r >= GH) return false;
    if (grid[r][c] !== 0) return false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const nc = c + dc, nr = r + dr;
      if (nc >= 0 && nr >= 0 && nc < GW && nr < GH && grid[nr][nc] !== 0) return true;
    }
    return false;
  };
  const mergers = { wall: new MeshMerger(), base: new MeshMerger(), cap: new MeshMerger() };
  for (let r = 0; r < GH; r++) {
    let c = 0;
    while (c < GW) {
      if (!isBoundary(c, r)) { c++; continue; }
      let c0 = c; while (c < GW && isBoundary(c, r)) c++;
      const c1 = c - 1;
      let s = c0;
      while (s <= c1) {
        const maxLen = 2 + Math.floor(hash2(s * 1.37, r * 2.11) * 3);
        const e = Math.min(c1, s + maxLen - 1);
        const hv = hash2(s * 1.93 + 0.7, r * 3.17 + 0.2);
        const h = 5.4 + (hv > 0.72 ? 1.55 : (hv > 0.42 ? 0.6 : 0));
        const mat = hv > 0.6 ? MAT.wallB : (hv < 0.22 ? MAT.wallC : MAT.wallA);
        addWallChunk(s, e, r, h, mat, solids, mergers);
        s = e + 1;
      }
    }
  }
  mergers.wall.build(worldGroup, true, true);
  mergers.base.build(worldGroup, false, true);
  mergers.cap.build(worldGroup, true, false);

  // gateways
  for (const g of GATEWAYS) addGateway(g.x, g.z, g.span, solids);

  // crates & props
  for (const p of CRATE_PAIRS) addCratePair(p, solids);
  CRATE_SINGLES.forEach(([c, r], i) => addCrateSingle(c, r, i, solids));
  addProps();

  // site floor decals
  const aP = tileCenter(...PLANT_TILES.A), bP = tileCenter(...PLANT_TILES.B);
  addGroundDecal(TEX.siteA, aP.x, aP.z, 9.2, 0.0, 0.78);
  addGroundDecal(TEX.siteB, bP.x, bP.z, 9.2, 0.0, 0.78);

  // wall signs, banners, rugs, windows
  const reserved = new Set();
  const key = (c, r) => c + ',' + r;
  addWallPlane(TEX.signA, tileEdgeX(39) + 0.045, 3.05, tileCenter(0, 13).z, 2.8, 2.8, Math.PI / 2);
  reserved.add(key(38, 13));
  addWallPlane(TEX.signB, tileEdgeX(19) - 0.045, 3.05, tileCenter(0, 13).z, 2.8, 2.8, -Math.PI / 2);
  reserved.add(key(19, 13));
  addWallPlane(TEX.bannerCT, 0, 3.15, tileEdgeZ(6) + 0.045, 2.2, 3.5, 0);
  reserved.add(key(27, 5)); reserved.add(key(28, 5));
  addWallPlane(TEX.bannerT, 0, 3.15, tileEdgeZ(51) - 0.045, 2.2, 3.5, Math.PI);
  reserved.add(key(27, 51)); reserved.add(key(28, 51));
  addWallPlane(TEX.rugA, tileEdgeX(7) + 0.045, 2.8, tileCenter(0, 14).z, 1.3, 2.5, Math.PI / 2);
  reserved.add(key(6, 14));
  addWallPlane(TEX.rugB, tileEdgeX(21) + 0.045, 2.75, tileCenter(0, 30).z, 1.3, 2.5, Math.PI / 2);
  reserved.add(key(20, 30));
  addWallPlane(TEX.rugA, tileCenter(35, 0).x, 2.85, tileEdgeZ(7) + 0.045, 1.3, 2.5, 0);
  reserved.add(key(35, 6));
  addWallPlane(TEX.rugB, tileCenter(43, 0).x, 2.95, tileEdgeZ(9) + 0.045, 1.35, 2.6, 0);
  reserved.add(key(43, 8));
  addWallPlane(TEX.rugB, tileEdgeX(50) - 0.045, 2.75, tileCenter(0, 14).z, 1.25, 2.4, -Math.PI / 2);
  reserved.add(key(50, 14));
  // central mid divider (blocks the spawn-to-spawn sightline): hang rugs on both faces
  addWallPlane(TEX.rugA, -5.0, 2.7, tileEdgeZ(24) + 0.045, 1.6, 2.8, 0);
  addWallPlane(TEX.rugB, 5.0, 2.7, tileEdgeZ(24) + 0.045, 1.6, 2.8, 0);
  addWallPlane(TEX.rugB, -5.0, 2.7, tileEdgeZ(22) - 0.045, 1.6, 2.8, Math.PI);
  addWallPlane(TEX.rugA, 5.0, 2.7, tileEdgeZ(22) - 0.045, 1.6, 2.8, Math.PI);
  reserved.add(key(27, 23)); reserved.add(key(28, 23)); reserved.add(key(27, 22)); reserved.add(key(28, 22));
  // ---- V0.0.2.0 new districts: banners & rugs ----
  addWallPlane(TEX.bannerCT, 0, 3.2, tileEdgeZ(1) + 0.045, 2.6, 3.8, 0);              // CT 北庭院入口
  reserved.add(key(27, 0)); reserved.add(key(28, 0));
  addWallPlane(TEX.rugB, tileCenter(52, 0).x, 2.8, tileEdgeZ(46) - 0.045, 1.6, 2.8, Math.PI);   // A 侧庭院南墙
  reserved.add(key(52, 46));
  addWallPlane(TEX.rugA, tileCenter(27, 0).x, 2.9, tileEdgeZ(55) - 0.045, 2.2, 3.0, Math.PI);   // T 南巷南墙
  reserved.add(key(27, 55)); reserved.add(key(28, 55));
  addWallPlane(TEX.rugB, tileEdgeX(2) + 0.045, 2.7, tileCenter(0, 39).z, 1.5, 2.7, Math.PI / 2); // B 后巷西墙
  reserved.add(key(1, 39));

  // District signage is decorative; nav, collision and interaction volumes do not change.
  const districtSigns = [
    ['NORTH COURT', '01 / CT LINK', '#8bc9e2', 0, tileEdgeZ(1) + 0.06, 0],
    ['EAST COURT', '02 / A LINK', '#e7ae74', tileCenter(52, 0).x, tileEdgeZ(46) - 0.06, Math.PI],
    ['SOUTH MARKET', '03 / T LINK', '#e7ae74', tileCenter(27, 0).x, tileEdgeZ(55) - 0.06, Math.PI],
    ['WEST ALLEY', '04 / B LINK', '#8bc9e2', tileEdgeX(2) + 0.06, tileCenter(0, 39).z, Math.PI / 2]
  ];
  for (const [title, sub, accent, x, z, yaw] of districtSigns) {
    const tex = canvasTex(256, 80, (ctx, w, h) => {
      ctx.fillStyle = '#24353a'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbb58b'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = accent; ctx.fillRect(13, 15, 5, 50);
      ctx.font = 'bold 24px sans-serif'; ctx.fillText(title, 27, 37, w - 42);
      ctx.fillStyle = '#eadfc7'; ctx.font = '15px sans-serif'; ctx.fillText(sub, 29, 61);
    }, { repeat: false });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.73), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
    plate.position.set(x, 1.32, z); plate.rotation.y = yaw;
    worldGroup.add(plate);
  }

  // These canvas textures paint every pixel. Opaque windows now batch with world geometry.
  const winMats = [
    new THREE.MeshStandardMaterial({ map: TEX.windowBlue, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: TEX.windowWood, roughness: 0.85 })
  ];
  const trimMerger = new MeshMerger();
  let winCount = 0;
  const dirs = [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]];
  for (let r = 1; r < GH - 1 && winCount < 64; r++) {
    for (let c = 0; c < GW - 1 && winCount < 64; c++) {
      if (grid[r][c] !== 0 || reserved.has(key(c, r))) continue;
      if (hash2(c * 4.13 + 0.3, r * 6.71 + 0.9) > 0.48) continue;
      const cc = tileCenter(c, r);
      let nearGate = false;
      for (const g of GATEWAYS) if (Math.abs(g.x - cc.x) < g.span / 2 + 1.2 && Math.abs(g.z - cc.z) < 2.4) { nearGate = true; break; }
      if (nearGate) continue;
      for (const [dc, dr, ry] of dirs) {
        if (grid[r + dr][c + dc] !== 1) continue;
        const fx = cc.x + dc * (TILE / 2 + 0.035), fz = cc.z + dr * (TILE / 2 + 0.035);
        const mat = winMats[hash2(c * 2.1, r * 1.7) > 0.5 ? 0 : 1];
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.58), mat);
        m.position.set(fx, 3.12, fz); m.rotation.y = ry;
        worldGroup.add(m);
        const sx = dc !== 0 ? 0.17 : 1.34, sz = dc !== 0 ? 1.34 : 0.17;
        trimMerger.addBox(MAT.trimLight, sx, 0.11, sz, fx + dc * 0.06, 2.31, fz + dr * 0.06);
        trimMerger.addBox(MAT.trim, sx, 0.13, sz, fx + dc * 0.05, 3.95, fz + dr * 0.05);
        // Recess frame, side reveals and occasional paired metal shutter grips.
        for (const side of [-1, 1]) {
          const px = fx + dc * 0.035 + dr * side * 0.59;
          const pz = fz + dr * 0.035 - dc * side * 0.59;
          trimMerger.addBox(MAT.trimLight, dc ? 0.12 : 0.10, 1.58, dc ? 0.10 : 0.12, px, 3.12, pz);
          if ((c + r) % 4 === 0) {
            trimMerger.addBox(MAT.pole, dc ? 0.11 : 0.055, 0.36, dc ? 0.055 : 0.11,
              fx + dc * 0.07 + dr * side * 0.32, 3.02, fz + dr * 0.07 - dc * side * 0.32);
          }
        }
        reserved.add(key(c, r));
        winCount++;
        break;
      }
    }
  }
  trimMerger.build(worldGroup, true, false);

  // palms outside the walls
  addPalm(-58, -38, 15.0, 1.55);
  addPalm(57, -34, 15.8, 1.6);
  addPalm(59, 20, 13.6, 1.45);
  addPalm(-59, 32, 14.4, 1.5);
  addPalm(16, 58, 15.2, 1.55);
  addPalm(-22, 59, 13.8, 1.45);
  addPalm(-60, -4, 13.2, 1.4);
  addPalm(60, 6, 14.2, 1.5);
  addPalm(-8, -58, 14.0, 1.45);
  addPalm(63, 44, 15.2, 1.5);
  addPalm(-63, -46, 14.6, 1.48);
  addPalm(44, 62, 15.5, 1.52);
  addPalm(-46, 62, 14.2, 1.45);
  addPalm(63, -50, 14.8, 1.5);

  addSkyline();
  addSkyAndLights();
  addDust();
  buildMinimapBase();
  // performance: batch the static props by material (750+ meshes → ~1 batch per material)
  mergeStaticWorld(worldGroup);
}

/* ---------------- minimap base image ---------------- */
function buildMinimapBase() {
  const S = 720, cell = S / GW;
  const cvs = makeCanvas(S, S);
  const ctx = cvs.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
    const t = staticWorld.grid[r][c];
    if (t === 1) {
      const g = 46 + Math.floor(hash2(c, r) * 10);
      ctx.fillStyle = `rgb(${g},${g + 18},${g + 30})`;
      ctx.fillRect(c * cell, r * cell, cell + 0.6, cell + 0.6);
    } else if (t === 2) {
      ctx.fillStyle = '#6b5e4c';
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    } else if (t === 3) {
      ctx.fillStyle = '#3f8397';
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    } else if (t === 4) {
      ctx.fillStyle = '#8a5c34';
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 1;
  for (let i = 0; i <= GW; i += 3) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
  }
  for (const [site, letter, color] of [['A', 'A', '#ffbd6b'], ['B', 'B', '#ff9a5c']]) {
    const [pc, pr] = PLANT_TILES[site];
    const px = (pc + 0.5) * cell, py = (pr + 0.5) * cell;
    const rad = cell * 4.0;
    ctx.strokeStyle = color; ctx.globalAlpha = 0.85; ctx.lineWidth = 4;
    ctx.setLineDash([11, 8]);
    ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.15; ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.95; ctx.fillStyle = color;
    ctx.font = `900 ${Math.floor(cell * 2.9)}px Arial Black, Impact, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(letter, px, py + 1);
    ctx.globalAlpha = 1;
  }
  ctx.font = `700 ${Math.floor(cell * 0.86)}px Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(110,210,255,.82)'; ctx.fillText('CT SPAWN', (27.5) * cell, 9.6 * cell);
  ctx.fillStyle = 'rgba(255,154,92,.82)'; ctx.fillText('T SPAWN', (27.5) * cell, 48.4 * cell);
  ctx.fillStyle = 'rgba(255,255,255,.4)';
  ctx.font = `700 ${Math.floor(cell * 0.62)}px Consolas, monospace`;
  ctx.fillText('MARKET', 28 * cell, 29.3 * cell);
  ctx.save(); ctx.translate(41.3 * cell, 31.0 * cell); ctx.rotate(-Math.PI / 2); ctx.fillText('A LONG', 0, 0); ctx.restore();
  ctx.save(); ctx.translate(9.5 * cell, 36.0 * cell); ctx.rotate(-Math.PI / 2); ctx.fillText('B TUNNELS', 0, 0); ctx.restore();
  // V0.0.2.0 new districts
  ctx.fillStyle = 'rgba(110,210,255,.5)';
  ctx.fillText('CT YARD', 31.5 * cell, 3.4 * cell);
  ctx.fillStyle = 'rgba(255,255,255,.36)';
  ctx.fillText('S LANE', 27 * cell, 52.3 * cell);
  ctx.save(); ctx.translate(52.8 * cell, 36.5 * cell); ctx.rotate(-Math.PI / 2); ctx.fillText('A YARD', 0, 0); ctx.restore();
  ctx.save(); ctx.translate(3.6 * cell, 38.5 * cell); ctx.rotate(-Math.PI / 2); ctx.fillText('B ALLEY', 0, 0); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, S - 2, S - 2);
  minimapBase = cvs;
}

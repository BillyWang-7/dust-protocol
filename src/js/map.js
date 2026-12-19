/* ============================================================
   DUST PROTOCOL — map grid, collision, navigation & 3D world
   ============================================================ */
let minimapBase = null;
let dustPoints = null;

/* ---------------- grid ---------------- */
function buildGrid() {
  const grid = Array.from({ length: GH }, () => new Array(GW).fill(0));
  for (const [c0, r0, c1, r1] of FLOOR_RECTS)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = 1;
  for (const [c,r] of MASONRY_DIVIDERS) grid[r][c]=0;
  for (const p of CRATE_PAIRS) for (const [c, r] of p.tiles) grid[r][c] = 2;
  for (const [c, r] of CRATE_SINGLES) grid[r][c] = 2;
  for (const [c, r] of FOUNTAIN.tiles) grid[r][c] = 3;
  for (const s of STALLS) for (const [c, r] of s.tiles) grid[r][c] = 4;
  staticWorld.grid = grid;
  staticWorld.wallTops = new Float32Array(GW * GH);
  staticWorld.solids = [];
  staticWorld.hitGrid = null;
  staticWorld.floorTiles = [];
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) if (grid[r][c] === 1) staticWorld.floorTiles.push({ c, r });
  staticWorld.crateDefs = { pairs: CRATE_PAIRS, singles: CRATE_SINGLES };
  buildBlockers();
  buildTerrainSupports();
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
    if (b.minX !== undefined) { minX = b.minX; maxX = b.maxX; minZ = b.minZ; maxZ = b.maxZ; }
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
const PATH_DIRS = [[1,0],[-1,0],[0,1],[0,-1]];
function findPath(sc, sr, gc, gr) {
  if (!Number.isInteger(sc)||!Number.isInteger(sr)||!Number.isInteger(gc)||!Number.isInteger(gr)||
      isBlocked(sc, sr) || isBlocked(gc, gr)) return null;
  if (sc===gc && sr===gr) return [];
  const start=sr*GW+sc, goal=gr*GW+gc, size=GW*GH;
  const costs=new Int16Array(size), prior=new Int16Array(size);
  costs.fill(-1);costs[start]=0;prior[start]=-1;
  const heap=[];
  let seq=0;
  const less=(a,b)=>a.f<b.f || (a.f===b.f&&a.id<b.id);
  function push(k,g,f){
    const node={k,g,f,id:seq++};let i=heap.length;heap.push(node);
    while(i>0){const p=(i-1)>>1;if(!less(node,heap[p]))break;heap[i]=heap[p];i=p;}
    heap[i]=node;
  }
  function pop(){
    const head=heap[0],last=heap.pop();
    if(heap.length){
      let i=0;
      while(i*2+1<heap.length){
        let kid=i*2+1;
        if(kid+1<heap.length&&less(heap[kid+1],heap[kid]))kid++;
        if(!less(heap[kid],last))break;
        heap[i]=heap[kid];i=kid;
      }
      heap[i]=last;
    }
    return head;
  }
  const h=(c,r)=>Math.abs(gc-c)+Math.abs(gr-r);
  push(start,0,h(sc,sr));
  while(heap.length){
    const {k,g}=pop();
    if(g!==costs[k])continue;
    if(k===goal){
      const out=[];let at=goal;
      while(at!==start){out.push({c:at%GW,r:Math.floor(at/GW)});at=prior[at];}
      return out.reverse();
    }
    const c=k%GW,r=Math.floor(k/GW),ng=g+1;
    for(const [dc,dr] of PATH_DIRS){
      const nc=c+dc,nr=r+dr;
      if(isBlocked(nc,nr))continue;
      const nk=nr*GW+nc;
      if(costs[nk]>=0&&costs[nk]<=ng)continue;
      costs[nk]=ng;prior[nk]=k;
      push(nk,ng,ng+h(nc,nr));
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
  c=Math.round(clamp(c,0,GW-1));r=Math.round(clamp(r,0,GH-1));
  if(isFloor(c,r))return {c,r};
  let best=null,bestSq=Infinity;
  const limit=Math.max(GW,GH);
  for(let rad=1;rad<limit && rad*rad<=bestSq;rad++){
    for(let dr=-rad;dr<=rad;dr++) for(let dc=-rad;dc<=rad;dc++){
      if(Math.abs(dc)!==rad && Math.abs(dr)!==rad)continue;
      const nc=c+dc,nr=r+dr,sq=dc*dc+dr*dr;
      if(sq>=bestSq||!isFloor(nc,nr))continue;
      best={c:nc,r:nr};bestSq=sq;
    }
  }
  return best || {c:SPAWN_TILES.CT[0][0],r:SPAWN_TILES.CT[0][1]};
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
function wallTopAt(c,r) {
  if(c<0||r<0||c>=GW||r>=GH) return WALL_H;
  return staticWorld.wallTops?.[r*GW+c] || WALL_H;
}
function physicalBlockedAt(x, z, r = 0.06, y = 0) {
  if (staticWorld.solids.length) {
    for(const s of gatherWorldShapes(x-r,z-r,x+r,z+r)) {
      if(x+r<s.minX||x-r>s.maxX||z+r<s.minZ||z-r>s.maxZ||y+r<s.minY||y-r>s.maxY)continue;
      if(s.kind==='frustum'){
        if(s.planes.every(([nx,ny,nz,k])=>nx*(x-s.x)+ny*(y-s.minY)+nz*(z-s.z) < k+r))return true;
      } else if(s.kind==='round'){
        const dr=Math.max(0,Math.hypot(x-s.x,z-s.z)-s.r);
        const dy=y-clamp(y,s.minY,s.maxY);
        if(dr*dr+dy*dy<r*r)return true;
      } else if(s.pitch) {
        const dx=x-s.x, dy=y-s.y, dz=z-s.z;
        const ly=s.pc*dy+s.ps*dz, lz=s.pc*dz-s.ps*dy;
        const px=dx-clamp(dx,-s.hw,s.hw), py=ly-clamp(ly,-s.hh,s.hh), pz=lz-clamp(lz,-s.hd,s.hd);
        if(px*px+py*py+pz*pz<r*r)return true;
      } else {
        const lx=s.yaw?s.c*(x-s.x)-s.s*(z-s.z):x, lz=s.yaw?s.s*(x-s.x)+s.c*(z-s.z):z;
        const dx=lx-clamp(lx,s.yaw?-s.hw:s.minX,s.yaw?s.hw:s.maxX);
        const dz=lz-clamp(lz,s.yaw?-s.hd:s.minZ,s.yaw?s.hd:s.maxZ);
        const dy=y-clamp(y,s.minY,s.maxY);
        if(dx*dx+dy*dy+dz*dz<r*r)return true;
      }
    }
    return false;
  }

  const tx0=Math.floor((x-r)/TILE+HALF_W), tx1=Math.floor((x+r)/TILE+HALF_W);
  const tz0=Math.floor((z-r)/TILE+HALF_H), tz1=Math.floor((z+r)/TILE+HALF_H);
  for(let tr=tz0;tr<=tz1;tr++) for(let tc=tx0;tc<=tx1;tc++){
    if(tileAt(tc,tr)!==0 || y>=wallTopAt(tc,tr)-.05) continue;
    const bx=tileEdgeX(tc),bz=tileEdgeZ(tr);
    const dx=x-clamp(x,bx,bx+TILE),dz=z-clamp(z,bz,bz+TILE);
    if(dx*dx+dz*dz<=r*r) return true;
  }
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
        if (y >= blockerTop(b) - 0.05) continue;      // flying above this obstacle
        if (pointInBlocker(b, x, z, r)) return true;
      }
    }
    return false;
  }
  for (let i = 0; i < blockers.length; i++) {
    const b = blockers[i];
    if (y >= blockerTop(b) - 0.05) continue;
    if (pointInBlocker(b, x, z, r)) return true;
  }
  return false;
}

// Highest obstacle top under a point (0 on open floor; WALL_H inside a wall tile) — lets grenades land on crate tops.
const terrainRises = [];
function buildTerrainSupports() {
  terrainRises.length=0;
  for(const def of TERRAIN_RISES) {
    const minX=tileEdgeX(def.c0),maxX=tileEdgeX(def.c1+1),minZ=tileEdgeZ(def.r0),maxZ=tileEdgeZ(def.r1+1);
    const rise=def.rise,k=rise/def.slopeRun,scale=Math.hypot(1,k);
    const planes=[[0,1,0,rise],[0,-1,0,0],[-k/scale,1/scale,0,0],[k/scale,1/scale,0,k*(maxX-minX)/scale],
      [0,1/scale,-k/scale,0],[0,1/scale,k/scale,k*(maxZ-minZ)/scale]];
    terrainRises.push({...def,minX,maxX,minZ,maxZ,minY:0,maxY:rise,kind:'frustum',x:minX,z:minZ,planes,mat:'stone',isTerrain:true});
  }
}
function terrainHeightAt(x,z) {
  let best=0;
  for(const t of terrainRises) {
    const inset=Math.min(x-t.minX,t.maxX-x,z-t.minZ,t.maxZ-z);
    if(inset>0)best=Math.max(best,Math.min(t.rise,t.rise*inset/t.slopeRun));
  }
  return best;
}

function groundHeightAt(x, z) {
  const cc = Math.floor(x / TILE + HALF_W), rr = Math.floor(z / TILE + HALF_H);
  if (tileAt(cc, rr) === 0) return wallTopAt(cc, rr);
  const grid = staticWorld.blockerGrid;
  if (!grid) return terrainHeightAt(x,z);
  const list = grid[rr * GW + cc];
  if (!list) return terrainHeightAt(x,z);
  const blockers = staticWorld.blockers;
  let h = terrainHeightAt(x,z);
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

function moveGroundedEntity(pos,dx,dz,radius) {
  const hit=moveEntity(pos,dx,dz,radius);
  pos.y=terrainHeightAt(pos.x,pos.z);
  return hit;
}

/* ---------------- line of sight & smoke ---------------- */
function smokeBlockingRadius(s) {
  const ramp = clamp(s.t / 0.9, 0, 1);
  const clear = clamp((s.dur - s.t) / 1.35, 0, 1);
  const growth = ramp * ramp * (3 - 2 * ramp);
  return s.t > 0.22 && clear > 0.06 ? s.radius * growth * Math.sqrt(clear) : 0;
}
function smokeBreachRadius(s) {
  const b=s.breach;
  if (!b) return 0;
  const age=s.t-b.at;
  const fade=clamp((1.45-age)/.69,0,1);
  return b.r*fade*fade*(3-2*fade);
}
function smokePointInBreach(s,x,z,opening=smokeBreachRadius(s)) {
  return opening>0 && (x-s.breach.x)**2+(z-s.breach.z)**2<=opening*opening;
}
function smokeBlocksPoint(x, z) {
  for (const s of smokes) {
    const radius = smokeBlockingRadius(s);
    const dx = x - s.pos.x, dz = z - s.pos.z;
    if (dx * dx + dz * dz < radius * radius && !smokePointInBreach(s,x,z) && losClear(s.pos.x, s.pos.z, x, z, true)) return true;
  }
  return false;
}
function smokeBlocksSeg(x1, z1, x2, z2) {
  const vx = x2 - x1, vz = z2 - z1;
  const len2 = vx * vx + vz * vz || 1;
  for (const s of smokes) {
    const radius = smokeBlockingRadius(s);
    if (!radius) continue;
    const t = clamp(((s.pos.x - x1) * vx + (s.pos.z - z1) * vz) / len2, 0, 1);
    const px = x1 + vx * t, pz = z1 + vz * t;
    const dx = px - s.pos.x, dz = pz - s.pos.z;
    if (dx * dx + dz * dz >= radius * radius) continue;
    const opening=smokeBreachRadius(s);
    if (!opening) {
      if (losClear(s.pos.x, s.pos.z, px, pz, true)) return true;
      continue;
    }
    // A circular cutout is convex: if both ends of the cloud chord are inside it, the full ray clears.
    const centerT=((s.pos.x-x1)*vx+(s.pos.z-z1)*vz)/len2;
    const ex=s.pos.x-x1-vx*centerT,ez=s.pos.z-z1-vz*centerT;
    const half=Math.sqrt(Math.max(0,radius*radius-ex*ex-ez*ez)/len2);
    const lo=clamp(centerT-half,0,1),hi=clamp(centerT+half,0,1);
    for(const q of [lo+(hi-lo)*.04,(lo+hi)*.5,hi-(hi-lo)*.04]){
      const x=x1+vx*q,z=z1+vz*q;
      if(!smokePointInBreach(s,x,z,opening) && losClear(s.pos.x,s.pos.z,x,z,true)) return true;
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
  return { t, tmax, normal, enteredAt:tmin };
}

function rayCylinder(ox, oy, oz, dx, dy, dz, cx, cz, r, yMin, yMax) {
  const x=ox-cx,z=oz-cz,a=dx*dx+dz*dz;
  let best=null;
  function hit(t, nx, ny, nz) {
    if(t>.000001&&(!best||t<best.t))best={t,normal:new THREE.Vector3(nx,ny,nz).normalize()};
  }
  if(a>1e-9){
    const b=x*dx+z*dz,dis=b*b-a*(x*x+z*z-r*r);
    if(dis>=0){
      const q=Math.sqrt(dis);
      for(const t of [(-b-q)/a,(-b+q)/a]){
        const y=oy+dy*t;
        if(y>=yMin && y<=yMax)hit(t,(x+dx*t)/r,0,(z+dz*t)/r);
      }
    }
  }
  if(Math.abs(dy)>1e-9){
    const test=(y,ny)=>{
      const t=(y-oy)/dy,px=x+dx*t,pz=z+dz*t;
      if(px*px+pz*pz<=r*r)hit(t,0,ny,0);
    };
    test(yMin,-1);test(yMax,1);
  }
  return best;
}

// Build the projectile shape at the same dimensions, center and yaw as its visible box.
function addWorldBoxShape(solids,w,h,d,x,y,z,yaw=0,pen=0,penCost=.8,mat='stone') {
  const hw=w/2, hh=h/2, hd=d/2, c=Math.cos(yaw), s=Math.sin(yaw);
  const ax=Math.abs(c)*hw+Math.abs(s)*hd, az=Math.abs(s)*hw+Math.abs(c)*hd;
  solids.push({kind:'box',minX:x-ax,maxX:x+ax,minY:y-hh,maxY:y+hh,minZ:z-az,maxZ:z+az,
    x,y,z,hw,hh,hd,c,s,yaw,pen,penCost,mat});
}
// Awnings tilt about X. The local frame keeps their narrow silhouette and gives
// throwables the real slope normal instead of a flat rectangular cap.
function addPitchedWorldBox(solids,w,h,d,x,y,z,pitch,pen=0,penCost=.8,mat='stone'){
  const hw=w/2,hh=h/2,hd=d/2,pc=Math.cos(pitch),ps=Math.sin(pitch);
  const ay=Math.abs(pc)*hh+Math.abs(ps)*hd,az=Math.abs(ps)*hh+Math.abs(pc)*hd;
  solids.push({kind:'box',minX:x-hw,maxX:x+hw,minY:y-ay,maxY:y+ay,minZ:z-az,maxZ:z+az,
    x,y,z,hw,hh,hd,pc,ps,pitch,pen,penCost,mat});
}
function addWorldRoundShape(solids,r,low,high,x,z,mat='stone') {
  solids.push({kind:'round',r,x,z,minX:x-r,maxX:x+r,minY:low,maxY:high,minZ:z-r,maxZ:z+r,mat,pen:0,penCost:.8});
}
// Within each interval the closest point on a box uses a fixed set of faces.
// Solve the sphere contact there; unlike an expanded rectangle, its corners are rounded.
function rayRoundedBox(ox,oy,oz,dx,dy,dz,minX,minY,minZ,maxX,maxY,maxZ,r) {
  const broad=rayAABB(ox,oy,oz,dx,dy,dz,minX-r,minY-r,minZ-r,maxX+r,maxY+r,maxZ+r);
  if(!broad) return null;
  const o=[ox,oy,oz], d=[dx,dy,dz], low=[minX,minY,minZ], hi=[maxX,maxY,maxZ];
  const breaks=[broad.t,broad.tmax];
  for(let j=0;j<3;j++) if(Math.abs(d[j])>1e-9){
    const a=(low[j]-o[j])/d[j],b=(hi[j]-o[j])/d[j];
    if(a>broad.t&&a<broad.tmax)breaks.push(a);
    if(b>broad.t&&b<broad.tmax)breaks.push(b);
  }
  breaks.sort((a,b)=>a-b);
  for(let i=1;i<breaks.length;i++){
    const start=breaks[i-1], len=breaks[i]-start, mid=start+len*.5;
    let A=0,B=0,C=-r*r;
    for(let j=0;j<3;j++){
      const at=o[j]+d[j]*mid;
      const f=at<low[j]?low[j]:at>hi[j]?hi[j]:null;
      if(f!==null){
        const e=o[j]+d[j]*start-f;
        A+=d[j]*d[j]; B+=e*d[j]; C+=e*e;
      }
    }
    if (A<1e-12 || B>=0) continue;
    const dis=B*B-A*C;
    if(dis<0)continue;
    const dt=Math.abs(C)<1e-10?0:C/(-B+Math.sqrt(dis));
    if(dt < -1e-6 || dt > len+1e-6)continue;
    const t=start+Math.max(dt,0);
    const x=ox+t*dx,y=oy+t*dy,z=oz+t*dz;
    const normal = new THREE.Vector3(x-clamp(x,minX,maxX),y-clamp(y,minY,maxY),z-clamp(z,minZ,maxZ)).normalize();
    if(normal.x*dx+normal.y*dy+normal.z*dz < -1e-7) return {t,tmax:t,normal,enteredAt:t};
  }
  return null;
}
let worldShapeStampId=0;
function gatherWorldShapes(minX,minZ,maxX,maxZ) {
  const all=staticWorld.solids, grid=staticWorld.hitGrid;
  if(!grid)return all;
  const c0=Math.max(0,Math.floor(minX/TILE+HALF_W)),c1=Math.min(GW-1,Math.floor(maxX/TILE+HALF_W));
  const r0=Math.max(0,Math.floor(minZ/TILE+HALF_H)),r1=Math.min(GH-1,Math.floor(maxZ/TILE+HALF_H));
  if(c1<c0||r1<r0||(c1-c0+1)*(r1-r0+1)>36)return all;
  const list=[], stamp=++worldShapeStampId;
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
    const row=grid[r*GW+c];
    if(!row)continue;
    for(const i of row){
      const shape=all[i]; if(shape.stamp===stamp)continue;
      shape.stamp=stamp;list.push(shape);
    }
  }
  return list;
}
function addWorldFrustumShape(solids,rt,rb,h,n,x,y,z,mat) {
  const r=Math.max(rt,rb), minY=y-h/2, cap=Math.cos(Math.PI/n);
  const slope=(rb-rt)*cap/h, norm=Math.hypot(1,slope);
  const planes=[[0,1,0,h],[0,-1,0,0]];
  for(let i=0;i<n;i++){
    const a=(i+.5)*Math.PI*2/n;
    planes.push([Math.sin(a)/norm,slope/norm,Math.cos(a)/norm,rb*cap/norm]);
  }
  solids.push({kind:'frustum',r,x,z,minX:x-r,maxX:x+r,minY,maxY:y+h/2,minZ:z-r,maxZ:z+r,mat,pen:0,penCost:.8,planes});
}
function rayFrustum(s,o,d,r) {
  let t0=-Infinity,t1=Infinity,entry=null;
  for(const plane of s.planes){
    const [nx,ny,nz,k]=plane;
    const over = nx*(o.x-s.x)+ny*(o.y-s.minY)+nz*(o.z-s.z)-k-r;
    const dn=nx*d.x+ny*d.y+nz*d.z;
    if(Math.abs(dn)<1e-9){if(over>0)return null;continue;}
    const t=-over/dn;
    if(dn<0){if(t>t0){t0=t;entry=plane;}}else if(t<t1)t1=t;
    if(t1<t0)return null;
  }
  return entry&&t1>=0 ? {t:Math.max(0,t0),tmax:t1,enteredAt:t0,
    normal:new THREE.Vector3(entry[0],entry[1],entry[2])} : null;
}
function rayWorldShape(s,origin,dir,radius) {
  if(s.kind==='frustum') return rayFrustum(s,origin,dir,radius);
  if (s.kind==='round') return rayCylinder(origin.x,origin.y,origin.z,dir.x,dir.y,dir.z,
    s.x,s.z,s.r+radius,s.minY-radius,s.maxY+radius);
  const box=radius?rayRoundedBox:rayAABB;
  if (s.pitch) {
    const y=origin.y-s.y,z=origin.z-s.z;
    const hit=box(origin.x-s.x,s.pc*y+s.ps*z,s.pc*z-s.ps*y,
      dir.x,s.pc*dir.y+s.ps*dir.z,s.pc*dir.z-s.ps*dir.y,-s.hw,-s.hh,-s.hd,s.hw,s.hh,s.hd,radius);
    if(hit){
      const {y,z}=hit.normal;
      hit.normal.y=s.pc*y-s.ps*z;
      hit.normal.z=s.ps*y+s.pc*z;
    }
    return hit;
  }
  if (!s.yaw) return box(origin.x,origin.y,origin.z,dir.x,dir.y,dir.z,
    s.minX,s.minY,s.minZ,s.maxX,s.maxY,s.maxZ,radius);
  const x=origin.x-s.x,z=origin.z-s.z;
  const hit=box(s.c*x-s.s*z, origin.y-s.y, s.s*x+s.c*z,
    s.c*dir.x-s.s*dir.z,dir.y,s.s*dir.x+s.c*dir.z,-s.hw,-s.hh,-s.hd,s.hw,s.hh,s.hd,radius);
  if(hit){
    const {x,z}=hit.normal;
    hit.normal.x=s.c*x+s.s*z;
    hit.normal.z=-s.s*x+s.c*z;
  }
  return hit;
}

// Returns nearest world hit with penetration metadata (t / tmax / normal / solid).
// With an optional radius, return contact of the moving throwable center with the inflated surfaces.
function rayWorld(origin, dir, maxDist = 240, radius = 0) {
  let best = null;
  if (dir.y < -1e-6) {
    const tg = (radius-origin.y) / dir.y;
    if (tg >= (radius ? 0 : 0.01) && tg <= maxDist) best = { t: tg, tmax: tg, normal: new THREE.Vector3(0, 1, 0), pen: 0, penCost: 0, isGround: true, solid: null };
  }
  const endX=origin.x+dir.x*maxDist, endY=origin.y+dir.y*maxDist, endZ=origin.z+dir.z*maxDist;
  const loX=Math.min(origin.x,endX)-radius, hiX=Math.max(origin.x,endX)+radius;
  const loY=Math.min(origin.y,endY)-radius, hiY=Math.max(origin.y,endY)+radius;
  const loZ=Math.min(origin.z,endZ)-radius, hiZ=Math.max(origin.z,endZ)+radius;
  for (const s of gatherWorldShapes(loX,loZ,hiX,hiZ)) {
    if(s.maxX<loX||s.minX>hiX||s.maxY<loY||s.minY>hiY||s.maxZ<loZ||s.minZ>hiZ)continue;
    const hit=rayWorldShape(s,origin,dir,radius);
    if (!hit || hit.t > maxDist || (best && hit.t >= best.t)) continue;
    if (radius) {
      if ((hit.t<1e-6 && hit.enteredAt < -1e-5) || hit.normal.x*dir.x+hit.normal.y*dir.y+hit.normal.z*dir.z >= 0) continue;
    } else if (hit.t<=.01) continue;
    best={t:hit.t,tmax:hit.tmax ?? hit.t,normal:hit.normal,pen:s.pen||0,penCost:s.penCost||.8,isGround:!!s.isTerrain,solid:s};
  }
  if (!best) return null;
  best.point = origin.clone().addScaledVector(dir, best.t);
  return best;
}

/* ---------------- zone names ---------------- */
function inRect(c, r, c0, r0, c1, r1) { return c >= c0 && c <= c1 && r >= r0 && r <= r1; }
function mapZoneAt(c,r) {
  return MAP_ZONES.find(([,c0,r0,c1,r1])=>inRect(c,r,c0,r0,c1,r1)) || null;
}
function getZoneName(c,r) {
  if (!tileAt(c,r)) return '地图边界';
  return mapZoneAt(c,r)?.[0] || '连接巷';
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
  addWorldBoxShape(solids,w,h,d,cx,h/2,cz);
  mergers.base.addBox(MAT.base, w + 0.12, 0.42, d + 0.12, cx, 0.21, cz);
  addWorldBoxShape(solids,w+.12,.42,d+.12,cx,.21,cz);
  mergers.cap.addBox(MAT.trim, w + 0.16, 0.26, d + 0.16, cx, h + 0.02, cz);
  addWorldBoxShape(solids,w+.16,.26,d+.16,cx,h+.02,cz);
  // parapet merlons on taller sections for a richer skyline
  if (h > 6.2 && hash2(c0 * 2.31 + 0.4, r * 3.77 + 0.8) > 0.35) {
    const n = Math.max(2, Math.floor(w / 2.2));
    for (let i = 0; i < n; i++) {
      const mx = cx - w / 2 + 0.7 + i * ((w - 1.4) / Math.max(1, n - 1));
      mergers.cap.addBox(MAT.trimLight, 0.62, 0.42, 0.5, mx, h + 0.36, cz);
      addWorldBoxShape(solids,.62,.42,.5,mx,h+.36,cz);
    }
  }
}

function addCratePair(p, solids) {
  const [t0, t1] = p.tiles;
  const cA = tileCenter(t0[0], t0[1]), cB = tileCenter(t1[0], t1[1]);
  const cx = (cA.x + cB.x) / 2, cz = (cA.z + cB.z) / 2;
  const horizontal = p.dir === 'h';
  const w = horizontal ? 3.74 : 1.86, d = horizontal ? 1.86 : 3.74;
  const soft = p.type === 'stackWood' || p.type === 'stackArmy';
  const make=(mat,w,h,d,x,y,z,rx=0,ry=0,rz=0)=>{
    addWorldBoxShape(solids,w,h,d,x,y,z,ry,soft?1:0,.8,soft?'wood':'metal');
    return addBox(worldGroup,mat,w,h,d,x,y,z,rx,ry,rz);
  };
  if (p.type === 'containerTeal' || p.type === 'containerRed' || p.type === 'containerOlive') {
    const mat = p.type === 'containerTeal' ? MAT.containerTeal : (p.type === 'containerRed' ? MAT.containerRed : MAT.containerOlive);
    const box = make(mat, w, 2.22, d, cx, 1.11, cz);
    box.castShadow = true; box.receiveShadow = true;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      make(MAT.metal, 0.2, 0.2, 0.2, cx + sx * (w / 2 - 0.08), 2.17, cz + sz * (d / 2 - 0.08));
      make(MAT.metal, 0.2, 0.2, 0.2, cx + sx * (w / 2 - 0.08), 0.11, cz + sz * (d / 2 - 0.08));
    }
    for (let i = -2; i <= 2; i++) make(MAT.metal, horizontal ? 0.1 : 1.82, 0.06, horizontal ? 1.82 : 0.1, cx + (horizontal ? i * 0.72 : 0), 2.24, cz + (horizontal ? 0 : i * 0.72));
    // door locking bars on both ends
    for (const sx of [-1, 1]) {
      const ex = cx + sx * (w / 2 + 0.02);
      make(MAT.metal, 0.035, 2.0, 0.07, ex, 1.1, cz - 0.45);
      make(MAT.metal, 0.035, 2.0, 0.07, ex, 1.1, cz + 0.45);
      make(MAT.dark, 0.04, 0.1, 0.46, ex + sx * 0.01, 1.0, cz);
    }
  } else if (p.type === 'stackWood') {
    const base = make(MAT.wood, w, 1.55, d, cx, 0.775, cz); base.castShadow = true; base.receiveShadow = true;
    const topW = horizontal ? 2.5 : 1.5, topD = horizontal ? 1.5 : 2.5;
    const top = make(MAT.wood, topW, 1.25, topD, cx + (horizontal ? 0.25 : 0.03), 2.18, cz + (horizontal ? -0.04 : -0.28), 0, horizontal ? 0.07 : -0.05, 0);
    top.castShadow = true; top.receiveShadow = true;
    const small = make(MAT.army, 0.92, 0.72, 0.92, cx + (horizontal ? -0.55 : -0.02), 3.16, cz + (horizontal ? 0.02 : 0.35), 0, 0.28, 0);
    small.castShadow = true;
  } else {
    const base = make(MAT.army, w, 1.6, d, cx, 0.8, cz); base.castShadow = true; base.receiveShadow = true;
    const top = make(MAT.army, horizontal ? 2.65 : 1.5, 1.2, horizontal ? 1.5 : 2.65, cx - (horizontal ? 0.18 : 0.02), 2.2, cz + (horizontal ? 0.03 : 0.18), 0, horizontal ? -0.05 : 0.04, 0);
    top.castShadow = true; top.receiveShadow = true;
    const small = make(MAT.metal, 1.0, 0.55, 0.86, cx + (horizontal ? 0.6 : 0.0), 3.08, cz - (horizontal ? 0.0 : 0.42), 0, 0.12, 0);
    small.castShadow = true;
  }
}

function addCrateSingle(c, r, idx, solids) {
  const p = tileCenter(c, r);
  const cx = p.x, cz = p.z;
  const variant = Math.floor(hash2(c * 2.3 + 1.1, r * 3.7 + 0.4) * 4);
  const make=(mat,w,h,d,x,y,z,rx=0,ry=0,rz=0)=>{
    addWorldBoxShape(solids,w,h,d,x,y,z,ry,1,.8,'wood');
    return addBox(worldGroup,mat,w,h,d,x,y,z,rx,ry,rz);
  };
  if (variant === 0) {
    const b = make(MAT.wood, 1.86, 1.9, 1.86, cx, 0.95, cz, 0, 0.02, 0); b.castShadow = true; b.receiveShadow = true;
    make(MAT.woodDark, 1.95, 0.1, 1.95, cx, 0.05, cz);
    make(MAT.woodDark, 1.95, 0.1, 1.95, cx, 1.86, cz);
  } else if (variant === 1) {
    const b = make(MAT.army, 1.86, 1.68, 1.86, cx, 0.84, cz); b.castShadow = true; b.receiveShadow = true;
    const t = make(MAT.metal, 1.3, 0.34, 1.1, cx + 0.08, 1.85, cz - 0.05, 0, 0.2, 0); t.castShadow = true;
  } else if (variant === 2) {
    const b = make(MAT.wood, 1.87, 1.28, 1.87, cx, 0.64, cz); b.castShadow = true; b.receiveShadow = true;
    const t = make(MAT.wood, 1.42, 0.95, 1.42, cx + 0.04, 1.75, cz - 0.03, 0, 0.22, 0); t.castShadow = true;
    const s = make(MAT.army, 0.7, 0.5, 0.7, cx - 0.25, 2.46, cz + 0.2, 0, 0.4, 0); s.castShadow = true;
  } else {
    const b = make(MAT.army, 1.86, 1.82, 1.86, cx, 0.91, cz, 0, -0.02, 0); b.castShadow = true; b.receiveShadow = true;
    const t = make(MAT.wood, 1.0, 0.55, 1.0, cx - 0.15, 2.09, cz + 0.1, 0, 0.35, 0); t.castShadow = true;
  }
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

function addAwning(x, y, z, w, d, mat, tilt) {
  const thickness=.06;
  const m = addBox(worldGroup, mat, w, thickness, d, x, y, z, tilt, 0, 0);
  addPitchedWorldBox(staticWorld.solids,w,thickness,d,x,y,z,tilt,1,.28,'wood');
  m.castShadow = true;
  return m;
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
      sunDir: { value: sunDir },
      skyDetail: { value: 0 }
    },
    vertexShader: `varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = normalize(wp.xyz - cameraPosition); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir; uniform float skyDetail; varying vec3 vDir;
      float skyHash(vec2 p){
        vec3 k = fract(vec3(p.xyx) * 0.1031);
        k += dot(k, k.yzx + 33.33);
        return fract((k.x + k.y) * k.z);
      }
      float hazeNoise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        return mix(mix(skyHash(i),skyHash(i+vec2(1.,0.)),f.x),
          mix(skyHash(i+vec2(0.,1.)),skyHash(i+vec2(1.,1.)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(vDir);
        float h=max(0.,d.y);
        float towardsSun=max(0.,dot(d,sunDir));
        vec3 col=mix(horizonColor,midColor,smoothstep(0.0,0.27,h));
        col=mix(col,topColor,smoothstep(0.12,0.76,h));
        float haze=exp(-h*13.0)*(0.08+0.13*pow(towardsSun,5.));
        col=mix(col,horizonColor,haze);
        if (skyDetail > 0.0 && h > 0.055 && h < 0.90) {
          // High-altitude wisps live in the sky pass only; no geometry,
          // changing weather, obscured targets or district-wide fog changes.
          vec2 wind=mat2(0.92,-0.39,0.39,0.92)*(d.xz/(0.23+h));
          vec2 p=wind*vec2(5.2,13.5);
          float field=0.72*hazeNoise(p)+0.28*hazeNoise(p*2.19+vec2(4.1,7.7));
          float wisp=smoothstep(0.51,0.76,field);
          wisp*=smoothstep(0.055,0.17,h)*(1.-smoothstep(0.59,0.9,h));
          vec3 cloud=mix(midColor,sunColor,0.42+0.28*towardsSun);
          col=mix(col,cloud,wisp*skyDetail);
        }
        col+=sunColor*(pow(towardsSun,1700.0)*1.55+pow(towardsSun,68.0)*0.28+pow(towardsSun,8.0)*0.06);
        if (d.y<0.0) col=mix(horizonColor,horizonColor*vec3(0.73,0.66,0.57),clamp(-d.y*3.0,0.0,1.0));
        // Sub-LSB grayscale dithering is cheaper than smoothing gradient bands in post.
        float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))-0.5;
        gl_FragColor=vec4(col+grain/255.0,1.0);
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

  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe9c0, opacity: 0.45 }));
  spr.position.copy(sunDir).multiplyScalar(420);
  spr.scale.set(108, 108, 1);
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
  // All floor-level models on traversal routes have a matching physical envelope.
  const fountain = createFountainProp();
  fountain.position.set(FOUNTAIN.cx,0,FOUNTAIN.cz);
  worldGroup.add(fountain);
  // Same facets, diameters and heights as the fountain's visible bowls and column.
  const drum=(rt,rb,h,y,n,mat='stone')=>addWorldFrustumShape(staticWorld.solids,rt,rb,h,n,FOUNTAIN.cx,y,FOUNTAIN.cz,mat);
  drum(2.07,2.1,.17,.085,16); drum(2,2.05,.65,.48,16);
  drum(2.01,2.01,.09,.713,24); drum(2.09,2.03,.142,.891,20);
  drum(1.85,1.84,.03,.962,24,'water');
  drum(.68,.75,.18,1.07,8); drum(.37,.53,.69,1.485,8); drum(.66,.35,.19,1.88,12);
  drum(.53,.53,.026,1.99,24,'water'); drum(.144,.225,.47,2.225,8,'metal');
  drum(.105,.17,.135,2.47,10,'metal'); drum(0,.105,.033,2.5539,10,'metal');
  for(const st of STALLS) {
    const stall=createMarketStall(st.alongZ,st.variant);
    stall.position.set(st.x,0,st.z);worldGroup.add(stall);
    const yaw=st.alongZ?Math.PI/2:0, c=Math.cos(yaw), s=Math.sin(yaw);
    const board=(w,h,d,x,y,z,a=0)=>addWorldBoxShape(staticWorld.solids,w,h,d,
      st.x+c*x+s*z,y,st.z-s*x+c*z,yaw+a,1,.8,'wood');
    board(3.68,.108,1.82,0,.985,0);
    board(3.44,.74,1.51,0,.49,0);
    for(const x of [-1.69,1.69]) for(const z of [-.76,.76])board(.19,.98,.18,x,.49,z);
    for(const z of [-.796,.796])board(3.24,.51,.097,0,.56,z);
    for(const sign of [-1,1]) {
      board(.87,.15,1.04,sign*1.20,1.11,0,sign*.07);
      for(let j=0;j<4;j++)board(.18,.26,.64,sign*1.20+(j-1.5)*.176,1.28,-.03,sign*.07);
    }
    board(.53,.28,.71,.02,1.185,.14,.13);
  }
  // No free-standing visual-only poles in lanes; awnings project from solid facades.
  function canopy(c,r,side,material) {
    const p=tileCenter(c,r),edge=p.x+side*(TILE/2-0.49);
    addAwning(edge,4.35,p.z,1.12,3.1,material,side*.11);
    addBox(worldGroup,material,.06,.29,3.1,edge-side*.52,4.19,p.z);
    addWorldBoxShape(staticWorld.solids,.06,.29,3.1,edge-side*.52,4.19,p.z,0,1,.28,'wood');
  }
  canopy(50,12,1,MAT.awningRed); canopy(5,13,-1,MAT.awningTeal);
  canopy(21,28,-1,MAT.awningRed); canopy(34,26,1,MAT.awningTeal);
  worldGroup.add(createLanternString(-11.5,-3,13.5,-3,5.0,9,.55));
}

function addMapFinish() {
  const finishes={a:0xd1ab7e,b:0x9cb4a3,mid:0xbdb595,ct:0xacbec5,t:0xb98b66,siteA:0xe0bf93,siteB:0xb1caba};
  const mats={};
  for(const [k,color] of Object.entries(finishes)) {
    const map=TEX.floor.clone();map.needsUpdate=true;map.repeat.set(1,1);
    mats[k]=new THREE.MeshStandardMaterial({map,color,roughness:.98});
  }
  const merger=new MeshMerger();
  for(let r=0;r<GH;r++) for(let c=0;c<GW;c++) {
    if(!tileAt(c,r))continue;
    const area=mapZoneAt(c,r);
    const insideA=c>=39&&c<=50&&r>=8&&r<=17;
    const insideB=c>=5&&c<=16&&r>=8&&r<=18;
    const key=insideA?'siteA':insideB?'siteB':area?.[5], mat=mats[key];
    if(!mat)continue;
    const p=tileCenter(c,r);
    merger.addGeo(new THREE.PlaneGeometry(TILE,TILE),mat,p.x,.003,p.z,-Math.PI/2);
  }
  merger.build(worldGroup,false,true);
}

function mountedMapMark(c,r,dc,dr) {
  if(!isFloor(c,r)||tileAt(c+dc,r+dr)!==0) return null;
  const p=tileCenter(c,r);
  return {x:p.x+dc*(TILE/2-.062),z:p.z+dr*(TILE/2-.062),yaw:Math.atan2(-dc,-dr)};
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

function addWalkableTerrain(solids) {
  const mat=new THREE.MeshStandardMaterial({map:TEX.floor,color:0x9eb1a4,roughness:.96,polygonOffset:true,polygonOffsetFactor:-1});
  const freightMat=new THREE.MeshStandardMaterial({map:TEX.floor,bumpMap:TEX.floorBump,bumpScale:.026,
    color:0xc4aa89,roughness:.96,polygonOffset:true,polygonOffsetFactor:-1});
  for(const t of terrainRises) {
    const {minX:x,maxX:X,minZ:z,maxZ:Z,rise:h,slopeRun:r}=t;
    const freight=t.id==='a-east-gallery-rise';
    const points=[[x,0,z],[X,0,z],[X,0,Z],[x,0,Z],[x+r,h,z+r],[X-r,h,z+r],[X-r,h,Z-r],[x+r,h,Z-r]];
    const indices=[4,7,6,4,6,5,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0];
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(points.flatMap(([x,,z])=>[x/2,z/2]),2));
    geo.setIndex(indices);
    const surface=geo.toNonIndexed();geo.dispose();
    surface.computeVertexNormals(); // render the same crisp slope planes that receive impacts
    const mesh = new THREE.Mesh(surface,freight?freightMat:mat);
    mesh.name=t.id;mesh.receiveShadow=true;mesh.castShadow=true;
    worldGroup.add(mesh);solids.push(t);
    if(freight){
      // Surface paint, not geometry with a hidden blocker. The stripe vertices
      // lie on the same convex terrain plane used for movement and ray tests.
      const positions=[],uv=[];
      const stripe=(x0,x1,z0,z1)=>{
        for(const [px,pz] of [[x0,z0],[x0,z1],[x1,z1],[x0,z0],[x1,z1],[x1,z0]]){
          positions.push(px,terrainHeightAt(px,pz)+.009,pz);uv.push(px*.5,pz*.5);
        }
      };
      for(let j=0;j<3;j++)for(const sz of [z+r+.24+j*.26,Z-r-.38-j*.26])
        for(let k=0;k<6;k++)stripe(x+r+.08+k*.24,x+r+.21+k*.24,sz,sz+.105);
      for(let sz=z+r+1.3;sz<Z-r-1.55;sz+=1.66){
        stripe(x+r+.11,x+r+.17,sz,sz+.97);
        stripe(X-r-.17,X-r-.11,sz,sz+.97);
      }
      const paintGeo=new THREE.BufferGeometry();
      paintGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      paintGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      paintGeo.computeVertexNormals();
      const paint=new THREE.Mesh(paintGeo,new THREE.MeshStandardMaterial({color:0xd2a35d,roughness:.97,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
      paint.name='a-gallery-worn-guide';paint.receiveShadow=true;worldGroup.add(paint);
    }
  }
}

function buildWorld() {
  worldGroup = new THREE.Group();
  scene.add(worldGroup);
  staticWorld.solids = [];
  staticWorld.hitGrid = null;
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
  addMapFinish();
  addWalkableTerrain(solids);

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
        const capTop=h+.15;
        for(let wc=s;wc<=e;wc++)staticWorld.wallTops[r*GW+wc]=capTop;
        addWallChunk(s, e, r, h, mat, solids, mergers);
        s = e + 1;
      }
    }
  }
  mergers.wall.build(worldGroup, true, true);
  mergers.base.build(worldGroup, false, true);
  mergers.cap.build(worldGroup, true, false);

  // crates & props
  for (const p of CRATE_PAIRS) addCratePair(p, solids);
  CRATE_SINGLES.forEach(([c, r], i) => addCrateSingle(c, r, i, solids));
  addProps();

  // site floor decals
  const aP = tileCenter(...PLANT_TILES.A), bP = tileCenter(...PLANT_TILES.B);
  addGroundDecal(TEX.siteA, aP.x, aP.z, SITE_PLANT_RADIUS * 2, 0.0, 0.78);
  addGroundDecal(TEX.siteB, bP.x, bP.z, SITE_PLANT_RADIUS * 2, 0.0, 0.78);

  const reserved = new Set();
  const key=(c,r)=>c+','+r;
  staticWorld.spawnFlags=[];
  for (const f of SPAWN_FLAGS) {
    const p=mountedMapMark(f.c,f.r,f.dc,f.dr);
    if(!p)throw Error('Invalid spawn banner mount: '+f.team);
    const flag=addWallPlane(f.team==='CT'?TEX.bannerCT:TEX.bannerT,p.x,3.05,p.z,1.55,2.7,p.yaw);
    flag.name='spawn-flag-'+f.team;flag.userData.noMerge=true;
    staticWorld.spawnFlags.push(flag);
    reserved.add(key(f.c,f.r));
    reserved.add(key(f.c+f.dc,f.r+f.dr)); // keep window trims off the flag wall
  }
  function sign(title,sub,c,r,dc,dr,accent) {
    const p=mountedMapMark(c,r,dc,dr);
    if(!p)return;
    const tex=canvasTex(256,94,(ctx,w,h)=>{
      ctx.fillStyle='#263a3b';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#bdad8b';ctx.lineWidth=3;ctx.strokeRect(4,4,w-8,h-8);
      ctx.fillStyle=accent;ctx.fillRect(12,13,5,68);
      ctx.font='bold 27px sans-serif';ctx.fillText(title,28,41,w-42);
      ctx.fillStyle='#ece1c9';ctx.font='17px sans-serif';ctx.fillText(sub,29,69,w-42);
    },{repeat:false});
    addWallPlane(tex,p.x,2.45,p.z,1.88,.69,p.yaw);
    reserved.add(key(c,r));
    reserved.add(key(c+dc,r+dr));
  }
  for(const [title,sub,c,r,dc,dr,color] of MAP_WAYFINDING)sign(title,sub,c,r,dc,dr,color);
  sign('A','爆破点',45,8,0,-1,'#eab77f');
  sign('B','爆破点',10,8,0,-1,'#76d8cb');

  // These canvas textures paint every pixel. Opaque windows now batch with world geometry.
  const winMats = [
    new THREE.MeshStandardMaterial({ map: TEX.windowBlue, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: TEX.windowWood, roughness: 0.85 })
  ];
  const trimMerger = new MeshMerger();
  const trimBox=(mat,w,h,d,x,y,z)=>{
    trimMerger.addBox(mat,w,h,d,x,y,z);
    addWorldBoxShape(solids,w,h,d,x,y,z);
  };
  let winCount = 0;
  const dirs = [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]];
  for (let r = 1; r < GH - 1 && winCount < 64; r++) {
    for (let c = 0; c < GW - 1 && winCount < 64; c++) {
      if (grid[r][c] !== 0 || reserved.has(key(c, r))) continue;
      if (hash2(c * 4.13 + 0.3, r * 6.71 + 0.9) > 0.48) continue;
      const cc = tileCenter(c, r);
      for (const [dc, dr, ry] of dirs) {
        if (grid[r + dr][c + dc] !== 1) continue;
        const fx = cc.x + dc * (TILE / 2 + 0.035), fz = cc.z + dr * (TILE / 2 + 0.035);
        const mat = winMats[hash2(c * 2.1, r * 1.7) > 0.5 ? 0 : 1];
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.58), mat);
        m.position.set(fx, 3.12, fz); m.rotation.y = ry;
        worldGroup.add(m);
        const sx = dc !== 0 ? 0.17 : 1.34, sz = dc !== 0 ? 1.34 : 0.17;
        trimBox(MAT.trimLight, sx, 0.11, sz, fx + dc * 0.06, 2.31, fz + dr * 0.06);
        trimBox(MAT.trim, sx, 0.13, sz, fx + dc * 0.05, 3.95, fz + dr * 0.05);
        // Recess frame, side reveals and occasional paired metal shutter grips.
        for (const side of [-1, 1]) {
          const px = fx + dc * 0.035 + dr * side * 0.59;
          const pz = fz + dr * 0.035 - dc * side * 0.59;
          trimBox(MAT.trimLight, dc ? 0.12 : 0.10, 1.58, dc ? 0.10 : 0.12, px, 3.12, pz);
          if ((c + r) % 4 === 0) {
            trimBox(MAT.pole, dc ? 0.11 : 0.055, 0.36, dc ? 0.055 : 0.11,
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
  staticWorld.hitGrid = buildBlockerGrid(solids);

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
    const rad = cell * SITE_PLANT_RADIUS / TILE;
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
  ctx.font='700 '+Math.floor(cell*.63)+'px Consolas, monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [label,c,r,color,vertical] of [
    ['CT SPAWN',27.5,6.1,'#87cee9'],['T SPAWN',28,50.2,'#e39e78'],
    ['MARKET',28,30.0,'#e5dbc5'],['A LONG',48.5,33,'#eab77f',true],
    ['A SHORT',36.5,21,'#eab77f'],['B TUNNELS',11,35,'#76d8cb',true],
    ['B CONNECT',19,25,'#76d8cb'],['B ALLEY',5.5,37.5,'#76d8cb',true]
  ]){
    ctx.save();ctx.translate(c*cell,r*cell);if(vertical)ctx.rotate(-Math.PI/2);
    ctx.fillStyle=color;ctx.fillText(label,0,0);ctx.restore();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, S - 2, S - 2);
  minimapBase = cvs;
}

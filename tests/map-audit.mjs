import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const src=['map-layout','map'].map(n=>fs.readFileSync('src/js/'+n+'.js','utf8')).join('\n');
const ctx=vm.createContext({ console,Math });
vm.runInContext(`
const GW=56, GH=56, HALF_W=28, HALF_H=28, TILE=2, WALL_H=5.4;
const staticWorld={};const smokes=[];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const tileEdgeX=c=>(c-HALF_W)*TILE, tileEdgeZ=r=>(r-HALF_H)*TILE;
const tileCenter=(c,r)=>({x:tileEdgeX(c)+1,z:tileEdgeZ(r)+1});
const hash2=(a,b)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453123;return x-Math.floor(x);};
`+src+`
buildGrid();
globalThis.map={staticWorld,FLOOR_RECTS,CRATE_PAIRS,CRATE_SINGLES,STALLS,FOUNTAIN,SPAWN_TILES,SPAWN_FLAGS,PLANT_TILES,SITE_TILES,CT_HOLDS,CT_REINFORCE,T_HOLDS,T_ROUTES,MAP_WAYFINDING,
 tileCenter,tileAt,isFloor,findPath,planPath,mountedMapMark,circleBlocked,losClear,plantSiteAt,SITE_PLANT_RADIUS,nearestFloorTile,smokes,smokeBlocksPoint,smokeBlocksSeg,smokeBlockingRadius};
`,ctx,{filename:'src/js/map.js'});
const m=ctx.map;
let errs=0;const check=(x,msg)=>{if(!x){console.error(msg);errs++;}};
const key=([c,r])=>c+','+r;
const clear=([c,r])=>{const p=m.tileCenter(c,r);return m.isFloor(c,r)&&!m.circleBlocked(p.x,p.z,.36);};
const floor=m.staticWorld.floorTiles.map(({c,r})=>[c,r]);const seed=m.SPAWN_TILES.CT[0];
const walk=new Set([key(seed)]),queue=[seed];
while(queue.length){const [c,r]=queue.pop();for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
 const t=[c+dc,r+dr],k=key(t);if(!walk.has(k)&&clear(t)){walk.add(k);queue.push(t);}
}}
check(walk.size===floor.length,'unreachable floor '+floor.filter(t=>!walk.has(key(t))).map(key).join(' '));
for(const [n,groups] of Object.entries({spawn:m.SPAWN_TILES,site:m.SITE_TILES,hold:m.CT_HOLDS,reinforce:m.CT_REINFORCE,postPlant:m.T_HOLDS,routes:m.T_ROUTES})){
 for(const [k,v] of Object.entries(groups)){
  const seq=n==='routes'?v.flat():v;
  for(const t of seq)check(clear(t),n+' '+k+' blocked '+key(t));
 }
}
const labels=[];
for(const [title,,c,r,dc,dr] of m.MAP_WAYFINDING) {
  check(!!m.mountedMapMark(c,r,dc,dr),'No wall behind '+title+' @ '+c+','+r);labels.push(title);
}
const counts={};
for(const f of m.SPAWN_FLAGS){
 counts[f.team]=(counts[f.team]||0)+1;
 check(!!m.mountedMapMark(f.c,f.r,f.dc,f.dr),'Spawn flag not attached to wall '+f.team);
}
check(counts.CT===1 && counts.T===1 && m.SPAWN_FLAGS.length===2,'exactly one world flag per spawn');
for(const t of m.SPAWN_TILES.CT)for(const u of m.SPAWN_TILES.T){
 const a=m.tileCenter(...t),b=m.tileCenter(...u);
 check(!m.losClear(a.x,a.z,b.x,b.z,true),'spawns can see each other '+key(t)+' '+key(u));
}
// The new eastern route runs past a thin wall; smoke in one lane must not
// make a parallel line on the other side opaque.
const near=m.tileCenter(51,26), across=m.tileCenter(53,26);
const smoke={pos:near,t:.08,dur:16,radius:4.25};m.smokes.push(smoke);
check(!m.smokeBlocksPoint(near.x,near.z),'unexpanded smoke is already opaque');
smoke.t=2;
check(m.smokeBlockingRadius(smoke)===4.25,'full smoke radius changed');
check(m.smokeBlocksPoint(near.x,near.z),'center does not occlude');
check(m.smokeBlocksSeg(near.x,near.z-1,near.x,near.z+1),'near lane can see through smoke');
check(!m.smokeBlocksSeg(across.x,across.z-1,across.x,across.z+1),'smoke occludes through a solid wall');
smoke.t=16;
check(!m.smokeBlocksPoint(near.x,near.z),'finished smoke occludes');
m.smokes.length=0;
const lengths={}, laneTopology={};
for(const site of ['A','B']){
 const target=m.PLANT_TILES[site];const p=m.tileCenter(...target);check(m.plantSiteAt(p.x,p.z)===site,'center not plantable '+site);
 check(m.plantSiteAt(p.x+8,p.z+8)!==site,'unmarked valid plant '+site);
 for(const [team,spawns] of Object.entries(m.SPAWN_TILES)){
  const d=spawns.map(s=>m.findPath(...s,...target)?.length??-1);
  check(d.every(x=>x>0),'no path from '+team+' to '+site); lengths[team+site]=d;
 }
 for(const [i,route] of m.T_ROUTES[site].entries()){
  const a=m.planPath([m.SPAWN_TILES.T[0],...route,target]);
  check(a?.length>0,site+' route '+i+' broken');
  lengths[site+i]=a?.length;
  if(a){
    if(i===0||i===2){
      const choke=m.tileCenter(...(site==='A'?[53,24]:[5,23]));
      const overlaps=a.some(p=>Math.abs(p.x-choke.x)<1.15 && Math.abs(p.z-choke.z)<2);
      check(overlaps===(i===2),site+' flank corridor overlaps or misses main lane');
      (laneTopology[site] ||= []).push(overlaps);
    }
    let last=m.tileCenter(...m.SPAWN_TILES.T[0]);
    for(const point of a){
      for(let k=0;k<=8;k++){
        const t=k/8;check(!m.circleBlocked(last.x+(point.x-last.x)*t,last.z+(point.z-last.z)*t,.36),site+' route '+i+' clips geometry');
      }
      last=point;
    }
  }
 }
}
for(const [group,coords] of Object.entries({crates:m.CRATE_SINGLES,pairs:m.CRATE_PAIRS.flatMap(x=>x.tiles),fountain:m.FOUNTAIN.tiles,stalls:m.STALLS.flatMap(x=>x.tiles)})){
 for(const [c,r] of coords) check(m.FLOOR_RECTS.some(([x0,y0,x1,y1])=>c>=x0&&c<=x1&&r>=y0&&r<=y1),'Prop outside play area '+group+' '+c+','+r);
}
console.log(JSON.stringify({floor:floor.length,reachable:walk.size,spawnFlags:counts,routes:lengths,laneTopology,checkedLabels:labels.length},null,2));
assert.equal(errs,0,'map audit failures');

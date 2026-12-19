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
globalThis.map={staticWorld,FLOOR_RECTS,CRATE_PAIRS,CRATE_SINGLES,STALLS,FOUNTAIN,SPAWN_TILES,SPAWN_FLAGS,PLANT_TILES,SITE_TILES,CT_HOLDS,CT_REINFORCE,T_HOLDS,T_ROUTES,PREP_LANES,MAP_WAYFINDING,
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
smoke.breach={x:near.x,z:near.z,at:smoke.t,r:4.65};
check(!m.smokeBlocksSeg(near.x,near.z-2,near.x,near.z+2),'temporary smoke hole must clear the center');
smoke.t+=1.46;
check(m.smokeBlocksPoint(near.x,near.z),'smoke must return after HE gap');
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
// B can be re-entered through a signed defender elbow without replacing its north gate.
const arch=m.tileCenter(17,14), gate=m.tileCenter(16,9), divider=m.tileCenter(17,11);
const spawn=m.SPAWN_TILES.CT[0], goal=m.PLANT_TILES.B;
const ordinary=m.planPath([spawn, [16,9], goal]);
const retake=m.planPath([spawn, [20,12], [19,15], [17,14], goal]);
const passes=(path,p)=>path?.some(v=>Math.hypot(v.x-p.x,v.z-p.z)<1.0);
check(passes(ordinary,gate)&&!passes(ordinary,arch),'B north gate is no longer independently usable');
check(passes(retake,arch)&&!passes(retake,gate),'B retake arch converges with the main gate');
check(m.circleBlocked(divider.x,divider.z,.36),'B retake divider has an unintended shortcut');
laneTopology.BRetake={north:ordinary?.length,arch:retake?.length};
for(const [group,coords] of Object.entries({crates:m.CRATE_SINGLES,pairs:m.CRATE_PAIRS.flatMap(x=>x.tiles),fountain:m.FOUNTAIN.tiles,stalls:m.STALLS.flatMap(x=>x.tiles)})){
 for(const [c,r] of coords) check(m.FLOOR_RECTS.some(([x0,y0,x1,y1])=>c>=x0&&c<=x1&&r>=y0&&r<=y1),'Prop outside play area '+group+' '+c+','+r);
}
const approachQA={};
for(const [site,{stage,mouth,entry}] of Object.entries(m.PREP_LANES)){
  const fromWorld=(a,b)=>m.losClear(a.x,a.z,b.x,b.z,true);
  const sight=(a,b)=>fromWorld(m.tileCenter(...a),m.tileCenter(...b));
  const hold=m.CT_HOLDS[site];
  const other=m.T_ROUTES[site][2].slice(-3,-1);
  const prepAngles=hold.filter(h=>sight(stage,h)).length;
  const mouthAngles=hold.filter(h=>sight(mouth,h)).length;
  const wideEntry=mouthAngles>0 ? mouthAngles : hold.filter(h=>sight(entry,h)).length;
  const crossLane=other.filter(h=>sight(stage,h)).length;
  const crossing=m.planPath([stage,mouth,entry]);
  const firstContact=m.SPAWN_TILES.T.map(spawn=>{
    const path=m.planPath([spawn,...m.T_ROUTES[site][0],m.PLANT_TILES[site]])||[];
    const i=path.findIndex(p=>hold.some(h=>fromWorld(p,m.tileCenter(...h))));
    if(i<0)return null;
    let total=0,previous=m.tileCenter(...spawn);
    for(let j=0;j<=i;j++){
      const at=path[j]; total+=Math.hypot(at.x-previous.x,at.z-previous.z); previous=at;
    }
    return Math.round(total*10)/10;
  });
  check([stage,mouth,entry].every(clear)&&crossing?.length>0,site+' prep approach is not connected');
  check(prepAngles===0,site+' protected prep point sees direct defender lanes');
  check(wideEntry>0,site+' entry does not expose a readable defender angle');
  check(crossLane===0,site+' prep pocket sees other attack lane');
  check(firstContact.every(x=>Number.isFinite(x)),site+' has no measurable first contact for one spawn');
  approachQA[site]={prepAngles,mouthAngles,entryAngles:hold.filter(h=>sight(entry,h)).length,crossLane,firstContactLaneMeters:firstContact};
}
// Independent B approach: prove a different first-contact tile/angle, not
// merely a waypoint name. The old route is retained here only for comparison.
const previousBOutside=[[18,46],[10,45],[8,42],[6,40],[6,34],[5,28],[5,22],[6,18],[7,15]];
const contactReport=(path,start,site='B')=>{
  let total=0,prev=m.tileCenter(...start);
  for(const p of path){
    total+=Math.hypot(p.x-prev.x,p.z-prev.z);prev=p;
    const seen=m.CT_HOLDS[site].map((h,i)=>{
      const hPos=m.tileCenter(...h);
      return m.losClear(p.x,p.z,hPos.x,hPos.z,true)?i:null;
    }).filter(v=>v!==null);
    if(seen.length)return {at:[p.x/2+27.5,p.z/2+27.5],meters:Math.round(total*10)/10,seen};
  }
  return null;
};
const dividerInner=m.tileCenter(15,47),dividerOuter=m.tileCenter(15,51);
check(!m.losClear(dividerInner.x,dividerInner.z,dividerOuter.x,dividerOuter.z,true),'B bypass divider does not break crossfire');
const olderBMainFirstContact=[32,26,34,40,40];
const bBypass=m.SPAWN_TILES.T.map((start,slot)=>{
  const get=route=>m.planPath([start,...route,m.PLANT_TILES.B]);
  const main=get(m.T_ROUTES.B[0]), old=get(previousBOutside), outer=get(m.T_ROUTES.B[2]);
  const shared=(a,b)=>{const set=new Set(a.map(p=>p.x+','+p.z));return b.filter(p=>set.has(p.x+','+p.z)).length;};
  const commonBefore=shared(main,old),commonNow=shared(main,outer);
  const mainSight=contactReport(main,start), oldSight=contactReport(old,start), outsideSight=contactReport(outer,start);
  const firstFork=main.findIndex((p,i)=>!outer[i]||p.x!==outer[i].x||p.z!==outer[i].z);
  check(mainSight?.meters>=olderBMainFirstContact[slot]+20,'B main reopened its long early sightline');
  check(firstFork>=0 && firstFork<10 && (firstFork+1)*2<mainSight?.meters, 'B main/bypass split too late');
  check(commonNow<commonBefore*.5,'B bypass still shares most of its center line with main');
  check(passes(outer,m.tileCenter(15,51))&&!passes(outer,m.tileCenter(12,46)),'B bypass still passes through old exposure');
  check(mainSight&&outsideSight&&mainSight.at.join()!==outsideSight.at.join(),'B routes see a defender from the same first-contact tile');
  check(outsideSight?.seen.every(i=>!mainSight?.seen.includes(i)), 'B outside first-contact angle overlaps main');
  check(outsideSight?.meters>mainSight?.meters+12,'B protected route does not defer first contact');
  check(outer.length<=main.length+18,'B bypass detour is too long for a practical alternate');
  return {start,firstFork,commonBefore,commonNow,mainTiles:main.length,oldTiles:old.length,outsideTiles:outer.length,mainSight,oldSight,outsideSight};
});
const previousAOutside=[[38,46],[47,43],[51,42],[53,35],[53,33],[53,27],[53,20],[53,17],[50,16]];
const aGallery=m.SPAWN_TILES.T.map(start=>{
  const get=route=>m.planPath([start,...route,m.PLANT_TILES.A]);
  const main=get(m.T_ROUTES.A[0]), old=get(previousAOutside), gallery=get(m.T_ROUTES.A[2]);
  const keySet=new Set(main.map(p=>p.x+','+p.z)), count=path=>path.filter(p=>keySet.has(p.x+','+p.z)).length;
  const mainSight=contactReport(main,start,'A'), oldSight=contactReport(old,start,'A'), gallerySight=contactReport(gallery,start,'A');
  const firstFork=main.findIndex((p,i)=>!gallery[i]||p.x!==gallery[i].x||p.z!==gallery[i].z);
  check(firstFork>=0 && (firstFork+1)*2<mainSight?.meters, 'A gallery does not branch before main exposure');
  check(count(gallery)<count(old)*.6,'A main/gallery still share too much of the approach');
  check(passes(gallery,m.tileCenter(43,51))&&!passes(main,m.tileCenter(43,51)), 'A freight entry not distinct');
  check(gallerySight && mainSight && gallerySight.at.join()!==mainSight.at.join(),'A gallery has no independent first contact');
  check(gallerySight?.seen.every(i=>!mainSight?.seen.includes(i)),'A gallery sees the same opening defender set');
  return {start,firstFork,commonBefore:count(old),commonNow:count(gallery),mainTiles:main.length,oldTiles:old.length,galleryTiles:gallery.length,mainSight,oldSight,gallerySight};
});
// Distinct last entry portals, not just different spawn-to-mid names.
const entryMarkers=[[47,16],[39,15],[50,12]];
const olderAShortFirstContact=[66,72,72,74,74];
const aEntries=m.SPAWN_TILES.T.map((start,spawnIndex)=>m.T_ROUTES.A.map((route,index)=>{
  const way=m.planPath([start,...route]);
  const bodyMarker=m.tileCenter(...entryMarkers[index]);
  check(passes(way,bodyMarker),'A lane does not cross its authored distinct portal');
  check(entryMarkers.every((point,i)=>i===index||!passes(way,m.tileCenter(...point))),'A lanes merge before their doors');
  const contact=contactReport(way,start,'A');
  if(index===1)check(contact?.meters>=olderAShortFirstContact[spawnIndex], 'A short must not reopen an early spawn sightline');
  return {index,tiles:way.length,contact};
}));
const doglegStart=m.tileCenter(54,51);
check(m.CT_HOLDS.A.every(t=>{
 const p=m.tileCenter(...t);return !m.losClear(doglegStart.x,doglegStart.z,p.x,p.z,true);
}),'A freight dogleg opens an early line into site');
console.log(JSON.stringify({floor:floor.length,reachable:walk.size,spawnFlags:counts,routes:lengths,laneTopology,approachQA,bBypass,aGallery,aEntries,checkedLabels:labels.length},null,2));
assert.equal(errs,0,'map audit failures');

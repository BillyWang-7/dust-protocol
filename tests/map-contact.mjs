
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const js=['map-layout','map'].map(n=>fs.readFileSync('src/js/'+n+'.js','utf8')).join('\n');
class V {
  constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
  clone(){return new V(this.x,this.y,this.z);}
  addScaledVector(v,k){this.x+=k*v.x;this.y+=k*v.y;this.z+=k*v.z;return this;}
  normalize(){const n=Math.hypot(this.x,this.y,this.z)||1;this.x/=n;this.y/=n;this.z/=n;return this;}
}
const ctx=vm.createContext({THREE:{Vector3:V}});
vm.runInContext(`
const GW=56,GH=56,HALF_W=28,HALF_H=28,TILE=2,WALL_H=5.4;
const staticWorld={solids:[]},worldGroup={},MAT={},smokes=[];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const tileEdgeX=c=>(c-HALF_W)*TILE, tileEdgeZ=r=>(r-HALF_H)*TILE;
const tileCenter=(c,r)=>({x:tileEdgeX(c)+1,z:tileEdgeZ(r)+1});
const hash2=(a,b)=>{const x=Math.sin(a*127.1+b*311.7)*43758.5453123;return x-Math.floor(x);};
const rendered=[];
function addBox(parent,mat,...dims){rendered.push(dims);return {};}
`+js+`
globalThis.a={rendered,staticWorld,addWorldBoxShape,addAwning,addWorldRoundShape,addWorldFrustumShape,buildBlockerGrid,addWallChunk,addCratePair,addCrateSingle,
rayWorld,physicalBlockedAt,terrainHeightAt,moveGroundedEntity,buildGrid,terrainRises,CRATE_PAIRS,CRATE_SINGLES,tileCenter};
`,ctx);
const a=ctx.a,solids=a.staticWorld.solids,t=(x,y,z)=>new V(x,y,z);
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6, `expected ${expected}, got ${actual}`);
for(const p of a.CRATE_PAIRS){
  a.rendered.length=0;solids.length=0;a.addCratePair(p,solids);
  assert.equal(solids.length,a.rendered.length);
  for(let i=0;i<solids.length;i++) {
    const b=solids[i], [w,h,d,x,y,z,,ry]=a.rendered[i];
    close(b.hw,w/2);close(b.hh,h/2);close(b.hd,d/2);close(b.x,x);close(b.y,y);close(b.z,z);close(b.yaw,ry||0);
  }
  if(p.type.startsWith('stack')){
    const [s]=solids, edge=p.dir==='h'?t(s.minX+.07,2.15,s.minZ-1):t(s.minX-1,2.15,s.minZ+.07);
    const front=p.dir==='h'?t(0,0,1):t(1,0,0);
    assert.equal(a.rayWorld(edge,front,5),null,'air beside narrow stacked crate');
    const center=t(s.x,2.2,s.minZ-1);
    assert.ok(a.rayWorld(center,t(0,0,1),6),'visible stack top still stops shots');
    assert.equal(a.physicalBlockedAt(s.minX+.06,s.minZ+.06,.04,2.2),false);
  }
}
for(const [i,[c,r]] of a.CRATE_SINGLES.entries()){
  a.rendered.length=0;solids.length=0;a.addCrateSingle(c,r,i,solids);
  assert.equal(solids.length,a.rendered.length);
  assert.ok(solids.every((b,j)=>Math.abs(b.y-a.rendered[j][4])<1e-6));
}
solids.length=0;
a.addWorldBoxShape(solids,2,2,2,0,1,0);
assert.equal(a.rayWorld(t(1.085,3,1.085),t(0,-1,0),1.2,.1),null,'not a squared-off invisible corner');
const top=a.rayWorld(t(.5,3,.1),t(0,-1,0),1.2,.1);close(top.t,.9);close(top.normal.y,1);
const diagonal=t(-1,0,-1).normalize();
const corner=a.rayWorld(t(2,1,2),diagonal,2,.1);
close(corner.t,Math.SQRT2-.1);close(corner.normal.x,Math.SQRT1_2);close(corner.normal.z,Math.SQRT1_2);
assert.equal(a.rayWorld(t(1.1,1,0),t(1,0,0),.2,.1),null,'separating contact does not bounce');
const wall=a.rayWorld(t(2,1,.3),t(-1,0,0),1.8,.1);close(wall.t,.9);close(wall.normal.x,1);
assert.equal(a.physicalBlockedAt(1.085,1.085,.1,1),false);
assert.equal(a.physicalBlockedAt(1.05,1.05,.1,1),true);
solids.length=0;
a.addWorldBoxShape(solids,2,2,.3,0,1,0,Math.PI/4);
assert.equal(a.rayWorld(t(-1.4,1,-.7),t(1,0,0),.8),null);
const rotated=a.rayWorld(t(-1.2,1,-.7),t(1,0,0),2);
assert.ok(rotated);close(rotated.normal.x,-Math.SQRT1_2);close(rotated.normal.z,-Math.SQRT1_2);
const ground=a.rayWorld(t(10,1,0),t(0,-1,0),1,.08);close(ground.t,.92);
const groundZero = a.rayWorld(t(10,.08,0),t(0,-1,0),.01,.08);assert.ok(groundZero&&groundZero.isGround);
solids.length=0;
a.addWorldRoundShape(solids,.25,0,1,0,0);
assert.equal(a.rayWorld(t(.4,.5,.7),t(0,0,-1),1.4,.1),null);
const round=a.rayWorld(t(.0,2,.0),t(0,-1,0),1.5,.1);close(round.t,.9);close(round.normal.y,1);

solids.length=0;
a.addWorldFrustumShape(solids,.25,.75,1,8,0,.5,0,'stone');
a.staticWorld.hitGrid=a.buildBlockerGrid(solids);
assert.equal(a.rayWorld(t(.6,.85,1),t(0,0,-1),2),null,'open air beside narrowed fountain tier');
const slope=a.rayWorld(t(0,.4,1),t(0,0,-1),2);
assert.ok(slope?.normal.y > .3 && slope.normal.z > .7,'fountain tier follows sloping rendered side');
const topRound=a.rayWorld(t(0,2,0),t(0,-1,0),2);close(topRound.point.y,1);

solids.length=0;
const batch={addBox(){}};
a.addWallChunk(1,3,2,6.95,{},solids,{wall:batch,base:batch,cap:batch});
a.staticWorld.hitGrid=a.buildBlockerGrid(solids);
const wp=a.tileCenter(2,2), cap=a.rayWorld(t(wp.x,8,wp.z),t(0,-1,0),3);
assert.ok(cap?.point.y>=7.10-1e-6);
assert.ok(a.physicalBlockedAt(wp.x,wp.z,.06,cap.point.y-.02));
assert.ok(!a.physicalBlockedAt(wp.x,wp.z,.06,cap.point.y+.09));
solids.length=0;
a.rendered.length=0;
a.addAwning(0,4.35,0,1.12,3.1,{},.11);
a.staticWorld.hitGrid=a.buildBlockerGrid(solids);
close(a.rendered[0][6],.11);
const sheet=a.rayWorld(t(0,6,.8),t(0,-1,0),3);
assert.ok(sheet && !sheet.isGround);
close(sheet.point.y,4.35+.03/Math.cos(.11)-Math.tan(.11)*.8);
close(sheet.normal.y,Math.cos(.11));close(sheet.normal.z,Math.sin(.11));
const under=a.rayWorld(t(0,2,0),t(0,1,0),3,.08);
assert.ok(under, 'a thrown object hits the underside from below');
close(under.normal.y,-Math.cos(.11));close(under.normal.z,-Math.sin(.11));
assert.equal(a.rayWorld(t(-2,1.62,0),t(1,0,0),4,.08),null,'walk-height cast remains clear');
assert.equal(a.rayWorld(t(.65,6,0),t(0,-1,0),3,.08),null,'canopy does not create air collision beyond its lip');
assert.ok(a.physicalBlockedAt(0,0,.08,4.35));
assert.ok(!a.physicalBlockedAt(0,0,.08,4.10));

a.buildGrid();
const terrain=a.terrainRises[0], tx=(terrain.minX+terrain.maxX)/2,tz=(terrain.minZ+terrain.maxZ)/2;
const sceneSolids=a.staticWorld.solids;
sceneSolids.push(terrain);a.staticWorld.hitGrid=a.buildBlockerGrid(sceneSolids);
close(a.terrainHeightAt(tx,tz),.66);
close(a.terrainHeightAt(terrain.minX+.75,tz),.33);
close(a.terrainHeightAt(terrain.minX-.01,tz),0);
const actor=t(terrain.minX-.4,0,tz);let peak=0,last=0;
for(let j=0;j<89;j++){
  a.moveGroundedEntity(actor,.1,0,.36);
  peak=Math.max(peak,actor.y);
  assert.ok(Math.abs(actor.y-last)<=.045,'walkable slope has no vertical snap');
  last=actor.y;
}
close(peak,.66);close(actor.y,0);
const atop=a.rayWorld(t(tx,3,tz),t(0,-1,0),4);
assert.ok(atop?.isGround && atop.solid===terrain);
close(atop.point.y,.66);
const slopePoint=terrain.minX+.75;
const angled=a.rayWorld(t(slopePoint,2,tz),t(0,-1,0),3,.075);
assert.ok(angled?.isGround && angled.normal.x<-.3 && angled.normal.y>.9);
close(angled.point.y,.33+.075*Math.hypot(1,.66/1.5));
assert.equal(a.rayWorld(t(terrain.minX-1,1.62,tz),t(1,0,0),9),null,'elevated tile does not intercept eye-level fire');
const gallery=a.terrainRises.find(x=>x.id==='a-east-gallery-rise');
assert.ok(gallery,'A must use real elevated terrain, not a decorative floor');
sceneSolids.push(gallery);a.staticWorld.hitGrid=a.buildBlockerGrid(sceneSolids);
const gx=(gallery.minX+gallery.maxX)/2,gz=(gallery.minZ+gallery.maxZ)/2;
close(a.terrainHeightAt(gx,gz),1.28);
const gWalker=t(gx-1,0,gallery.maxZ+.25);
let highest=0,previous=0;
for(let i=0;i<230;i++){
 a.moveGroundedEntity(gWalker,0,-.1,.36);
 highest=Math.max(highest,gWalker.y);
 assert.ok(Math.abs(previous-gWalker.y)<=.103,'A gallery walk has no stair snap');
 previous=gWalker.y;
}
assert.ok(gWalker.z<gallery.minZ && highest>1,'authored east lane crosses usable high ground');
const onGallery=a.rayWorld(t(gx,4,gz),t(0,-1,0),5);
const gSlope=a.rayWorld(t(gx,4,gallery.maxZ-.6),t(0,-1,0),5,.075);
assert.ok(onGallery?.solid===gallery && gSlope?.solid===gallery);
close(onGallery.point.y,1.28);
assert.ok(gSlope.normal.z>.6 && gSlope.normal.y>.6);
const short=a.terrainRises.find(x=>x.id==='a-short-rise');
assert.ok(short);
sceneSolids.push(short);a.staticWorld.hitGrid=a.buildBlockerGrid(sceneSolids);
const sx=(short.minX+short.maxX)/2,sz=(short.minZ+short.maxZ)/2;
close(a.terrainHeightAt(sx,sz),1.12);
const sWalker=t(sx,0,short.maxZ+.25);
let shortPeak=0;
for(let i=0;i<108;i++){
 a.moveGroundedEntity(sWalker,0,-.1,.36);
 shortPeak=Math.max(shortPeak,sWalker.y);
}
close(shortPeak,1.12);
assert.ok(sWalker.z<short.minZ);
const shortSlope=a.rayWorld(t(sx,3,short.maxZ-.7),t(0,-1,0),4,.075);
assert.ok(shortSlope?.solid===short && shortSlope.normal.z>.4);
console.log('Walkable terrain: 0.66m crest, continuous ascent/descent, exact slope/crest hits and round cast normals.');
console.log('Visible crate parts, rounded throwable contacts, rotated cover normals, ground sweep, and round props passed.');

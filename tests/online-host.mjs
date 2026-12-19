import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
class V {
 constructor(x=0,y=0,z=0){this.set(x,y,z);}
 set(x,y,z){Object.assign(this,{x,y,z});return this;}
 clone(){return new V(this.x,this.y,this.z);}
 addScaledVector(v,s){return this.set(this.x+v.x*s,this.y+v.y*s,this.z+v.z*s);}
 length(){return Math.hypot(this.x,this.y,this.z);}
 multiplyScalar(s){return this.set(this.x*s,this.y*s,this.z*s);}
}
const actor=(id,team,x,z)=>({id,team,pos:new V(x,0,z),alive:true,health:100,yaw:0,viewPitch:0,ammoMag:4,ammoReserve:12,weapon:'usp',nextFire:0,mesh:{flash:{visible:false}},vel:new V(),deathT:0});
const seat=actor('ct3','CT',0,0), enemy=actor('t0','T',0,-5), rear=actor('t1','T',0,8);
const host=actor('player','CT',4,0);host.isPlayer=true;
const G={time:0,round:1,half:1,ot:0,otHalf:1,state:'playing',phase:'buy'};
const reported=[];
let wall=false,smoke=false,damage=0,moved=0,visual=0;
const ctx=vm.createContext({THREE:{Vector3:V},bots:[seat,enemy,rear],player:host,G,CT:'CT',TT:'T',bomb:{state:'carried',site:'A',pos:new V(6,0,3)},
 WEAPONS:{usp:{kind:'gun',mag:12,rpm:400,damage:30,reload:.2}},clamp:(n,a,b)=>Math.max(a,Math.min(n,b)),damp:(n,b)=>b,
 rayWorld:()=>wall?{t:2}:null,raycastBots:(o,d,dist)=>dist>4?{t:4,bot:enemy,zone:'body'}:null,slotDef:()=>({id:'usp'}),
 publishBotContact:(observer,target,d,source)=>{reported.push({observer,target,d,source});return {site:'A'};},
 smokeBlocksSeg:()=>smoke,spawnTracer(){},reportBotSound(){},updateBotVisual(){visual++;},
 moveGroundedEntity:(pos,dx,dz)=>{moved++;pos.x+=dx;pos.z+=dz;},
 applyDamage(){damage++},computeReloadAmmo:(def,mag,reserve)=>({mag:def.mag,reserve:reserve-def.mag})
});
vm.runInContext(fs.readFileSync('src/js/online-host.js','utf8')+'\nglobalThis.net=NetHost',ctx);
const d=ctx.net;
const input=(seq,opts={})=>d.input({seq,forward:0,strafe:0,yaw:0,pitch:0,...opts});
assert.equal(d.init(),'ct3');assert.equal(d.owns(seat),true);assert.equal(seat.remoteHuman,true);
assert.equal(input(1,{forward:999,fire:true}),true);
d.tick(.016);assert.equal(moved,0);assert.equal(damage,0);
G.phase='live';d.tick(.016);assert.equal(moved,1);assert.ok(seat.pos.z<0&&seat.pos.z>-.08);assert.equal(damage,1);assert.equal(seat.ammoMag,3);
assert.equal(input(1),false);assert.equal(input(2,{yaw:NaN}),false);
const visible=d.snapshot();assert.ok(visible.actors.some(b=>b.id==='t0'));assert.ok(!visible.actors.some(b=>b.id==='t1'));
assert.ok(!('x' in visible.bomb));assert.equal(visible.self.weapon,'usp');
ctx.bomb.state='planted';ctx.bomb.timer=31;const concealed=d.snapshot().bomb;
assert.equal(concealed.timer,31);assert.equal(concealed.site,null);assert.equal(concealed.x,null);
ctx.bomb.state='carried';
d.tick(.016);assert.equal(damage,1,'host RPM cap');
G.time=.2;d.tick(.016);assert.equal(seat.ammoMag,3,'held semi-auto does not fire again');
assert.ok(input(2));d.tick(.016);assert.ok(input(3,{fire:true}));wall=true;d.tick(.016);assert.equal(damage,1,'wall stops ballistics');
assert.ok(!d.snapshot().actors.some(b=>b.team==='T'),'enemy geometry filtered');
wall=false;smoke=true;assert.ok(!d.snapshot().actors.some(b=>b.team==='T'),'smoke filters visibility');
G.time=.8;const before=moved;d.tick(.016);assert.equal(moved,before,'stale input stops movement');
assert.ok(input(4,{reload:true}));d.tick(.016);assert.ok(seat.reloading);
G.round=2;d.tick(.016);assert.equal(moved,before,'round boundary clears retained command');
seat.alive=false;smoke=false;assert.ok(!d.snapshot().actors.some(b=>b.team==='T'),'dead guest gets no enemy snapshots');
d.detach();assert.equal(seat.remoteHuman,false);assert.equal(d.snapshot(),null);assert.ok(visual>0);
seat.alive=true;reported.length=0;G.time=3;G.round++;G.phase='live';d.init();
let seq=0;
const frame=(offset,opts={})=>{G.time=3+offset;assert.ok(input(++seq,opts));d.tick(.016);};
for(const t of [0,.07,.14,.21])frame(t);
assert.equal(reported.length,0,'dwell has not completed');
frame(.28);assert.equal(reported[0].source,'automatic');
assert.deepEqual(Object.keys(d.snapshot().events.find(e=>e.kind==='spot')).sort(),['at','id','kind','manual','site']);
frame(.40);assert.equal(reported.length,1,'automatic scan does not spam the board');
for(let i=7;i<=25;i++)frame(i*.07);
assert.equal(reported.length,2,'automatic contact refreshes after 1.35s');
assert.equal(d.snapshot().events.filter(e=>e.kind==='spot').length,0,'automatic board refresh has no repeat event');
frame(1.9,{spot:true});assert.equal(reported.at(-1).source,'manual');
frame(1.97,{spot:true});assert.equal(reported.length,3,'holding Z does not report twice');
frame(2.04);
wall=true;frame(5.4,{spot:true});assert.equal(reported.length,3,'occluded manual request cannot report');
wall=false;frame(5.5);smoke=true;frame(6,{spot:true});assert.equal(reported.length,3,'smoke occludes Z');
smoke=false;frame(6.1);seat.flashUntil=10;frame(6.5,{spot:true});assert.equal(reported.length,3,'flash occludes Z');
d.detach();
console.log('NetHost VM: seat claim/release, validated input, buy gate, bounded motion, host RPM and damage, world/smoke/FOV filtering, ammo reload, timeout and round boundaries.');

import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const ctx=vm.createContext({console,assert});
const rd=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
vm.runInContext(rd('vendor/three.min.js').replace(/^console.warn\(/,'void ('),ctx);
vm.runInContext(rd('src/js/ordnance.js')+`
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const V=(x,y,z)=>new THREE.Vector3(x,y,z);
 let wall=true,radiusCalls=0;
 function rayWorld(o,d,span,radius) {
   radiusCalls++;
   assert.ok(radius>=0.077 && radius<=0.1);
   const planes=[[1,radius,1]];
   if(wall) planes.push([0,2-radius,-1]);
   let first=null;
   for(const [axis,where,sign] of planes) {
     const unit=d.getComponent(axis);
     if(unit*sign>=-1e-8)continue;
     const t=(where-o.getComponent(axis))/unit;
     if(t>=0&&t<=span&&(!first||t<first.t)) {
       const normal=V(0,0,0).setComponent(axis,sign);
       first={t,normal,point:o.clone().addScaledVector(d,t)};
     }
   }
   return first;
 }
 function simulate(type, origin, vel, dt=THROW_STEP, callback=true) {
   const p={type,fuse:THROW_DEFS[type].fuse,pos:origin.clone(),vel:vel.clone(),t:0,bounced:0};
   const contacts=[];
   for(let i=0;i<2000;i++){
     const done=advanceThrow(p,dt,callback?h=>contacts.push(h.normal.toArray()):undefined);
     assert.ok(p.pos.y>=THROW_DEFS[type].radius-1e-8,'floor tunneling');
     if(wall) assert.ok(p.pos.x <= 2-THROW_DEFS[type].radius+1e-8,'wall tunneling');
     if(done)return {p,contacts};
   }
   assert.fail('projectile never completed');
 }
 const he=simulate('he',V(1.7,1.6,0),V(35,1,0));
 const shadow=simulate('he',V(1.7,1.6,0),V(35,1,0),THROW_STEP,false);
 assert.deepEqual(he.p.pos.toArray(),shadow.p.pos.toArray(),'observing contacts changes trajectory');
 assert.deepEqual(he.contacts[0],[-1,0,0],'swept wall normal');
 assert.ok(he.contacts.some(h=>h[1]===1),'floor bounce');
 assert.equal(he.p.t,THROW_DEFS.he.fuse);
 const sideBreak=simulate('molotov',V(1,3,0),V(15,1,0));
 assert.ok(sideBreak.p.t<.12 && sideBreak.p.pos.y>2.5,'bottle hits side first');
 wall=false;
 const arc=simulate('smoke',V(0,1.6,0),V(12,7,0));
 assert.ok(arc.p.pos.x>10 && arc.p.t===1.6 && arc.p.bounced>0,'floor rebound on a clear arc');
 let simulations=0;
 for(const kind of Object.keys(THROW_DEFS))for(const speed of [-4,0,3,11]) {
   simulate(kind,V(0,1.6,0),V(9,speed,2));
   simulations++;
 }
 assert.ok(radiusCalls>simulations*20);
 console.log('Trajectory: 4 projectile kinds, swept high-speed wall, ground normal, bottle wall impact, exact fuse, observed trajectory equal to live stepping, '+simulations+' angle/type runs.');
`,ctx);

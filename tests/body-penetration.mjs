import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8');
const core=read('core'),map=read('map'),combat=read('combat');
class Vec {
  constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
  clone(){return new Vec(this.x,this.y,this.z);}
  addScaledVector(v,k){this.x+=v.x*k;this.y+=v.y*k;this.z+=v.z*k;return this;}
}
const c=vm.createContext({THREE:{Vector3:Vec},bots:[],player:null,smokes:[],wallAt:null,damage:[]});
const r=map.indexOf('function rayAABB(');
vm.runInContext(core.slice(core.indexOf('const WEAPONS ='),core.indexOf('// Reserve is')) + map.slice(r,map.indexOf('\nfunction ',r+1)) + read('weapons') + combat.slice(0,combat.indexOf('function applyDamage')) + `
function rayWorld(o,d,max){if(wallAt!=null&&wallAt<max)return {t:wallAt};return null;}
function applyDamage(e,raw,zone){damage.push({id:e.id,raw,zone});}
this.weaponDefs=WEAPONS;
`,c);
const def=c.weaponDefs.awp;
for(const gun of Object.values(c.weaponDefs).filter(x=>x.kind==='gun')){
  const pass=c.bodyExitBudget(gun,gun.pen,1);
  assert.ok(pass&&pass.scale>0&&pass.scale<1&&pass.power<gun.pen,gun.id+' can pass an exposed enemy with loss');
}
const guy=(id,team,z)=>({id,team,alive:true,pos:{x:0,y:0,z},crouchK:0,state:'hold'});
const shooter=guy('s','CT',0),first=guy('one','T',6),second=guy('two','T',9),third=guy('three','T',12);
const fourth=guy('four','T',14),fifth=guy('five','T',16),outside=guy('six','T',18);
c.bots.push(shooter,first,second,third,fourth,fifth,outside);
const eye=new Vec(0,1.25,0),to=new Vec(0,1.25,6);
const shoot=()=>{c.damage.length=0;return c.botBodyFollowThrough(shooter,first,def,eye,to,115,6,false);};
shoot();
assert.deepEqual(c.damage.map(x=>x.id),['two','three','four','five'],'at most four additional close targets per ray');
const armorHP=[100,100,100,100];
const received=c.damage.map((x,i)=>c.computeHitDamage(x.raw,x.zone,'awp',def,armorHP[i],true).dmg);
assert.ok(received.every((x,i)=>i===0||x<received[i-1]),'every additional victim loses less HP');
assert.ok(received[0]>=100&&received[1]<100,'a second full-health chest kill differs from a third');
assert.ok(received.slice(1).every((x,i)=>x>[90,81,73][i]),'wounded players can still die behind the front two');
c.wallAt=13;
shoot();assert.deepEqual(c.damage.map(x=>x.id),['two','three'],'an intervening barrier stops all follow-through behind it');
c.wallAt=null;shoot();
assert.ok(c.damage[0].raw<c.weaponDefs.awp.damage&&c.damage[0].raw>c.damage[1].raw);
c.wallAt=8;
shoot();assert.equal(c.damage.length,0,'a real world obstruction ends the bot follow-through');
c.wallAt=null;c.bots.push(guy('friend','CT',7));
shoot();assert.equal(c.damage.length,0,'a friendly body shields later opponents without taking damage');
const front=c.raycastBots(new Vec(0,1.25,0),new Vec(0,0,1),30,'T',new Set([first]));
assert.equal(front.bot.id,'two');
assert.ok(c.bodyExitBudget(def,.01,1)===null);
console.log('All 20 firearms have budgeted body penetration; exposed collateral damage falls, friends and cover stop subsequent hits.');

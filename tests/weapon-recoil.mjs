import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../src/js/'+name+'.js',import.meta.url),'utf8');
const core=read('core'),weapons=read('weapons');
const { defs, profile, kick }=vm.runInNewContext(core.slice(core.indexOf('const WEAPONS ='),core.indexOf('// Reserve is'))+
  weapons+'\n;({defs:WEAPONS,profile:DUST_RECOIL_PROFILE,kick:dustRecoilKick})');
const guns=Object.values(defs).filter(d=>d.kind==='gun');
assert.equal(guns.length,Object.keys(profile).length);
const sweeps=new Set();
for(const def of guns){
  const taps=Array.from({length:28},(_,i)=>kick(def,i+1,false,false));
  assert.equal(taps[0].yaw,0,def.id+' first shot does not kick sideways');
  assert.ok(taps.every(({pitch,yaw})=>Number.isFinite(pitch)&&pitch>0&&Number.isFinite(yaw)));
  if(def.auto){
    assert.ok(taps[1].pitch>taps[0].pitch&&taps[6].pitch>=taps[2].pitch);
    assert.ok(taps.slice(12).every(p=>p.yaw!==0),def.id+' held spray never wraps to a first-shot mode');
  }
  const crouch=kick(def,6,false,true),standing=kick(def,6,false,false);
  assert.ok(crouch.pitch<standing.pitch && Math.abs(crouch.yaw)<=Math.abs(standing.yaw));
  if(def.scope)assert.ok(kick(def,6,true,false).pitch<standing.pitch);
  sweeps.add(taps.map(k=>k.yaw.toFixed(6)).join(','));
}
assert.equal(sweeps.size,guns.length);
assert.ok(kick(defs.ak47,5,false,false).yaw>0&&kick(defs.m4a4,5,false,false).yaw<0);
assert.ok(weapons.indexOf('const q = camera.quaternion.clone()')<weapons.indexOf('const kick=dustRecoilKick'));
console.log('All 20 game recoil signatures, centered tap, scoped/crouch scaling, shot-order and sustained spray passed.');

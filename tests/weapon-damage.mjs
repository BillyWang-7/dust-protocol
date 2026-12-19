import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = name => fs.readFileSync(new URL('../src/js/' + name + '.js', import.meta.url), 'utf8');
const core = read('core'), map = read('map');
const v = vm.createContext({bots: [], THREE: { Vector3: class {} }});
vm.runInContext(core.slice(core.indexOf('const WEAPONS ='), core.indexOf('// Reserve is')) +
  map.slice(map.indexOf('function rayAABB('), map.indexOf('function rayAABB(')+map.slice(map.indexOf('function rayAABB(')).indexOf('\nfunction ', 1)) +
  read('combat') + read('weapons') +
  '\nthis.atRange = (id, d) => weaponRangeDamage(WEAPONS[id], d);\nthis.hit = (id, zone, armor = 100, helmet = true, scale = 1) => computeHitDamage(WEAPONS[id].damage * scale, zone, id, WEAPONS[id], armor, helmet);', v);

assert.equal(v.hit('awp','body').dmg, 112);
assert.ok(v.atRange('awp', 110) < v.atRange('awp', 30), 'AWP retains a shallow distance curve');
assert.equal(v.hit('awp','body',100,true,v.atRange('awp',110)).dmg,103);
assert.ok(v.hit('awp','legs',100,true,v.atRange('awp',110)).dmg < 100);
assert.ok(v.hit('awp','body',100,true,.62*v.atRange('awp',110)).dmg < 100);
assert.equal(v.hit('awp','stomach').dmg, 140);
assert.equal(v.hit('awp','body',0,false).dmg,115);
assert.equal(v.hit('awp','legs').dmg, 86);
assert.equal(v.hit('awp','legs').armor,100);
assert.equal(v.hit('awp','body',100,true,.62).dmg, 70, 'covered hit is not a guaranteed kill');
assert.ok(v.hit('awp','body').armor > 98, 'armor spends what it protected');
assert.ok(v.hit('ssg08','body').dmg < 100);
assert.equal(v.hit('ssg08','stomach',0,false).dmg,110);
assert.equal(v.hit('ssg08','stomach').dmg,94);
assert.ok(v.hit('ak47','head').dmg >= 100);
assert.ok(v.hit('m4a4','head').dmg < 100);
assert.ok(v.hit('m4a4','head',100,false).dmg >= 100);
assert.equal(v.hit('m4a4','body',1).dmg,32,'one point of armor cannot give full protection');
v.bots.push({alive:true,team:'T',pos:{x:0,y:0,z:5},state:'hold',crouchK:0});
const cast = y => v.raycastBots({x:0,y,z:0},{x:0,y:0,z:1},20,'T')?.zone;
assert.deepEqual([cast(1.66),cast(1.25),cast(.96),cast(.50)],['head','body','stomach','legs']);
v.bots[0].crouchK = 1;
assert.deepEqual([cast(1.36),cast(.95),cast(.66),cast(.40)],['head','body','stomach','legs']);
console.log('AWP, SSG, rifle armor, cover, and standing/crouch hit zones passed');

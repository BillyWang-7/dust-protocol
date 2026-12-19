import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const scope=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../src/js/runtime-clock.js',import.meta.url),'utf8')+'\nglobalThis.clock=createSimulationClock;',scope);
let clocks=[30,60,144].map(fps=>{
 const clock=scope.clock(), observed=[];
 for(let i=0;i<fps*3;i++)clock.advance(1/fps,dt=>observed.push(dt));
 assert.equal(observed.length,180);
 assert.ok(observed.every(dt=>dt===1/60));
 assert.equal(clock.snapshot().dropped,0);
 return clock;
});
const clock=scope.clock();
assert.equal(clock.advance(.009,()=>{}),0);
clock.reset();
assert.equal(clock.advance(.009,()=>{}),0,'partial frame is discarded on pause');
assert.equal(clock.advance(10,()=>{}),12,'hanging/inactive tab cannot fast-forward entire rounds');
assert.ok(clock.snapshot().dropped>9);
assert.equal(clock.advance(.2,()=>false),1,'match-end stops remaining simulation');
assert.equal(clock.snapshot().debt,0);
console.log('Simulation clock: 30/60/144 Hz equivalence, pause reset, hitch cap, stopped-match backlog.');

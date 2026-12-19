import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

let context=vm.createContext({});
function boot(file){vm.runInContext(fs.readFileSync(new URL('../src/js/'+file,import.meta.url),'utf8'),context,{filename:file});}
const run=s=>vm.runInContext(s,context);
for(const f of ['major-rosters.js','major-player-stats.js','major-styles.js','major-engine.js'])boot(f);
run("this.old=MajorEngine.create({teamId:'spirit',seed:'continuity'})");
const before=run('JSON.stringify(old)');
context=vm.createContext({old:JSON.parse(before)});
for(const f of ['major-rosters.js','major-player-stats.js','major-styles.js','major-sim.js','major-engine.js'])boot(f);
assert.equal(run('JSON.stringify(old)'),before,'loading a new simulation does not rewrite an old save');
const oldMatch=JSON.parse(run('JSON.stringify(old.matches.find(m=>m.winner&&!m.simulation))'));
const seeded=JSON.parse(run(`JSON.stringify(MajorSim.series({seed:old.seed+':'+${JSON.stringify(oldMatch.id)},teamA:${JSON.stringify(oldMatch.teamA)},teamB:${JSON.stringify(oldMatch.teamB)},bestOf:${oldMatch.bestOf},winners:${JSON.stringify(oldMatch.maps.map(m=>m.winner))}}))`));
assert.deepEqual(seeded.score,oldMatch.score);
assert.deepEqual(seeded.maps.map(m=>m.winner),oldMatch.maps.map(m=>m.winner));
assert.ok(seeded.regenerated);
assert.equal(run('JSON.stringify(old)'),before,'report simulation has no progression side effects');
const out=JSON.parse(run(`JSON.stringify((()=>{
  const s=MajorEngine.create({teamId:'spirit',seed:'full-model'});
  let playerMaps=0;
  while(MajorEngine.current(s)&&playerMaps<24){
    const next=MajorEngine.current(s);
    if(!MajorEngine.playMap(s,true,next.token))throw Error('player token failed');
    playerMaps++;
  }
  return {s,playerMaps};
})())`));
assert.equal(out.s.status,'champion');
const reports=out.s.matches.filter(m=>m.teamA!=='spirit'&&m.teamB!=='spirit');
assert.ok(reports.length>90);
for(const match of reports){
  assert.equal(match.winner,match.simulation?.winner);
  assert.deepEqual(match.score,match.simulation.score);
  assert.deepEqual(match.maps.map(x=>x.winner),match.simulation.maps.map(x=>x.winner));
  assert.ok(match.simulation.maps.every(m=>m.players.length===10));
}
const video=out.s.matches.filter(m=>m.teamA==='spirit'||m.teamB==='spirit');
assert.ok(video.every(m=>!m.simulation),'user matches never become generated series reports');
console.log('Major engine: immutable legacy archive; exact reconstructed AI winners; '+reports.length+' committed AI series in a complete seeded career; player results stay separate.');

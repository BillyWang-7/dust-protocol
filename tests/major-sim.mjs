import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=['major-rosters','major-player-stats','major-styles','major-sim'].map(n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8')).join('\n');
vm.runInNewContext(source+`
const ids=MAJOR_ROSTERS.map(t=>t.id);
const all=MAJOR_ROSTERS.flatMap(t=>t.players.map(p=>MajorSim.profile(t.id,p.handle)));
assert.equal(all.length,160);
assert.ok(all.every(p=>p&&p.rating>0&&p.sampleWeight>=0&&p.sampleWeight<1));
assert.ok(all.every(p=>!p.observed||p.observed.team===p.teamId));
const live=all.filter(p=>p.observed?.rounds);
assert.ok(live.length>100);
for(const p of live){
  assert.ok(Math.abs(p.rates.adr-75)<=Math.abs(p.observed.adr-75));
  assert.equal(p.sampleWeight,p.observed.rounds/(p.observed.rounds+160));
}
assert.equal(MajorSim.profile(ids[0],'unknown'),null);
assert.equal(MajorSim.series({seed:7,teamA:'custom',teamB:ids[0],bestOf:1}),null);
const verify=(report,bestOf)=>{
  assert.equal(report.players.length,10);
  assert.equal(Math.max(...report.score),(bestOf+1)/2);
  assert.equal(report.maps.length,report.scoreA+report.scoreB);
  for(const m of report.maps){
    const total=m.scoreA+m.scoreB;
    assert.equal(total,m.roundWinners.length);
    assert.equal(m.roundWinners.filter(x=>x===m.winner).length,Math.max(...m.score));
    assert.equal(m.roundWinners.at(-1),m.winner);
    assert.equal(m.players.reduce((a,p)=>a+p.kills-p.deaths,0),0);
    assert.ok(m.players.reduce((a,p)=>a+p.kills,0)<=total*9);
    assert.equal(m.players.reduce((a,p)=>a+p.eliminationDamage-100*p.kills,0),0);
    assert.ok(m.players.every(p=>p.damage>=p.eliminationDamage&&p.eliminationDamage>=40*(p.kills+p.assists)));
    assert.ok(m.players.every(p=>p.rounds===total&&p.deaths<=total&&p.kast<=100&&p.kast>=0&&p.kastRounds<=total&&p.adr===+(p.damage/total).toFixed(1)));
  }
  for(const p of report.players){
    const same=report.maps.flatMap(m=>m.players).filter(x=>x.teamId===p.teamId&&x.handle===p.handle);
    for(const key of ['kills','deaths','assists','damage','eliminationDamage','kastRounds','rounds'])assert.equal(p[key],same.reduce((a,x)=>a+x[key],0));
  }
};
for(const bestOf of [1,3,5])for(let seed=0;seed<32;seed++){
  const args={seed,teamA:ids[seed],teamB:ids[(seed+11)%32],bestOf};
  const a=MajorSim.series(args), b=MajorSim.series(args);
  assert.equal(JSON.stringify(a),JSON.stringify(b));
  verify(a,bestOf);
}
const args={seed:43,teamA:ids[0],teamB:ids[1],bestOf:3};
const known=MajorSim.series({...args,scores:[[16,14],[12,16],[13,8]]});
assert.equal(JSON.stringify(known.maps.map(m=>m.score)),JSON.stringify([[16,14],[12,16],[13,8]]));
assert.equal(known.regenerated,true);
verify(known,3);
const old=MajorSim.series({...args,winners:[ids[1],ids[0],ids[1]]});
assert.equal(JSON.stringify(old.maps.map(m=>m.winner)),JSON.stringify([ids[1],ids[0],ids[1]]));
verify(old,3);
assert.throws(()=>MajorSim.series({...args,scores:[[15,14],[13,0]]}),/Invalid MR12/);
assert.throws(()=>MajorSim.series({...args,winners:[ids[0],ids[0],ids[1]]}),/Extra maps/);
console.log(JSON.stringify({profiles:all.length,withHistoricalReference:live.length,seededSeries:96,checks:'determinism, historical shrinkage, BO, score hydration, winner hydration, arithmetic and terminal state'}));
`,{assert,console});

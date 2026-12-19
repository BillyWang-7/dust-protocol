import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const files=['major-rosters','major-history'].map(name=>fs.readFileSync(new URL('../src/js/'+name+'.js', import.meta.url),'utf8')).join('\n');
const {teams,history}=vm.runInNewContext(files+'\n;({teams:MAJOR_ROSTERS,history:MAJOR_HISTORY})');
const ids=new Set(teams.map(t=>t.id));
assert.equal(new Set(history.map(m=>m.id)).size,107);
assert.deepEqual([1,2,3,4].map(s=>history.filter(m=>m.stage===s).length),[33,33,33,8]);
assert.deepEqual([1,2,3,4].map(s=>history.filter(m=>m.stage===s).reduce((a,m)=>a+m.maps.length,0)),[53,53,82,20]);
for(const m of history){
  assert.ok(m.teams.every(id=>ids.has(id)) && m.teams[0]!==m.teams[1]);
  assert.ok(m.stage===4 ? m.round===null : m.round>=1&&m.round<=5);
  const won=[0,0];
  for(const map of m.maps){assert.ok(map.score[0]!==map.score[1] && map.score.every(x=>Number.isInteger(x)&&x>=0));won[map.score[0]>map.score[1]?0:1]++;}
  assert.deepEqual(won,Array.from(m.score));
}
const final=history.find(m=>m.stage===4 && m.roundLabel==='FINAL');
assert.deepEqual(Array.from(final.teams),['natus_vincere','furia']);
assert.deepEqual(Array.from(final.score),[1,3]);
assert.deepEqual(Array.from(final.maps, x=>x.name),['dust2','ancient','inferno','cache']);
console.log('Verified historical archive: 107 series, 208 maps, exact Singapore grand final');

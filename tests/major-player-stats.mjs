import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = ['major-rosters','major-history','major-player-stats'].map(name =>
  fs.readFileSync(new URL('../src/js/' + name + '.js', import.meta.url), 'utf8')).join('\n');
const {rosters,fixtures,stats,maps} = JSON.parse(vm.runInNewContext(script + `
JSON.stringify({rosters:MAJOR_ROSTERS,fixtures:MAJOR_HISTORY,stats:MAJOR_PLAYER_STATS,maps:MAJOR_PLAYER_MAP_STATS})`));
const playerTeam = Object.fromEntries(rosters.flatMap(t=>t.players.map(p=>[p.handle,t.id])));
assert.equal(Object.keys(playerTeam).length,160);
assert.deepEqual(Object.keys(stats).sort(),Object.keys(playerTeam).sort());
assert.deepEqual(Object.keys(maps).sort(),fixtures.map(f=>f.id).sort());
const rows = {};
let count = 0;
for (const f of fixtures) {
  assert.equal(maps[f.id].length, f.maps.length);
  for (const [i,map] of maps[f.id].entries()) {
    const source = f.maps[i];
    assert.equal(map.name,source.name);
    assert.equal(map.rounds,source.score[0]+source.score[1]);
    assert.equal(Object.keys(map.players).length,10);
    for (const team of f.teams) assert.equal(Object.keys(map.players).filter(p=>playerTeam[p]===team).length,5);
    for (const [key,v] of Object.entries(map.players)) {
      for (const n of v.slice(0,4)) assert.ok(n===null||Number.isSafeInteger(n)&&n>=0);
      for (const n of v.slice(4)) assert.ok(n===null||Number.isFinite(n)&&n>=0);
      assert.equal(v.length,6);
      assert.ok(v[5]===null||v[5]<=100);
      assert.ok(v[0]===null||v[3]===null||v[3]<=v[0]);
      (rows[key] ||= []).push({v,rounds:map.rounds});
    }
    count++;
  }
}
assert.equal(fixtures.length,107);
assert.equal(count,208);
for (const [handle,s] of Object.entries(stats)) {
  const raw = rows[handle];
  assert.equal(s.team,playerTeam[handle]);
  assert.equal(s.maps,raw.length);
  assert.equal(s.rounds,raw.reduce((x,r)=>x+r.rounds,0));
  const fields = ['kills','deaths','assists','headshots','adr','kast'];
  for(const [i,field] of fields.entries()){
    const expected = raw.some(r=>r.v[i]===null) ? null : raw.reduce((x,r)=>x+r.v[i]*(i>=4?r.rounds:1),0);
    assert.equal(s[field],i>=4&&expected!==null?Math.round(expected/s.rounds*10)/10:expected);
  }
}
// Organizer score sheet spot-checks, distinct stages and a historic substitute.
assert.deepEqual(maps['s1-04'][0].players.poiii,[20,10,7,14,111.8,78.9]);
assert.deepEqual(maps['s4-08'].map(o=>o.players.KSCERATO[0]),[15,21,8,15]);
assert.equal(stats.history.maps,7);
assert.equal(stats.history.team,'9z_globant');
assert.equal(stats.ZywOo.kills,250);
assert.equal(stats.donk.kills,265);
assert.ok(Object.values(stats).every(s=>!Object.hasOwn(s,'rating')));
console.log('Major player stats: 160 players, 107 series, 208 maps, true lineup/round/aggregation and organizer examples pass.');

import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../src/js/major-performance.js',import.meta.url),'utf8')+'\nthis.api=MajorPerformance;',context);
const api=context.api, old={schema:1,state:{history:['old-map']}};
assert.equal(api.summary(old).maps,0);
assert.equal(api.summary(old).kills,null,'unknown legacy data is not guessed');
assert.ok(!api.record(old,{token:'old-map',other:'a'},{kills:99},{rounds:0}), 'incomplete map is not recorded');
const a={token:'local:a:0',other:'a',stage:2,round:1,mapIndex:0};
const b={token:'local:b:0',other:'b',stage:2,round:2,mapIndex:0};
assert.ok(api.record(old,a,{kills:10,assists:3,deaths:8,shots:27,hits:15,damage:1240,headshots:4,plants:1},
  {score:[13,7],rounds:20,won:true}));
assert.ok(!api.record(old,a,{kills:100},{rounds:20}), 'duplicate settlement never credits again');
assert.ok(api.record(old,b,{kills:9,deaths:12,damage:1180,defuses:1},{score:[7,13],rounds:20,won:false}));
const sum=api.summary(JSON.parse(JSON.stringify(old)));
assert.equal(sum.maps,2);assert.equal(sum.rounds,40);assert.equal(sum.kills,19);assert.equal(sum.assists,3);assert.equal(sum.deaths,20);
assert.equal(sum.adr,60.5);assert.equal(sum.kd,.95);assert.equal(sum.records[1].opponent,'b');
assert.deepEqual([...sum.records[0].score],[13,7]);
sum.records[0].score[0]=500;assert.equal(old.playerPerformance[0].score[0],13,'rendered record does not mutate save');
assert.equal(sum.records[0].roster,null,'valid legacy map does not invent teammate or opponent rows');

const starter='ZywOo', match={...a,handle:starter}, own={kills:10,deaths:8,assists:3,damage:1240};
const meta={score:[13,7],rounds:20,won:true};
const makeRoster=()=>Array.from({length:10},(_,i)=>({
  handle:i===0?starter:'bot-'+i,side:i<5?'own':'opponent',human:i===0,
  kills:i===0?own.kills:i,deaths:i===0?own.deaths:i+1,assists:i===0?own.assists:0,
  enemyDamage:i===0?1190:i*80,rate:'not a stored field'
}));
const campaign={schema:1,handle:starter}, supplied=makeRoster();
assert.ok(api.record(campaign,match,own,{...meta,roster:supplied}));
supplied[0].handle='changed after settlement';supplied[1].enemyDamage=-999;supplied.pop();
const saved=JSON.parse(JSON.stringify(campaign));
const record=api.summary(saved).records[0];
assert.equal(record.roster.length,10);
assert.equal(record.roster.filter(x=>x.side==='own').length,5);
assert.equal(record.roster.filter(x=>x.side==='opponent').length,5);
assert.equal(record.roster.filter(x=>x.human).length,1);
assert.equal(record.roster[0].handle,starter);
assert.equal(record.roster[0].human,true);
assert.equal(record.roster[1].human,false);
assert.equal(record.roster[9].human,false);
assert.equal(record.roster[0].enemyDamage,1190,'comparison keeps distinct enemy damage instead of copying old personal damage');
assert.equal(record.roster[1].enemyDamage,80);
assert.ok(!Object.hasOwn(record.roster[0],'rate'),'unknown roster fields are not exported');
record.roster[0].enemyDamage=400;
assert.equal(saved.playerPerformance[0].roster[0].enemyDamage,1190,'view mutation cannot change nested saved roster');

for (const [name,alter] of [
  ['missing seat',rows=>rows.pop()],
  ['duplicate handle',rows=>{rows[8].handle=rows[1].handle;}],
  ['wrong side count',rows=>{rows[1].side='opponent';}],
  ['extra human',rows=>{rows[2].human=true;}],
  ['opponent human',rows=>{rows[0].side='opponent';rows[5].side='own';}],
  ['invalid source flag',rows=>{rows[0].human='true';}],
  ['wrong replacement identity',rows=>{rows[0].handle='not-the-selected-player';}],
  ['different personal score',rows=>{rows[0].kills=999;}],
  ['negative damage',rows=>{rows[9].enemyDamage=-1;}]
]){
  const rows=makeRoster();
  alter(rows);
  const save={schema:1,handle:starter};
  assert.ok(api.record(save,match,own,{...meta,roster:rows}),name+': invalid optional roster must not discard personal stats');
  assert.equal(api.summary(save).records[0].roster,null,name+': must not expose an untrusted comparison');
  assert.equal(api.summary(save).kills,own.kills,name+': valid personal stats still available');
}
saved.playerPerformance[0].roster[7].enemyDamage=-1;
assert.equal(api.summary(saved).records[0].roster,null,'malformed roster imported from storage degrades to personal-only');
console.log('Major personal stats: local totals, legacy fallback, duplicate prevention, score orientation, weighted ADR, exact 5v5 source/identity and immutable comparison records.');

const archived={schema:1,teamId:'own',handle:starter,state:{seed:'keep',matches:[
  {id:'m1',stage:3,round:1,teamA:'old',teamB:'own',maps:[{winner:'old'},{winner:'own'},{winner:'own'}]},
  {id:'m2',stage:3,round:2,teamA:'own',teamB:'a',maps:[{winner:'own'}]},
  {id:'ai',stage:3,round:2,teamA:'q',teamB:'r',maps:[{winner:'q'}]}
]}};
assert.ok(api.record(archived,{...match,token:'keep:own:m2:0'},own,{...meta,roster:makeRoster()}));
const before=JSON.stringify(archived);
const prior=api.allPlayedMaps(archived);
assert.equal(prior.length,4,'legacy and modern maps include only the player’s club');
assert.equal(prior[0].opponent,'old');assert.equal(prior[0].won,false);assert.equal(prior[1].won,true);
assert.equal(prior[0].score,null);assert.equal(prior[0].rounds,null);assert.equal(prior[0].legacyOutcomeOnly,true);
assert.equal(prior[3].roster.length,10,'token merge prefers the recorded telemetry when present');
assert.equal(api.summary(archived).maps,1,'legacy-only maps are excluded from real player averages');
assert.equal(JSON.stringify(archived),before,'reading legacy match wins never changes the save');

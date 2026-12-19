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
console.log('Major personal stats: genuine local totals, empty legacy save, duplicate prevention, score orientation and round-weighted ADR.');

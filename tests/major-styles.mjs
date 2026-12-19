import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const load=name=>fs.readFileSync(new URL('../src/js/'+name+'.js',import.meta.url),'utf8');
const files=['core','map-layout','map','bots','major-rosters','major-engine','major-styles','major-ui'].map(load).join('\n');
vm.runInNewContext(`
class Vector {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){Object.assign(this,{x,y,z});return this;}
  copy(v){return this.set(v.x,v.y,v.z);}
}
const THREE={Vector3:Vector};
const document={getElementById:()=>null};
let seed=25;
Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
`+files+`
const roster=(side,team)=>team.players.map((p,i)=>({
 id:side+i,baseTeam:side,team,teamSlot:i,index:i,name:p.handle,pos:tileCenter(...SPAWN_TILES[side][i]),lastPos:new Vector(),
 buyStyle:'rifle',weapon:side==='CT'?'m4a4':'ak47',moveSpeed:4.2,nades:{flash:0,smoke:0},buyStance:'full'
})).map(b=>({...b,team:side,alive:true}));
const a=MAJOR_ROSTERS.find(t=>t.id==='vitality'),b=MAJOR_ROSTERS.find(t=>t.id==='natus_vincere');
buildGrid();G.time=1;G.phase='live';G.round=2;
assert(MajorStyles.profiles.length>=15);
for(const p of MajorStyles.profiles){
  assert(MAJOR_ROSTERS.find(t=>t.id===p.team)?.players.some(x=>x.handle===p.handle),'stale roster '+p.handle);
  assert(p.source.startsWith('https://'));
}
assert.equal(MajorStyles.get('natus_vincere','flameZ'),null,'no cross-team profile leak');
player={alive:true,pos:new Vector(),team:CT};
bots=[...roster(CT,a).slice(0,4),...roster(TT,b)];
MajorMode.applyRoster({own:a.id,other:b.id,handle:'apEX',score:[0,0],bestOf:1,mapIndex:0});
assert.equal(player.displayName,'apEX');
assert.deepEqual(Array.from(bots.slice(0,4),z=>z.majorRole.role).join(','),'awp,entry,support,lurk');
assert.equal(bots.find(z=>z.name==='b1t').majorRole.role,'anchor');
MajorMode.applyRoster(null);
assert(bots.every(z=>z.majorRole===null),'classic clears profile state');
const first=roster(TT,a);
const p=first.find(z=>z.name==='ZywOo');
p.majorRole=MajorStyles.get(a.id,p.name);p.money=5800;
assert.equal(pickBotPurchase(p,5).id,'awp');
p.money=800;
assert.equal(pickBotPurchase(p,1).id,'glock');
p.money=3400;
assert(pickBotPurchase(p,5).spent<=3400);
const scores={entry:0,lurk:0,support:0,anchor:0}, neutral={...scores};
for(let i=0;i<24;i++){
  const tt=roster(TT,a),ct=roster(CT,b);
  for(const z of tt) z.majorRole=MajorStyles.get(a.id,z.name);
  for(const z of ct) z.majorRole=MajorStyles.get(b.id,z.name);
  const site=i%2?'A':'B',seedStart=seed;
  const genericT=roster(TT,a),genericCT=roster(CT,b);
  bomb={state:'carried',carrier:genericT[i%genericT.length]};
  const nOrders=assignAttackOrders(genericT,site,'default').roles;
  for(const [key,handle] of [['entry','flameZ'],['lurk','ropz'],['support','mezii']]){
    if(genericT.find(z=>z.id===nOrders.find(z=>z.role===key).id)?.name===handle)neutral[key]++;
  }
  bots=genericCT;
  assignDefenseOrders(genericCT);
  if(genericCT.find(z=>z.name==='b1t').tacticalRole==='anchor')neutral.anchor++;
  seed=seedStart;
  bomb={state:'carried',carrier:tt[i%tt.length]};
  const orders=assignAttackOrders(tt,site,'default').roles;
  for(const [key,handle] of [['entry','flameZ'],['lurk','ropz'],['support','mezii']]){
    if(tt.find(z=>z.id===orders.find(z=>z.role===key).id)?.name===handle)scores[key]++;
  }
  bots=ct;
  const def=assignDefenseOrders(ct);
  if(ct.find(z=>z.name==='b1t').tacticalRole==='anchor')scores.anchor++;
  assert(def.roles.length===5);
}
assert(scores.entry>=12,'entry preference weak '+JSON.stringify(scores));
assert(scores.lurk>=14,'lurk preference weak '+JSON.stringify(scores));
assert(scores.support>=12,'support preference weak '+JSON.stringify(scores));
assert(scores.anchor>=15,'CT anchor preference weak '+JSON.stringify(scores));
assert(Object.keys(neutral).every(k=>scores[k]>neutral[k]),'role signals must improve assignment relative to neutral '+JSON.stringify(neutral));
const weapon={weapon:'m4a4',crouchK:0,aimTime:1};
const target={speedNow:2,crouchK:0};
assert.equal(botAccuracy(weapon,target,DIFFICULTY.normal,20),
 botAccuracy({...weapon,majorRole:MajorStyles.get(a.id,'flameZ')},target,DIFFICULTY.normal,20));
console.log(JSON.stringify({verifiedProfiles:MajorStyles.profiles.length,totalCases:24,scores,neutral}));
`,{assert,console});

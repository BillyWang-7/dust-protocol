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
const profile=(team,handle)=>MajorStyles.get(team,handle);
const stageCoverage={1:0,2:0,3:0};
for(const team of MAJOR_ROSTERS)for(const member of team.players){
  const p=profile(team.id,member.handle);
  if(p)stageCoverage[team.stage]++;
}
assert.equal(stageCoverage[1],80,'all 16 exact Stage 1 lineups mapped without missing/substituted players');
assert.equal(stageCoverage[2],29);
assert.equal(stageCoverage[3],32);
assert.equal(profile('9z_globant','history').buy,'scope');
assert.equal(profile('9z_globant','meyern'),null,'absent roster player must not receive the substitute profile');
assert.equal(profile('100_thieves','dev1ce').buy,'scope');
assert.equal(profile('liquid','NAF-FLY').ctPosition,'anchor');
assert.equal(profile('liquid','NAF-FLY').tPosition,'lurker');
assert.equal(profile('liquid','EliGE').tPosition,'pack');
assert.equal(profile('liquid','EliGE').entry,0,'published opener/pack is not evidence of site entry');
assert.equal(profile('faze_clan','jcobbb').entry,0,'T pack remains neutral');
assert.equal(profile('ninjas_in_pyjamas','Krimbo').tPosition,'flex');
assert.equal(profile('ninjas_in_pyjamas','Krimbo').lurk,0,'T flex is neutral');
assert(profile('pvision','Jame').labels.includes('igl')&&profile('pvision','Jame').buy==='scope','dual AWP/IGL keeps budget priority');
assert(!profile('m80','Swisher').labels.includes('opener'));
assert(!profile('flyquest','nettik').labels.includes('igl'));
assert.equal(profile('imperial_esports','VINI').buy,'utility');
assert(profile('natus_vincere','b1t').anchor>=8&&profile('natus_vincere','b1t').lurk>=8,'CT anchor and T lurk are independent choices');
assert(profile('vitality','ropz').anchor>=8&&profile('vitality','ropz').lurk>=8);
assert(profile('mibr','insani').reserve>0&&profile('mibr','insani').entry===0,'CT mid-control is not a T entry role');
assert(profile('g2_esports','HeavyGod').anchor>=8&&profile('g2_esports','HeavyGod').entry===0);
assert(profile('fut_esports','Krabeni').lurk>=8&&profile('fut_esports','Krabeni').entry<0,'lurk IGL does not become a front-leading IGL');
assert(profile('nemiga_gaming','robo').entry>0);
assert.equal(profile('nemiga_gaming','SYPH0').anchor,10);
assert.equal(profile('fut_esports','cmtry'),null,'former FUT player is not in Singapore snapshot');
assert.equal(profile('astralis','cmtry'),null,'Singapore substitute must not inherit replaced player style');
assert.equal(profile('aurora_gaming','Wicadia').buy,'utility','coach verifies utility awareness, not an AWP role');
assert.equal(profile('legacy','latto').entry,0,'CT anchor data says nothing about T openings');
assert.equal(profile('aurora_gaming','woxic').buy,'scope');
assert.equal(profile('bb_team','zorte').buy,'scope');
for(const p of MajorStyles.profiles){
  for(const key of ['entry','support','lurk','anchor','reserve'])assert(Number.isFinite(p[key]),p.handle+' finite preference');
  for(const key of ['accuracy','aim','damage','reaction','vision','hp','rating'])assert(!Object.hasOwn(p,key),p.handle+' must not have gameplay advantages');
}
assert.equal(profile('astralis','Staehr').role,'secondVoice','secondary voice is not elevated to IGL');
assert.equal(profile('astralis','ryu').anchor,0,'verified T lurk does not force a CT anchor');
assert(profile('astralis','ryu').lurk>0);
assert.equal(profile('falcons','NiKo').role,'extremity','at Singapore he was not yet IGL');
assert.equal(profile('falcons','TeSeS').entry,0,'CT anchor does not force a T attack position');
assert.equal(profile('legacy','ksloks').confidence,'direct','the actual stand-in has event-specific evidence');
assert.equal(profile('legacy','n1ssim'),null,'replaced player cannot inherit the Major slot');
const weapon={weapon:'m4a4',crouchK:0,aimTime:1};
const target={speedNow:2,crouchK:0};
assert.equal(botAccuracy(weapon,target,DIFFICULTY.normal,20),
 botAccuracy({...weapon,majorRole:MajorStyles.get(a.id,'flameZ')},target,DIFFICULTY.normal,20));
console.log(JSON.stringify({verifiedProfiles:MajorStyles.profiles.length,stageCoverage,totalCases:24,scores,neutral}));
`,{assert,console});

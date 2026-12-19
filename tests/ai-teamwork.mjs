import fs from 'node:fs';
import vm from 'node:vm';

const source = ['core','map-layout','map','weapons','bots'].map(n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8')).join('\n');
const context = vm.createContext({console});
vm.runInContext(`
class TestVector {
  constructor(x=0,y=0,z=0){this.set(x,y,z);}
  set(x,y,z){Object.assign(this,{x,y,z});return this;}
  copy(v){return this.set(v.x,v.y,v.z);}
  clone(){return new TestVector(this.x,this.y,this.z);}
  addScaledVector(v,s){return this.set(this.x+v.x*s,this.y+v.y*s,this.z+v.z*s);}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
}
const THREE={Vector3:TestVector};
let seed=20261219;
Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const localStorage = { v:null,setItem(k,v){this.v=v;},getItem(){return this.v;} };
const Sound = {gun(){},_noise(){}};
const spatialPan=()=>0;const weaponTracerStyle=()=>1;let tracer;const spawnTracer=(from,to)=>{tracer={from:from.clone(),to:to.clone()};};
let shot = null;
let events=[];const TeamRadio={event:(name,event)=>events.push({name,event})};
function applyDamage(target,raw,zone){shot={raw,zone};}
`+source+`
buildGrid();
const checks=[];
const check=(ok,desc)=>{if(!ok)throw Error(desc);checks.push(desc);};
const names=Object.keys(DIFFICULTY);
check(names.join(',')==='easy,trained,normal,hard,elite','five stable difficulty keys');
check(names.every((key,i)=>{
  if(i===0)return true;
  const p=DIFFICULTY[names[i-1]],t=DIFFICULTY[key];
  return t.aim>p.aim&&t.reaction<p.reaction&&t.dmg>=p.dmg&&t.thinkMin<p.thinkMin&&t.skill>p.skill;
}),'tiers strictly progress in aim, reaction, sensory cadence and grenade judgement');
for(const key of names) {
  G.difficulty=key; saveSettings(); G.difficulty='normal'; loadSettings();
  check(G.difficulty===key,'persistent '+key);
}
G.cross.mode='static';saveSettings();G.cross.mode='dynamic';loadSettings();
check(G.cross.mode==='static','crosshair mode persists without breaking saved difficulty');
const bot=(side,i,tile)=>({id:side+i,team:side,index:i,teamSlot:i,alive:true,pos:tileCenter(...tile),lastPos:new TestVector(),
  buyStyle:['entry','utility','rifle','scope','rifle'][i],buyStance:'full',weapon:side===CT?'m4a4':'ak47',
  nades:{flash:i===1?1:0,smoke:i===1?1:0,he:0,molotov:0},money:3500,armor:100,defuseKit:side===CT&&i===1,
  moveSpeed:4.2, health:100, yaw:0, speedNow:0, crouchK:0, aimTime:.85, nadeCooldown:3,
  lastSeenT:-10,lastSeenPos:new TestVector(),mesh:{flash:null}});
const createSide=(side,n=5)=>Array.from({length:n},(_,i)=>bot(side,i,SPAWN_TILES[side][i]));
for(const side of [CT,TT]) for(const [i,money] of [0,800,1450,2400,3700,6500].entries()){
  const b=createSide(side)[i%5];b.money=money;
  const buy=pickBotPurchase(b,i<=1?1:4,false,false);
  check(buy.cash>=0&&buy.spent+buy.cash===money&&Object.entries(buy.nades).every(([k,n])=>n<=NADE_CAPS[k]),
    side+' purchase balanced and capped at '+money);
}
const carried=createSide(CT)[1]; carried.money=800; carried.weapon='awp';carried.nades.flash=1;
const held=pickBotPurchase(carried,4,true,true);
check(held.id==='awp'&&held.armor===100&&held.kit&&held.nades.flash>=1,'survivors retain rifle/armor/kit/utility without paying again');

G.phase='live';G.round=5;G.time=12;
player={...bot(CT,0,SPAWN_TILES.CT[0]), isPlayer:true};
let planCount=0;
for(const site of ['A','B']) for(const kind of ['rush','split','default']) for (const humanCarries of [false,true]) {
  const side=createSide(TT,humanCarries?4:5);bots=side;G.tSite=site;
  bomb={state:'carried',carrier:humanCarries?{...side[0],id:null,isPlayer:true}:side.at(-1)};
  const orders=assignAttackOrders(side,site,kind);
  const roles=orders.roles.map(r=>r.role), lanes=new Set(orders.roles.map(r=>r.lane));
  check(roles.includes('entry')&&roles.includes('support')&&roles.includes('carrier')===!humanCarries&&orders.roles.length===side.length,
    site+' '+kind+' intentional roles, human carrier='+humanCarries);
  check(kind==='rush'?lanes.size===1:lanes.size>=2,'distinct lanes for '+site+' '+kind+' '+humanCarries);
  if(site==='A'&&kind==='default') check(orders.roles.some(r=>r.role==='support'&&r.lane===1&&!r.fallback)&&orders.roles.some(r=>r.role==='entry'&&r.lane===0),
    'default A always uses authored Short and retains Long, human carrier='+humanCarries);
  check(new Set(orders.roles.map(r=>r.target.join())).size===side.length,'separate objectives for '+site+' '+kind+' '+humanCarries);
  check(orders.roles.every(r=>!r.fallback&&r.startIn>=0&&r.startIn<=9)&&side.every(b=>b.path.length>0),
    'reachable authored paths and bounded pace '+site+' '+kind+' '+humanCarries);
  if(kind==='default'){
    const lurk=side.find(b=>b.tacticalRole==='lurk'), earlier=G.time;
    check(lurk && lurk.routeSite!==site && lurk.lurkReleaseT-G.time>=50 &&
      lurk.goalTile.join()===T_ROUTES[lurk.routeSite][0].at(-4).join(),
      'default holds opposite map control before commitment '+site+' '+humanCarries);
    releaseAttackLurk(lurk);
    check(lurk.tacticalRole==='lurk','lurk does not quietly join early');
    G.time=lurk.lurkReleaseT+1;releaseAttackLurk(lurk);
    check(lurk.tacticalRole==='flank' && lurk.routeSite===site && lurk.path.length>0,'lurk rejoins safely if the plant stalls');
    G.time=earlier;
  }
  if(!humanCarries) check(bomb.carrier.goalTile.join()===PLANT_TILES[site].join(),'carrier queues the actual plant tile');
  planCount++;
}
{
  const squad=createSide(TT,4);bots=squad;bomb={state:'carried',carrier:squad.at(-1)};
  const originalTeam=player.team,originalPos=player.pos.clone();
  const make=()=>{G.time=40;G.phase='live';for(const b of squad){b.alive=true;b.pos.copy(tileCenter(...SPAWN_TILES.T[b.teamSlot]));}
    assignAttackOrders(squad,'A','default');
    const support=squad.find(b=>b.shortSync);
    player.team=TT;player.pos.copy(tileCenter(...support.shortSync.longBend));
    return support;
  };
  let s=make(), long=squad.find(b=>b.tacticalRole==='entry');
  check(!!s&&s.shortSync.short.join()===T_ROUTES.A[1].at(-3).join()&&
    s.shortSync.long.join()===T_ROUTES.A[0].at(-3).join(),'A default sync uses the authored Short and Long approaches');
  check(!waitForALong(s)&&s.shortSync.arrivedAt===null,'Short support never waits before actually reaching its staging area');
  s.pos.copy(tileCenter(...s.shortSync.short));
  check(waitForALong(s)&&s.shortSync.arrivedAt===40,'Short stages even after the old arrival time estimate');
  long.pos.copy(tileCenter(s.shortSync.long[0],s.shortSync.long[1]-2));G.time=40.5;
  check(!waitForALong(s)&&s.shortSync.reason==='long-ready'&&s.shortSync.releasedAt===40.5,'actual Long movement releases the staged support');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));
  check(waitForALong(s),'healthy Long teammates can make the support wait');
  G.time=42.39;check(waitForALong(s),'stage window holds until its bound when Long has not arrived');
  G.time=42.41;check(!waitForALong(s)&&s.shortSync.reason==='timeout'&&s.stageReleaseT<=G.time,'2.4s cap also clears the previous ETA gate');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));
  for(const b of squad)if(b.tacticalLane===0)b.routeSite='B';
  check(!waitForALong(s)&&s.shortSync.reason==='no-partner','healthy wrong-route bots never delay the support');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));s.lastHitT=G.time-.1; s.lastHitBy={team:CT};
  check(!waitForALong(s)&&s.shortSync.reason==='contact','recent direct combat cancels the optional wait');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));s.lastHitT=-10;
  player.team=TT;player.pos.copy(tileCenter(...s.shortSync.long));
  for(const b of squad)if(b.tacticalLane===0)b.alive=false;
  check(!waitForALong(s)&&s.shortSync.reason==='player-ready','living local human at Long releases support even without another Long bot');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));
  long=squad.find(b=>b.tacticalRole==='entry');
  long.pos.copy(tileCenter(...s.shortSync.longBend));
  const opposition=bot(CT,0,SPAWN_TILES.CT[0]);
  long.target=opposition;long.lastSeenT=G.time;
  check(waitForALong(s),'target sight alone at the outer bend is not treated as pressure');
  long.lastShotT=G.time;long.target={...opposition,isMemory:true};
  check(waitForALong(s),'memory fire near Long does not release Short');
  long.target=opposition;
  check(!waitForALong(s)&&s.shortSync.reason==='long-contact','recent personal sight and fire from the actual Long bend release Short');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));
  long=squad.find(b=>b.tacticalRole==='entry');long.lastHitBy=opposition;long.lastHitT=G.time;
  check(waitForALong(s),'contact outside the authored Long bend does not release Short');
  long.pos.copy(tileCenter(...s.shortSync.longBend));
  check(!waitForALong(s)&&s.shortSync.reason==='long-contact','recent enemy hit received near Long also releases Short');
  s=make();s.pos.copy(tileCenter(...s.shortSync.short));
  const vanilla=s.stageReleaseT;
  player.pos.copy(tileCenter(...SPAWN_TILES.T[0]));
  check(!waitForALong(s)&&s.shortSync.arrivedAt===null&&s.stageReleaseT===vanilla,'idle human elsewhere never arms gate or changes normal ETA');
  player.pos.copy(tileCenter(...s.shortSync.longBend));G.cpuOnly=true;
  check(!waitForALong(s)&&s.shortSync.arrivedAt===null&&s.stageReleaseT===vanilla,'bot-only rounds preserve normal staging');
  G.cpuOnly=false;
  player.pos.copy(tileCenter(48,27));
  check(waitForALong(s)&&s.shortSync.arrivedAt===40,'human passage between outer and inner Long regions is continuous');
  player.pos.copy(tileCenter(...SPAWN_TILES.T[0]));
  check(!waitForALong(s)&&s.shortSync.reason==='player-left'&&s.stageReleaseT<=G.time,'leaving an armed staging order releases immediately');
  player.team=originalTeam;player.pos.copy(originalPos);
  for(const [site,kind] of [['B','default'],['A','split'],['A','rush']]){
    assignAttackOrders(squad,site,kind);
    check(squad.every(b=>!b.shortSync),site+' '+kind+' does not inherit the optional A-default gate');
  }
}
for (const n of [4,5]) {
  const ct=createSide(CT,n);bots=ct;
  const plan=assignDefenseOrders(ct);
  check(plan.roles.length===n&&plan.roles.filter(r=>r.role==='anchor').length===2&&new Set(plan.roles.map(r=>r.target.join())).size===n,
    'CT holds both sites distinctly with '+n+' seats');
}
for(const site of ["A","B"]) CT_HOLDS[site].slice(0,3).forEach((tile,i)=>{
 const a=tileCenter(...tile), t=tileCenter(...SITE_THREATS[site].fromT[i]);
 check(losClear(a.x,a.z,t.x,t.z,true),site+' crossfire slot '+i+' can see its assigned lane');
});
const beforeSetupRandom=Math.random;
Math.random=()=>0.05;
const defense=createSide(CT,5);bots=defense;
const setupWithReserve=assignDefenseOrders(defense);
const reserve=defense.find(b=>b.homeSite==='MID');
check(setupWithReserve.roles.filter(r=>r.site==='A').length===2 && setupWithReserve.roles.filter(r=>r.site==='B').length===2 && reserve?.tacticalRole==='reserve' && reserve.path.length>0,'5v5 balanced defense has two site pairs and one reachable swing reserve');
G.phase='live'; G.time=200;G.ctRotateSite='';G.ctRotateT=0;G.nextCTPlanCheck=0;
const aContact=tileCenter(...PLANT_TILES.A);
G.ctTacticalContacts={first:{x:aContact.x,z:aContact.z,seenAt:G.time}};
updateCTRotation();
check(reserve.rotSite==='A'&&defense.filter(b=>b.rotating).length===1,'one confirmed attacker can call only the reserve');
const firstReinforcement=events.at(-1)?.event;
check(firstReinforcement?.team===CT&&firstReinforcement.action==='reinforce'&&firstReinforcement.site==='A'&&firstReinforcement.speaker===reserve&&firstReinforcement.valid(),
      'a real CT rotation calls the assigned reserve and its confirmed destination');

G.time+=2;G.ctTacticalContacts={first:{x:aContact.x,z:aContact.z,seenAt:G.time},second:{x:aContact.x+2,z:aContact.z,seenAt:G.time}};
updateCTRotation();
check(defense.filter(b=>b.rotating).length===2&&defense.filter(b=>b.tacticalRole==='anchor').every(b=>!b.rotating),'two confirmed contacts add nearest mobile support while anchors retain both sites');
G.time+=1;G.ctTacticalContacts={identified:{x:aContact.x,z:aContact.z,seenAt:G.time,carries:true}};
updateCTRotation();
check(defense.some(b=>b.homeSite==='B'&&b.tacticalRole==='anchor'&&b.rotSite==='A'),
      'only verified fresh bomb sighting releases the opposite anchor');
const oldRotation=defense.find(b=>b.homeSite==='B'&&b.tacticalRole==='anchor');
const originalHold=oldRotation.rotationOrder.tile.join();
oldRotation.target={alive:true};
recoverCTRotation(0,0,'B');
check(oldRotation.rotating,'fresh contradictory C4 does not pull a fighting defender from a duel');
oldRotation.target=null;
for(let i=0;i<5;i++) recoverCTRotation(0,0,'B');
check(!oldRotation.rotating && oldRotation.holdTile.join()===originalHold,'credible opposite C4 call rebuilds the original guard position');
const returnOrder=events.find(({event})=>event.action==='return'&&event.speaker===oldRotation)?.event;
check(returnOrder?.valid()&&!firstReinforcement.valid(),'actual CT return supplies new order and cancels invalid reinforcement broadcast');

Math.random=beforeSetupRandom;
const normal=DIFFICULTY.normal;
const shooter=createSide(CT)[0], opponent=createSide(TT)[0];
shooter.pos.set(0,0,0);opponent.speedNow=3.8;
check(botAccuracy(shooter,opponent,normal,18)===botAccuracy({...shooter,team:'T'},{...opponent,team:'CT',isPlayer:true},normal,18),
      'accuracy same for mirrored teams and identical human/bot movement');
check(botAccuracy({...shooter,weapon:'usp'},opponent,normal,25)>botAccuracy({...shooter,weapon:'glock'},opponent,normal,25) &&
      botAccuracy({...shooter,weapon:'usp'},opponent,normal,4)===botAccuracy({...shooter,weapon:'glock'},opponent,normal,4),
      'weapon cone affects ranged accuracy but not the point-blank probability floor');
const oldLos=losClear; losClear=()=>true;
player={...opponent,id:'player',alive:true,isPlayer:true,pos:new TestVector(0,0,-9.8)};
const near={...opponent,alive:true,isPlayer:false,pos:new TestVector(0,0,-9)};
bots=[shooter,near];G.phase='live';G.difficulty='normal';G.ctTacticalContacts=Object.create(null);
botThink(shooter,false);
check(shooter.target===near,'closer visible bot beats farther human');
check(Object.keys(G.ctTacticalContacts).length===2,'CT sighting records distinct visible contacts, not radar duplication');

{
G.time=340; G.phaseTime=65; G.tTacticalContacts=Object.create(null);G.ctTacticalContacts=Object.create(null);
G.nextAttackSupport=0;
const buddy=createSide(TT)[1], lead=createSide(TT)[0], enemy=createSide(CT)[0], isolated=createSide(TT)[2], opposite=createSide(CT)[1];
const role=(b,r,lane)=>Object.assign(b,{tacticalRole:r,tacticalLane:lane,routeSite:'B',state:'hold',goalTile:[3,3],ammoMag:20,ammoReserve:20});
role(lead,'entry',0);role(buddy,'support',0);role(isolated,'lurk',2);role(opposite,'rotator',0);
lead.pos.set(0,0,0); buddy.pos.set(0,0,7); enemy.pos.set(0,0,-10); isolated.pos.set(3,0,7); opposite.pos.set(0,0,-8);
bots=[lead,buddy,isolated,enemy,opposite];player.alive=false;lead.target=enemy;bomb={state:'carried',carrier:isolated};
const savedSolids=staticWorld.solids;
staticWorld.solids=[{minX:-5,maxX:5,minY:0,maxY:3,minZ:-4.2,maxZ:-4,pen:0}];
publishBotContact(lead,enemy,10);
check(!Object.keys(G.tTacticalContacts).length,'low or physical 3D cover prevents a tactical contact');
staticWorld.solids=[];
lead.flashUntil=G.time+2;publishBotContact(lead,enemy,10);
check(!Object.keys(G.tTacticalContacts).length,'flashed observers cannot originate a packet');
lead.flashUntil=0;publishBotContact(lead,enemy,10);dispatchBotIntel();
enemy.pos.z=-25;
check(buddy.teamIntel?.z===-10&&(!opposite.teamIntel)&&!buddy.target,'receivers get team-only frozen location, not enemy tracking or a combat lock');
check(buddy.alertT===G.time+1.25&&buddy.lastSeenT===-10&&!opposite.alertT&&isolated.alertT===buddy.alertT,
      'confirmed nearby reports raise peripheral attention without lending personal sight memory');
const initialAlert=buddy.alertT;
lead.pos.set(70,0,70);G.time+=.55;dispatchBotIntel();
check(buddy.alertT===initialAlert,'an alert expires from the observation time and does not renew from radio ticks');
lead.pos.set(0,0,0);G.time-=.55;

const backupPath=botPathFrom, backupBlocked=isBlocked, backupCircle=circleBlocked, backupOccupied=tileOccupiedByAlly;
let routeTiles=[];botPathFrom=(b,tile)=>{routeTiles.push(tile);return [tileCenter(...tile)];};
isBlocked=()=>false;circleBlocked=()=>false;tileOccupiedByAlly=()=>false;
events=[];
lead.target=opposite;updateAttackSupport();
check(!buddy.supportOrder,'a second contact cannot silently replace the actively reported target');
lead.target=enemy;G.nextAttackSupport=0;buddy.stageIndex=3;buddy.stageReleaseT=G.time+1;
updateAttackSupport();
check(!buddy.supportOrder,'support does not steal a bot from an unreleased coordinated entry');
buddy.stageIndex=-1;G.nextAttackSupport=0;
updateAttackSupport();
const support=buddy.supportOrder,t=support?.tile;
check(support&&buddy.state==='move'&&buddy.goalTile===t&&Math.abs(tileCenter(...t).x)>1.6&&isolated.goalTile.join()==='3,3','packets create a real offset support order without moving the independent carrier');
check(events.length===1&&events[0].event.action==='support'&&events[0].event.valid(),'radio event corresponds to an accepted actionable route');
G.time+=3;dispatchBotIntel();
check(Object.keys(G.tTacticalContacts).length===0&&!buddy.teamIntel,'unrefreshed visual packets expire and clear from receivers');
G.time+=4;updateAttackSupport();
check(buddy.supportOrder===null&&buddy.goalTile===support.originalGoal&&events.at(-1).event.action==='return'&&
  events.at(-1).event.valid()&&!events[0].event.valid(),'expiry restores original route and invalidates the previous delayed call');
staticWorld.solids=savedSolids;botPathFrom=backupPath;isBlocked=backupBlocked;circleBlocked=backupCircle;tileOccupiedByAlly=backupOccupied;
}
const oldRandom=Math.random; Math.random=()=>0.05;
function shoot(team,distance=9) {
 shot=null; G.round=6;G.time=100;G.difficulty='normal';G.phase='live';
 const b={...shooter,team,target:null,weapon:'p250',ammoMag:10,ammoReserve:20,knownWeaponId:'p250',nextFire:0,burstPause:0,aimTime:.9,yaw:0,pos:new TestVector(),spottedUntil:0};
 const t={...opponent,team:team===CT?TT:CT,pos:new TestVector(0,0,-distance),speedNow:0,alive:true};
 b.target=t;player.alive=false;bots=[b,t];camera={position:new TestVector()};
 botFire(b,WEAPONS.p250,.02);
 return shot && {...shot};
}
const oldSolids=staticWorld.solids;staticWorld.solids=[];const ct=shoot(CT), t=shoot(TT);
check(ct && t && ct.raw===t.raw && ct.zone===t.zone,'same weapon and roll deal same damage for CT and T');
check(shoot(CT,44)?.raw<ct.raw,'ranged virtual impact respects the gun damage falloff');
staticWorld.solids=[{minX:-5,maxX:5,minY:0,maxY:3,minZ:-4.2,maxZ:-4,pen:0}];
check(!shoot(CT)&&Math.abs(tracer.to.z+4)<1e-6,'scripted hit stops at matching visible world cover');
Math.random=()=>.95;
check(!shoot(TT)&&Math.abs(tracer.to.z+4)<1e-6,'scripted miss stops at matching visible world cover');
staticWorld.solids=[{minX:-5,maxX:5,minY:0,maxY:3,minZ:-.65,maxZ:-.5,pen:0}];
check(!shoot(TT)&&Math.abs(tracer.from.z)<1e-6&&Math.abs(tracer.to.z+.5)<1e-6,'unsafe visible muzzle cannot start across a near wall');
staticWorld.solids=oldSolids;
Math.random=oldRandom;
botThrowSetup=()=>{throw Error('invalid utility aimed at world origin')};
const grenadeGuy=createSide(TT)[0]; grenadeGuy.pos.set(0,0,0);grenadeGuy.nades={he:1,molotov:1,flash:0,smoke:0};grenadeGuy.nadeCooldown=0;
bomb={state:'carried'};bots=[grenadeGuy];
check(!botConsiderGrenade(grenadeGuy,{alive:true,pos:new TestVector(0,0,-61)}),'out-of-range throw cannot target the world origin');
const hurt=createSide(CT)[0], attacker=createSide(TT)[0];
hurt.health=30; hurt.lastHitT=G.time;hurt.state='hold';
attacker.pos.set(hurt.pos.x,0,hurt.pos.z+13);
hurt.target=attacker;bots=[hurt,attacker];bomb={state:'carried',carrier:null};
losClear=(ax,az)=>ax!==attacker.pos.x||az!==attacker.pos.z;
check(tryBotDisengage(hurt,attacker)&&hurt.target===null&&hurt.disengageUntil>G.time&&hurt.path.length,
  'injured bot without smoke can disengage only to an actual reachable covered tile');
hurt.nextDisengage=0;hurt.target=attacker;bomb.carrier=hurt;
check(!tryBotDisengage(hurt,attacker)&&hurt.target===attacker,'generic disengage does not overwrite an objective carry');
losClear=oldLos;
circleBlocked=()=>false;
const a=createSide(CT)[0], b=createSide(CT)[1];
a.pos.set(0,0,0);b.pos.set(0,0,0);a.state='defuse';bots=[a,b];
separateEntities();
check(a.pos.x===0&&a.pos.z===0&&Math.hypot(b.pos.x,b.pos.z)>0.65,'exact overlap resolves without displacing the active defuser');
console.log(JSON.stringify({passed:checks.length,planCombinations:planCount,tiers:names,checks},null,2));
`,context,{filename:'dust-teamwork-vm.js'});

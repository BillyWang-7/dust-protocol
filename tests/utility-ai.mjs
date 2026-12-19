import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../src/js/'+name+'.js',import.meta.url),'utf8');
const c=vm.createContext({assert,console});
const fixtures=`
class V {constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}
const THREE={Vector3:V};
const CT='CT',TT='T',G={state:'playing',phase:'live',time:20,flashTimer:0};
let bots=[],player=null,bomb=null,smokes=[],blocking=false,smoked=false,burning=false;
const losClear=()=>!smoked,rayWorld=()=>blocking ? {t:.25}:null,plantSiteAt=(x,z)=>Math.abs(x)<2?'A':null;
const fireAt=()=>burning;
const calls=[],launches=[];
const TeamRadio={event:(name,data)=>calls.push({name,data,at:G.time})};
`;
const cases=`
botThrowSetup=(bot,type,p)=>{bot.nades[type]--;launches.push({bot,type,p,at:G.time});return true;};
const actor=(team,id,x,z,role='trade',lane=0)=>{
 const b={id,name:id,team,teamSlot:bots.length,alive:true,nades:{flash:2,smoke:2,he:2,molotov:1},
   pos:new V(x,0,z),yaw:0,pitch:0,tacticalRole:role,tacticalLane:lane,routeSite:'A',state:'move'};
 bots.push(b);return b;
};
const at=(x,z=0)=>({x,z});
const advance=dt=>{G.time+=dt;updateBotUtility();};
const reset=()=>{G.botUtility=null;G.time+=4;G.phase='live';bomb=null;smokes=[];burning=false;calls.length=0;launches.length=0;};
const support=actor(TT,'support',0,12,'support'), other=actor(TT,'other',-4,15), independent=actor(TT,'oppositeLane',8,16,'lurk',1),
 ct=actor(CT,'ct',17,0);
player={isPlayer:true,id:'human',team:TT,alive:true,pos:new V(1,0,24),yaw:0,pitch:0,eye:1.6};

// Same side parties bid before the scheduler makes a decision; each side is independent.
assert.ok(requestBotUtility(other,'smoke',at(0),1,0,'entry'));
assert.ok(requestBotUtility(support,'smoke',at(0),1,0,'entry'));
assert.ok(requestBotUtility(ct,'smoke',at(0),1,0,'contact'));
advance(.19);
assert.equal(launches.length,0);
assert.equal(calls.length,2);
assert.equal(calls.find(x=>x.data.team===TT).data.speaker,support);
const announced=calls[1]?.data.team===TT?calls[1]:calls[0];
assert.ok(announced.data.valid());
assert.equal(other.utilityCover,G.botUtility.T.reservation);
assert.equal(independent.utilityCover,undefined);
advance(.70);
assert.equal(launches.length,2);
assert.ok(launches.every(x=>x.at>announced.at));
assert.equal(other.nades.smoke,2);
assert.ok(!announced.data.valid());
assert.ok(other.utilityCover.didThrow && other.utilityCover.releaseAt>G.time+1.45);
assert.equal(G.botUtility.T.committed.length,1);
assert.ok(!requestBotUtility(other,'smoke',at(1),1,0),'near duplicate does not consume inventory');
assert.ok(requestBotUtility(other,'flash',at(4),1,0),'different utility at a clear spot is allowed');
advance(.52);
advance(.70);
assert.equal(launches.filter(x=>x.bot.team===TT).length,2,'legal team sequence is not disabled');

// A different simultaneous bid may survive the first throw and create an intentional sequence.
reset();
assert.ok(requestBotUtility(support,'flash',at(0),1,0,'entry'));
assert.ok(requestBotUtility(independent,'he',at(12),1,0));
advance(.20);advance(.69);advance(.49);advance(.70);
assert.deepEqual(launches.map(x=>x.type),['flash','he']);
assert.ok(launches[1].at-launches[0].at>.5);

// A pending throw releases a player on interruption. Backup takes the reserved job.
reset();
assert.ok(requestBotUtility(support,'flash',at(0),1,0,'entry'));
assert.ok(requestBotUtility(other,'flash',at(0),1,0,'entry'));
advance(.2);
const lost=G.botUtility.T.reservation;
support.flashUntil=G.time+2;
advance(.25);
assert.ok(lost.cancelled&&!calls[0].data.valid());
assert.equal(G.botUtility.T.reservation.bot,other);
advance(.7);
assert.equal(launches[0].bot,other);
assert.equal(launches.length,1);
support.flashUntil=0;

// Existing cloud and fire, and a friendly entering the landing area, veto duplicate or unsafe throws.
reset();
smokes=[{pos:new V(0,0,0)}];
assert.ok(!requestBotUtility(other,'smoke',at(0),1,0));
assert.ok(!requestBotUtility(other,'molotov',at(0),1,0));
smokes=[];burning=true;
assert.ok(!requestBotUtility(other,'molotov',at(0),1,0));
burning=false;
assert.ok(requestBotUtility(support,'he',at(0),1,0));
advance(.2);
player.pos=new V(0,0,0);
advance(.75);
assert.equal(launches.length,0);
player.pos=new V(1,0,24);

// An urgent escape does not wait behind a voluntary teammate reservation.
reset();
assert.ok(requestBotUtility(other,'he',at(0),1,0));
advance(.2);
assert.equal(launches.length,0);
assert.ok(requestBotUtility(support,'smoke',at(0,5),.5,0,'personal'));
assert.equal(launches[0].bot,support);
assert.equal(launches[0].type,'smoke');
assert.equal(calls.length,1,'no misleading preannouncement for an immediate emergency');

// Urgent retake is allowed to preempt a queued lower-priority plan.
reset();G.phase='planted';bomb={state:'planted',pos:new V(0,0,0),timer:18};
ct.retakeDefuser=true;ct.defuseKit=true;
const secondCT=actor(CT,'ct2',11,12);
assert.ok(requestBotUtility(secondCT,'flash',at(0,0),1,0));
advance(.2);
const diverted=G.botUtility.CT.reservation;
assert.ok(requestBotUtility(ct,'smoke',at(0,0),1,0,'retake'));
assert.ok(diverted.cancelled);
advance(.2);
assert.equal(G.botUtility.CT.reservation.bot,ct);
advance(.41);
assert.equal(launches[0].bot,ct);

// Player uses own cone, smoke + world geometry, and only delivers a frozen allied snapshot.
reset();G.ctTacticalContacts=Object.create(null);G.tTacticalContacts=Object.create(null);
ct.pos=new V(1,0,10);secondCT.pos=new V(19,0,14);
blocking=true;
assert.equal(reportHumanBotContact(),null);
blocking=false;smoked=true;
assert.equal(reportHumanBotContact(),null);
smoked=false;
G.flashTimer=.6;
assert.equal(reportHumanBotContact(),null);
G.flashTimer=0;
const contact=reportHumanBotContact();
assert.ok(contact && contact.key===ct.id && contact.z===10 && contact.observer===player && Object.isFrozen(contact));
assert.equal(G.ctTacticalContacts[ct.id],undefined);
ct.pos.z=7;
assert.equal(contact.z,10);
assert.equal(reportHumanBotContact(),null,'key repeats cannot spam tactical packets');
dispatchBotIntel();
assert.ok(!support.target,'not a direct combat lock');
advance(2.2);dispatchBotIntel();
assert.equal(G.tTacticalContacts[ct.id],undefined);

G.humanAutoContact=null;G.nextHumanBotContact=0;G.tTacticalContacts=Object.create(null);
G.ctTacticalContacts=Object.create(null);G.flashTimer=0; calls.length=0;
const scan=(seconds)=>{for(let t=0;t<Math.round(seconds/.08);t++){G.time+=.08;updateHumanAutoContact();}};
ct.pos=new V(1,0,10);
scan(.24);
assert.equal(G.tTacticalContacts[ct.id],undefined,'peripheral glimpses shorter than a dwell cannot publish');
blocking=true;scan(.32);blocking=false;
scan(.24);
assert.equal(G.tTacticalContacts[ct.id],undefined,'solid cover cancels accumulated sight time');
scan(.16);
const auto=G.tTacticalContacts[ct.id], event=calls.at(-1);
assert.equal(auto?.source,'automatic');assert.equal(auto.observer,player);
assert.ok(event?.data.automatic&&event.data.valid());
assert.equal(G.nextHumanBotContact,0,'automatic input has no effect on manual cooldown');
const manual=reportHumanBotContact();
assert.equal(manual?.source,'manual','manual force posts even immediately after same-position auto sight');
assert.equal(G.ctTacticalContacts[ct.id],undefined);
const beforeCt=G.nextHumanBotContact;
ct.pos.z=8; scan(.8);
assert.equal(G.tTacticalContacts[ct.id],manual,'automatic intel refresh cannot track every tick');
scan(.8);
assert.equal(G.tTacticalContacts[ct.id].source,'automatic');
assert.equal(G.tTacticalContacts[ct.id].z,8);
assert.equal(manual.z,10);
assert.equal(G.nextHumanBotContact,beforeCt);
assert.equal(calls.length,1,'holding visible enemy does not replay radio on each refresh');
smoked=true;scan(2.4);dispatchBotIntel();
assert.ok(!G.tTacticalContacts[ct.id]&&!event.data.valid(),'smoke blocks refresh and cancels a queued automatic call');
smoked=false; G.flashTimer=.6; scan(.4); G.flashTimer=0; scan(.24);
assert.equal(G.tTacticalContacts[ct.id],undefined,'flash resets visual dwell');
player.alive=false;scan(.7);assert.equal(G.tTacticalContacts[ct.id],undefined,'spectator never reports');
player.alive=true;G.cpuOnly=true;scan(.8);assert.equal(G.tTacticalContacts[ct.id],undefined,'pure AI has no locally injected sightings');
G.cpuOnly=false;player.yaw=Math.PI;scan(.6);assert.equal(G.tTacticalContacts[ct.id],undefined,'looking away never reports');
console.log('Utility: two-side reservation/real ordering, expiry/backup, safety, emergency, retake and verified human-only contact passed.');
`;
vm.runInContext(fixtures+read('bots')+cases,c,{filename:'utility-ai-game-fixture.js'});

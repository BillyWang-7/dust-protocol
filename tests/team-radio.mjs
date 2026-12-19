import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const load=n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8');
const vmState=vm.createContext({assert,console});
vm.runInContext(`
const CT='CT',TT='T';
const G={round:1,time:1,phase:'live',state:'playing',phaseTime:70,paused:false,cpuOnly:false};
let player={team:CT,alive:true}, bots=[], bomb={state:'carried'}, blocked=false, exact=false;
const heard=[];let clears=0;
function clearTeamRadio(){clears++;}
function presentTeamRadio(info){heard.push(info);}
function plantSiteAt(x,z){return x>10?'A':x<-10?'B':null;}
function botSeenBy(){return !blocked;}
const THREE={Vector3:class{constructor(x,y,z){Object.assign(this,{x,y,z});}}};
function rayWorld(){return exact?{}:null;}
`+load('team-radio')+`
const person=(team,x,name='ally')=>({name,team,alive:true,isBot:true,pos:{x,y:0,z:0},target:null});
const ct=person(CT,2),op=person(TT,12,'opponent'),other=person(CT,11,'other';
`.replace("'other';","'other');")+`
function at(time){G.time=time;TeamRadio.update();}
function heardKind(){return heard.at(-1)?.kind;}
bots=[op];op.target=ct;at(1);
assert.equal(heard.length,0,'enemy view cannot be radioed to local team');
bots=[ct,op];ct.target={...op,isMemory:true};at(2);
assert.equal(heard.length,0,'no through-smoke memory calls');
ct.target=op;blocked=true;at(3);
assert.equal(heard.length,0,'occluded sight does not announce');
blocked=false;exact=true;at(4);
assert.equal(heard.length,0,'accurate physical blocker also prevents radio');
exact=false;ct.flashUntil=6;at(5);
assert.equal(heard.length,0,'flashed allies cannot prove sightings');
at(6);
assert.equal(heardKind(),'contactA');
assert.equal(heard[0].speaker,'ally');
at(10);
assert.equal(heard.length,1,'persistent sight is rate limited');
G.phaseTime=18;
at(11);
assert.equal(heardKind(),'timeLow');
G.phase='planted';bomb={state:'planted',site:'B',pos:{x:-12,y:0,z:0}};
blocked=true;G.time=14;TeamRadio.event('planted',{site:'B'});
assert.equal(heardKind(),'bombPlanted','CT knows activation but not site remotely');
assert.equal(heard.at(-1).text,'炸弹已安放，先确认位置。');
at(16);assert.equal(heardKind(),'bombPlanted');
blocked=false;at(17);
assert.equal(heardKind(),'bombSeenB','confirm site only with recently visible device');
assert.equal(heard.at(-1).text,'确认，炸弹在 B 点。');
G.phase='roundEnd';TeamRadio.event('roundEnd',{winner:TT});TeamRadio.event('roundEnd',{winner:TT});
assert.equal(heardKind(),'roundTWin');
assert.equal(heard.filter(x=>x.kind==='roundTWin').length,1,'end cue replaces stale contact and plays once');
G.round++; G.phase='planted';player.team=TT;G.time=30;
TeamRadio.event('planted',{site:'B'});assert.equal(heardKind(),'plantB','planting squad already knows the site');
assert.equal(heard.at(-1).text,'B 点已下包，守住。');
G.phase='roundEnd';TeamRadio.event('roundEnd',{winner:CT}); assert.equal(heardKind(),'roundCTWin','the actual faction wins regardless of player team');
G.round++; G.phase='live';G.phaseTime=70;player.team=CT;G.cpuOnly=true;at(42);
assert.equal(heardKind(),'roundCTWin','no chosen team in exhibition');
G.phase='roundEnd';TeamRadio.event('roundEnd',{winner:TT});
assert.equal(heardKind(),'roundTWin','the English announcer also serves neutral observation');
G.round++;G.phase='live';G.cpuOnly=false;G.paused=true;at(45);
assert.equal(heardKind(),'roundTWin','paused world produces no speech');
G.paused=false;ct.target=null;bomb={state:'dropped',pos:{x:3,y:0,z:0}};at(47);
assert.equal(heardKind(),'bombDropped');
const heardBefore=heard.length;
G.time=48;op.pos.x=12;ct.target=op;at(48);
ct.target=null;at(50);
assert.equal(heard.length,heardBefore,'queued contacts expire when line of sight/enemy target disappears');
G.round++;G.phase='live';G.phaseTime=70;bomb={state:'carried'};ct.target=null;G.time=60;
let committed=true;
const dispatch=(team,action,site,speaker=ct)=>TeamRadio.event('aiOrder',{team,action,site,speaker,valid:()=>committed});
const beforeOrders=heard.length;
dispatch(TT,'reinforce','A',op);dispatch(CT,'reinforce','B',op);dispatch(CT,'reinforce','unknown');
at(60);assert.equal(heard.length,beforeOrders,'enemy intent and invalid sites never reach local radio');
dispatch(CT,'reinforce','A');at(60.2);
assert.equal(heardKind(),'reinforceA','accepted team movement is voiced');
assert.equal(heard.at(-1).speaker,'ally');
dispatch(CT,'support',null);
committed=false;at(61);
committed=true;at(63.2);
assert.equal(heardKind(),'reinforceA','revoked order is deleted rather than held until the channel is free');
dispatch(CT,'reinforce','A');at(64);
assert.equal(heard.length,beforeOrders+1,'persistent order is not repeated');
dispatch(CT,'return',null);at(64.1);assert.equal(heardKind(),'return');
G.round++;G.phase='live';G.time=75;ct.alive=false;
dispatch(CT,'support',null);at(75);assert.equal(heardKind(),'return','dead speaker does not call');
ct.alive=true;
dispatch(CT,'support',null);at(75.1);assert.equal(heardKind(),'support');
const beforeUtility=heard.length;
G.round++;G.phase='live';G.time=86;
let sent=true;
const reserve=(team,action,speaker=ct)=>TeamRadio.event('utilityOrder',{team,action,speaker,valid:()=>sent});
reserve(TT,'smoke',op);assert.equal(heard.length,beforeUtility,'opposing utility intents are never forwarded');
sent=false;reserve(CT,'flash');assert.equal(heard.length,beforeUtility,'revoked reservations are silent');
sent=true;reserve(CT,'smoke');assert.equal(heardKind(),'utilitySmoke','reservation is announced before release');
reserve(CT,'molotov');assert.equal(heardKind(),'utilitySmoke','team-wide cooldown prevents a second plan from talking over the first');
G.time=87;TeamRadio.event('playerContact',{sight:{site:'B',expires:89.4}});at(89);
assert.equal(heardKind(),'utilitySmoke','brief manual report expires rather than becoming a delayed team call');
G.time=90;TeamRadio.event('playerContact',{sight:{site:'A',expires:92}});assert.equal(heardKind(),'contactA','manual player call shares confirmed site with the player team radio');

G.round++;G.phase='live';G.phaseTime=70;G.time=101;
const auto=()=>({site:'B',expires:G.time+2.1}), counted=heard.length;
let localSight=true;
TeamRadio.event('playerContact',{sight:auto(),automatic:true,valid:()=>localSight});
assert.equal(heard.at(-1).priority,.8,'automatic calls stay below deliberate teammate coordination');
G.time=101.2;TeamRadio.event('playerContact',{sight:{site:'A',expires:103},valid:()=>true});
assert.equal(heardKind(),'contactA','manual Z promptly supersedes lower-priority automatic voice');
G.time=105;TeamRadio.event('playerContact',{sight:auto(),automatic:true,valid:()=>localSight});
assert.equal(heard.length,counted+2,'automatic radio has independent cooldown');
G.round++;G.time=117;TeamRadio.event('utilityOrder',{team:CT,action:'flash',speaker:ct,valid:()=>true});
G.time=117.2;TeamRadio.event('playerContact',{sight:auto(),automatic:true,valid:()=>localSight});
assert.equal(heardKind(),'utilityFlash','automatic contact will not interrupt an imminent throw');
localSight=false;at(118);at(121);
assert.equal(heardKind(),'utilityFlash','occluded automatic contact is no longer queued');
G.round++;G.time=126;player.alive=false;
TeamRadio.event('playerContact',{sight:auto(),automatic:true,valid:()=>true});
assert.equal(heardKind(),'utilityFlash','dead local player has no auto radio');
console.log('Radio: utility reservation, manual call, team order acceptance, expiry, enemy isolation, action cooldown; ally/current sight, no memory or flash, 3D blocking, objective knowledge, cooldown, stale suppression, public clock, round outcome, pause/exhibition.');
`,vmState);

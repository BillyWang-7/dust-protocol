import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/js/online-guest.js',import.meta.url),'utf8');
const env=vm.createContext({assert,console});
vm.runInContext(`
  class V {
    constructor(x=0,y=0,z=0){this.set(x,y,z);}
    set(x,y,z){Object.assign(this,{x,y,z});return this;}
    copy(v){return this.set(v.x,v.y,v.z);}
  }
  const THREE={Vector3:V},EYE_STAND=1.66,EYE_CROUCH=1.19;
  const WEAPONS={usp:{kind:'gun',slot:'secondary'},ak47:{kind:'gun',slot:'primary'}};
  const makeBot=team=>({team,pos:new V(),mesh:{root:{visible:true,position:new V(),rotation:{}},legL:{rotation:{}},legR:{rotation:{}}}});
  const bots=[makeBot('CT'),makeBot('T')],botGroup={visible:false};
  const G={},inputs={},keys={},input={fireHeld:false,firePressed:false};
  const player={pos:new V(),inv:{},ammo:{},yaw:0,pitch:0},view={model:{flashMesh:{},outer:{}}};
  const camera={position:new V(),rotation:new V()},bomb={mesh:{visible:false,position:new V()},pos:new V()};
  let starts=0,hud=0,frames=0,tracers=0,sounds=0;
  const toasts=[],radio=[];function showToast(text){toasts.push(text);} function presentTeamRadio(line){radio.push(line);}
  function startGameFromMenu(noLock,opt){assert.equal(noLock,true);assert.equal(opt.startingSide,'CT');starts++;}
  function clearPickups(){}
  function ensureBotMesh(){}
  function replaceBotGun(){}
  function setViewSlot(slot){view.id=player.inv[slot];}
  function updateHUD(){hud++;}
  function updateViewModel(){frames++;}
  function spawnTracer(){tracers++;}
  const Sound={gun(){sounds++;}};
`+source+`
  const actor=(id,team,x=0)=>({id,team,x,y:0,z:3,yaw:1.2,pitch:.1,alive:true,hp:100,weapon:team==='T'?'ak47':'usp',moving:false,crouch:.25});
  const shot={kind:'shot',id:'3',at:12,from:[0,1,2],to:[0,1,5]};
  const snap=(rev=1)=>({rev,time:12,round:1,phase:'live',state:'playing',score:{CT:1,T:0},phaseTime:98,
    selfId:'guest',actors:[actor('guest','CT',1),actor('enemy','T',3)],
    self:{health:90,ammo:11,reserve:21,reloading:false},bomb:{state:'carried',site:null,timer:null},events:[shot]});
  NetGuest.init();NetGuest.init();
  assert.equal(starts,1);
  assert.ok(bots.every(b=>!b.mesh.root.visible&&!b.alive));
  assert.equal(NetGuest.apply(snap()),true,'accept actual host null objective timer');
  assert.equal(player.pos.x,1);
  assert.equal(player.ammo.usp.mag,11);
  assert.equal(G.ctScore,1);
  assert.equal(bots.filter(b=>b.mesh.root.visible).length,1);
  assert.equal(bots[1].mesh.root.position.x,3);
  assert.equal(sounds,1);
  assert.equal(NetGuest.apply(snap()),false,'stale snapshots never mutate');
  const malformed=snap(2);malformed.actors[1].x=Infinity;
  assert.equal(NetGuest.apply(malformed),false);assert.equal(player.pos.x,1);
  const dup=snap(2);dup.actors.push(actor('enemy','T'));
  assert.equal(NetGuest.apply(dup),false);
  const hidden=snap(2);hidden.actors.pop();
  assert.equal(NetGuest.apply(hidden),true);
  assert.ok(bots.every(b=>!b.mesh.root.visible&&!b.alive),'withheld actor becomes noninteractive immediately');
  assert.equal(sounds,1);assert.equal(tracers,1,'replayed event is deduplicated');
  const dropped=snap(3);dropped.bomb.state='dropped';
  assert.equal(NetGuest.apply(dropped),true);assert.equal(bomb.state,'idle');assert.equal(bomb.mesh.visible,false);
  const planted=snap(4);Object.assign(planted.bomb,{state:'planted',site:'A',timer:28,x:1,y:0,z:3});
  assert.equal(NetGuest.apply(planted),true);assert.equal(bomb.mesh.visible,true);
  assert.equal(NetGuest.objectiveMarker().x,1);
  const withheld=snap(5);Object.assign(withheld.bomb,{state:'planted',site:'A',timer:27,x:null,y:null,z:null});
  assert.equal(NetGuest.apply(withheld),true,'plant timer stays valid when host withholds coordinates');
  assert.equal(bomb.mesh.visible,false);assert.equal(NetGuest.objectiveMarker(),null);
  assert.equal(bomb.timer,27);
  player.yaw=.3;player.pitch=.4;NetGuest.tick(.016);
  assert.equal(camera.rotation.x,.4);assert.equal(camera.rotation.y,.3);assert.equal(frames,1);
  keys.KeyW=keys.KeyD=keys.KeyR=true;input.firePressed=true;
  const packet=NetGuest.input(1);
  assert.deepEqual(packet,{seq:1,forward:1,strafe:1,yaw:packet.yaw,pitch:.4,fire:true,reload:true});
  assert.equal(NetGuest.input(1),null);assert.equal(NetGuest.input(2).reload,false);
  assert.equal(NetGuest.input(3).fire,false);
  G.paused=true;assert.equal(NetGuest.input(4).forward,0);
  keys.KeyZ=true;G.paused=false;
  assert.equal(NetGuest.input(5).spot,true);assert.equal(NetGuest.input(6).spot,undefined,'held spot is not repeated');
  keys.KeyZ=false;NetGuest.input(7);keys.KeyZ=true;assert.equal(NetGuest.input(8).spot,true);
  const call=snap(6);call.events=[{kind:'spot',id:'spot-1',at:12,manual:true,site:'A'},
    {kind:'spot',id:'spot-2',at:12,manual:false,site:null},
    {kind:'spot',id:'spot-3',at:12,manual:true,site:'<script>'},
    {kind:'spot',id:'spot-4',at:12,manual:true,site:'B',x:10}];
  assert.ok(NetGuest.apply(call));call.rev=7;assert.ok(NetGuest.apply(call));
  assert.deepEqual(toasts,['A点发现敌人。']);assert.equal(radio.length,1);assert.equal(radio[0].kind,'contact');
  const ended=snap(8);ended.state=ended.phase='matchEnd';ended.score={CT:9,T:5};ended.result={winner:'<script>'};
  assert.ok(NetGuest.apply(ended));ended.rev=9;assert.ok(NetGuest.apply(ended));
  assert.deepEqual(toasts,['A点发现敌人。','反恐精英获胜 · 9 : 5']);
  NetGuest.reset();assert.equal(NetGuest.objectiveMarker(),null);
  assert.ok(bots.every(b=>!b.mesh.root.visible&&!b.alive));assert.equal(NetGuest.input(5),null);
  console.log('Guest adapter: validated snapshot ordering, noninteractive withheld actors, event dedup, objective privacy, immediate look, bounded inputs and reset.');
`,env,{filename:'online-guest-state'});

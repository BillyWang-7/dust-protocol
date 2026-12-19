// Guest: host snapshots drive presentation only. There is no local combat or simulation here.
const NetGuest=(()=>{
  const phases=new Set(['buy','live','planted','roundEnd','matchEnd']);
  const bombStates=new Set(['idle','carried','dropped','planted','defused','exploded']);
  const weaponOk=id=>typeof id==='string'&&id.length<24&&Object.hasOwn(WEAPONS,id)
    &&['gun','knife'].includes(WEAPONS[id].kind);
  const idOk=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(id);
  const bounded=(v,n)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=n;
  const int=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
  const point=(x,y,z)=>bounded(x,128)&&bounded(y,32)&&bounded(z,128);
  const noPoint=(x,y,z)=>x==null&&y==null&&z==null;
  const clip=(v,min,max)=>Math.min(max,Math.max(min,v));
  const angle=v=>Math.atan2(Math.sin(v),Math.cos(v));
  let running=false,rev=-1,latest=null,holdingReload=false,holdingSpot=false,lastSeq=0,reloadStart=null;
  const slots=new Map(),played=new Set();
  let marker=null,shownMatchEnd=false;
  function actorOk(a){
    return a&&idOk(a.id)&&['CT','T'].includes(a.team)&&point(a.x,a.y,a.z)
      &&bounded(a.yaw,1e5)&&bounded(a.pitch,Math.PI/2)&&typeof a.alive==='boolean'
      &&bounded(a.hp,100)&&a.hp>=0&&weaponOk(a.weapon)
      &&typeof a.moving==='boolean'&&(typeof a.crouch==='boolean'||(bounded(a.crouch,1)&&a.crouch>=0));
  }
  function checked(s){
    if(!s||!int(s.rev,Number.MAX_SAFE_INTEGER)||s.rev<=rev||!bounded(s.time,86400)||s.time<0
      ||!int(s.round,999)||!idOk(s.selfId)||!['playing','matchEnd'].includes(s.state)
      ||!phases.has(s.phase)||!bounded(s.phaseTime,300)||!int(s.score?.CT,999)||!int(s.score?.T,999)
      ||!Array.isArray(s.actors)||!s.actors.length||s.actors.length>10
      ||!s.self||!bounded(s.self.health,100)||s.self.health<0||!int(s.self.ammo,1000)
      ||!int(s.self.reserve,1000)||typeof s.self.reloading!=='boolean'
      ||!s.bomb||!bombStates.has(s.bomb.state)
      ||!(s.bomb.timer==null ? s.bomb.state!=='planted' : bounded(s.bomb.timer,120))
      ||!(s.bomb.site==null||s.bomb.site==='A'||s.bomb.site==='B')
      ||(!point(s.bomb.x,s.bomb.y,s.bomb.z)&&!noPoint(s.bomb.x,s.bomb.y,s.bomb.z))
      ||!Array.isArray(s.events)||s.events.length>32)return null;
    const ids=new Set();
    for(const a of s.actors){
      if(!actorOk(a)||ids.has(a.id))return null;
      ids.add(a.id);
    }
    return s.actors.find(a=>a.id===s.selfId)||null;
  }
  function hideBot(b){
    b.alive=false;b.moving=false;b.target=null;
    if(b.mesh?.root)b.mesh.root.visible=false;
    if(b.mesh?.flash)b.mesh.flash.visible=false;
    if(b.mesh?.pack)b.mesh.pack.visible=false;
  }
  function init(){
    if(running)return;
    startGameFromMenu(true,{startingSide:'CT'});
    for(const b of bots)hideBot(b);
    if(botGroup)botGroup.visible=true;
    if(bomb?.mesh)bomb.mesh.visible=false;
    clearPickups();
    running=true;
  }
  function selectBot(actor){
    let b=slots.get(actor.id);
    if(b&&b.team===actor.team)return b;
    slots.delete(actor.id);
    const reserved=new Set(slots.values());
    b=bots.find(x=>!reserved.has(x)&&x.team===actor.team)||bots.find(x=>!reserved.has(x));
    if(!b)return null;
    if(b.team!==actor.team){b.team=actor.team;ensureBotMesh(b);}
    slots.set(actor.id,b);return b;
  }
  function remote(a){
    const b=selectBot(a);if(!b)return;
    if(b.knownWeaponId!==a.weapon){replaceBotGun(b,a.weapon);b.knownWeaponId=a.weapon;}
    b.pos.set(a.x,a.y,a.z);b.yaw=a.yaw;b.health=a.hp;b.alive=a.alive;b.weapon=a.weapon;
    b.target=null;b.moving=a.moving;b.crouchK=Number(a.crouch);
    const m=b.mesh;if(!m?.root)return;
    m.root.visible=a.alive;m.root.position.copy(b.pos);m.root.rotation.y=a.yaw;
    if(m.flash)m.flash.visible=false;if(m.pack)m.pack.visible=false;
    if(m.tilt)m.tilt.position.y=-.31*b.crouchK;
    if(m.gun)m.gun.rotation.x=a.pitch*.52;
  }
  function showEvents(s){
    for(const e of s.events){
      if(!e||typeof e.id!=='string'||!/^[A-Za-z0-9_:-]{1,64}$/.test(e.id)
        ||!bounded(e.at,86400)||e.at<Math.max(0,s.time-1.0)||e.at>s.time+.2||played.has(e.id))continue;
      const spot=e.kind==='spot'&&/^spot-\d{1,12}$/.test(e.id)&&typeof e.manual==='boolean'
        &&(e.site===null||e.site==='A'||e.site==='B')&&Object.keys(e).every(k=>['kind','id','at','manual','site'].includes(k));
      const shot=e.kind==='shot'&&!e.id.startsWith('spot-')
        &&Array.isArray(e.from)&&e.from.length===3&&point(...e.from)
        &&Array.isArray(e.to)&&e.to.length===3&&point(...e.to);
      if(!spot&&!shot)continue;
      played.add(e.id);
      if(played.size>96)played.delete(played.values().next().value);
      if(spot){
        const text=e.site?e.site+'点发现敌人。':'发现敌人，保持警戒。';
        if(e.manual&&typeof showToast==='function')showToast(text,2);
        else if(!e.manual&&typeof presentTeamRadio==='function')
          presentTeamRadio({kind:e.site?'contact'+e.site:'contact',text,speaker:'队伍电台',priority:1});
        continue;
      }
      if(view.model&&view.model.flashMesh)player.muzzleT=.045;
      Sound.gun(latest.weapon);
      spawnTracer(new THREE.Vector3(...e.from),new THREE.Vector3(...e.to));
    }
  }
  function apply(s){
    if(!running)return false;
    const me=checked(s);if(!me)return false;
    const first=rev<0,roundChanged=!latest||s.round!==latest.round;
    const wasReloading=player.reloading&&latest?.weapon===me.weapon&&!roundChanged;
    if(s.self.reloading&&!wasReloading)reloadStart=s.time;
    else if(!s.self.reloading)reloadStart=null;
    rev=s.rev;latest={...me,round:s.round};
    G.state=s.state;G.phase=s.phase;G.time=s.time;G.round=s.round;G.phaseTime=Math.max(0,s.phaseTime);
    G.ctScore=s.score.CT;G.tScore=s.score.T;
    if(s.phase==='buy')G.buyTime=G.phaseTime;
    if(s.phase==='live')G.liveTime=G.phaseTime;
    if(first||roundChanged){player.yaw=angle(me.yaw);player.pitch=me.pitch;player.recoilP=0;player.recoilY=0;}
    player.team=me.team;player.pos.set(me.x,me.y,me.z);player.alive=me.alive;
    player.health=s.self.health;player.crouchK=Number(me.crouch);player.reloading=s.self.reloading;
    const slot=WEAPONS[me.weapon].slot||'knife';
    if(slot==='primary'||slot==='secondary'){
      player.inv[slot]=me.weapon;
      const ammo=player.ammo[me.weapon] ||= {mag:0,reserve:0};
      ammo.mag=s.self.ammo;ammo.reserve=s.self.reserve;
    }
    if(view.id!==me.weapon||player.slot!==slot){player.slot=slot;setViewSlot(slot,true);}
    const ids=new Set(s.actors.filter(a=>a.id!==s.selfId).map(a=>a.id));
    for(const [id,b] of slots)if(!ids.has(id)){hideBot(b);slots.delete(id);}
    for(const a of s.actors)if(a.id!==s.selfId)remote(a);
    const mapped=new Set(slots.values());
    for(const b of bots)if(!mapped.has(b))hideBot(b);
    const b=s.bomb;
    const hasBombPosition=point(b.x,b.y,b.z);
    bomb.state=b.state==='dropped'&&!hasBombPosition?'idle':b.state;
    bomb.site=b.site||null;
    bomb.timer=Math.max(0,b.timer??0);bomb.carrier=null;bomb.activeDefuser=null;
    marker=hasBombPosition&&['dropped','planted'].includes(b.state)
      ?Object.freeze({x:b.x,y:b.y,z:b.z,state:b.state,site:bomb.site,timer:bomb.timer}):null;
    if(bomb.mesh){
      bomb.mesh.visible=hasBombPosition&&['dropped','planted'].includes(b.state);
      if(bomb.mesh.visible){bomb.pos.set(b.x,b.y,b.z);bomb.mesh.position.copy(bomb.pos);}
    }
    showEvents(s);
    updateHUD(true);
    if(s.state==='matchEnd'&&!shownMatchEnd){
      shownMatchEnd=true;
      const label=s.score.CT===s.score.T?'平局':(s.score.CT>s.score.T?'反恐精英获胜':'恐怖分子获胜');
      if(typeof showToast==='function')showToast(label+' · '+s.score.CT+' : '+s.score.T,8);
    }
    return true;
  }
  function tick(dt){
    if(!running||!latest)return;
    const delta=clip(Number.isFinite(dt)?dt:0,0,.05);
    if(!G.paused&&typeof pointerLook!=='undefined'&&G.fallbackLock){
      player.yaw=angle(player.yaw-(pointerLook.edgeX||0)*2.1*delta);
      player.pitch=clip(player.pitch-(pointerLook.edgeY||0)*1.512*delta,-1.5,1.5);
    }
    player.eye=EYE_STAND+(EYE_CROUCH-EYE_STAND)*player.crouchK;
    camera.position.set(player.pos.x,player.pos.y+player.eye,player.pos.z);
    camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
    player.muzzleT=Math.max(0,(player.muzzleT||0)-delta);
    // The reload motion is display-only and never changes replicated ammo or completion.
    if(player.reloading&&reloadStart!==null){
      player.reloadMode='fast';
      player.reloadDur=WEAPONS[latest.weapon].reload||2;
      player.reloadT=Math.max(.05,player.reloadDur-(G.time-reloadStart));
    }else{
      player.reloadMode=null;player.reloadT=0;
    }
    if(safeView())updateViewModel(delta,latest.moving?1:0,0,false);
    else if(view.model)view.model.outer.visible=false;
    if(typeof updateFx==='function')updateFx(delta);
    const phase=G.time*10;
    for(const b of slots.values()){
      const m=b.mesh;if(!b.alive||!m)continue;
      const swing=b.moving?Math.sin(phase)*(.45-.20*b.crouchK):0;
      if(m.legL)m.legL.rotation.x=swing;
      if(m.legR)m.legR.rotation.x=-swing;
    }
  }
  function safeView(){return player.alive&&G.state==='playing'&&!G.paused;}
  function packet(seq){
    if(!running||!latest||!Number.isSafeInteger(seq)||seq<=lastSeq)return null;
    lastSeq=seq;
    const active=safeView()&&!G.buyOpen;
    const reloadDown=!!keys.KeyR;
    const reload=active&&reloadDown&&!holdingReload;
    holdingReload=reloadDown;
    const spotDown=!!keys.KeyZ,spot=active&&spotDown&&!holdingSpot;
    holdingSpot=spotDown;
    const fire=active&&!!(input.fireHeld||input.firePressed);
    input.firePressed=false;
    return {seq,forward:active?(Number(!!keys.KeyW)-Number(!!keys.KeyS)):0,
      strafe:active?(Number(!!keys.KeyD)-Number(!!keys.KeyA)):0,
      yaw:angle(Number.isFinite(player.yaw)?player.yaw:0),pitch:clip(Number.isFinite(player.pitch)?player.pitch:0,-1.5,1.5),
      fire,reload,...(spot?{spot:true}:{})};
  }
  function reset(){
    if(running){
      for(const b of bots)hideBot(b);
      if(bomb?.mesh)bomb.mesh.visible=false;
      if(view.model)view.model.outer.visible=false;
    }
    slots.clear();played.clear();running=false;rev=-1;latest=null;holdingReload=false;holdingSpot=false;lastSeq=0;reloadStart=null;marker=null;shownMatchEnd=false;
  }
  return Object.freeze({init,apply,tick,input:packet,objectiveMarker:()=>marker,reset});
})();

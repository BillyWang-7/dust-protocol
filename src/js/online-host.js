/* Listen-server gameplay for one remote teammate. Input has no position,
   weapon, health, hit, timing, or score authority. */
const NetHost = (() => {
  let seat=null,sequence=-1,command=null,renewed=-Infinity,roundTag=null,revision=0,events=[],eventSeq=0,lastFireHeld=false;
  const scratch={eye:null,dir:null};
  let spotHeld=false,spotPending=false,spotLock=null,spotStarted=0,spotLastSeen=-Infinity,nextScan=0,nextBoard=0,nextAutoEvent=0,nextManual=0;
  function resetSpots(){spotHeld=false;spotPending=false;spotLock=null;spotStarted=0;spotLastSeen=-Infinity;nextScan=nextBoard=nextAutoEvent=nextManual=0;}
  const belongs=b=>!!seat&&b===seat;
  const active=()=>seat&&bots.includes(seat)&&G.state==='playing';
  const playable=()=>G.phase==='live'||G.phase==='planted';
  const serial=()=>G.half+':'+G.round+':'+G.ot+':'+G.otHalf;
  function detach(){
    if(seat){seat.remoteHuman=false;seat.target=null;seat.goalTile=null;seat.state='hold';seat.path=[];}
    seat=null;command=null;sequence=-1;renewed=-Infinity;roundTag=null;events=[];lastFireHeld=false;resetSpots();
  }
  function init(){
    detach();
    if(!player||G.state!=='playing'||G.cpuOnly)return null;
    seat=bots.find(b=>b.team===player.team&&b.id==='ct3')||bots.find(b=>b.team===player.team);
    if(!seat)return null;
    seat.remoteHuman=true;seat.target=null;seat.path=[];seat.state='idle';
    roundTag=serial();revision=0;eventSeq=0;
    return seat.id;
  }
  function input(data) {
    if(!active()||!data||typeof data!=='object'||!Number.isSafeInteger(data.seq)||data.seq<=sequence)return false;
    if(![data.forward,data.strafe,data.yaw,data.pitch].every(Number.isFinite))return false;
    if(Math.abs(data.yaw)>1e6||Math.abs(data.pitch)>1e3)return false;
    sequence=data.seq;
    const pressing=data.spot===true;
    if(pressing&&!spotHeld)spotPending=true;
    spotHeld=pressing;
    command={forward:clamp(data.forward,-1,1),strafe:clamp(data.strafe,-1,1),
      yaw:Math.atan2(Math.sin(data.yaw),Math.cos(data.yaw)),pitch:clamp(data.pitch,-1.5,1.5),fire:data.fire===true,reload:data.reload===true};
    renewed=G.time;
    return true;
  }
  function shot(b,def) {
    const eye=scratch.eye||(scratch.eye=new THREE.Vector3());
    const dir=scratch.dir||(scratch.dir=new THREE.Vector3());
    const cp=Math.cos(b.viewPitch);
    eye.set(b.pos.x,b.pos.y+1.62,b.pos.z);
    dir.set(-Math.sin(b.yaw)*cp,Math.sin(b.viewPitch),-Math.cos(b.yaw)*cp);
    const blocked=rayWorld(eye,dir,175), enemy=b.team===CT?TT:CT;
    const hit=raycastBots(eye,dir,blocked?.t??175,null,new Set([b]),[player,...bots]);
    const to=eye.clone().addScaledVector(dir,hit?.t??blocked?.t??175);
    b.ammoMag--;b.nextFire=G.time+60/def.rpm;b.lastShotT=G.time;b.gunKick=1;b.flashT=.055;
    reportBotSound(b.pos,b.team,20,'shot');
    if(b.mesh?.flash)b.mesh.flash.visible=true;
    spawnTracer(eye,to,0xffd49a,.065);
    const dist=hit?.t??0, low=def.falloffMin??.62;
    if(hit?.bot.team===enemy){
      const fade=1-clamp((dist-(def.falloffStart??30))/Math.max(1,(def.falloffEnd??100)-(def.falloffStart??30)),0,1)*(1-low);
      applyDamage(hit.bot,def.damage*fade,hit.zone,b,b.weapon);
    }
    if(!smokeBlocksSeg(eye.x,eye.z,to.x,to.z)) events.push({kind:'shot',id:String(++eventSeq),at:G.time,from:[eye.x,eye.y,eye.z],to:[to.x,to.y,to.z]});
    if(events.length>16)events.shift();
  }
  function spotVisible(b,manual) {
    const eye=new THREE.Vector3(b.pos.x,b.pos.y+1.62,b.pos.z),pitch=b.viewPitch||0,cp=Math.cos(pitch);
    const fx=-Math.sin(b.yaw)*cp,fy=Math.sin(pitch),fz=-Math.cos(b.yaw)*cp;
    const minDot=Math.cos(manual ? .36 : .54);
    let best=null,bestDot=minDot;
    for(const target of bots){
      if(!target.alive||target.team===b.team)continue;
      const dx=target.pos.x-eye.x,dy=target.pos.y+1.15-eye.y,dz=target.pos.z-eye.z,d=Math.hypot(dx,dy,dz);
      if(d<.06||d>42)continue;
      const dot=(fx*dx+fy*dy+fz*dz)/d;
      if(dot<=bestDot||smokeBlocksSeg(eye.x,eye.z,target.pos.x,target.pos.z))continue;
      if(rayWorld(eye,new THREE.Vector3(dx/d,dy/d,dz/d),d-.03))continue;
      best={target,d};bestDot=dot;
    }
    return best;
  }
  function confirmSpot(b,contact,manual,event) {
    const packet=publishBotContact(b,contact.target,contact.d,manual?'manual':'automatic');
    if(!packet)return false;
    if(event){
      const site=packet.site==='A'||packet.site==='B'?packet.site:null;
      events.push({kind:'spot',id:'spot-'+(++eventSeq),at:G.time,manual,site});
      if(events.length>16)events.shift();
    }
    return true;
  }
  function tickSpotting(b,cmd) {
    const now=G.time,requested=spotPending;
    spotPending=false;
    if(!cmd||!playable()||now<(b.flashUntil||0)){spotLock=null;return;}
    if(requested&&now>=nextManual){
      nextManual=now+.38; // a miss must not allow unbounded host sight queries
      const aimed=spotVisible(b,true);
      if(aimed&&confirmSpot(b,aimed,true,true)){nextManual=now+3.1;nextBoard=now+1.35;}
    }
    if(now<nextScan)return;
    nextScan=now+.055;
    const observed=spotVisible(b,false);
    if(!observed){spotLock=null;return;}
    const restarted=spotLock!==observed.target||now-spotLastSeen>.16;
    spotLastSeen=now;
    if(restarted){spotLock=observed.target;spotStarted=now;return;}
    if(now-spotStarted<.22||now<nextBoard)return;
    const emit=now>=nextAutoEvent;
    if(confirmSpot(b,observed,false,emit)){
      nextBoard=now+1.35;
      if(emit)nextAutoEvent=now+12;
    }
  }
  function tick(dt){
    if(!active()||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,.05);
    const b=seat,key=serial();
    if(key!==roundTag){command=null;renewed=-Infinity;events=[];roundTag=key;lastFireHeld=false;resetSpots();}
    b.remoteHuman=true;
    b.target=null;b.path=[];b.defusing=false;b.planting=false;
    b.gunKick=damp(b.gunKick||0,0,18,dt);
    if(b.flashT>0){
      b.flashT-=dt;
      if(b.flashT<=0&&b.mesh?.flash)b.mesh.flash.visible=false;
    }
    if(!b.alive){spotPending=false;spotLock=null;b.deathT+=dt;updateBotVisual(b,dt);return;}
    const cmd=G.time-renewed<=.30?command:null,def=WEAPONS[b.weapon];
    b.state='idle';b.crouch=false;b.crouchK=0;b.moving=false;b.speedNow=0;
    if(cmd){
      b.yaw=cmd.yaw;b.viewPitch=cmd.pitch;
      if(playable() || G.phase==='roundEnd'){
        const length=Math.max(1,Math.hypot(cmd.forward,cmd.strafe)), speed=4.55*(def?.speed??1);
        const dx=(-Math.sin(b.yaw)*cmd.forward+Math.cos(b.yaw)*cmd.strafe)*speed*dt/length;
        const dz=(-Math.cos(b.yaw)*cmd.forward-Math.sin(b.yaw)*cmd.strafe)*speed*dt/length;
        const x=b.pos.x,z=b.pos.z;
        if(dx||dz)moveGroundedEntity(b.pos,dx,dz,.36);
        b.speedNow=Math.hypot(b.pos.x-x,b.pos.z-z)/dt;b.moving=b.speedNow>.05;
        if(b.moving)b.walkT+=b.speedNow*dt*2.45;
      }
    }
    if(b.reloading){
      b.reloadT-=dt;
      if(b.reloadT<=0){
        const n=computeReloadAmmo(def,b.ammoMag,b.ammoReserve);
        b.ammoMag=n.mag;b.ammoReserve=n.reserve;b.reloading=false;
      }
    }
    tickSpotting(b,cmd);
    const fireHeld=playable()&&cmd?.fire===true,trigger=fireHeld&&(def?.auto||!lastFireHeld);
    lastFireHeld=fireHeld;
    if(cmd&&playable()&&def?.kind==='gun'&&G.time>=(b.flashUntil||0)){
      if(cmd.reload&&!b.reloading&&b.ammoMag<def.mag&&b.ammoReserve>=def.mag){
        b.reloading=true;b.reloadT=def.reload||2.3;
        reportBotSound(b.pos,b.team,7,'reload');
      }
      if(trigger&&!b.reloading&&b.ammoMag>0&&G.time>=b.nextFire)shot(b,def);
    }
    updateBotVisual(b,dt);
  }
  function viewOf(b){
    return {id:b.isPlayer?'host':b.id,team:b.team,x:b.pos.x,y:b.pos.y,z:b.pos.z,yaw:b.yaw,pitch:b.isPlayer?b.pitch:b.viewPitch||0,
      alive:!!b.alive,hp:Math.max(0,Math.round(b.health)),weapon:b.isPlayer?(slotDef()?.id??'knife'):b.weapon,
      moving:b.isPlayer?Math.hypot(b.vel.x,b.vel.z)>.15:!!b.moving,crouch:b.crouchK||0};
  }
  function snapshot(){
    if(!seat)return null;
    const b=seat,actors=[],eye=new THREE.Vector3(b.pos.x,b.pos.y+1.62,b.pos.z);
    for(const other of [player,...bots]){
      if(!other)continue;
      if(other.team!==b.team){
        if(!b.alive||!other.alive||G.time<(b.flashUntil||0))continue;
        const off=new THREE.Vector3(other.pos.x-eye.x,other.pos.y+1.25-eye.y,other.pos.z-eye.z);
        const dist=off.length();
        if(dist>70||dist<.01||smokeBlocksSeg(eye.x,eye.z,other.pos.x,other.pos.z))continue;
        off.multiplyScalar(1/dist);
        const cp=Math.cos(b.viewPitch||0);
        if(-off.x*Math.sin(b.yaw)*cp-off.z*Math.cos(b.yaw)*cp+off.y*Math.sin(b.viewPitch||0)<.48)continue;
        if(rayWorld(eye,off,dist))continue;
      }
      actors.push(viewOf(other));
    }
    const placed=bomb?.state==='planted';
    const known=placed&&(b.team===TT || (b.team===player.team &&
      typeof ObjectiveHUD!=='undefined'&&!!ObjectiveHUD.marker()));
    const bd=bomb&&{state:bomb.state,site:known?bomb.site:null,timer:placed?bomb.timer:null};
    if(bd&&placed)Object.assign(bd,{x:known?bomb.pos.x:null,y:known?bomb.pos.y:null,z:known?bomb.pos.z:null});
    return {rev:++revision,time:G.time,round:G.round,phase:G.phase,state:G.state,
      score:{CT:G.ctScore,T:G.tScore},phaseTime:G.phaseTime,roundDuration:G.liveTime,
      result:G.phase==='roundEnd'?{winner:G.roundEndWinner||null,reason:G.roundEndType||null}:null,selfId:b.id,
      self:{health:Math.max(0,Math.round(b.health)),weapon:b.weapon,ammo:b.ammoMag,reserve:b.ammoReserve,reloading:!!b.reloading},
      actors,bomb:bd,events:events.filter(e=>G.time-e.at<=(e.kind==='spot'?1:.22))};
  }
  return {init,input,tick,snapshot,detach,owns:belongs};
})();

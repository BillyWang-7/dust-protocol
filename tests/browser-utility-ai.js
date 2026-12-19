(async () => {
 const d=__DP,G=d.G,checks=[], must=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 const radio=document.getElementById('teamRadioCaption');
 const key=()=>{for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{key:'z',code:'KeyZ',bubbles:true,cancelable:true}));};
 d.debug.start('T');d.beginLivePhase();
 await new Promise(resolve=>setTimeout(resolve,160));
 const [pitcher,backup,side]=d.bots.filter(b=>b.team==='T');
 const [enemy,standby]=d.bots.filter(b=>b.team==='CT');
 let point, positions, retreat;
 for(let row=14;row<44&&!point;row++)for(let col=8;col<49&&!point;col++){
   const t=d.tileCenter(col,row),p=d.tileCenter(col,row+5),bench=d.tileCenter(col+1,row+5),off=d.tileCenter(col+2,row+5),x=d.tileCenter(col,row+4);
   if([t,p,bench,off,x].some(q=>d.circleBlocked(q.x,q.z,.46))||
      !d.losClear(p.x,p.z,t.x,t.z)||!d.losClear(bench.x,bench.z,t.x,t.z)||!d.losClear(bench.x,bench.z,x.x,x.z))continue;
   point=t;positions=[p,bench,off];retreat=x;
 }
 must(!!point,'find a genuine visible lane in the authored map');
 for(const b of d.bots){b.alive=false;b.mesh.root.visible=false;b.target=null;}
 for(const b of [pitcher,backup,side,enemy,standby])b.alive=true;
 for(const [i,b] of [pitcher,backup,side].entries()){
   b.pos.copy(positions[i]);b.yaw=0;b.pitch=0;b.nades={flash:1,smoke:1,he:1,molotov:0};
   b.tacticalRole=i===0?'support':'trade';b.tacticalLane=i===2?1:0;b.routeSite='A';
   b.state='move';b.nadeCooldown=0;b.throwT=0;b.nextFire=0;b.aimTime=0;b.waitUntil=0;b.stageIndex=-1;
   b.path=[{...retreat,...d.worldToTile(retreat.x,retreat.z)}];b.pathIdx=0;
 }
 // Spectator-only flags are off. Active player Z reaches the real input handler.
 enemy.pos.copy(point);d.player.pos.copy(positions[0]);d.player.yaw=0;d.player.pitch=0;
 d.player.pos.y=d.groundHeightAt(d.player.pos.x,d.player.pos.z);G.flashTimer=0;G.nextHumanBotContact=0;
 standby.pos.set(-52,0,52);G.fallbackLock=false;
 key();
 const human=G.tTacticalContacts[enemy.id];
 must(human&&human.observer===d.player&&!G.ctTacticalContacts[enemy.id],'real Z handler publishes only an own-team sighting');
 enemy.pos.x+=.3;key();
 must(G.tTacticalContacts[enemy.id]===human && human.x===point.x,'Z spam does not replace frozen coordinates');
 d.player.yaw=Math.PI;G.time+=3.2;key();
 must(G.tTacticalContacts[enemy.id]===human,'looking away does not send a manual contact');
 d.player.yaw=0; d.player.pos.set(1,0,43);enemy.pos.copy(point);
 // The two simultaneous role-intents schedule and launch via actual game code.
 const start=d.projectiles.length;
 must(d.requestBotUtility(backup,'flash',point,1,0,'entry')&&d.requestBotUtility(pitcher,'flash',point,1,0,'entry'),
      'two legal same-lane bids reach team arbitration');
 G.time+=.19;d.updateBotUtility();
 const order=G.botUtility.T.reservation;
 must(order?.bot===pitcher&&backup.utilityCover===order&&!side.utilityCover,'same-lane only waits for preferred thrower');
 must(d.projectiles.length===start&&pitcher.nades.flash===1,'reservation and warning happen before any projectile or inventory change');
 d.updateHUD(true);
 const cue=()=>document.getElementById('squadUtility');
 must(!cue().classList.contains('hidden')&&cue().classList.contains('preparing')&&cue().textContent.includes(pitcher.name),'utility HUD identifies the pending same-team throw');
 const validCaption=radio.textContent.includes(pitcher.name)&&!radio.hidden;
 must(validCaption,'reservation is announced before release by the real same-team radio');
 const bPos=backup.pos.clone();
 d.botStateUpdate(backup,1/30,d.WEAPONS[backup.weapon]);
 must(backup.pos.distanceTo(bPos)<.01,'designated same-lane buddy holds in-game');
 G.time=order.launchAt+.025;d.updateBotUtility();
 must(d.projectiles.length===start+1&&d.projectiles.at(-1).owner===pitcher&&pitcher.nades.flash===0&&backup.nades.flash===1,
      'one real flash projectile launches and only thrower spends it');
 d.updateHUD(true);
 must(!cue().classList.contains('hidden')&&!cue().classList.contains('preparing'),'utility HUD changes to launched only after release');
 must(!d.requestBotUtility(backup,'flash',point,1,0,'entry'),'same-location flash stays protected while projectile is active');
 G.time=order.releaseAt+.01;
 for(let i=0;i<8;i++)d.botStateUpdate(backup,1/30,d.WEAPONS[backup.weapon]);
 must(backup.pos.distanceTo(bPos)>.1&&!backup.utilityCover,'buddy resumes physically after the utility window');
 return {passed:checks.length,checks};
})()

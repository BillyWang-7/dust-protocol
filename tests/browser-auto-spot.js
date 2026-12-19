(async ()=>{
 const d=__DP,G=d.G,checks=[],must=(ok,s)=>{if(!ok)throw Error(s);checks.push(s);};
 d.debug.start('T');d.beginLivePhase();
 await new Promise(resolve=>setTimeout(resolve,160));
 const enemy=d.bots.find(b=>b.team==='CT');
 const ally=d.bots.find(b=>b.team==='T');
 for(const b of d.bots){b.alive=false;b.mesh.root.visible=false;b.target=null;}
 enemy.alive=true;ally.alive=true;
 let front, rear;
 for(let r=12;r<44&&!front;r++)for(let c=8;c<49&&!front;c++){
  const e=d.tileCenter(c,r),p=d.tileCenter(c,r+5);
  if(!d.circleBlocked(e.x,e.z,.5)&&!d.circleBlocked(p.x,p.z,.5)&&d.losClear(p.x,p.z,e.x,e.z)){front=e;rear=p;}
 }
 must(front&&rear,'found a real unobstructed lane');
 enemy.pos.copy(front);d.player.pos.copy(rear);d.player.yaw=0;d.player.pitch=0;
 d.player.recoilY=d.player.recoilP=0;G.flashTimer=0;G.nextHumanBotContact=0;G.humanAutoContact=null;
 G.tTacticalContacts=Object.create(null);G.ctTacticalContacts=Object.create(null);G.fallbackLock=false;
 ally.pos.set(rear.x+1,rear.y,rear.z-1);ally.tacticalRole='trade';
 const step=secs=>{for(let i=0;i<Math.round(secs*60);i++)d.stepSim(1/60);};
 const key=()=>{for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{key:'z',code:'KeyZ',bubbles:true,cancelable:true}));};
 step(.17);
 must(!G.tTacticalContacts[enemy.id],'a brief view does not emit automatic contact');
 step(.26);
 const auto=G.tTacticalContacts[enemy.id],caption=document.getElementById('teamRadioCaption');
 must(auto?.source==='automatic'&&auto.observer===d.player&&!G.ctTacticalContacts[enemy.id],
      'without pressing Z, sustained own sight publishes one private team contact');
 must(!caption.hidden&&(/\u53d1\u73b0|\u6709\u654c\u4eba/.test(caption.textContent))&&G.nextHumanBotContact===0,
      'an actual radio call plays and leaves Z cooldown untouched');
 // Sample the same handoff deterministically, regardless of the browser's
 // initial phase relative to the 0.22 s periodic receiver tick.
 d.dispatchBotIntel();
 must(ally.teamIntel?.key===enemy.id&&!ally.target,'real allied listener only receives intel, not a firing lock');
 key();
 const manual=G.tTacticalContacts[enemy.id];
 must(manual?.source==='manual'&&manual!==auto&&G.nextHumanBotContact>G.time,'real Z remains usable immediately after auto report');
 const x=auto.x;enemy.pos.x+=.8;
 must(auto.x===x,'automatic report stores inert coordinates rather than a live target');
 const cloud=rear.clone().lerp(front,.48);
 d.spawnSmoke(cloud);
 step(.75);
 must(d.smokes.length>0&&d.smokeBlocksSeg(rear.x,rear.z,enemy.pos.x,enemy.pos.z),'actual authored smoke now occludes the lane');
 step(2.5);
 must(!G.tTacticalContacts[enemy.id]&&!G.humanAutoContact.key,'smoke blocks refresh long enough for expiration');
 d.player.alive=false;
 step(.27);
 must(!G.tTacticalContacts[enemy.id],'dead viewpoint cannot re-post');
 return {passed:checks.length,checks};
})()

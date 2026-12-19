(async () => {
 const d=__DP,G=d.G, checks=[];
 const must=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 d.debug.start('T',false);d.beginLivePhase();
 await new Promise(resolve=>setTimeout(resolve,160));
 const [lead,buddy,carrier,wide]=d.bots.filter(x=>x.team==='T');
 const [enemy,opposite]=d.bots.filter(x=>x.team==='CT');
 for(const b of d.bots){b.alive=false;b.mesh.root.visible=false;b.target=null;}
 for(const b of [lead,buddy,carrier,wide,enemy,opposite]) b.alive=true;
 buddy.mesh.root.visible=true;
 const actor=(b,role,lane)=>Object.assign(b,{tacticalRole:role,tacticalLane:lane,routeSite:'A',state:'hold',ammoMag:25,ammoReserve:60,flashUntil:0,
   waitUntil:0,stageIndex:-1,disengageUntil:0,lootCheckT:100,clutchCheckT:100});
 actor(lead,'entry',0);actor(buddy,'support',0);actor(carrier,'carrier',0);actor(wide,'lurk',2);
 d.bomb.state='carried';d.bomb.carrier=carrier;d.bomb.retriever=null;
 wide.pos.set(-55,0,52);carrier.pos.set(-55,0,42);opposite.pos.set(48,0,-48);
 const old=buddy.goalTile?.slice()||d.PLANT_TILES.A.slice();
 let fixture=null, packet=null;
 for(let r=12;r<49&&!fixture;r++) for(let c=4;c<50&&!fixture;c++){
  const a=d.tileCenter(c,r), b=d.tileCenter(c,r+2), e=d.tileCenter(c,r-5);
  if([a,b,e].some(p=>d.circleBlocked(p.x,p.z,.45))||!d.losClear(a.x,a.z,e.x,e.z))continue;
  lead.pos.copy(a); lead.yaw=0; lead.target=null;
  buddy.pos.copy(b);buddy.goalTile=old;buddy.teamIntel=null;buddy.target=null;
  enemy.pos.copy(e);
  G.tTacticalContacts=Object.create(null);G.ctTacticalContacts=Object.create(null);G.nextAttackSupport=0;
  d.botThink(lead,false);
  packet=Object.values(G.tTacticalContacts)[0];
  if(!packet||lead.target!==enemy)continue;
  d.dispatchBotIntel();
  d.updateAttackSupport();
  if(buddy.supportOrder)fixture={a,b,e};
 }
 must(!!fixture,'actual A/B map contains a reachable same-lane contact and offset support solution');
 const packetPos=[packet.x,packet.z], goal=buddy.goalTile, support=buddy.supportOrder;
 must(buddy.teamIntel===packet&&buddy.target===null&&!opposite.teamIntel,'received team-only advisory, not target lock');
 must(!wide.supportOrder&&d.bomb.carrier===carrier,'independent lane and C4 carrier remain intact');
 const pos=buddy.pos.clone();
 enemy.alive=false;
 buddy.thinkT=60; buddy.lastSeenT=-100; buddy.heardT=-100;
 const audioStart=AudioBufferSourceNode.prototype.start, heard=[];
 AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer?.numberOfChannels===1&&this.buffer.duration>.65&&this.buffer.duration<3.6) heard.push(this.buffer.duration);
   return audioStart.apply(this,args);
 };
 const radio=document.getElementById('teamRadioCaption');
 try {
 for(let i=0;i<20;i++)d.stepSim(1/30);
 must(!radio.hidden&&radio.textContent.includes('我来掩护。')&&
      radio.textContent.includes(buddy.name),'actual support order shows the speaker and matching Mandarin subtitle');
 must(heard.length===1,'support decision starts one bundled Mandarin audio clip in Edge');
 must(Math.hypot(buddy.pos.x-pos.x,buddy.pos.z-pos.z)>.4&&buddy.goalTile===goal,
  'the bot physically starts the new route on the offline game clock');
 G.time=support.until+.1;G.nextAttackSupport=0;
 d.dispatchBotIntel(); d.updateAttackSupport();
 must(buddy.supportOrder===null&&buddy.goalTile===old&&!buddy.teamIntel,
  'old contact expires and the real bot returns to its original order');
 d.stepSim(1/30);
 must(!radio.hidden&&radio.textContent.includes('\u652f\u63f4\u7ed3\u675f\uff0c\u6211\u56de\u539f\u4f4d\u3002'),
   'actual return order announces the matching Mandarin subtitle');
 return {passed:checks.length,checks,contact:packetPos,goal,voiceDurations:heard};
 }finally{AudioBufferSourceNode.prototype.start=audioStart;}
})()

(() => {
  'use strict';
  const d=window.__DP, G=d.G, passed=[];
  const must=(ok,n)=>{if(!ok)throw Error(n);passed.push(n);};
  const fresh=()=>{d.closeBuyMenu();d.startMatch({startingSide:'CT'});};
  const atSite=(site='A')=>d.tileCenter(...d.PLANT_TILES[site]);
  const plant=(kit=false,fuse=40)=>{
    fresh(); G.phase='planted';
    Object.assign(d.bomb,{state:'planted',site:'A',timer:fuse,defuseProgress:0,activeDefuser:null,botDefuser:null});
    d.bomb.pos.copy(atSite());
    d.player.pos.copy(d.bomb.pos);
    Object.assign(d.player,{defusing:true,defuseKit:kit,onGround:true});
  };
  function roster(side) {return d.bots.filter(b=>b.team===side && b.alive).length+(!G.cpuOnly && d.player.team===side && d.player.alive?1:0);}
  d.startMatch({startingSide:'T'});
  must(d.player.team==='T'&&d.player.inv.secondary==='glock'&&roster('CT')===5&&roster('T')===5,'T start has the right pistol and balanced 5v5');
  const allyIds=d.bots.filter(b=>b.team===d.player.team).map(b=>b.id).join();
  d.swapSides();
  must(d.player.team==='CT'&&d.bots.filter(b=>b.team===d.player.team).map(b=>b.id).join()===allyIds,'halftime keeps the same four squadmates');
  d.startMatch({startingSide:'T',exhibition:true});
  must(G.cpuOnly&&!d.player.alive&&roster('CT')===5&&roster('T')===5&&d.bots.length===10&&d.bomb.carrier?.isBot,'exhibition has ten equal-seat bots and no human body');
  fresh();
  must(!G.cpuOnly && d.bots.length===9 && d.player.inv.secondary==='usp' && roster('CT')===5 && roster('T')===5,'normal restart removes the exhibition-only seat');
  const flags=d.staticWorld.spawnFlags;
  must(flags.length===2 && new Set(flags.map(f=>f.name)).size===2 &&
    flags.every(f=>f.parent&&f.visible&&f.name.startsWith('spawn-flag-')),'one actual world banner at each spawn');
  const wallIndex=d.staticWorld.wallTops.findIndex(x=>x>6);
  const wp=d.tileCenter(wallIndex%56,Math.floor(wallIndex/56));
  const wallHit=d.rayWorld(new d.THREE.Vector3(wp.x,9,wp.z),new d.THREE.Vector3(0,-1,0));
  must(wallIndex>=0 && wallHit && !wallHit.isGround && wallHit.point.y>=d.staticWorld.wallTops[wallIndex]-.01 &&
    d.physicalBlockedAt(wp.x,wp.z,.06,wallHit.point.y-.04) &&
    !d.physicalBlockedAt(wp.x,wp.z,.06,wallHit.point.y+.09),'tall wall collision agrees with visible cap and merlon');
  const fx=0,fz=-2;
  const cap=d.rayWorld(new d.THREE.Vector3(fx,4,fz),new d.THREE.Vector3(0,-1,0));
  must(cap && !cap.isGround && Math.abs(cap.point.y-2.57)<.02 && cap.normal.y>.9,'vertical ray meets the visible fountain spout top');
  must(!d.rayWorld(new d.THREE.Vector3(fx+.7,2.4,fz-1.4),new d.THREE.Vector3(0,0,1),2.8),
    'shot clears air beside the fountain top');
  G.phase='live';G.traj=true;
  d.player.pos.set(-1,0,-46.8);d.player.vel.set(0,0,0);d.player.yaw=0;d.player.pitch=0;
  d.camera.position.set(-1,1.62,-46.8);
  d.player.inv.nades.smoke=1;d.player.slot='smoke';d.player.drawT=0;
  d.updateTrajPreview();
  const preview=d.trajDots.filter(dot=>dot.mesh.visible).map(dot=>({pos:dot.mesh.position.clone(),color:dot.mat.color.getHex()}));
  d.throwNade();
  for(let i=0;i<3;i++)d.updateProjectiles(1/60);
  const thrown=d.projectiles[0];
  must(preview.length>8 && preview[0].color===0xff925c && thrown?.bounced>0 &&
    preview[1].pos.distanceTo(thrown.pos)<.002,'actual wall throw follows the drawn route after a bounce');
  fresh();
  const legend=document.getElementById('keyHint'), hint=legend?.getBoundingClientRect(), ammo=document.getElementById('ammoBox').getBoundingClientRect(), vitals=document.getElementById('vitals').getBoundingClientRect();
  must(!legend||getComputedStyle(legend).display==='none'||(hint.left>=vitals.right && hint.right<=ammo.left),'bottom HUD hints do not overlap weapon or health panels');
  const start=d.player.money;
  d.buyItem('flash');d.buyItem('flash');d.buyItem('flash');
  must(d.player.inv.nades.flash===2 && d.player.money===start-400,'two flashes fit the shared inventory cap');
  must(d.refundItem('flash') && d.refundItem('flash') && d.player.inv.nades.flash===0 && d.player.money===start,'each flash is refunded once');
  d.player.money=1000; d.buyItem('kevlar');d.buyItem('kevlarhelmet');
  must(d.player.money===0 && d.player.helmet && d.player.armor===100,'full vest helmet upgrade charges the difference');
  d.refundItem('kevlarhelmet');
  must(d.player.money===350 && !d.player.helmet && d.player.armor===100,'helmet refund retains previously bought vest');
  d.refundItem('kevlar');
  must(d.player.money===1000 && d.player.armor===0,'vest refund restores the starting cash');
  d.debug.give('m4a4',false);d.player.ammo.m4a4={mag:9,reserve:17};d.player.money=2900;
  d.buyItem('m4a1s');d.buyItem('famas');
  must(d.player.inv.primary==='famas' && d.player.money===850,'same-slot trade in works without spare cash');
  d.refundItem('famas');
  must(d.player.inv.primary==='m4a4' && d.player.ammo.m4a4.mag===9 && d.player.ammo.m4a4.reserve===17 && d.player.money===2900,'refund restores carried weapon and ammo');
  d.beginLivePhase();must(!d.refundItem('famas'),'live refunds rejected');
  plant(false);
  for(let i=0;i<99;i++)d.updateBomb(.1);
  must(d.bomb.state==='planted','standard defuse still pending after 9.9s');
  d.updateBomb(.1);must(d.bomb.state==='defused','standard defuse completes at 10s');
  plant(true);
  for(let i=0;i<49;i++)d.updateBomb(.1);
  must(d.bomb.state==='planted','kit defuse still pending after 4.9s');
  d.updateBomb(.1);must(d.bomb.state==='defused','kit defuse completes at 5s');
  plant(true,.09);d.bomb.activeDefuser=d.player;d.bomb.defuseProgress=.978;d.updateBomb(.15);
  must(d.bomb.state==='exploded' && G.roundEndType==='explosion','same frame: fuse first beats defuse');
  plant(true,.13);d.bomb.activeDefuser=d.player;d.bomb.defuseProgress=.978;d.updateBomb(.15);
  must(d.bomb.state==='defused' && G.roundEndType==='defuse','same frame: defuse first beats fuse');
  plant(true);d.updateBomb(1.5);d.player.defusing=false;d.updateBomb(.02);
  must(d.bomb.defuseProgress===0 && !d.bomb.activeDefuser,'releasing E clears progress');
  d.player.team='T';d.player.defusing=true;d.updateBomb(.5);
  must(d.bomb.defuseProgress===0,'T cannot defuse');
  fresh();d.player.team='T';d.player.pos.copy(atSite());d.endRound('T','regression','elim');
  const cash=d.player.money, score=G.tScore, phaseTime=G.phaseTime;
  d.bomb.state='carried';d.bomb.carrier=d.player;d.plantBombByPlayer('A');d.updateBomb(.5);
  must(G.phase==='roundEnd' && G.tScore===score && d.player.money===cash+300 && d.bomb.timer===39.5 && G.phaseTime===phaseTime,'post-round plant pays and ticks without modifying result');
  fresh();Object.assign(G,{half:1,round:12,ctScore:5,tScore:6});d.endRound('CT','regression','elim');d.debug.simulate(6.08);
  must(G.half===2&&G.round===13&&d.player.team==='T'&&d.player.money===800,'12 rounds and halftime switch');
  fresh();Object.assign(G,{half:2,round:24,ctScore:12,tScore:11});d.endRound('T','regression','elim');d.debug.simulate(6.08);
  must(G.ot===1&&G.round===25&&d.player.money===12500&&d.player.team==='CT','12:12 opens tournament MR3 overtime');
  fresh();Object.assign(G,{half:2,round:19,ctScore:12,tScore:6});d.endRound('CT','regression','elim');d.debug.simulate(6.08);
  must(G.state==='matchEnd'&&G.ctScore===13,'13 round wins win in regulation');
  fresh();Object.assign(G,{half:2,round:30,ot:1,otHalf:2,otRoundInHalf:3,otScore:{CT:3,T:2},ctScore:11,tScore:10});d.endRound('T','regression','elim');d.debug.simulate(6.08);
  must(G.ot===2&&d.player.money===12500,'3:3 in overtime opens a new set');
  fresh(); Object.assign(G,{half:2,round:29,ot:1,otHalf:2,otRoundInHalf:2,otScore:{CT:3,T:1},ctScore:11,tScore:9});d.endRound('CT','regression','elim');d.debug.simulate(6.08);
  must(G.state==='matchEnd'&&G.otScore.CT===4,'four overtime rounds win the match');
  fresh();
  must(G.buyDuration===10 && d.lossBonus('CT')===1900,'ten-second offline freeze preserves the pistol loss bonus');
  const regular=d.player.money;
  d.endRound('T','regression','elim');
  must(d.player.money===regular+1900 && d.lossBonus('CT')===2400 && d.lossBonus('T')===1400 &&
      G.roundHistory.at(-1)?.winner==='T','first pistol loss pays the pre-round tier and records faction history');
  G.phase='live';d.endRound('CT','regression','defuse');
  must(d.player.money===regular+5400 && d.lossBonus('CT')===1900,'defuse pays 3500 and one win only reduces loss one tier');
  must(d.competitiveRoundIncome('T','CT','time',true)===0 && d.competitiveRoundIncome('T','CT','time',false)===1900 &&
     d.competitiveRoundIncome('T','CT','defuse',true)===2700,'surviving time loss and losing planted payout separated');
  fresh();d.player.money=16000;
  for(const id of ['flash','flash','smoke','he','molotov'])d.buyItem(id);
  must(Object.values(d.player.inv.nades).reduce((a,b)=>a+b,0)===4 && d.player.inv.nades.molotov===0,'per-round grenade budget stops fifth purchase');
  fresh();d.beginLivePhase();
  const pAmmo=d.player.ammo.usp;
  pAmmo.mag=8;pAmmo.reserve=24;
  d.player.drawT=0;d.startReload();d.updatePlayer(2.3);
  must(pAmmo.mag===12 && pAmmo.reserve===12,'reload discards all eight old rounds and consumes one full reserve magazine');
  fresh();d.beginLivePhase();
  const stand=d.bots.find(b=>b.team==='T');const base=d.tileCenter(25,23);
  stand.pos.copy(base);stand.crouchK=0;stand.state='hold';
  const axis=new d.THREE.Vector3(0,0,-1);
  const hi=new d.THREE.Vector3(base.x,1.66,base.z+2),lo=new d.THREE.Vector3(base.x,1.36,base.z+2);
  const groundedHead=d.raycastBots(hi,axis,3,'T');
  stand.crouchK=1;
  must(groundedHead?.zone==='head' && !d.raycastBots(hi,axis,3,'T') && d.raycastBots(lo,axis,3,'T')?.zone==='head',
    'crouched character head hit follows the visible model rather than standing air');
  fresh();G.phase='planted';
  const armedCT=d.bots.find(b=>b.team==='CT');const pt=atSite();
  d.bomb.state='planted';d.bomb.site='A';d.bomb.pos.copy(pt);d.bomb.timer=8;
  for(const b of d.bots.filter(b=>b.team==='CT')) b.pos.copy(d.tileCenter(27,8));
  d.player.alive=false;
  armedCT.pos.copy(pt);armedCT.defuseKit=true;
  d.reviewRetakeClock();
  must(!armedCT.saving,'nearby kit holds commitment while a defuse can still finish');
  d.bomb.timer=3;d.reviewRetakeClock();
  must(armedCT.saving && armedCT.retakeLane==='save' && armedCT.path.length>0,
    'impossible retake routes the armed defender outside the blast radius');
  fresh();d.beginLivePhase();
  const f=d.igniteFire(atSite(),d.player);
  must((f||d.fires[0])?.radius===3.8&&d.C4_BLAST_LETHAL===11&&d.C4_BLAST_MAX===30,'fire and blast geometry unchanged');
  const smokePos=atSite();
  d.spawnSmoke(smokePos);d.updateSmokes(.6);d.updateFires(.02);
  must(d.fires.length===0,'established smoke extinguishes covered fire');
  d.updateSmokes(.4);
  must(d.smokeBlocksPoint(smokePos.x,smokePos.z),'full smoke occludes before HE');
  d.disturbSmokeAt(smokePos);d.updateSmokes(.05);
  const smoke=d.smokes[0], breach=smoke.visual.material.uniforms.uBreach.value;
  must(breach.z>4 && !d.smokeBlocksPoint(smokePos.x,smokePos.z) &&
    !d.smokeBlocksSeg(smokePos.x-1,smokePos.z,smokePos.x+1,smokePos.z),'HE opens the same gap in shader and operative sight');
  d.igniteFire(smokePos,d.player);d.updateFires(.02);
  must(!d.fires.length && !d.smokeBlocksPoint(smokePos.x,smokePos.z),'HE visibility gap does not undo the smoke extinguishing a fire');
  d.updateSmokes(1.5);
  must(d.smokeBlocksPoint(smokePos.x,smokePos.z) && smoke.visual.material.uniforms.uBreach.value.z===0,'the temporary gap fills back in');
  const separate=d.staticWorld.floorTiles.map(({c,r})=>d.tileCenter(c,r)).find(p=>{
    const distance=Math.hypot(p.x-smokePos.x,p.z-smokePos.z);
    return distance>5.15&&distance<7&&d.losClear(smokePos.x,smokePos.z,p.x,p.z,true);
  });
  must(!!separate,'a separate fire footprint fits near the smoked lane on the actual map');
  d.igniteFire(separate,d.player);d.updateFires(.08);
  must(d.fires.length===1 && d.fires[0].visual.visible && d.smokes[0].visual.visible &&
    d.smokeBlocksPoint(smokePos.x,smokePos.z) && !d.smokeBlocksPoint(separate.x,separate.z),
  'adjacent smoke and fire keep separate visible areas and gameplay effects');


  fresh();d.beginLivePhase();d.player.team='T';d.player.pos.copy(atSite());
  d.bomb.state='carried';d.bomb.carrier=d.player;
  const nearby=d.spawnPickup('nade','flash',d.player.pos,{count:1,delay:0});
  d.player.nearPickup=nearby;
  must(!d.interactPressed() && d.pickups.includes(nearby),'objective interaction takes priority over nearby loot');
  let divider=null;
  for(let r=1;r<55&&!divider;r++)for(let c=1;c<55&&!divider;c++) {
    const grid=d.staticWorld.grid;
    if(grid[r][c]!==0)continue;
    const center=d.tileCenter(c,r);
    if(grid[r][c-1]===1&&grid[r][c+1]===1)divider={a:{x:center.x-1.015,z:center.z},b:{x:center.x+1.015,z:center.z}};
    else if(grid[r-1][c]===1&&grid[r+1][c]===1)divider={a:{x:center.x,z:center.z-1.015},b:{x:center.x,z:center.z+1.015}};
  }
  must(!!divider,'thin-wall interaction test uses a real divider');
  d.player.pos.set(divider.a.x,0,divider.a.z);
  nearby.x=divider.b.x;nearby.z=divider.b.z;d.player.nearPickup=nearby;
  must(!d.tryPickupNearby() && d.pickups.includes(nearby),'cannot pick up equipment through a wall');
  fresh();d.beginLivePhase();
  const sniperTarget=d.bots.find(b=>b.team==='T');
  Object.assign(sniperTarget,{health:100,armor:100,helmet:true});
  const legHit=d.applyDamage(sniperTarget,d.WEAPONS.awp.damage,'legs',d.player,'awp');
  must(!legHit.killed && sniperTarget.health===14 && sniperTarget.armor===100,'full-health AWP leg shot survives and does not consume armor');
  sniperTarget.health=100;
  const chestHit=d.applyDamage(sniperTarget,d.WEAPONS.awp.damage,'body',d.player,'awp');
  must(chestHit.killed && chestHit.absorbed,'direct armored AWP chest shot is lethal');
  const carrier=d.bots.find(b=>b.team==='CT' && b.alive);
  carrier.defuseKit=true;
  d.applyDamage(carrier,1000,'body',null,'awp');
  const droppedKit=d.pickups.find(p=>p.kind==='kit');
  must(droppedKit && !carrier.defuseKit,'CT death transfers the kit into the world');
  d.player.defuseKit=false;
  d.player.pos.set(droppedKit.x,0,droppedKit.z);
  G.time+=.6;d.updatePickups(.01);
  must(d.player.defuseKit && !d.pickups.includes(droppedKit),'nearby eligible CT automatically collects one kit');
  fresh();
  d.player.money=16000;
  d.buyItem('awp');
  must(d.player.inv.primary==='awp', 'AWP fixture uses a real buy');
  d.beginLivePhase();
  const rifleman=d.bots.find(b=>b.team==='T');
  // Longest clear player-eye to standing chest ray among walkable tile-centres.
  const pts=d.staticWorld.floorTiles.map(({c,r})=>d.tileCenter(c,r)).filter(p=>!d.circleBlocked(p.x,p.z,.36));
  let far=null, farDist=0;
  const A=new d.THREE.Vector3(), B=new d.THREE.Vector3(), heading=new d.THREE.Vector3();
  for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){
    const a=pts[i],b=pts[j], sq=(a.x-b.x)**2+(a.z-b.z)**2;
    if(sq<=farDist*farDist || !d.losClear(a.x,a.z,b.x,b.z,true))continue;
    A.set(a.x,1.63,a.z);B.set(b.x,1.30,b.z);
    heading.copy(B).sub(A).normalize();
    if(d.rayWorld(A,heading,Math.sqrt(sq)))continue;
    far=[a,b];farDist=Math.sqrt(sq);
  }
  must(farDist>40,'a genuine long, unobstructed arena line is available: '+farDist.toFixed(1)+' m');
  d.player.pos.set(far[0].x,0,far[0].z);
  for(const other of d.bots) if(other!==rifleman) other.pos.copy(d.player.pos);
  rifleman.pos.set(far[1].x,0,far[1].z);
  Object.assign(rifleman,{health:100,armor:100,helmet:true,state:'hold',crouchK:0});
  d.switchSlot('primary',true);d.setScoped(true);
  Object.assign(d.player,{bloom:0,onGround:true,crouchK:0});d.player.vel.set(0,0,0);
  d.camera.position.set(far[0].x,1.63,far[0].z);d.camera.lookAt(far[1].x,1.30,far[1].z);
  const direction=new d.THREE.Vector3(0,0,-1).applyQuaternion(d.camera.quaternion);
  const contact=d.raycastBots(d.camera.position,direction,farDist+1,'T');
  must(contact?.bot===rifleman && contact.zone==='body','long lane camera intersects target chest before random dispersion: '+JSON.stringify({zone:contact?.zone,dir:direction.toArray(),cam:d.camera.position.toArray(),target:rifleman.pos.toArray(),same:contact?.bot===rifleman}));
  const rng=Math.random;
  try {Math.random=()=>0;d.fireGun();} finally {Math.random=rng;}
  must(!rifleman.alive,'a real centered scoped AWP shot kills an armored chest across '+farDist.toFixed(1)+' m (remaining HP: '+rifleman.health+')');
  fresh();d.beginLivePhase();
  for (const id of ['awp','m4a4','p90','deagle','ak47','mag7']) {
    d.debug.give(id);d.player.ammo[id].mag=1;d.player.drawT=0;d.setScoped(false);d.startReload();
    for(let j=0;j<180 && d.player.reloading && 1-d.player.reloadT/d.player.reloadDur<.46;j++)d.updatePlayer(.012);
    d.renderScene();
    const rig=d.debug.reloadVisual();
    must(rig?.id===id && rig.visible && rig.magazine>.06 && rig.arm>.04, id+' animates its magazine and hand in a rendered live reload');
    d.switchSlot('knife',true);d.switchSlot(d.WEAPONS[id].slot,true);d.updatePlayer(.012);
    must(d.debug.reloadVisual()?.magazine<.001,id+' resets its magazine after a canceled reload');
  }
  fresh();d.beginLivePhase();
  function walkSpray(id){
    d.debug.give(id);Object.assign(d.player,{recoilP:0,recoilY:0,sprayCount:0,lastShotT:-10});
    d.player.ammo[id].mag=d.WEAPONS[id].mag;
    d.fireGun();const first=d.player.recoilY;
    for(let j=1;j<5;j++){G.time+=.10;d.fireGun();}
    return {first,yaw:d.player.recoilY,spent:d.WEAPONS[id].mag-d.player.ammo[id].mag};
  }
  const akKick=walkSpray('ak47'), m4Kick=walkSpray('m4a4');
  must(akKick.first===0&&m4Kick.first===0&&akKick.spent===5&&m4Kick.spent===5,'real rifle taps fire centered and consume the expected magazines');
  must(akKick.yaw>0&&m4Kick.yaw<0,'real sustained AK and M4 bursts follow different lateral recoil');

  {
  fresh();d.beginLivePhase();
  // Select a clear line in real world geometry, then place a close grouping on that line.
  let testLine=null;
  for(const t of d.staticWorld.floorTiles){
    const p=d.tileCenter(t.c,t.r);
    if(d.groundHeightAt(p.x,p.z)>.04)continue;
    for(const [vx,vz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      const aim=new d.THREE.Vector3(vx,0,vz), position=new d.THREE.Vector3(p.x,1.27,p.z);
      if([4,6,8,10].every(n=>!d.circleBlocked(p.x+vx*n,p.z+vz*n,.31) && d.groundHeightAt(p.x+vx*n,p.z+vz*n)<.04)&&!d.rayWorld(position,aim,11)){
        testLine={p,aim,position};break;
      }
    }
    if(testLine)break;
  }
  must(!!testLine,'body penetration fixture uses a genuinely clear in-map lane');
  const {p:base,aim,position}=testLine;
  const row=d.bots.filter(b=>b.team!==d.player.team).slice(0,3);
  const friend=d.bots.find(b=>b.team===d.player.team);
  function armTest(id,armor,block=false){
    d.debug.give(id);
    d.player.pos.set(base.x,0,base.z);d.player.vel.set(0,0,0);
    Object.assign(d.player,{recoilP:0,recoilY:0,bloom:0,scoped:!!d.WEAPONS[id].scope,onGround:true});
    for(const b of d.bots)b.pos.copy(d.player.pos).addScaledVector(aim,-2);
    row.forEach((b,i)=>{
      b.pos.copy(d.player.pos).addScaledVector(aim,6+i*2);
      Object.assign(b,{alive:true,health:100,armor,helmet:!!armor,state:'hold',crouchK:0});
    });
    if(block){friend.pos.copy(d.player.pos).addScaledVector(aim,4);friend.health=100;}
    d.camera.position.copy(position);d.camera.lookAt(position.clone().add(aim));
    const rng=Math.random;try{Math.random=()=>0;d.fireGun();}finally{Math.random=rng;}
    return row.map(b=>b.health);
  }
  const collateral=armTest('awp',100);
  must(collateral[0]===0&&collateral[1]===0&&collateral[2]>0&&collateral[2]<100,
    'one AWP shot kills two aligned armored targets but its third hit loses more energy: '+collateral.join(','));
  const pistolThrough=armTest('glock',0);
  must(pistolThrough[0]<pistolThrough[1]&&pistolThrough[1]<100,'low-power pistol can hit a second target with reduced damage');
  const blockedByFriend=armTest('awp',0,true);
  must(friend.health===100&&blockedByFriend.every(v=>v===100),'friendly body stops a bullet without taking friendly firearm damage');

  }
  const preset=(v)=>document.querySelector('#videoMenu [data-video="'+v+'"]');
  preset('performance').click();
  must(d.renderStats.preset==='performance'&&d.renderStats.shadows===false,'performance mode disables dynamic shadows');
  document.querySelector('#videoMenu [data-lighting="dusk"]').click();
  must(d.renderStats.lighting==='dusk','dusk can be selected locally');
  preset('quality').click();
  must(d.renderStats.preset==='quality'&&d.renderStats.shadows===true,'quality mode restores shadows');
  fresh();d.beginLivePhase();
  d.debug.simulate(128, .05);
  must(G.round>=2 && G.state==='playing', 'full simulated round advances without external input');
  must(d.bots.length===9 && d.bots.every(b=>[b.pos.x,b.pos.y,b.pos.z,b.health].every(Number.isFinite)), 'all bot positions and HP remain finite');
  return {passed:passed.length,checks:passed};
})()

(() => {
  const d=__DP,G=d.G,V=d.THREE.Vector3, checks=[];
  const check=(v,m)=>{if(!v)throw Error(m);checks.push(m);};
  d.startMatch({startingSide:'CT'}); d.beginLivePhase();
  const row=d.bots.filter(b=>b.team!==d.player.team), friend=d.bots.find(b=>b.team===d.player.team);
  const rays=[];
  for(const t of d.staticWorld.floorTiles){
    const p=d.tileCenter(t.c,t.r), ground=d.groundHeightAt(p.x,p.z);
    if(ground>.04)continue;
    for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const aim=new V(x,0,z),eye=new V(p.x,1.27,p.z);
      const at=n=>p.clone().addScaledVector(aim,n);
      const clear=n=>{const q=at(n);return !d.circleBlocked(q.x,q.z,.31)&&d.groundHeightAt(q.x,q.z)<.04};
      rays.push({p,aim,eye,at,clear});
    }
  }
  const clean=rays.find(x=>[4,6,8,10,12,14].every(x.clear)&&!d.rayWorld(x.eye,x.aim,15));
  check(!!clean,'real six-position exposed lane');
  function prepare(line,distances,armor=100,hp=100){
    G.phase='live';G.roundEndWinner=null;
    d.debug.give('awp');
    d.player.pos.copy(line.p);d.player.vel.set(0,0,0);
    Object.assign(d.player,{recoilP:0,recoilY:0,bloom:0,scoped:true,onGround:true,drawT:0,nextFire:0,autoReloadAt:0,reloading:false});
    for(const b of d.bots){
      b.pos.copy(line.p).addScaledVector(line.aim,-3);
      Object.assign(b,{alive:true,health:100,armor,helmet:!!armor,state:'hold',crouchK:0});
    }
    distances.forEach((n,i)=>{row[i].pos.copy(line.at(n));row[i].health=Array.isArray(hp)?hp[i]:hp;});
    d.camera.position.copy(line.eye);d.camera.lookAt(line.eye.clone().add(line.aim));
  }
  function shot(){
    const save=Math.random;try{Math.random=()=>0;d.handleShooting();}finally{Math.random=save;}
  }
  function press(){
    d.input.firePressed=true;d.input.fireHeld=true;
    shot();
    d.input.firePressed=false;
  }
  const hp=()=>row.map(b=>b.health);
  prepare(clean,[6,8,10,12,14]);
  press();
  const armored=hp(), once=d.player.ammo.awp.mag;
  check(armored[0]===0&&armored[1]===0&&armored[2]>0&&armored[2]<armored[3]&&armored[3]<armored[4]&&armored[4]<100,'exposed AWP hits decline across five armored targets');
  check(G.lastCollateralFeedback?.count===5,'feedback counts five confirmed people from one shot');
  d.updateHUD(true);
  check(document.querySelector('#penTag').textContent.includes('5'),'rendered weapon HUD distinguishes five hits on one shot');
  G.time+=2;shot();d.input.fireHeld=false;
  check(d.player.ammo.awp.mag===once&&hp().join()===armored.join(),'holding semiauto never silently fires the next shot after its cooldown');
  prepare(clean,[6,8,10,12,14],100,[100,100,94,85,75]);press();
  const wounded=hp();
  check(wounded.every(x=>x===0),'wounded aligned rear targets can still die in the finite chain');
  prepare(clean,[6,8,10,12,14],100);friend.pos.copy(clean.at(8.8));press();
  check(friend.health===100&&hp()[0]===0&&hp()[1]===0&&hp().slice(2).every(n=>n===100),'friend stops residual energy behind the second hit');
  let wood=null,solid=null;
  for(const x of rays){
    const hit=d.rayWorld(x.eye,x.aim,15);
    if(!hit||!Number.isFinite(hit.tmax)||hit.t<2||hit.tmax>10)continue;
    const target=hit.tmax+1.3;
    if(!x.clear(target))continue;
    const after=x.eye.clone().addScaledVector(x.aim,hit.tmax+.04);
    if(d.rayWorld(after,x.aim,target-hit.tmax+.4))continue;
    if(hit.pen>0&&!wood)wood={x,target,hit};
    if(!hit.pen&&!solid)solid={x,target,hit};
    if(wood&&solid)break;
  }
  check(!!wood&&!!solid,'real penetrable and solid in-map fixtures');
  prepare(wood.x,[wood.target],0);press();const woodHP=row[0].health;
  check(woodHP>0&&woodHP<100,'wallbang is finite, with actual material damage loss: '+woodHP);
  prepare(solid.x,[solid.target],0);press();
  check(row[0].health===100,'solid cover stops the line completely');
  return {checks,armored,wounded,woodHP,gunShotsFirstPass:5-once};
})()

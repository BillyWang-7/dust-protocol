(() => {
  const d=__DP,V=d.THREE.Vector3;
  const check=(condition,msg)=>{if(!condition)throw Error(msg);};
  d.startMatch({startingSide:'CT'}); d.beginLivePhase();
  const t=d.staticWorld.solids.find(s=>s.id==='b-connector-rise');
  check(t,'raised connector has an actual projectile surface');
  const z=(t.minZ+t.maxZ)/2,x=(t.minX+t.maxX)/2,p=d.player;
  p.pos.set(t.minX-.4,0,z); p.yaw=-Math.PI/2;p.pitch=0;p.onGround=true;
  d.keys.KeyW=true;let peak=0,lastY=0;
  for(let i=0;i<115;i++){
    d.updatePlayer(1/60);
    check(Math.abs(p.pos.y-lastY)<.07,'no step snaps while traversing ramp');
    lastY=p.pos.y;peak=Math.max(peak,lastY);
  }
  d.keys.KeyW=false;
  check(peak>.65 && p.pos.x>t.maxX && p.pos.y===0,'player traverses raised floor and returns to ordinary level');
  p.pos.set(x,.66,z);p.vel.set(0,0,0);p.onGround=true;d.updatePlayer(1/60);
  const eye=d.camera.position.y;
  check(eye>2.1,'viewpoint follows raised feet');
  d.input.jumpQueued=true;
  let jumpPeak=0;
  for(let i=0;i<58;i++){d.updatePlayer(1/60);jumpPeak=Math.max(jumpPeak,p.pos.y);}
  check(jumpPeak>1.4 && p.onGround && Math.abs(p.pos.y-.66)<.001,'player jumps from raised floor and lands on the crest');
  const item=d.spawnPickup('weapon','ak47',new V(x,.66,z));
  check(Math.abs(item.group.position.y-.66)<.001,'loot rests on crest');
  const shot=d.rayWorld(new V(x,2,z),new V(0,-1,0),3);
  const thrown=d.rayWorld(new V(t.minX+.75,2,z),new V(0,-1,0),3,.075);
  check(shot?.solid===t && Math.abs(shot.point.y-.66)<.001,'visible crest blocks shots at support height');
  check(thrown?.solid===t && thrown.normal.x<-.3 && thrown.normal.y>.9,'throwable bounce reads sloped surface normal');
  return {peak,eye,jumpPeak,crest:shot.point.y,rampBounceNormal:thrown.normal.toArray()};
})()

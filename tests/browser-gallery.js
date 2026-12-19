(() => {
 const d=__DP,V=d.THREE.Vector3;
 const must=(value,msg)=>{if(!value)throw Error(msg);};
 d.startMatch({startingSide:'T'});d.beginLivePhase();
 const t=d.staticWorld.solids.find(s=>s.id==='a-east-gallery-rise');
 must(t,'raised gallery registered in rendered world');
 const x=(t.minX+t.maxX)/2,z=(t.minZ+t.maxZ)/2,p=d.player;
 const direct=d.rayWorld(new V(x,5,z),new V(0,-1,0),5);
 must(direct?.solid===t&&Math.abs(direct.point.y-t.rise)<.001,'gallery crest collision matches its rendered height');
 p.pos.set(x,0,t.maxZ+.25);p.vel.set(0,0,0);p.onGround=true;p.yaw=0;p.pitch=0;
 d.keys.KeyW=true;let peak=0,peakEye=0;
 try {
   for(let i=0;i<290;i++){
     d.updatePlayer(1/60);
     peak=Math.max(peak,p.pos.y);peakEye=Math.max(peakEye,d.camera.position.y);
   }
 } finally {d.keys.KeyW=false;}
 must(Math.abs(peak-t.rise)<.005 && peakEye>2.75 && p.pos.z<t.minZ && p.pos.y===0,'player and camera traverse and descend gallery');
 const rebound=d.rayWorld(new V(x,5,t.maxZ-.6),new V(0,-1,0),5,.07);
 must(rebound?.solid===t&&rebound.normal.z>.6,'grenade sweep meets gallery slope');
 return {height:peak,cameraPeak:peakEye,slopeNormal:rebound.normal.toArray(),crossed:true};
})()

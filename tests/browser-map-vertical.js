(() => {
  const d=__DP, V=d.THREE.Vector3;
  const expect=(ok,msg)=>{if(!ok)throw Error(msg);};
  const surfaces=d.staticWorld.solids.filter(s=>s.pitch);
  expect(surfaces.length===4,'actual world has four pitched canopy colliders');
  for(const s of surfaces){
    const project=new V(s.x,s.y+.6,s.z);
    const hit=d.rayWorld(project,new V(0,-1,0),.9,.07);
    expect(hit?.solid===s,'contact is the canopy, not nearby wall');
    expect(Math.abs(hit.normal.z-Math.sin(s.pitch))<.001,'world bounce normal matches visible pitch');
    const eye=d.rayWorld(new V(s.x,1.62,s.z),new V(0,0,1),.2,.07);
    expect(eye?.solid!==s,'canopy does not block movement-height shots');
  }
  return {canopies:surfaces.length};
})()

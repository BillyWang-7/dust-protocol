/* ============================================================
   DUST PROTOCOL — visual effects pools (tracers, particles, decals)
   ============================================================ */
const FX = {
  tracers: [], tracerIdx: 0,
  particles: [], partIdx: 0,
  decals: [], decalIdx: 0,
  explosions: [],
  muzzleLight: null
};
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function initFx() {
  fxGroup = new THREE.Group();
  scene.add(fxGroup);
  // tracers
  for (let i = 0; i < 26; i++) {
    const line=createTracerVisual(); // Keep the existing cleanup field name.
    fxGroup.add(line);
    FX.tracers.push({ line, t: 0, dur: 0.075, active: false });
  }
  // particles
  for (let i = 0; i < 170; i++) {
    const mat = new THREE.SpriteMaterial({ map: TEX.dust, transparent: true, opacity: 0, depthWrite: false, blending: THREE.NormalBlending });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    fxGroup.add(sprite);
    FX.particles.push({ sprite, mat, active: false, t: 0, life: 0, vel: new THREE.Vector3(), grav: 0, size: 0.3, grow: 1, op: 0.6, rotSpd: 0 });
  }
  // decals
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 34; i++) {
    const mat = new THREE.MeshBasicMaterial({ map: TEX.hole, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(decalGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    FX.decals.push({ mesh, active: false });
  }
  FX.muzzleLight = new THREE.PointLight(0xffc070, 0, 10, 2);
  scene.add(FX.muzzleLight);
}

// Fictional game-art cadence: first shot is legible; repeated fire does not flood the reticle.
const TRACER_QUIET=new Set(['usp','m4a1s','mp5sd']);
const TRACER_STREAK=new WeakMap();
function weaponTracerStyle(shooter,id,time){
  let s=TRACER_STREAK.get(shooter);
  if(!s){s={id,time,count:0};TRACER_STREAK.set(shooter,s);}
  else if(s.id!==id||time<s.time||time-s.time>.39){s.id=id;s.count=0;}
  const quiet=TRACER_QUIET.has(id);
  s.time=time;
  const stride=quiet?4:(WEAPONS[id]?.auto?3:2);
  return s.count++%stride===0?(quiet?2:1):0;
}
function spawnTracer(from, to, color = 0xffe2a0, dur = 0.075, style = 1) {
  const distance=from.distanceTo(to);
  if(distance<.03)return;
  const tr=FX.tracers[FX.tracerIdx++%FX.tracers.length];
  const u=tr.line.material.uniforms;
  u.uFrom.value.copy(from);u.uTo.value.copy(to);
  u.uColor.value.setHex(color);
  tr.intensity=style===2?.48:.84;
  u.uProgress.value=0;u.uOpacity.value=tr.intensity;
  u.uSegment.value=clamp(distance*.23,.48,style===2?1.72:3.2);
  u.uLaunch.value=Math.min(.53,u.uSegment.value*.65,distance);
  u.uWidth.value=style===2?.012:.018;
  tr.line.visible = true;
  tr.t = 0; tr.dur = dur; tr.active = true;
}

function spawnParticle(pos, vel, opt = {}) {
  const p = FX.particles[FX.partIdx++ % FX.particles.length];
  p.active = true; p.t = 0;
  p.life = opt.life || 0.5;
  p.grav = opt.grav === undefined ? 2 : opt.grav;
  p.size = opt.size || 0.25; p.aspect=opt.aspect||1;
  p.grow = opt.grow === undefined ? 1.8 : opt.grow;
  p.op = opt.opacity === undefined ? 0.65 : opt.opacity;
  p.rotSpd = opt.rotSpd || 0;
  p.vel.copy(vel);
  const tex=opt.tex || (opt.glow ? TEX.glow : TEX.dust);
  const mode=opt.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  if(p.mat.map!==tex||p.mat.blending!==mode){p.mat.map=tex;p.mat.blending=mode;p.mat.needsUpdate=true;}
  p.mat.color.setHex(opt.color === undefined ? 0xffe0b0 : opt.color);
  p.mat.rotation = opt.rotation ?? rand(0, Math.PI * 2);
  p.mat.opacity = p.op;
  p.sprite.position.copy(pos);
  p.sprite.scale.set(p.size*p.aspect,p.size,1);
  p.sprite.visible = true;
}

function spawnShellEject(origin, right, up, fwd) {
  const start = origin.clone().addScaledVector(right, 0.2).addScaledVector(up, -0.08).addScaledVector(fwd, 0.35);
  const vel = right.clone().multiplyScalar(rand(1.9, 3.0)).addScaledVector(up, rand(0.9, 1.9)).addScaledVector(fwd, rand(-0.5, 0.2));
  spawnParticle(start, vel, { tex: TEX.casing, life: 0.75, size: 0.075, grow: 0.95, opacity: 0.95, color: 0xffffff, grav: 9.5, rotSpd: rand(-14, 14) });
}

function spawnDustPuff(point, normal, count = 4, color = 0xd9bf94, power = 1) {
  if(count>=2){
    // The chip is crisp and gone within a few frames; dust communicates the surface afterward.
    const chip=normal.clone().multiplyScalar(rand(2.6,4.2)*power);
    chip.x+=rand(-.55,.55);chip.y+=rand(.35,1.05);chip.z+=rand(-.55,.55);
    spawnParticle(point,chip,{tex:TEX.impactChip,life:.15,size:.064,aspect:2.1,grow:.7,opacity:.91,color,grav:5.2,rotSpd:5.7});
  }
  for (let i = 0; i < count; i++) {
    const vel = new THREE.Vector3(
      normal.x * rand(0.6, 2.2) * power + rand(-0.7, 0.7),
      normal.y * rand(0.6, 2.0) * power + rand(0.2, 1.2),
      normal.z * rand(0.6, 2.2) * power + rand(-0.7, 0.7)
    );
    spawnParticle(point, vel, { life: rand(0.35, 0.65), size: rand(0.12, 0.26), grow: 2.6, opacity: 0.55, color, grav: 1.2, additive: false });
  }
}

function spawnBlood(point, dir, count = 5) {
  for (let i = 0; i < count; i++) {
    const vel = dir.clone().multiplyScalar(rand(0.5, 2.2));
    vel.x += rand(-0.9, 0.9); vel.y += rand(0.2, 1.4); vel.z += rand(-0.9, 0.9);
    spawnParticle(point, vel, { life: rand(0.25, 0.5), size: rand(0.08, 0.16), grow: 1.6, opacity: 0.8, color: i % 2 ? 0xa01a14 : 0x7c120e, grav: 5.5 });
  }
}

function spawnDecal(point, normal, scale = 0.15, opacity = 0.92, color = 0xffffff) {
  const d = FX.decals[FX.decalIdx++ % FX.decals.length];
  const stamp=scale>=1?TEX.scorch:TEX.hole;
  if(d.mesh.material.map!==stamp){d.mesh.material.map=stamp;d.mesh.material.needsUpdate=true;}
  d.age=0;d.alpha=opacity;d.lifetime=scale>=1?12:8;
  d.mesh.material.opacity = opacity;
  d.mesh.material.color.setHex(color);
  d.mesh.material.needsUpdate = true;
  d.mesh.position.copy(point).addScaledVector(normal, 0.015);
  d.mesh.quaternion.setFromUnitVectors(Z_AXIS, normal);
  const zr = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, rand(0, Math.PI * 2));
  d.mesh.quaternion.multiply(zr);
  d.mesh.scale.setScalar(scale * rand(0.85, 1.2));
  d.mesh.visible = true;
}

function spawnExplosionFx(pos, big = true) {
  const light = new THREE.PointLight(0xff9a3c, big ? 260 : 90, big ? 40 : 18, 2);
  light.position.copy(pos); light.position.y += 0.8;
  scene.add(light);
  const mat = new THREE.SpriteMaterial({ map: TEX.glow, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd28a });
  const spr = new THREE.Sprite(mat);
  spr.position.copy(pos); spr.position.y += 0.7;
  spr.scale.setScalar(1.2);
  fxGroup.add(spr);
  FX.explosions.push({ light, spr, t: 0, dur: big ? 0.55 : 0.32, big, baseI: big ? 260 : 90 });
  const n = big ? 22 : 9;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), sp = rand(2, big ? 12 : 6);
    const vel = new THREE.Vector3(Math.cos(a) * sp, rand(1.5, big ? 9 : 4), Math.sin(a) * sp);
    spawnParticle(new THREE.Vector3(pos.x + rand(-0.3, 0.3), pos.y + rand(0.1, 0.6), pos.z + rand(-0.3, 0.3)), vel, {
      glow: true, additive: true, color: i % 3 === 0 ? 0xfff0b0 : 0xff8a30, size: rand(0.5, 1.3), grow: 2.2, opacity: 0.9, life: rand(0.3, 0.75), grav: 2.2
    });
  }
  for (let i = 0; i < (big ? 14 : 5); i++) {
    const a = rand(0, Math.PI * 2), sp = rand(1, big ? 5 : 2.5);
    spawnParticle(new THREE.Vector3(pos.x + rand(-0.4, 0.4), pos.y + rand(0.2, 0.9), pos.z + rand(-0.4, 0.4)), new THREE.Vector3(Math.cos(a) * sp, rand(1, 3.5), Math.sin(a) * sp), {
      color: 0x6e5d4c, size: rand(0.6, 1.1), grow: 3.2, opacity: 0.5, life: rand(0.9, 1.7), grav: -0.4
    });
  }
  spawnDecal(new THREE.Vector3(pos.x, 0.025, pos.z), new THREE.Vector3(0, 1, 0), big ? 2.6 : 1.2, 0.75, 0x3b2f26);
}

function updateFx(dt) {
  // tracers
  for (const tr of FX.tracers) {
    if (!tr.active) continue;
    tr.t += dt;
    const k = 1 - tr.t / tr.dur;
    if (k <= 0) { tr.active = false; tr.line.visible = false; }
    else {
      const u=tr.line.material.uniforms;
      u.uProgress.value=1-k;
      u.uOpacity.value=tr.intensity*Math.pow(k,.64);
    }
  }
  // particles
  for (const p of FX.particles) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.vel.y -= p.grav * dt;
    p.sprite.position.addScaledVector(p.vel, dt);
    if (p.sprite.position.y < 0.03) { p.sprite.position.y = 0.03; p.vel.y *= -0.2; p.vel.x *= 0.8; p.vel.z *= 0.8; }
    const span=p.size*(1+(p.grow-1)*k);
    p.sprite.scale.set(span*p.aspect,span,1);
    p.mat.opacity = p.op * (1 - k) * Math.min(1, k * 8 + 0.25);
    p.mat.rotation += p.rotSpd * dt;
  }
  for(const d of FX.decals){
    if(!d.mesh.visible)continue;
    d.age+=dt;
    if(d.age>=d.lifetime){d.mesh.visible=false;continue;}
    d.mesh.material.opacity=d.alpha*Math.min(1,(d.lifetime-d.age)/1.4);
  }
  // explosions
  for (let i = FX.explosions.length - 1; i >= 0; i--) {
    const e = FX.explosions[i];
    e.t += dt;
    const k = e.t / e.dur;
    if (k >= 1) {
      scene.remove(e.light);
      fxGroup.remove(e.spr);
      e.spr.material.dispose();
      FX.explosions.splice(i, 1);
      continue;
    }
    const inv = 1 - k;
    e.light.intensity = e.baseI * inv * inv;
    e.spr.scale.setScalar(lerp(1.2, e.big ? 13 : 5.5, 1 - inv * inv));
    e.spr.material.opacity = 0.95 * inv;
  }
  // muzzle light
  if (FX.muzzleLight.intensity > 0.05) {
    FX.muzzleLight.intensity = damp(FX.muzzleLight.intensity, 0, 28, dt);
  } else FX.muzzleLight.intensity = 0;
}

function muzzleFlashLight(pos, forward, power = 1) {
  FX.muzzleLight.position.copy(pos).addScaledVector(forward, 0.9);
  FX.muzzleLight.position.y -= 0.1;
  FX.muzzleLight.intensity = 14 * power;
}

/* World utility effects: one transparent pass each, no per-puff allocations. */
const AREA_CLIP_SHADER=`
  uniform sampler2D uClip;
  uniform float uClipRatio;
  float footprintClip(vec2 p){
    float reach=texture2D(uClip,vec2(atan(p.y,p.x)*.159154943+.5,.5)).r;
    return 1.-smoothstep(reach-.028,reach+.012,length(p)*uClipRatio);
  }
`;
function areaClipMap(center,radius){
  // Baked on spawn via the same static LOS policy as the simulated hazard, not per frame.
  const n=64,data=new Uint8Array(n),map=new THREE.DataTexture(data,n,1,THREE.RedFormat);
  const canClip=typeof losClear==='function';
  for(let i=0;i<n;i++){
    const a=((i+.5)/n-.5)*Math.PI*2;
    const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
    let low=0,high=1;
    if(!canClip||losClear(center.x,center.z,center.x+x,center.z+z,true))low=1;
    else for(let q=0;q<5;q++){
      const m=(low+high)*.5;
      if(losClear(center.x,center.z,center.x+x*m,center.z+z*m,true))low=m;else high=m;
    }
    data[i]=Math.floor(low*255);
  }
  map.wrapS=THREE.RepeatWrapping;map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
  return map;
}
const FX_SMOKE_GEO=new THREE.BoxGeometry(2,2,2);
const AREA_VERTEX=`
  varying vec3 vWorld;
  void main(){
    vWorld=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.0);
  }
`;
const SMOKE_FRAGMENT=`
  varying vec3 vWorld;
  uniform vec3 uCenter, uExtent;
  uniform float uTime, uFade, uSeed;
  uniform bool uInside;
  uniform vec3 uBreach; // world x/z, radius in metres
  ${AREA_CLIP_SHADER}
  float billow(vec3 p){
    // Periodic, world-stable billows using four overlapping, advected wave bands.
    float a=sin(dot(p,vec3(3.2,2.8,-1.9)));
    float b=cos(dot(p,vec3(-2.0,3.6,2.3))+a*.88);
    float c=sin(dot(p,vec3(5.6,-2.9,3.6))+b*1.15);
    return .50+.23*a+.15*b+.10*c;
  }
  void main(){
    // The near proxy face depth-tests against the architecture. Only take the back face
    // while inside the proxy and integrate toward it from the camera.
    if(gl_FrontFacing==uInside)discard;
    vec3 ro=(cameraPosition-uCenter)/uExtent;
    vec3 rd=(normalize(vWorld-cameraPosition))/uExtent;
    float a=dot(rd,rd), b=dot(rd,ro), c=dot(ro,ro)-1.0;
    float det=b*b-a*c;
    if(det<=0.0)discard;
    float inv=1.0/a;
    float low=max(0.0,(-b-sqrt(det))*inv), high=(-b+sqrt(det))*inv;
    float len=high-low;
    if(len<=0.001)discard;
    float sum=0.0,shade=0.0;
    for(int i=0;i<5;i++){
      float t=low+len*(float(i)+.5)*.2;
      vec3 p=ro+rd*t;
      vec3 q=p*vec3(3.7,2.3,3.7)+vec3(uSeed,-uTime*.15,uTime*.13);
      float n=billow(q), n2=billow(q*1.61-vec3(.65,uTime*.12,.72));
      float edge=1.0-length(p);
      float node=smoothstep(.015,.32,edge+(n-.48)*.20+(n2-.46)*.08);
      node*=footprintClip(p.xz);
      if(uBreach.z>0.0){
        vec2 world=uCenter.xz+p.xz*uExtent.xz;
        float rim=min(.22,uBreach.z*.22);
        node*=smoothstep(uBreach.z-rim,uBreach.z,length(world-uBreach.xy));
      }
      sum+=node;
      shade+=node*clamp(.30+n*.31+n2*.17+clamp(p.y,-1.0,1.0)*.19,.12,.91);
    }
    float alpha=(1.0-exp(-len*(sum*.20)*2.08))*uFade;
    if(alpha<.008)discard;
    float light=shade/max(.001,sum);
    vec3 color=mix(vec3(.34,.33,.31),vec3(.77,.75,.71),light);
    gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function areaFxTime(material,state){
  material.uniforms.uTime.value=Number.isFinite(state.time)?state.time:(state.age||0);
  material.uniforms.uFade.value=clamp(state.fade??1,0,1);
}
function updateSmokeVisual(mesh,state={}){
  const r=Math.max(.025,state.radius??mesh.userData.radius),y=Math.min(1.51,.47+r*.27);
  mesh.userData.radius=r;
  mesh.position.copy(mesh.userData.fxBase);mesh.position.y+=y;
  mesh.scale.set(r,y,r);
  mesh.material.uniforms.uCenter.value.copy(mesh.position);
  mesh.material.uniforms.uExtent.value.copy(mesh.scale);
  mesh.material.uniforms.uClipRatio.value=r/mesh.userData.clipRadius;
  const b=state.breach;
  const breach=mesh.material.uniforms.uBreach.value;
  if(b&&Number.isFinite(b.x)&&Number.isFinite(b.z)&&Number.isFinite(b.radius)&&b.radius>0)breach.set(b.x,b.z,b.radius);
  else breach.set(0,0,0);
  areaFxTime(mesh.material,state);
}
const AREA_CAMERA_POS=new THREE.Vector3();
function createSmokeVisual(center,radius){
  const material=new THREE.ShaderMaterial({
    vertexShader:AREA_VERTEX,fragmentShader:SMOKE_FRAGMENT,
    uniforms:{
      uCenter:{value:new THREE.Vector3()},uExtent:{value:new THREE.Vector3()},
      uTime:{value:0},uFade:{value:1},uSeed:{value:(center.x*.471+center.z*.375)%16},
      uInside:{value:false},uBreach:{value:new THREE.Vector3()},uClip:{value:areaClipMap(center,radius)},uClipRatio:{value:1}
    },transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true
  });
  const mesh=new THREE.Mesh(FX_SMOKE_GEO,material);
  mesh.name='utility-smoke';mesh.renderOrder=3;
  mesh.userData.fxBase=center.clone();mesh.userData.radius=radius;mesh.userData.clipRadius=Math.max(.025,radius);
  mesh.onBeforeRender=(_r,_s,cam)=>{
    AREA_CAMERA_POS.setFromMatrixPosition(cam.matrixWorld).sub(mesh.position);
    const inside=Math.abs(AREA_CAMERA_POS.x)<mesh.scale.x&&Math.abs(AREA_CAMERA_POS.y)<mesh.scale.y
      &&Math.abs(AREA_CAMERA_POS.z)<mesh.scale.z;
    material.uniforms.uInside.value=inside;
    material.depthTest=!inside;
  };
  updateSmokeVisual(mesh,{radius});return mesh;
}

function makeFireGeometry(){
  const positions=[],uv=[],kind=[],seed=[],wobble=[];
  let state=15831;
  const hash=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  function add(x,y,z,u,v,k,p,wiggle=0){positions.push(x,y,z);uv.push(u,v);kind.push(k);seed.push(p);wobble.push(wiggle);}
  const quad=[[-1,0],[1,0],[-1,1],[-1,1],[1,0],[1,1]];
  // Circular shader mask keeps the substrate contained to the simulated footprint.
  for(const [u,v] of quad)add(u,.022,v*2-1,u*.5+.5,v,0,0);
  for(let i=0;i<24;i++){
    const a=i*2.39996323,r=.81*Math.sqrt((i+.24)/24);
    const x=Math.cos(a)*r,z=Math.sin(a)*r,ph=hash();
    const h=.47+hash()*.68,span=.063+hash()*.080;
    for(let face=0;face<2;face++){
      const d=ph*6.283185+face*Math.PI*.50;
      for(const [u,v] of quad){
        add(x+Math.cos(d)*span*u,.044+h*v,z+Math.sin(d)*span*u,u*.5+.5,v,1,ph,v*v*.075);
      }
    }
  }
  // Thin orange tongues near the rim; mesh bound includes both XY planes.
  for(let i=0;i<12;i++){
    const a=i*2.399963+.55,r=.79+hash()*.11,x=Math.cos(a)*r,z=Math.sin(a)*r,ph=hash();
    const span=.045+hash()*.020,h=.27+hash()*.39;
    for(const [u,v] of quad)add(x+Math.cos(a)*span*u,.045+h*v,z+Math.sin(a)*span*u,u*.5+.5,v,1,ph,v*v*.057);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('aKind',new THREE.Float32BufferAttribute(kind,1));
  geo.setAttribute('aSeed',new THREE.Float32BufferAttribute(seed,1));
  geo.setAttribute('aWobble',new THREE.Float32BufferAttribute(wobble,1));
  geo.computeBoundingSphere();geo.boundingSphere.radius+=.15;
  return geo;
}
const FX_FIRE_GEO=makeFireGeometry();
const FIRE_VERTEX=`
  uniform float uTime;
  attribute float aKind, aSeed, aWobble;
  varying float vKind, vSeed;
  varying vec2 vUv,vXZ;
  void main(){
    vUv=uv;vKind=aKind;vSeed=aSeed;
    vec3 p=position;
    p.x+=aWobble*sin(uTime*4.7+aSeed*17.0);
    p.z+=aWobble*cos(uTime*3.65+aSeed*13.0);
    p.y*=1.0+aKind*.12*sin(uTime*7.4+aSeed*53.0);
    vXZ=p.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
  }
`;
const FIRE_FRAGMENT=`
  uniform float uTime,uFade;
  varying float vKind,vSeed;
  varying vec2 vUv,vXZ;
  ${AREA_CLIP_SHADER}
  void main(){
    vec3 col;
    float alpha;
    if(vKind<.5){
      vec2 p=(vUv-.5)*2.0;
      float r=length(p);
      float grain=.50+.20*sin(dot(p,vec2(17.0,23.0)))+.18*cos(dot(p,vec2(32.0,-25.0)));
      float bed=1.0-smoothstep(.51,.99,r+.08*(grain-.50));
      vec3 charColor=vec3(.092,.053,.032);
      vec3 embers=vec3(.48,.17,.038);
      float hot=pow(clamp(grain,0.0,1.0),3.0)*(.63+.17*sin(uTime*2.6+grain*4.0));
      col=mix(charColor,embers,hot);
      alpha=bed*.60*uFade;
    }else{
      float y=vUv.y, x=vUv.x-.5;
      float p=uTime*5.0+vSeed*41.0;
      float mid=(sin(p-y*6.7)*.17+sin(p*1.41-y*12.0)*.08)*pow(y,.78);
      float w=.39*pow(max(.0,1.0-y),1.09)*(.88+.18*sin(p*.93+y*6.0));
      float silhouette=1.0-smoothstep(w*.49,w,abs(x-mid));
      float torn=.83+.17*sin(p*1.17-y*22.0+sin(x*17.0+y*5.0)*1.4);
      alpha=silhouette*smoothstep(0.0,.065,y)*(1.0-smoothstep(.59,1.0,y))*torn*.89*uFade;
      col=mix(vec3(1.48,.74,.14),vec3(1.04,.184,.024),smoothstep(.11,.78,y));
      col=mix(col,vec3(1.66,1.23,.54),silhouette*(1.0-smoothstep(.07,.51,y))*.76);
    }
    alpha*=footprintClip(vXZ);
    if(alpha<.012)discard;
    gl_FragColor=vec4(col,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function updateFireVisual(mesh,state={}){
  const r=Math.max(.025,state.radius??mesh.userData.radius);
  mesh.userData.radius=r;
  mesh.scale.set(r,Math.min(1.22,.65+r*.135),r);
  mesh.material.uniforms.uClipRatio.value=r/mesh.userData.clipRadius;
  areaFxTime(mesh.material,state);
}
function createFireVisual(center,radius){
  const material=new THREE.ShaderMaterial({
    vertexShader:FIRE_VERTEX,fragmentShader:FIRE_FRAGMENT,
    uniforms:{uTime:{value:0},uFade:{value:1},uClip:{value:areaClipMap(center,radius)},uClipRatio:{value:1}},transparent:true,
    depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  const mesh=new THREE.Mesh(FX_FIRE_GEO,material);
  mesh.name='utility-fire';mesh.renderOrder=1;
  mesh.position.copy(center);mesh.userData.radius=radius;mesh.userData.clipRadius=Math.max(.025,radius);
  updateFireVisual(mesh,{radius});return mesh;
}
function disposeAreaFx(mesh){
  if(!mesh)return;
  mesh.removeFromParent();mesh.material.uniforms.uClip?.value?.dispose();mesh.material.dispose(); // geometries are shared
}


const FX_TRACER_GEO=new THREE.PlaneGeometry(1,2);
const TRACER_VERTEX=`
  uniform vec3 uFrom,uTo;
  uniform float uProgress,uWidth,uSegment,uLaunch;
  varying vec2 vUv;
  void main(){
    vUv=uv;
    vec3 d=uTo-uFrom;
    float distance=max(length(d),.0001);
    vec3 dir=d/distance;
    float head=mix(uLaunch/distance,1.0,uProgress);
    float tail=max(.0,head-uSegment/distance);
    vec3 point=uFrom+d*mix(tail,head,uv.x);
    vec3 cameraDir=normalize(cameraPosition-point);
    vec3 side=cross(dir,cameraDir);
    float l=length(side);
    if(l<.015)side=cross(dir,abs(dir.y)<.90?vec3(0.,1.,0.):vec3(0.,0.,1.));
    side=normalize(side);
    float perspective=clamp(length(cameraPosition-point)*.075,.65,2.6);
    point+=side*position.y*uWidth*perspective;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const TRACER_FRAGMENT=`
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main(){
    float distance=abs(vUv.y-.5)*2.0;
    float halo=(1.-smoothstep(.12,1.,distance))*.36;
    float core=(1.-smoothstep(.02,.28,distance))*.82;
    float end=pow(vUv.x,.65)*(1.-smoothstep(.86,1.,vUv.x)*.48);
    float a=(halo+core)*end*uOpacity;
    if(a<.012)discard;
    gl_FragColor=vec4(mix(uColor*.78,vec3(1.,.96,.82),core),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function createTracerVisual(){
  const material=new THREE.ShaderMaterial({
    vertexShader:TRACER_VERTEX,fragmentShader:TRACER_FRAGMENT,
    uniforms:{uFrom:{value:new THREE.Vector3()},uTo:{value:new THREE.Vector3()},
      uColor:{value:new THREE.Color()},uProgress:{value:0},uOpacity:{value:0},
      uWidth:{value:.021},uSegment:{value:2.7},uLaunch:{value:.53}},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    forceSinglePass:true,blending:THREE.AdditiveBlending
  });
  const mesh=new THREE.Mesh(FX_TRACER_GEO,material);
  mesh.name='shot-tracer';mesh.frustumCulled=false;mesh.visible=false;
  return mesh;
}

/* ============================================================
   DUST PROTOCOL — procedural 3D models (viewmodels, bots, props)
   ============================================================ */
const VM = {};
let VM_MODELS = {};
let cachedViewFaction = null;

function initVMMaterials() {
  VM.metal = new THREE.MeshStandardMaterial({ color: 0x515965, roughness: 0.36, metalness: 0.45 });
  VM.metalDark = new THREE.MeshStandardMaterial({ color: 0x30353d, roughness: 0.42, metalness: 0.42 });
  VM.dark = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.58, metalness: 0.28 });
  VM.black = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.62, metalness: 0.25 });
  VM.steel = new THREE.MeshStandardMaterial({ color: 0xc8d1da, roughness: 0.22, metalness: 0.64 });
  VM.steelDark = new THREE.MeshStandardMaterial({ color: 0x7d8690, roughness: 0.34, metalness: 0.55 });
  VM.polymer = new THREE.MeshStandardMaterial({ color: 0x3c4149, roughness: 0.78, metalness: 0.06 });
  VM.polymerLight = new THREE.MeshStandardMaterial({ color: 0x59606a, roughness: 0.74, metalness: 0.06 });
  VM.tan = new THREE.MeshStandardMaterial({ color: 0xb89e6e, roughness: 0.74, metalness: 0.05 });
  VM.tanDark = new THREE.MeshStandardMaterial({ color: 0x8c744c, roughness: 0.76, metalness: 0.05 });
  VM.olive = new THREE.MeshStandardMaterial({ color: 0x737b54, roughness: 0.72, metalness: 0.1 });
  VM.oliveDark = new THREE.MeshStandardMaterial({ color: 0x515a3c, roughness: 0.74, metalness: 0.1 });
  VM.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.68, metalness: 0.04 });
  VM.woodDark = new THREE.MeshStandardMaterial({ color: 0x633d22, roughness: 0.7, metalness: 0.04 });
  VM.glove = new THREE.MeshStandardMaterial({ color: 0x343941, roughness: 0.82 });
  VM.glovePad = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.78 });
  VM.gloveDark = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.84 });
  VM.sleeve = new THREE.MeshStandardMaterial({ color: 0x1e2a38, roughness: 0.95 });
  VM.cuff = new THREE.MeshStandardMaterial({ color: 0x3a7699, roughness: 0.8 });
  VM.blade = new THREE.MeshStandardMaterial({ color: 0xcdd6de, roughness: 0.16, metalness: 0.72 });
  VM.brass = new THREE.MeshStandardMaterial({ color: 0xc59c4a, roughness: 0.32, metalness: 0.6 });
  VM.red = new THREE.MeshStandardMaterial({ color: 0xc64232, roughness: 0.65 });
  VM.green = new THREE.MeshStandardMaterial({ color: 0x687650, roughness: 0.72 });
  VM.glass = new THREE.MeshStandardMaterial({ color: 0x223647, roughness: 0.12, metalness: 0.45 });
  VM.lens = new THREE.MeshStandardMaterial({ color: 0x1a3347, roughness: 0.1, metalness: 0.55, emissive: 0x0b2236, emissiveIntensity: 0.6 });
  VM.sightDot = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
  VM.magTint = new THREE.MeshStandardMaterial({ color: 0x7d8a90, roughness: 0.28, metalness: 0.2, transparent: true, opacity: 0.62 });
  VM.enamel = new THREE.MeshStandardMaterial({ color: 0x37747e, roughness: 0.38, metalness: 0.18 });
  VM.ceramic = new THREE.MeshStandardMaterial({ color: 0xdacbb3, roughness: 0.66 });
  VM.umber = new THREE.MeshStandardMaterial({ color: 0xa35f3b, roughness: 0.62 });
  VM.signal = new THREE.MeshStandardMaterial({ color: 0xe79244, roughness: 0.45 });
  VM.glove.bumpMap = TEX.kitWeave; VM.glove.bumpScale = 0.0018;
  VM.sleeve.bumpMap = TEX.kitWeave; VM.sleeve.bumpScale = 0.0016;
  VM.polymer.bumpMap = TEX.kitWeave; VM.polymer.bumpScale = 0.0011;
  VM.flash = new THREE.MeshBasicMaterial({ map: TEX.flare, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  VM.flashSide = new THREE.MeshBasicMaterial({ map:TEX.flareSide||TEX.flare, transparent:true, opacity:.84, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide });
}

// Cut the corners inwards to enrich the silhouette without increasing the authored bounds.
function sculptBoxGeometry(w,h,d,edge) {
  const r=[w/2,h/2,d/2], q=r.map(v=>Math.max(0,v-edge));
  const pos=[], uv=[];
  function face(points,n) {
    const a=new THREE.Vector3(...points[0]), b=new THREE.Vector3(...points[1]), c=new THREE.Vector3(...points[2]);
    if(b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3(...n)) < 0) points.reverse();
    const abs=n.map(Math.abs), ax=abs.indexOf(Math.max(...abs));
    const U=(ax+2)%3,V=(ax+1)%3;
    for(let j=1;j<points.length-1;j++){
      for(const p of [points[0],points[j],points[j+1]]){
        pos.push(...p);uv.push((p[U]/r[U]+1)*.5,(p[V]/r[V]+1)*.5);
      }
    }
  }
  for(let ax=0;ax<3;ax++){
    const b=(ax+1)%3,c=(ax+2)%3;
    for(const sign of [-1,1]){
      const n=[0,0,0];n[ax]=sign;
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([j,k])=>{
        const p=[0,0,0];p[ax]=sign*r[ax];p[b]=j*q[b];p[c]=k*q[c];return p;
      }),n);
    }
    for(const i of [-1,1])for(const j of [-1,1]){
      const n=[0,0,0];n[b]=i;n[c]=j;
      face([[r[b],q[c],-q[ax]],[q[b],r[c],-q[ax]],[q[b],r[c],q[ax]],[r[b],q[c],q[ax]]].map(([a,v,k])=>{
        const p=[0,0,0];p[ax]=k;p[b]=i*a;p[c]=j*v;return p;
      }),n);
    }
  }
  for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])
    face([[a*r[0],b*q[1],c*q[2]],[a*q[0],b*r[1],c*q[2]],[a*q[0],b*q[1],c*r[2]]],[a,b,c]);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();return g;
}
function addSculptBox(parent,mat,w,h,d,x,y,z,rx=0,ry=0,rz=0,edge=.01) {
  const m=new THREE.Mesh(sculptBoxGeometry(w,h,d,Math.min(edge,.29*Math.min(w,h,d))),mat);
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz); parent.add(m);return m;
}
function bevelBoxSurfaces(root,max=.012,min=.032) {
  root.traverse(n=>{
    if(!n.isMesh || n.geometry.type!=='BoxGeometry') return;
    const g=n.geometry, {width:w,height:h,depth:d}=g.parameters, slim=Math.min(w,h,d);
    if(slim<min) return;
    n.geometry=sculptBoxGeometry(w,h,d,Math.min(max,slim*.21));g.dispose();
  });
}
function batchViewModel(root) {
  // Texture and material properties are retained. Leave alpha sorting pieces alone.
  const merger=new MeshMerger(), done=[];
  const visit=(n,prev)=>{
    n.updateMatrix();
    const matrix=new THREE.Matrix4().multiplyMatrices(prev,n.matrix);
    if(n.userData.reloadPart)return;
    if(n.isMesh&&!n.material.transparent&&!Array.isArray(n.material)){
      merger.add(n.geometry,n.material,matrix);done.push(n);return;
    }
    for(const child of n.children)visit(child,matrix);
  };
  for(const child of root.children)visit(child,new THREE.Matrix4());
  for(const n of done){n.removeFromParent();n.geometry.dispose();}
  merger.build(root,false,false);
}
function setViewModelFaction(team) {
  if(!VM.sleeve||cachedViewFaction===team)return;
  VM.sleeve.color.setHex(team===TT?0x543826:0x243749);
  VM.cuff.color.setHex(team===TT?0xb96c42:0x4c93ab);
  cachedViewFaction=team;
}

function addBox(parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addCyl(parent, mat, rTop, rBot, len, x, y, z, rx = Math.PI / 2, ry = 0, rz = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addSphere(parent, mat, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 2)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  parent.add(m); return m;
}
function addTorus(parent, mat, R, tube, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 16) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 7, seg, arc), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addLimb(parent, from, to, rAtTo, rAtFrom, mat, seg = 10) {
  const dir = to.clone().sub(from); const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rAtTo, rAtFrom, len, seg), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(m); return m;
}
function addRail(parent, x, y, z, len, teeth = 6, opts = {}) {
  const w = opts.w || 0.032, mat = opts.mat || VM.dark, toothMat = opts.tooth || VM.metalDark;
  addBox(parent, mat, w, 0.014, len, x, y, z);
  const step = len / teeth;
  for (let i = 0; i < teeth; i++) {
    addBox(parent, toothMat, w * 0.86, 0.011, step * 0.46, x, y + 0.012, z - len / 2 + step * (i + 0.5));
  }
}
function addSuppressor(g, x, y, z, r, len, mat = VM.steelDark) {
  if (r <= 0 || len <= 0) return;
  addCyl(g, mat, r, r, len, x, y, z, Math.PI / 2, 0, 0, 18);
  const n = Math.max(2, Math.floor(len / 0.065));
  for (let i = 0; i < n; i++) {
    const zz = z - len / 2 + 0.025 + i * ((len - 0.05) / (n - 1));
    addCyl(g, VM.dark, r * 1.045, r * 1.045, 0.011, x, y, zz, Math.PI / 2, 0, 0, 18);
  }
  addCyl(g, VM.dark, r * 1.08, r * 1.08, 0.015, x, y, z + len / 2 + 0.01, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.black, r * 0.72, r * 0.72, 0.006, x, y, z - len / 2 - 0.002, Math.PI / 2, 0, 0, 14);
}
function addScrew(g, x, y, z, axis = 'x', r = 0.0055) {
  if (axis === 'x') addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, 0, 0, Math.PI / 2, 8);
  else if (axis === 'z') addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, Math.PI / 2, 0, 0, 8);
  else addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, 0, 0, 0, 8);
}

function addArmTo(parent, handPos, handRot, endPos) {
  const g=new THREE.Group(); g.userData.armPivot=endPos; g.userData.handPos=handPos; parent.add(g);
  const hand=new THREE.Group();hand.position.set(...handPos);hand.rotation.set(...handRot);
  addSculptBox(hand,VM.glove,.084,.081,.101,0,.002,.004,-.08,0,0,.012);
  addSculptBox(hand,VM.glovePad,.079,.030,.069,.001,.044,.006,-.11,.045,0,.009);
  addBox(hand,VM.ceramic,.052,.0028,.009,0,.060,.016);
  for(let i=0;i<4;i++){
    const x=-.0295+i*.0195,len=(i===0||i===3)?.041:.049;
    addCyl(hand,VM.glove,.010,.0105,len,x,.002,-.055,Math.PI*.38,0,.03,7);
    addCyl(hand,VM.gloveDark,.0085,.0105,.033,x,-.023,-.083,Math.PI*.23,0,.03,7);
    addSculptBox(hand,VM.glovePad,.016,.010,.020,x,.015,-.058,0,0,0,.002);
  }
  addCyl(hand,VM.glove,.014,.016,.049,.046,-.012,-.023,1.26,0,-.48,7);
  addSphere(hand,VM.gloveDark,.014,.061,-.025,-.042,1,1,.94,8);
  g.add(hand);
  const start=new THREE.Vector3(...handPos).add(new THREE.Vector3(.008,-.021,.052));
  const end=new THREE.Vector3(...endPos);
  const elbow=start.clone().lerp(end,.48).add(new THREE.Vector3(.020,-.035,.012));
  const dir=elbow.clone().sub(start).normalize(),rear=end.clone().sub(elbow).normalize();
  addLimb(g,start,elbow,.061,.050,VM.sleeve,8);
  addLimb(g,elbow.clone().addScaledVector(dir,-.008),end,.073,.060,VM.sleeve,8);
  addLimb(g,start.clone().addScaledVector(dir,-.012),start.clone().addScaledVector(dir,.025),.055,.055,VM.gloveDark,8);
  addLimb(g,start.clone().addScaledVector(dir,.026),start.clone().addScaledVector(dir,.045),.056,.056,VM.cuff,8);
  addLimb(g,elbow.clone().addScaledVector(rear,-.020),elbow.clone().addScaledVector(rear,.046),.063,.062,VM.glovePad,8);
  addLimb(g,elbow.clone().addScaledVector(rear,.045),elbow.clone().addScaledVector(rear,.059),.063,.063,VM.cuff,8);
  return hand;
}

/* ============================================================
   FIRST-PERSON WEAPONS
   ============================================================ */
function buildUSP() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.062, 0.068, 0.30, 0, 0.02, -0.08);
  addBox(g, VM.metalDark, 0.05, 0.022, 0.28, 0, 0.062, -0.09);
  addBox(g, VM.black, 0.026, 0.006, 0.07, 0.02, 0.074, -0.02);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.064, 0.034, 0.007, 0, 0.022, 0.045 - i * 0.016);
  addBox(g, VM.steelDark, 0.008, 0.014, 0.05, -0.032, 0.032, 0.02);
  addBox(g, VM.steelDark, 0.012, 0.022, 0.016, 0.034, 0.028, 0.035);
  addSuppressor(g, 0, 0.02, -0.335, 0.036, 0.21);
  addBox(g, VM.polymer, 0.058, 0.044, 0.25, 0, -0.03, -0.04);
  addBox(g, VM.polymerLight, 0.034, 0.012, 0.13, 0, -0.056, -0.11);
  addBox(g, VM.polymer, 0.056, 0.165, 0.078, 0, -0.112, 0.05, 0.18, 0, 0);
  addBox(g, VM.dark, 0.062, 0.042, 0.086, 0, -0.132, 0.058, 0.18, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.black, 0.06, 0.008, 0.012, 0, -0.085 - i * 0.025, 0.02 + i * 0.004, 0.18, 0, 0);
  addBox(g, VM.dark, 0.02, 0.01, 0.088, 0, -0.076, -0.048, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.032, 0.014, 0, -0.002, -0.028, 0.32, 0, 0);
  addBox(g, VM.dark, 0.026, 0.016, 0.022, 0, 0.076, 0.046);
  addBox(g, VM.black, 0.018, 0.02, 0.016, 0, 0.075, 0.046);
  addBox(g, VM.dark, 0.013, 0.018, 0.016, 0, 0.066, -0.212);
  addBox(g, VM.dark, 0.02, 0.014, 0.055, 0, 0.060, -0.414); // seat the visual sight block, no floating gap
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.04, -0.02, 0.08, 0, Math.PI / 2, 0, 10, Math.PI * 1.5);
  addScrew(g, 0.032, -0.11, 0.06, 'x', 0.006);
  addArmTo(g, [0.012, -0.11, 0.085], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.145, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.02, -0.46), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildP250() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.06, 0.066, 0.245, 0, 0.022, -0.055);
  addBox(g, VM.steelDark, 0.052, 0.02, 0.24, 0, 0.06, -0.06);
  addBox(g, VM.black, 0.022, 0.006, 0.06, 0.02, 0.071, -0.03);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.062, 0.036, 0.008, 0, 0.024, 0.045 - i * 0.016);
  addRail(g, 0, -0.058, -0.11, 0.11, 4, { w: 0.028 });
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.024, 0, 0.024, -0.186, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.057, 0.044, 0.21, 0, -0.026, -0.035);
  addBox(g, VM.polymer, 0.056, 0.16, 0.078, 0, -0.108, 0.055, 0.2, 0, 0);
  addBox(g, VM.tan, 0.06, 0.098, 0.08, 0, -0.112, 0.057, 0.2, 0, 0);
  addBox(g, VM.tanDark, 0.064, 0.03, 0.02, 0, -0.108, 0.057, 0.2, 0, 0);
  addBox(g, VM.dark, 0.02, 0.01, 0.07, 0, -0.072, -0.04, 0.1, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, -0.002, -0.02, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.014, 0.02, 0, 0.066, 0.048);
  addBox(g, VM.dark, 0.013, 0.016, 0.016, 0, 0.064, -0.165);
  addBox(g, VM.dark, 0.062, 0.016, 0.075, 0, -0.186, 0.07, 0.2, 0, 0);
  addScrew(g, 0.033, -0.108, 0.055, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.142, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.024, -0.205), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildFiveSeven() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.062, 0.07, 0.26, 0, 0.024, -0.05);
  addBox(g, VM.metalDark, 0.05, 0.02, 0.22, 0, 0.064, -0.065);
  for (let i = 0; i < 3; i++) addBox(g, VM.black, 0.03, 0.008, 0.022, 0, 0.077, -0.145 - i * 0.042);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.064, 0.036, 0.008, 0, 0.026, 0.06 - i * 0.015);
  addBox(g, VM.black, 0.022, 0.006, 0.055, 0.021, 0.075, -0.03);
  addCyl(g, VM.steelDark, 0.016, 0.016, 0.022, 0, 0.026, -0.188, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.steelDark, 0.01, 0.016, 0.04, -0.033, 0.036, 0.03);
  addBox(g, VM.polymer, 0.058, 0.048, 0.225, 0, -0.028, -0.035);
  addBox(g, VM.polymer, 0.058, 0.175, 0.08, 0, -0.115, 0.055, 0.2, 0, 0);
  addBox(g, VM.black, 0.064, 0.105, 0.084, 0, -0.118, 0.057, 0.2, 0, 0);
  for (let i = 0; i < 5; i++) addBox(g, VM.polymerLight, 0.066, 0.01, 0.022, 0, -0.085 - i * 0.022, 0.042 + i * 0.006, 0.2, 0, 0);
  addBox(g, VM.dark, 0.066, 0.02, 0.09, 0, -0.205, 0.077, 0.2, 0, 0);
  addRail(g, 0, -0.062, -0.1, 0.11, 4, { w: 0.028 });
  addBox(g, VM.dark, 0.02, 0.01, 0.08, 0, -0.074, -0.045, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.032, 0.014, 0, -0.002, -0.018, 0.3, 0, 0);
  addBox(g, VM.dark, 0.024, 0.014, 0.02, 0, 0.07, 0.052);
  addBox(g, VM.dark, 0.014, 0.018, 0.016, 0, 0.066, -0.168);
  addScrew(g, 0.034, -0.115, 0.055, 'x', 0.007);
  addScrew(g, 0.034, -0.16, 0.068, 'x', 0.006);
  addArmTo(g, [0.012, -0.112, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.058, -0.145, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.026, -0.205), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildDeagle() {
  const g = new THREE.Group();
  addBox(g, VM.steelDark, 0.076, 0.092, 0.33, 0, 0.035, -0.075);
  addBox(g, VM.steel, 0.08, 0.026, 0.25, 0, 0.088, -0.095);
  addRail(g, 0, 0.11, -0.10, 0.12, 4, { w: 0.036, mat: VM.dark });
  addBox(g, VM.steelDark, 0.078, 0.03, 0.26, 0, 0.066, -0.1);
  for (let i = 0; i < 3; i++) addBox(g, VM.black, 0.012, 0.04, 0.05, 0.039, 0.03, -0.02 - i * 0.075);
  addBox(g, VM.steelDark, 0.073, 0.064, 0.105, 0, 0.035, -0.27);
  addBox(g, VM.black, 0.03, 0.03, 0.045, 0, 0.035, -0.332);
  addBox(g, VM.black, 0.08, 0.012, 0.022, 0, 0.035, -0.352);
  addBox(g, VM.steelDark, 0.07, 0.05, 0.22, 0, -0.032, -0.03);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.078, 0.04, 0.012, 0, 0.055, 0.055 - i * 0.024);
  addBox(g, VM.steelDark, 0.062, 0.175, 0.088, 0, -0.125, 0.06, 0.2, 0, 0);
  addBox(g, VM.wood, 0.068, 0.12, 0.09, 0, -0.122, 0.062, 0.2, 0, 0);
  addBox(g, VM.woodDark, 0.071, 0.03, 0.05, 0, -0.112, 0.062, 0.2, 0, 0);
  addScrew(g, 0.037, -0.12, 0.06, 'x', 0.008);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.082, -0.045, 0.12, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.018, 0, 0.002, -0.04, 0.32, 0, 0);
  addBox(g, VM.dark, 0.014, 0.018, 0.018, 0, 0.108, -0.27);
  addBox(g, VM.dark, 0.03, 0.018, 0.022, 0, 0.112, 0.06);
  addArmTo(g, [0.012, -0.118, 0.095], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.06, -0.16, 0.02], [0.35, -0.55, 0.5], [-0.23, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.035, -0.365), basePos: [0.26, -0.135, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildMP9() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.086, 0.108, 0.40, 0, 0.0, -0.06);
  addBox(g, VM.polymerLight, 0.05, 0.03, 0.2, 0.048, -0.005, -0.06);
  addBox(g, VM.metal, 0.074, 0.036, 0.32, 0, 0.066, -0.09);
  addRail(g, 0, 0.088, -0.1, 0.30, 8, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.021, 0.021, 0.085, 0, 0.03, -0.295, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.028, 0.028, 0.05, 0, 0.03, -0.26, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.black, 0.012, 0.012, 0.02, 0, 0.03, -0.34, Math.PI / 2, 0, 0, 10);
  addBox(g, VM.metal, 0.03, 0.028, 0.24, 0.036, 0.035, 0.23);
  addBox(g, VM.metal, 0.03, 0.028, 0.24, -0.036, 0.035, 0.23);
  addBox(g, VM.polymer, 0.092, 0.118, 0.028, 0, 0.0, 0.345);
  addBox(g, VM.steelDark, 0.094, 0.03, 0.036, 0, -0.04, 0.345);
  addBox(g, VM.polymer, 0.062, 0.13, 0.075, 0, -0.1, 0.09, 0.14, 0, 0);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.048, 0.21, 0.068, 0, -0.18, 0.092, 0.14, 0, 0);
  for (let i = 0; i < 4; i++) addBox(magazine, VM.steelDark, 0.052, 0.012, 0.072, 0, -0.125 - i * 0.04, 0.086 + i * 0.006, 0.14, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.026, 0.082, 0, -0.283, 0.108, 0.14, 0, 0);
  addBox(g, VM.polymer, 0.046, 0.105, 0.06, 0, -0.095, -0.205, -0.3, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.dark, 0.05, 0.012, 0.014, 0, -0.07 - i * 0.022, -0.188 - i * 0.007, -0.3, 0, 0);
  addBox(g, VM.dark, 0.052, 0.022, 0.085, 0, 0.112, -0.06);
  addBox(g, VM.dark, 0.008, 0.036, 0.06, 0.024, 0.138, -0.06);
  addBox(g, VM.dark, 0.008, 0.036, 0.06, -0.024, 0.138, -0.06);
  addBox(g, VM.dark, 0.056, 0.008, 0.06, 0, 0.158, -0.06);
  addBox(g, VM.glass, 0.036, 0.028, 0.004, 0, 0.14, -0.086, 0.15, 0, 0);
  addBox(g, VM.sightDot, 0.006, 0.006, 0.005, 0, 0.14, -0.068);
  addBox(g, VM.steelDark, 0.04, 0.018, 0.03, 0.058, 0.045, -0.1);
  addBox(g, VM.black, 0.03, 0.008, 0.07, 0.044, 0.03, -0.02);
  addTorus(g, VM.steelDark, 0.014, 0.004, -0.044, -0.03, 0.1, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.1, 0.12], [0.2, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.025, -0.09, -0.2], [0.35, -0.3, 0.45], [-0.2, -0.44, 0.18]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.35), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildUMP45() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.086, 0.125, 0.36, 0, 0.0, -0.06);
  addBox(g, VM.polymerLight, 0.07, 0.028, 0.3, 0, 0.066, -0.09);
  addRail(g, 0, 0.082, -0.09, 0.28, 8, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.022, 0.022, 0.08, 0, 0.03, -0.285, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.028, 0.028, 0.045, 0, 0.03, -0.252, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.metal, 0.028, 0.03, 0.26, 0.038, 0.04, 0.235);
  addBox(g, VM.metal, 0.028, 0.03, 0.26, -0.038, 0.04, 0.235);
  addBox(g, VM.metal, 0.03, 0.1, 0.028, 0.036, -0.015, 0.36);
  addBox(g, VM.metal, 0.03, 0.1, 0.028, -0.036, -0.015, 0.36);
  addBox(g, VM.polymer, 0.096, 0.128, 0.03, 0, 0.005, 0.378);
  addBox(g, VM.dark, 0.098, 0.03, 0.034, 0, -0.04, 0.378);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.05, 0.23, 0.075, 0, -0.19, 0.085, 0.1, 0, 0);
  for (let i = 0; i < 4; i++) addBox(magazine, VM.steelDark, 0.054, 0.01, 0.08, 0, -0.11 - i * 0.045, 0.08 + i * 0.004, 0.1, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.024, 0.086, 0, -0.305, 0.107, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.062, 0.13, 0.075, 0, -0.105, 0.085, 0.22, 0, 0);
  addBox(g, VM.dark, 0.024, 0.012, 0.085, 0, -0.078, -0.005, 0.08, 0, 0);
  addBox(g, VM.dark, 0.018, 0.03, 0.014, 0, -0.008, 0.02, 0.3, 0, 0);
  addBox(g, VM.polymer, 0.09, 0.095, 0.22, 0, -0.005, -0.24);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.094, 0.07, 0.012, 0, -0.005, -0.17 - i * 0.035);
  addBox(g, VM.polymer, 0.05, 0.095, 0.055, 0, -0.09, -0.23, -0.22, 0, 0);
  addBox(g, VM.black, 0.032, 0.008, 0.07, 0.045, 0.03, -0.02);
  addScrew(g, -0.046, 0.02, -0.05, 'x', 0.008);
  addScrew(g, -0.046, -0.075, 0.06, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.11], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.085, -0.23], [0.3, -0.15, 0.38], [-0.2, -0.44, 0.15]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.33), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildMP5SD() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.076, 0.085, 0.36, 0, 0.02, -0.06);
  addBox(g, VM.black, 0.064, 0.05, 0.22, 0, 0.055, -0.05);
  addCyl(g, VM.black, 0.036, 0.036, 0.28, 0, 0.062, -0.11, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.steelDark, 0.044, 0.044, 0.24, 0, 0.036, -0.36, Math.PI / 2, 0, 0, 18);
  for (let i = 0; i < 6; i++) addCyl(g, VM.dark, 0.047, 0.047, 0.014, 0, 0.036, -0.30 - i * 0.034, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.metal, 0.048, 0.048, 0.028, 0, 0.036, -0.232, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.black, 0.024, 0.024, 0.012, 0, 0.036, -0.482, Math.PI / 2, 0, 0, 14);
  addTorus(g, VM.dark, 0.03, 0.007, 0, 0.105, -0.235, 0, 0, 0, 16, Math.PI * 1.5);
  addBox(g, VM.dark, 0.012, 0.038, 0.014, 0, 0.075, -0.235);
  addCyl(g, VM.dark, 0.028, 0.028, 0.045, 0, 0.105, 0.03, 0, 0, 0, 12);
  addBox(g, VM.black, 0.012, 0.022, 0.03, 0, 0.135, 0.03);
  addBox(g, VM.polymer, 0.082, 0.088, 0.2, 0, 0.0, -0.19);
  for (let i = 0; i < 4; i++) addBox(g, VM.black, 0.086, 0.018, 0.022, 0, 0.02, -0.125 - i * 0.042);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metalDark, 0.05, 0.12, 0.072, 0, -0.095, 0.03, 0.08, 0, 0);
  addBox(magazine, VM.metalDark, 0.05, 0.12, 0.07, 0, -0.19, 0.055, -0.2, 0, 0);
  addBox(magazine, VM.metalDark, 0.05, 0.085, 0.064, 0, -0.27, 0.105, -0.48, 0, 0);
  addBox(magazine, VM.dark, 0.056, 0.022, 0.072, 0, -0.305, 0.14, -0.48, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.14, 0.072, 0, -0.105, 0.095, 0.25, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.075, 0.0, 0.06, 0, 0);
  addBox(g, VM.dark, 0.016, 0.032, 0.014, 0, -0.002, 0.025, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.014, 0.03, 0.03, 0.044, -0.06, 0.06);
  addCyl(g, VM.metalDark, 0.032, 0.032, 0.17, 0, 0.035, 0.24, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.07, 0.125, 0.2, 0, -0.01, 0.29);
  addBox(g, VM.dark, 0.08, 0.15, 0.03, 0, -0.012, 0.4);
  addBox(g, VM.dark, 0.075, 0.03, 0.15, 0, 0.065, 0.28);
  addBox(g, VM.steelDark, 0.034, 0.02, 0.032, -0.05, 0.04, -0.12);
  addBox(g, VM.black, 0.03, 0.008, 0.07, 0.038, 0.045, 0.02);
  addScrew(g, 0.04, 0.0, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.12], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.085, -0.22], [0.28, -0.15, 0.36], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.036, -0.49), basePos: [0.255, -0.14, -0.57], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildP90() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.104, 0.128, 0.44, 0, 0.0, -0.09);
  addBox(g, VM.polymerLight, 0.086, 0.04, 0.18, 0, -0.066, -0.16);
  addBox(g, VM.dark, 0.11, 0.03, 0.42, 0, -0.058, -0.09);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.magTint, 0.082, 0.04, 0.35, 0, 0.086, -0.1);
  addBox(magazine, VM.brass, 0.062, 0.012, 0.32, 0, 0.088, -0.1);
  for (let i = 0; i < 9; i++) addBox(magazine, VM.dark, 0.064, 0.014, 0.01, 0, 0.09, -0.235 + i * 0.034);
  addBox(g, VM.dark, 0.09, 0.016, 0.06, 0, 0.108, -0.26);
  addBox(g, VM.dark, 0.06, 0.014, 0.2, 0, 0.108, -0.05);
  addBox(g, VM.dark, 0.024, 0.05, 0.03, 0, 0.13, -0.17);
  addBox(g, VM.dark, 0.08, 0.014, 0.03, 0, 0.152, -0.17);
  addTorus(g, VM.dark, 0.045, 0.008, 0, 0.19, -0.17, 0, 0, 0, 20);
  addBox(g, VM.sightDot, 0.006, 0.006, 0.005, 0, 0.19, -0.174);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.09, 0, 0.015, -0.35, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.metalDark, 0.054, 0.05, 0.075, 0, 0.015, -0.39);
  addBox(g, VM.black, 0.036, 0.018, 0.05, 0, 0.015, -0.405);
  addBox(g, VM.black, 0.108, 0.06, 0.085, 0, -0.012, 0.045);
  addBox(g, VM.polymer, 0.062, 0.115, 0.075, 0, -0.105, 0.075, 0.2, 0, 0);
  addBox(g, VM.dark, 0.024, 0.012, 0.085, 0, -0.07, -0.005, 0.06, 0, 0);
  addBox(g, VM.polymer, 0.06, 0.07, 0.055, 0, -0.085, -0.21, -0.2, 0, 0);
  addBox(g, VM.steelDark, 0.03, 0.026, 0.036, 0.058, 0.03, -0.21);
  addBox(g, VM.steelDark, 0.03, 0.026, 0.036, -0.058, 0.03, -0.21);
  addBox(g, VM.dark, 0.11, 0.13, 0.026, 0, 0.0, 0.14);
  addBox(g, VM.steelDark, 0.05, 0.05, 0.05, 0.04, 0.04, 0.03);
  addScrew(g, 0.054, -0.02, 0.06, 'x', 0.008);
  addArmTo(g, [0.012, -0.1, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.018, -0.075, -0.21], [0.28, -0.14, 0.36], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.015, -0.43), basePos: [0.255, -0.142, -0.55], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildFAMAS() {
  const g = new THREE.Group();
  addBox(g, VM.olive, 0.086, 0.148, 0.6, 0, 0.0, -0.02);
  addBox(g, VM.oliveDark, 0.088, 0.04, 0.56, 0, -0.062, -0.02);
  addBox(g, VM.tan, 0.08, 0.12, 0.22, 0, -0.002, -0.35);
  addBox(g, VM.dark, 0.088, 0.03, 0.3, 0, 0.088, -0.22);
  addBox(g, VM.dark, 0.046, 0.03, 0.4, 0, 0.155, -0.12);
  addRail(g, 0, 0.176, -0.12, 0.33, 7, { w: 0.036, mat: VM.dark });
  addBox(g, VM.dark, 0.05, 0.075, 0.05, 0, 0.112, 0.045);
  addBox(g, VM.dark, 0.05, 0.08, 0.045, 0, 0.112, -0.275);
  addBox(g, VM.black, 0.024, 0.026, 0.03, 0, 0.19, 0.03);
  addBox(g, VM.black, 0.014, 0.034, 0.02, 0, 0.186, -0.275);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.22, 0, 0.032, -0.53, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.031, 0.031, 0.085, 0, 0.032, -0.665, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.066, 0.012, 0.012, 0, 0.032, -0.64 - i * 0.022);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.052, 0.2, 0.085, 0, -0.155, 0.145, 0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(magazine, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.105 - i * 0.05, 0.14 + i * 0.006, 0.1, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.026, 0.095, 0, -0.262, 0.158, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.11, 0.02, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.076, -0.065, 0.14, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, -0.04, 0.28, 0, 0);
  addBox(g, VM.dark, 0.09, 0.17, 0.03, 0, -0.01, 0.315);
  addBox(g, VM.dark, 0.07, 0.05, 0.24, 0, 0.075, 0.19);
  addBox(g, VM.polymer, 0.08, 0.02, 0.065, 0, -0.072, -0.355);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.045, 0.02, 0.07, 0, 0, 0, 10, Math.PI * 1.5);
  addScrew(g, 0.045, 0.0, 0.06, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.045], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.085, -0.34], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.715), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildM4A4() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.078, 0.105, 0.33, 0, 0.01, -0.03);
  addBox(g, VM.metalDark, 0.082, 0.026, 0.24, 0, 0.068, -0.045);
  addBox(g, VM.black, 0.03, 0.008, 0.075, 0.042, 0.045, -0.02);
  addBox(g, VM.steelDark, 0.016, 0.03, 0.028, 0.048, 0.04, 0.075);
  addBox(g, VM.steelDark, 0.036, 0.016, 0.03, -0.052, 0.03, 0.07);
  addBox(g, VM.polymer, 0.078, 0.086, 0.28, 0, 0.012, -0.33);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.084, 0.086, 0.012, 0, 0.012, -0.215 - i * 0.052);
  addRail(g, 0, 0.064, -0.33, 0.26, 8, { w: 0.04 });
  addBox(g, VM.tan, 0.054, 0.02, 0.17, 0, 0.082, -0.31);
  addBox(g, VM.tan, 0.066, 0.028, 0.11, 0, 0.063, 0.3);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.26, 0, 0.032, -0.58, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.027, 0.024, 0.085, 0, 0.032, -0.70, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.056, 0.01, 0.01, 0, 0.032, -0.676 - i * 0.022);
  addCyl(g, VM.dark, 0.03, 0.03, 0.02, 0, 0.032, -0.5, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.042, 0.028, 0.3, 0, 0.122, -0.07);
  addBox(g, VM.dark, 0.05, 0.065, 0.05, 0, 0.09, 0.045);
  addBox(g, VM.dark, 0.05, 0.065, 0.045, 0, 0.09, -0.195);
  addBox(g, VM.black, 0.02, 0.024, 0.024, 0, 0.152, -0.2);
  addBox(g, VM.dark, 0.032, 0.025, 0.045, 0, 0.148, 0.055);
  addBox(g, VM.black, 0.014, 0.018, 0.016, 0, 0.15, 0.055);
  addCyl(g, VM.steelDark, 0.026, 0.026, 0.22, 0, 0.025, 0.245, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.075, 0.135, 0.20, 0, -0.015, 0.30);
  addBox(g, VM.dark, 0.082, 0.15, 0.03, 0, -0.018, 0.405);
  addBox(g, VM.polymer, 0.07, 0.05, 0.16, 0, 0.045, 0.29);
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.0, -0.045, 0.37, 0, 0, 0, 10, Math.PI * 1.4);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.108, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.076, -0.01, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  const mag=new THREE.Group();mag.userData.magazine=true;g.add(mag);
  addBox(mag, VM.metal, 0.052, 0.20, 0.086, 0, -0.15, -0.085, -0.14, 0, 0);
  for (let i = 0; i < 4; i++) addBox(mag, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.105 - i * 0.036, -0.079 + i * 0.005, -0.14, 0, 0);
  addBox(mag, VM.dark, 0.058, 0.02, 0.094, 0, -0.252, -0.058, -0.14, 0, 0);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.075, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.75), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildM4A1S() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.076, 0.102, 0.32, 0, 0.01, -0.03);
  addBox(g, VM.black, 0.08, 0.024, 0.26, 0, 0.066, -0.045);
  addBox(g, VM.black, 0.03, 0.008, 0.075, 0.042, 0.043, -0.02);
  addBox(g, VM.steelDark, 0.036, 0.016, 0.03, -0.05, 0.03, 0.07);
  addBox(g, VM.polymer, 0.076, 0.084, 0.30, 0, 0.012, -0.33);
  for (let i = 0; i < 6; i++) addBox(g, VM.black, 0.081, 0.078, 0.012, 0, 0.012, -0.2 - i * 0.048);
  addRail(g, 0, 0.063, -0.33, 0.28, 9, { w: 0.038 });
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.2, 0, 0.032, -0.57, Math.PI / 2, 0, 0, 12);
  addSuppressor(g, 0, 0.032, -0.79, 0.034, 0.25, VM.steelDark);
  addRail(g, 0, 0.088, -0.05, 0.22, 7, { w: 0.034 });
  addBox(g, VM.dark, 0.04, 0.04, 0.035, 0, 0.115, 0.05);
  addBox(g, VM.black, 0.02, 0.024, 0.022, 0, 0.14, 0.05);
  addBox(g, VM.dark, 0.04, 0.052, 0.036, 0, 0.112, -0.25);
  addBox(g, VM.black, 0.012, 0.03, 0.014, 0, 0.148, -0.25);
  addBox(g, VM.dark, 0.05, 0.03, 0.03, 0, 0.03, 0.095);
  addCyl(g, VM.steelDark, 0.025, 0.025, 0.22, 0, 0.025, 0.24, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.07, 0.125, 0.2, 0, -0.012, 0.3);
  addBox(g, VM.dark, 0.078, 0.145, 0.03, 0, -0.015, 0.402);
  addBox(g, VM.polymer, 0.064, 0.045, 0.15, 0, 0.04, 0.29);
  addTorus(g, VM.steelDark, 0.017, 0.005, 0.0, -0.045, 0.37, 0, 0, 0, 10, Math.PI * 1.4);
  addBox(g, VM.polymer, 0.056, 0.132, 0.066, 0, -0.105, 0.075, 0.3, 0, 0);
  addBox(g, VM.black, 0.022, 0.012, 0.088, 0, -0.075, -0.01, 0.1, 0, 0);
  addBox(g, VM.black, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  const mag=new THREE.Group();mag.userData.magazine=true;g.add(mag);
  addBox(mag, VM.metalDark, 0.05, 0.155, 0.082, 0, -0.128, -0.085, -0.12, 0, 0);
  for (let i = 0; i < 3; i++) addBox(mag, VM.steelDark, 0.054, 0.012, 0.084, 0, -0.09 - i * 0.036, -0.08 + i * 0.005, -0.12, 0, 0);
  addBox(mag, VM.dark, 0.056, 0.02, 0.09, 0, -0.208, -0.07, -0.12, 0, 0);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.075, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.92), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.78 };
}

function buildAUG() {
  const g = new THREE.Group();
  addBox(g, VM.olive, 0.09, 0.148, 0.58, 0, 0.0, -0.04);
  addBox(g, VM.oliveDark, 0.094, 0.05, 0.5, 0, -0.07, -0.03);
  addBox(g, VM.olive, 0.085, 0.14, 0.25, 0, 0.075, 0.17);
  addBox(g, VM.dark, 0.094, 0.17, 0.035, 0, -0.005, 0.3);
  addBox(g, VM.olive, 0.082, 0.06, 0.2, 0, 0.14, 0.14);
  addBox(g, VM.dark, 0.054, 0.03, 0.34, 0, 0.098, -0.07);
  addCyl(g, VM.dark, 0.042, 0.042, 0.2, 0, 0.142, -0.06, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.steelDark, 0.052, 0.042, 0.065, 0, 0.142, -0.185, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.dark, 0.048, 0.042, 0.05, 0, 0.142, 0.055, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.lens, 0.047, 0.047, 0.008, 0, 0.142, -0.22, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.lens, 0.041, 0.041, 0.008, 0, 0.142, 0.082, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.028, 0, 0.19, -0.06, 0, 0, 0, 12);
  addCyl(g, VM.steelDark, 0.016, 0.016, 0.026, 0.045, 0.142, -0.06, 0, 0, Math.PI / 2, 12);
  addBox(g, VM.dark, 0.03, 0.035, 0.03, 0, 0.108, -0.17);
  addBox(g, VM.dark, 0.03, 0.035, 0.03, 0, 0.108, 0.01);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.22, 0, 0.03, -0.44, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.029, 0.029, 0.085, 0, 0.03, -0.56, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.06, 0.012, 0.012, 0, 0.03, -0.532 - i * 0.022);
  addBox(g, VM.dark, 0.07, 0.07, 0.16, 0, 0.03, -0.3);
  addBox(g, VM.polymer, 0.052, 0.135, 0.055, 0, -0.108, -0.28, -0.12, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.dark, 0.056, 0.01, 0.058, 0, -0.075 - i * 0.028, -0.272 + i * 0.003, -0.12, 0, 0);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metalDark, 0.052, 0.2, 0.085, 0, -0.155, 0.125, 0.1, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.026, 0.094, 0, -0.262, 0.138, 0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(magazine, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.11 - i * 0.045, 0.124 + i * 0.004, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.135, 0.07, 0, -0.108, 0.0, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.075, -0.08, 0.12, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, -0.045, 0.3, 0, 0);
  addBox(g, VM.black, 0.03, 0.012, 0.075, 0.04, 0.055, 0.07);
  addBox(g, VM.steelDark, 0.014, 0.03, 0.03, -0.048, 0.04, 0.055);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.046, -0.03, 0.26, 0, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.105, 0.035], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.018, -0.078, -0.28], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.14]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.61), basePos: [0.26, -0.14, -0.58], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildAWPLike(ssg) {
  const g = new THREE.Group();
  const bodyMat = ssg ? VM.oliveDark : VM.olive;
  const bw = ssg ? 0.068 : 0.085, bh = ssg ? 0.095 : 0.115;
  addBox(g, bodyMat, bw, bh, ssg ? 0.54 : 0.64, 0, 0.0, -0.08);
  if (!ssg) {
    addBox(g, bodyMat, 0.084, 0.165, 0.33, 0, -0.015, 0.34);
    addBox(g, VM.dark, 0.088, 0.07, 0.2, 0, 0.03, 0.3);
    addBox(g, VM.dark, 0.096, 0.185, 0.035, 0, -0.02, 0.515);
    addBox(g, bodyMat, 0.09, 0.05, 0.25, 0, 0.085, 0.33);
    addBox(g, bodyMat, 0.078, 0.095, 0.26, 0, -0.005, -0.43);
    addCyl(g, VM.steelDark, 0.019, 0.021, 0.52, 0, 0.03, -0.75, Math.PI / 2, 0, 0, 12);
    addCyl(g, VM.metal, 0.03, 0.03, 0.095, 0, 0.03, -1.04, Math.PI / 2, 0, 0, 12);
    for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.064, 0.014, 0.016, 0, 0.03, -1.01 - i * 0.028);
    addCyl(g, VM.dark, 0.043, 0.043, 0.36, 0, 0.132, -0.09, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.dark, 0.056, 0.043, 0.09, 0, 0.132, -0.315, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.dark, 0.05, 0.043, 0.075, 0, 0.132, 0.125, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.lens, 0.05, 0.05, 0.01, 0, 0.132, -0.362, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.lens, 0.04, 0.04, 0.008, 0, 0.132, 0.165, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.02, 0.02, 0.032, 0, 0.185, -0.09, 0, 0, 0, 12);
    addCyl(g, VM.steelDark, 0.018, 0.018, 0.03, 0.055, 0.132, -0.09, 0, 0, Math.PI / 2, 12);
    addBox(g, VM.steelDark, 0.028, 0.06, 0.035, 0, 0.092, -0.18);
    addBox(g, VM.steelDark, 0.028, 0.06, 0.035, 0, 0.092, 0.01);
    addCyl(g, VM.steel, 0.012, 0.012, 0.10, 0.075, 0.02, 0.06, 0, 0, Math.PI / 2.6, 8);
    addSphere(g, VM.steel, 0.022, 0.115, -0.012, 0.06, 1, 1, 1, 10);
    addCyl(g, VM.steel, 0.02, 0.02, 0.09, 0.028, 0.02, 0.06, Math.PI / 2, 0, 0, 10);
    const mag=new THREE.Group();mag.userData.magazine=true;g.add(mag);
    addBox(mag, VM.metal, 0.062, 0.10, 0.115, 0, -0.088, -0.01);
    addBox(g, VM.dark, 0.024, 0.012, 0.09, 0, -0.075, -0.12, 0.15, 0, 0);
    addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, -0.115, 0.3, 0, 0);
    addCyl(g, VM.dark, 0.011, 0.011, 0.28, 0.035, -0.035, -0.62, Math.PI / 2 + 0.12, 0, 0.1, 8);
    addCyl(g, VM.dark, 0.011, 0.011, 0.28, -0.035, -0.035, -0.62, Math.PI / 2 + 0.12, 0, -0.1, 8);
    addBox(g, VM.dark, 0.09, 0.035, 0.035, 0, -0.082, 0.3);
    addArmTo(g, [0.012, -0.095, 0.07], [0.25, 0.05, -0.08], [0.18, -0.46, 0.38]);
    addArmTo(g, [-0.02, -0.07, -0.42], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.06]);
  } else {
    addBox(g, bodyMat, 0.066, 0.10, 0.26, 0, -0.01, 0.27);
    addBox(g, VM.dark, 0.072, 0.03, 0.2, 0, 0.05, 0.27);
    addBox(g, VM.dark, 0.078, 0.15, 0.03, 0, -0.01, 0.43);
    addBox(g, VM.black, 0.06, 0.06, 0.11, 0, 0.008, 0.31);
    addBox(g, bodyMat, 0.07, 0.075, 0.25, 0, -0.005, -0.4);
    addCyl(g, VM.steelDark, 0.016, 0.018, 0.5, 0, 0.03, -0.66, Math.PI / 2, 0, 0, 12);
    addCyl(g, VM.metal, 0.027, 0.024, 0.085, 0, 0.03, -0.95, Math.PI / 2, 0, 0, 12);
    for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.058, 0.012, 0.014, 0, 0.03, -0.925 - i * 0.024);
    addCyl(g, VM.dark, 0.034, 0.034, 0.3, 0, 0.125, -0.08, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.dark, 0.046, 0.034, 0.08, 0, 0.125, -0.27, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.dark, 0.04, 0.034, 0.065, 0, 0.125, 0.1, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.lens, 0.041, 0.041, 0.008, 0, 0.125, -0.312, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.lens, 0.032, 0.032, 0.008, 0, 0.125, 0.135, Math.PI / 2, 0, 0, 14);
    addCyl(g, VM.steelDark, 0.016, 0.016, 0.028, 0, 0.168, -0.08, 0, 0, 0, 10);
    addCyl(g, VM.steelDark, 0.015, 0.015, 0.026, 0.046, 0.125, -0.08, 0, 0, Math.PI / 2, 10);
    addBox(g, VM.steelDark, 0.024, 0.052, 0.03, 0, 0.086, -0.16);
    addBox(g, VM.steelDark, 0.024, 0.052, 0.03, 0, 0.086, 0.01);
    addCyl(g, VM.steel, 0.011, 0.011, 0.095, 0.062, 0.022, 0.05, 0, 0, Math.PI / 2.5, 8);
    addSphere(g, VM.steel, 0.02, 0.098, -0.008, 0.05, 1, 1, 1, 10);
    addCyl(g, VM.steel, 0.017, 0.017, 0.08, 0.024, 0.022, 0.05, Math.PI / 2, 0, 0, 10);
    const mag=new THREE.Group();mag.userData.magazine=true;g.add(mag);
    addBox(mag, VM.metalDark, 0.052, 0.09, 0.1, 0, -0.082, -0.02);
    addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.07, -0.12, 0.15, 0, 0);
    addBox(g, VM.dark, 0.014, 0.028, 0.014, 0, -0.002, -0.115, 0.3, 0, 0);
    addBox(g, VM.polymer, 0.05, 0.12, 0.06, 0, -0.098, 0.06, 0.25, 0, 0);
    addCyl(g, VM.dark, 0.009, 0.009, 0.24, 0.03, -0.03, -0.58, Math.PI / 2 + 0.1, 0, 0.12, 8);
    addCyl(g, VM.dark, 0.009, 0.009, 0.24, -0.03, -0.03, -0.58, Math.PI / 2 + 0.1, 0, -0.12, 8);
    addTorus(g, VM.steelDark, 0.015, 0.004, 0.04, -0.06, 0.32, 0, 0, 0, 10, Math.PI * 1.4);
    addArmTo(g, [0.012, -0.092, 0.07], [0.25, 0.05, -0.08], [0.18, -0.46, 0.38]);
    addArmTo(g, [-0.018, -0.066, -0.38], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.08]);
  }
  return g;
}

function buildAWP() {
  const g = buildAWPLike(false);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -1.095), basePos: [0.265, -0.148, -0.64], baseRot: [0.02, -0.085, 0.0], scale: 0.77 };
}
function buildSSG08() {
  const g = buildAWPLike(true);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.995), basePos: [0.26, -0.145, -0.62], baseRot: [0.02, -0.085, 0.0], scale: 0.78 };
}

function buildMag7() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.088, 0.115, 0.3, 0, 0.012, -0.06);
  addBox(g, VM.black, 0.07, 0.026, 0.25, 0, 0.072, -0.08);
  addRail(g, 0, 0.088, -0.08, 0.2, 5, { w: 0.036 });
  addBox(g, VM.black, 0.03, 0.008, 0.08, 0.036, 0.05, -0.02);
  addCyl(g, VM.steelDark, 0.03, 0.032, 0.36, 0, 0.045, -0.38, Math.PI / 2, 0, 0, 16);
  for (let i = 0; i < 4; i++) addCyl(g, VM.dark, 0.035, 0.035, 0.022, 0, 0.045, -0.235 - i * 0.07, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.black, 0.022, 0.022, 0.012, 0, 0.045, -0.562, Math.PI / 2, 0, 0, 14);
  addBox(g, VM.dark, 0.024, 0.03, 0.03, 0, 0.09, -0.53);
  addCyl(g, VM.metal, 0.024, 0.024, 0.34, 0, -0.008, -0.37, Math.PI / 2, 0, 0, 14);
  addCyl(g, VM.dark, 0.028, 0.028, 0.025, 0, -0.008, -0.535, Math.PI / 2, 0, 0, 14);
  addBox(g, VM.dark, 0.036, 0.03, 0.035, 0, 0.018, -0.5);
  const cycle=new THREE.Group();cycle.userData.cycle=true;g.add(cycle);
  addBox(cycle, VM.tanDark, 0.078, 0.075, 0.16, 0, -0.008, -0.25);
  for (let i = 0; i < 5; i++) addBox(cycle, VM.tan, 0.082, 0.01, 0.016, 0, -0.008, -0.19 - i * 0.03);
  addBox(g, VM.polymer, 0.05, 0.075, 0.05, 0, -0.085, -0.24, -0.22, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.135, 0.07, 0, -0.105, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.074, -0.01, 0.08, 0, 0);
  addBox(g, VM.dark, 0.016, 0.032, 0.014, 0, -0.004, 0.02, 0.3, 0, 0);
  addBox(g, VM.polymer, 0.066, 0.12, 0.18, 0, -0.02, 0.19);
  addBox(g, VM.dark, 0.074, 0.14, 0.03, 0, -0.025, 0.29);
  addBox(g, VM.dark, 0.07, 0.04, 0.1, 0, 0.05, 0.17);
  addTorus(g, VM.dark, 0.026, 0.007, 0, 0.095, 0.03, 0, 0, 0, 14, Math.PI * 1.6);
  for (let i = 0; i < 3; i++) addCyl(g, VM.red, 0.012, 0.012, 0.05, 0.04, -0.04, 0.16 + i * 0.04, 0, 0, 0, 8);
  addArmTo(g, [0.012, -0.105, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.075, -0.24], [0.28, -0.15, 0.35], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.045, -0.575), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildKnife() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0.02, 0.034);
  shape.lineTo(0.16, 0.038);
  shape.lineTo(0.24, 0.034);
  shape.lineTo(0.36, -0.008);
  shape.lineTo(0.23, -0.036);
  shape.lineTo(0.02, -0.03);
  shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.011, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 });
  bladeGeo.translate(0, 0, -0.0055);
  bladeGeo.rotateY(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, VM.blade);
  blade.position.set(0, 0.0, -0.01);
  g.add(blade);
  addBox(g, VM.steelDark, 0.014, 0.008, 0.2, 0, 0.02, -0.13);
  addBox(g, VM.black, 0.016, 0.003, 0.2, 0, 0.039, -0.12);
  for (let i = 0; i < 6; i++) addBox(g, VM.steelDark, 0.014, 0.012, 0.012, 0, 0.04, -0.08 - i * 0.024);
  addBox(g, VM.dark, 0.03, 0.108, 0.022, 0, 0.0, 0.0);
  addBox(g, VM.metalDark, 0.034, 0.022, 0.03, 0, -0.05, 0.0);
  addBox(g, VM.polymer, 0.038, 0.052, 0.17, 0, -0.002, 0.09);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.042, 0.056, 0.012, 0, -0.002, 0.025 + i * 0.027);
  for (let i = 0; i < 4; i++) addScrew(g, 0.02, -0.002, 0.035 + i * 0.04, 'x', 0.005);
  addCyl(g, VM.dark, 0.018, 0.018, 0.014, 0, 0.0, 0.186, Math.PI / 2, 0, 0, 12);
  addTorus(g, VM.steelDark, 0.022, 0.006, 0, 0.0, 0.2, 0, 0, 0, 12);
  addArmTo(g, [0.005, -0.015, 0.1], [0.12, 0.1, -0.1], [0.17, -0.43, 0.36]);
  g.rotation.set(-0.1, 0.32, 0.35);
  return { inner: g, muzzle: new THREE.Vector3(0, 0, -0.35), basePos: [0.25, -0.132, -0.49], baseRot: [0.0, 0.0, 0.0], scale: 0.93, knife: true };
}

function buildNadeModel(type) {
  const g = new THREE.Group();
  if (type === 'molotov') {
    // Fictional safety-coded utility marker; independent from the gameplay logic.
    addCyl(g,VM.umber,.060,.054,.132,0,-.017,-.031,0,0,0,8);
    addCyl(g,VM.gloveDark,.065,.054,.025,0,-.083,-.031,0,0,0,8);
    addCyl(g,VM.signal,.047,.059,.050,0,.070,-.031,0,0,0,8);
    addSculptBox(g,VM.ceramic,.054,.031,.007,0,-.023,-.090,0,0,0,.002);
    addBox(g,VM.black,.038,.006,.003,0,-.024,-.095,0,0,-.33);
    addBox(g,VM.black,.037,.006,.003,0,-.016,-.095,0,0,-.33);
    addSculptBox(g,VM.black,.069,.030,.058,0,.105,-.031,0,.18,0,.006);
    addCyl(g,VM.signal,.017,.017,.012,0,.126,-.025,0,0,0,8);
  } else if (type === 'he') {
    addSphere(g, VM.green, 0.075, 0, -0.02, -0.03, 0.92, 1.15, 0.92, 16);
    addCyl(g, VM.oliveDark, 0.067, 0.067, 0.02, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.oliveDark, 0.061, 0.061, 0.018, 0, -0.075, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.028, 0.03, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addCyl(g, VM.dark, 0.032, 0.032, 0.012, 0, 0.055, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.12, 0.012, 0.038, 0.02, -0.03, 0, 0, -0.15);
    addBox(g, VM.dark, 0.014, 0.014, 0.02, 0.052, 0.078, -0.03);
    addTorus(g, VM.steel, 0.03, 0.007, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
    addTorus(g, VM.steel, 0.05, 0.007, 0.085, 0.01, -0.03, Math.PI / 2, 0, 0.1, 14, Math.PI * 1.2);
    addBox(g, VM.brass, 0.08, 0.025, 0.02, 0, 0.01, -0.03, 0, 0, 0);
    addBox(g, VM.black, 0.03, 0.014, 0.006, 0, -0.02, -0.102);
  } else if (type === 'flash') {
    addCyl(g, VM.steelDark, 0.05, 0.05, 0.135, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steel, 0.052, 0.052, 0.022, 0, 0.03, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steel, 0.052, 0.052, 0.022, 0, -0.065, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.053, 0.053, 0.012, 0, -0.015, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.dark, 0.03, 0.034, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.11, 0.012, 0.04, 0.02, -0.03, 0, 0, -0.15);
    addTorus(g, VM.steel, 0.028, 0.006, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
    addBox(g, VM.black, 0.03, 0.012, 0.006, 0, -0.02, -0.082);
  } else {
    addCyl(g, VM.dark, 0.052, 0.052, 0.14, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.054, 0.054, 0.026, 0, 0.028, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.054, 0.054, 0.018, 0, -0.062, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.polymerLight, 0.053, 0.053, 0.03, 0, -0.018, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.03, 0.034, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.11, 0.012, 0.04, 0.02, -0.03, 0, 0, -0.15);
    addTorus(g, VM.steel, 0.028, 0.006, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
  }
  addArmTo(g, [0.015, -0.035, 0.055], [0.3, 0.1, -0.1], [0.18, -0.44, 0.36]);
  addArmTo(g, [-0.06, -0.045, 0.02], [0.3, -0.6, 0.55], [-0.2, -0.43, 0.33]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0, -0.05), basePos: [0.25, -0.128, -0.49], baseRot: [0.0, -0.08, 0.0], scale: 0.92, nade: type };
}

function buildGlock() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.058, 0.072, 0.23, 0, 0.022, -0.055);
  addBox(g, VM.black, 0.04, 0.02, 0.2, 0, 0.064, -0.06);
  addBox(g, VM.black, 0.022, 0.006, 0.055, 0.019, 0.073, -0.03);
  for (let i = 0; i < 6; i++) addBox(g, VM.steelDark, 0.06, 0.036, 0.008, 0, -0.008, 0.045 - i * 0.015);
  addBox(g, VM.polymer, 0.056, 0.052, 0.2, 0, -0.026, -0.04);
  addRail(g, 0, -0.056, -0.1, 0.1, 4, { w: 0.026 });
  addBox(g, VM.polymer, 0.054, 0.16, 0.075, 0, -0.105, 0.055, 0.2, 0, 0);
  addBox(g, VM.polymerLight, 0.058, 0.1, 0.078, 0, -0.108, 0.057, 0.2, 0, 0);
  for (let i = 0; i < 5; i++) addBox(g, VM.black, 0.06, 0.012, 0.02, 0, -0.08 - i * 0.02, 0.04 + i * 0.006, 0.2, 0, 0);
  addBox(g, VM.dark, 0.06, 0.018, 0.08, 0, -0.19, 0.073, 0.2, 0, 0);
  addBox(g, VM.dark, 0.02, 0.012, 0.085, 0, -0.07, -0.04, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, 0.0, -0.02, 0.3, 0, 0);
  addBox(g, VM.dark, 0.024, 0.014, 0.02, 0, 0.068, 0.05);
  addBox(g, VM.steel, 0.01, 0.012, 0.014, 0, 0.07, 0.05);
  addBox(g, VM.dark, 0.014, 0.018, 0.016, 0, 0.066, -0.16);
  addBox(g, VM.steel, 0.008, 0.012, 0.014, 0, 0.068, -0.16);
  addBox(g, VM.dark, 0.02, 0.012, 0.05, 0, 0.03, -0.175);
  addScrew(g, 0.031, -0.105, 0.055, 'x', 0.006);
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.04, -0.02, 0.08, 0, Math.PI / 2, 0, 10, Math.PI * 1.5);
  addArmTo(g, [0.012, -0.105, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.14, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.024, -0.175), basePos: [0.26, -0.13, -0.52], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildMAC10() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.078, 0.106, 0.25, 0, 0.01, -0.03);
  addBox(g, VM.polymer, 0.084, 0.034, 0.25, 0, 0.072, -0.03);
  addRail(g, 0, 0.092, -0.03, 0.18, 5, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.022, 0.022, 0.07, 0, 0.028, -0.19, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.black, 0.03, 0.03, 0.035, 0, 0.028, -0.17, Math.PI / 2, 0, 0, 12);
  // wire stock
  addBox(g, VM.steelDark, 0.026, 0.022, 0.2, 0.034, 0.045, 0.2);
  addBox(g, VM.steelDark, 0.026, 0.022, 0.2, -0.034, 0.045, 0.2);
  addBox(g, VM.steelDark, 0.03, 0.1, 0.024, 0.036, -0.005, 0.3);
  addBox(g, VM.steelDark, 0.03, 0.1, 0.024, -0.036, -0.005, 0.3);
  addBox(g, VM.polymer, 0.088, 0.105, 0.026, 0, 0.015, 0.315);
  // grip & long mag
  addBox(g, VM.polymer, 0.06, 0.115, 0.072, 0, -0.085, 0.065, 0.16, 0, 0);
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.05, 0.24, 0.068, 0, -0.185, 0.07, 0.16, 0, 0);
  for (let i = 0; i < 4; i++) addBox(magazine, VM.steelDark, 0.054, 0.012, 0.072, 0, -0.11 - i * 0.046, 0.066 + i * 0.008, 0.16, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.026, 0.08, 0, -0.31, 0.096, 0.16, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.08, 0, -0.062, -0.035, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, 0.0, -0.01, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.034, 0.02, 0.03, 0.052, 0.04, -0.08);
  addBox(g, VM.black, 0.028, 0.008, 0.07, 0.042, 0.026, -0.01);
  addTorus(g, VM.steelDark, 0.032, 0.006, 0, 0.115, 0.02, Math.PI / 2, 0, 0, 14, Math.PI * 1.5);
  addArmTo(g, [0.012, -0.095, 0.095], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.03, -0.095, -0.13], [0.32, -0.25, 0.45], [-0.2, -0.44, 0.2]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.028, -0.235), basePos: [0.255, -0.14, -0.54], baseRot: [0.025, -0.09, 0.0], scale: 0.86 };
}

function buildAK47() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.084, 0.11, 0.42, 0, 0.012, -0.06);
  addBox(g, VM.metal, 0.08, 0.03, 0.26, 0, 0.068, -0.02);
  addBox(g, VM.black, 0.03, 0.008, 0.09, 0.043, 0.044, -0.01);
  // wood handguard & gas tube
  addBox(g, VM.wood, 0.08, 0.088, 0.24, 0, 0.008, -0.34);
  addBox(g, VM.woodDark, 0.084, 0.022, 0.2, 0, -0.032, -0.33);
  addBox(g, VM.steelDark, 0.05, 0.035, 0.2, 0, 0.088, -0.33);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.32, 0, 0.036, -0.57, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.dark, 0.026, 0.026, 0.085, 0, 0.036, -0.72, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.03, 0.08, 0.035, 0, 0.075, -0.62);
  addBox(g, VM.black, 0.014, 0.045, 0.018, 0, 0.12, -0.62);
  addBox(g, VM.dark, 0.034, 0.032, 0.05, 0, 0.118, -0.06);
  addBox(g, VM.black, 0.022, 0.02, 0.03, 0, 0.14, -0.06);
  // wood stock
  addBox(g, VM.wood, 0.072, 0.125, 0.27, 0, -0.028, 0.26);
  addBox(g, VM.woodDark, 0.078, 0.145, 0.035, 0, -0.032, 0.4);
  addBox(g, VM.wood, 0.06, 0.07, 0.16, 0, 0.055, 0.20, -0.12, 0, 0);
  // curved magazine (3 segments)
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.054, 0.12, 0.078, 0, -0.11, -0.09, -0.18, 0, 0);
  addBox(magazine, VM.metal, 0.054, 0.11, 0.074, 0, -0.2, -0.055, -0.42, 0, 0);
  addBox(magazine, VM.metal, 0.054, 0.085, 0.07, 0, -0.275, 0.005, -0.68, 0, 0);
  for (let i = 0; i < 4; i++) addBox(magazine, VM.steelDark, 0.058, 0.012, 0.08, 0, -0.1 - i * 0.04, -0.085 + i * 0.016, -0.3, 0, 0);
  addBox(magazine, VM.dark, 0.058, 0.02, 0.078, 0, -0.315, 0.04, -0.68, 0, 0);
  // grip & trigger guard
  addBox(g, VM.woodDark, 0.058, 0.14, 0.07, 0, -0.115, 0.065, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.078, -0.03, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, 0.005, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.036, 0.018, 0.035, -0.052, 0.05, -0.01);
  addScrew(g, 0.043, 0.008, 0.06, 'x', 0.007);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.045, -0.03, 0.30, 0, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.108, 0.09], [0.24, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.08, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.036, -0.77), basePos: [0.26, -0.142, -0.59], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildGalil() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.082, 0.108, 0.4, 0, 0.012, -0.06);
  addBox(g, VM.metal, 0.078, 0.028, 0.24, 0, 0.066, -0.02);
  addBox(g, VM.wood, 0.078, 0.085, 0.23, 0, 0.008, -0.33);
  addBox(g, VM.woodDark, 0.08, 0.02, 0.2, 0, -0.03, -0.33);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.3, 0, 0.034, -0.56, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.dark, 0.026, 0.026, 0.08, 0, 0.034, -0.69, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.034, 0.055, 0.03, 0, 0.085, -0.6);
  addBox(g, VM.black, 0.012, 0.04, 0.016, 0, 0.12, -0.6);
  addRail(g, 0, 0.088, -0.08, 0.22, 6, { w: 0.034 });
  addBox(g, VM.dark, 0.036, 0.035, 0.04, 0, 0.115, 0.04);
  addBox(g, VM.dark, 0.03, 0.035, 0.04, 0, 0.11, -0.17);
  // skeleton stock
  addBox(g, VM.metalDark, 0.03, 0.03, 0.24, 0.034, 0.048, 0.25);
  addBox(g, VM.metalDark, 0.03, 0.03, 0.24, -0.034, 0.048, 0.25);
  addBox(g, VM.metalDark, 0.032, 0.13, 0.03, 0.034, -0.015, 0.37);
  addBox(g, VM.metalDark, 0.032, 0.13, 0.03, -0.034, -0.015, 0.37);
  addBox(g, VM.dark, 0.086, 0.15, 0.03, 0, 0.0, 0.385);
  addBox(g, VM.polymer, 0.072, 0.04, 0.15, 0, 0.065, 0.27);
  // straight-ish mag
  const magazine=new THREE.Group();magazine.userData.magazine=true;g.add(magazine);
  addBox(magazine, VM.metal, 0.05, 0.2, 0.08, 0, -0.155, -0.085, -0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(magazine, VM.steelDark, 0.054, 0.012, 0.084, 0, -0.1 - i * 0.045, -0.08 + i * 0.004, -0.1, 0, 0);
  addBox(magazine, VM.dark, 0.056, 0.02, 0.088, 0, -0.26, -0.067, -0.1, 0, 0);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.108, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.076, -0.01, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  addBox(g, VM.black, 0.028, 0.008, 0.075, 0.042, 0.044, -0.01);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.1], [0.23, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.078, -0.32], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.034, -0.745), basePos: [0.26, -0.142, -0.59], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildSG553() {
  // Distinct silhouette from the bullpup AUG: front feed and rear spine.
  const m=buildGalil(),g=m.inner;
  addSculptBox(g,VM.olive,.075,.069,.22,0,-.001,.201,.02,0,0,.009);
  addSculptBox(g,VM.black,.073,.098,.032,0,-.002,.326,0,0,0,.009);
  addSculptBox(g,VM.enamel,.061,.024,.188,0,.104,-.084,0,0,0,.005);
  addSculptBox(g,VM.dark,.051,.035,.070,0,.130,-.11,0,0,0,.005);
  addCyl(g,VM.metalDark,.036,.038,.208,0,.170,-.118,Math.PI/2,0,0,12);
  addCyl(g,VM.steelDark,.042,.042,.028,0,.170,-.010,Math.PI/2,0,0,12);
  addCyl(g,VM.lens,.032,.033,.006,0,.170,.007,Math.PI/2,0,0,12);
  addCyl(g,VM.lens,.032,.033,.007,0,.170,-.224,Math.PI/2,0,0,12);
  return {inner:g,muzzle:m.muzzle,basePos:[.252,-.147,-.60],baseRot:[.021,-.083,0],scale:.8};
}

// Authored per-weapon game-art keyframe poses in model space; independent of ammo rules.
// [arc, roll, yaw, lift, pullX, pullY, pullZ, gripTilt, releaseStart, insertEnd, settleStart]
const VM_RELOAD=Object.freeze({
  usp:      [.30,.45,.26,.041,-.029,-.157,.054,-.20,.24,.71,.81],
  p250:     [.20,.38,.18,.052,-.052,-.143,.042, .20,.18,.67,.77],
  fiveseven:[.32,.48,.32,.047,-.042,-.171,.048, .12,.21,.70,.79],
  deagle:   [.34,.60,.23,.039,-.027,-.188,.081,-.32,.26,.74,.83],
  glock:    [.22,.43,.31,.056,-.064,-.142,.061, .25,.19,.64,.75],
  mp9:      [.21,.62,.43,.042,-.032,-.221,.082, .32,.18,.63,.76],
  ump45:    [.31,.49,.35,.049,-.023,-.256,.055, .18,.22,.70,.82],
  mp5sd:    [.25,.50,.38,.064,-.029,-.223,.116,-.30,.23,.70,.84],
  p90:     [-.18,-.44,-.30,-.025,-.109,.159,.030, .38,.21,.72,.82],
  famas:    [.29,.50,.42,.071,-.061,-.236,.074, .40,.23,.72,.81],
  m4a4:     [.20,.57,.43,.055,-.045,-.225,.077, .33,.20,.72,.81],
  m4a1s:    [.25,.53,.37,.052,-.039,-.201,.063, .20,.21,.70,.80],
  aug:      [.24,.40,.46,.081,-.035,-.227,.083,-.30,.22,.73,.86],
  ssg08:    [.24,.39,.25,.075,-.034,-.166,.073,-.29,.21,.68,.83],
  awp:      [.28,.37,.21,.055,-.028,-.185,.077,-.21,.23,.72,.86],
  mag7:     [.38,.42,.36,.060,-.045,-.190,.064, .40,.21,.66,.85],
  mac10:    [.16,.57,.44,.039,-.036,-.252,.065, .14,.17,.64,.74],
  ak47:     [.20,.64,.45,.050,-.061,-.232,-.096,-.56,.19,.71,.84],
  galil:    [.24,.54,.40,.059,-.045,-.218,-.044,-.37,.22,.69,.81],
  sg553:    [.18,.47,.48,.067,-.056,-.204,-.015,-.27,.24,.71,.85]
});
const VM_RELOAD_CUES=Object.freeze(Object.fromEntries(Object.entries(VM_RELOAD).map(([id,p])=>[
  id,Object.freeze([p[8]+.048,p[9],p[9]+.039])
])));
const VM_FALLBACK_RELOAD_CUES=Object.freeze([.25,.68,.76]);
function viewModelReloadCues(id){return VM_RELOAD_CUES[id]||VM_FALLBACK_RELOAD_CUES;}
const VM_RELOAD_INSERTS={usp:[-.180,.066,.047,.062],p250:[-.193,.070,.048,.060],fiveseven:[-.209,.078,.052,.065],deagle:[-.214,.071,.055,.069],glock:[-.195,.073,.048,.062],mag7:[-.116,-.081,.068,.112]};
function provisionReloadRig(model,id){
  const profile=VM_RELOAD[id];if(!profile)return;
  const g=model.inner;
  let mag=g.children.find(o=>o.userData.magazine);
  const arm=g.children.find(o=>o.userData.armPivot?.[0]<0);
  if(!arm)return;
  if(!mag){
    const [y,z,w,d]=VM_RELOAD_INSERTS[id];
    mag=new THREE.Group();mag.userData.magazine=true;g.add(mag);
    addSculptBox(mag,VM.steelDark,w,id==='mag7'?.102:.096,d,0,y+.019,z,.17,0,0,.009);
    addSculptBox(mag,VM.dark,w+.012,.029,d+.013,0,y-.030,z+.006,.17,0,0,.006);
    addBox(mag,VM.enamel,w*.66,.009,.014,0,y-.044,z+d*.25);
  }
  const grip=new THREE.Box3().setFromObject(mag).getCenter(new THREE.Vector3());
  grip.y+=id==='p90'?.030:-.035;
  const cycle=g.children.find(o=>o.userData.cycle);
  model.reloadRig={magazine:mag,arm,grip,cycle,profile,id,
    pivot:new THREE.Vector3(...arm.userData.armPivot),
    hand:new THREE.Vector3(...arm.userData.handPos),scratch:new THREE.Vector3(),target:new THREE.Vector3()};
}

function finishViewModel(id,model) {
  const g=model.inner,def=WEAPONS[id];
  if(def&&def.kind==='gun'){
    const compact=def.slot==='secondary'||['mp9','mac10','ump45','mp5sd','p90'].includes(id);
    const scout=['awp','ssg08','aug','sg553'].includes(id);
    const warm=['ak47','galil','mac10','glock','mag7'].includes(id);
    const armor=warm?VM.umber:VM.enamel;
    const p=g.children.find(o=>o.isMesh&&o.geometry.type==='BoxGeometry'&&o.geometry.parameters.depth>(compact?.16:.24));
    if(p){
      const {width,height,depth}=p.geometry.parameters,{x,y,z}=p.position;
      for(const side of [-1,1]){
        const sx=x+side*(width*.5+.003);
        addSculptBox(g,armor,.011,Math.min(height*.56,.058),depth*(compact?.58:.64),sx,y+.002,z+.013,p.rotation.x,0,0,.004);
        addBox(g,VM.ceramic,.002,Math.min(height*.21,.015),Math.min(depth*.16,.043),sx+side*.006,y+.005,z+.009);
        if(scout)addBox(g,VM.signal,.002,.005,Math.min(depth*.14,.038),sx+side*.006,y-.008,z+.024);
      }
      if(compact&&def.slot!=='secondary')
        addSculptBox(g,VM.polymerLight,width*.89,.022,.070,x,y-height*.42,z-depth*.30,0,0,0,.006);
    }
  }
  provisionReloadRig(model,id);
  bevelBoxSurfaces(g);
  if(model.reloadRig){
    const {magazine,arm,cycle}=model.reloadRig;
    for(const part of [magazine,arm,cycle])if(part){batchViewModel(part);part.userData.reloadPart=true;}
  }
  batchViewModel(g);
}

function poseViewModelReload(model,progress,pos,rot){
  const rig=model.reloadRig;if(!rig)return false;
  const smooth=(a,b,p)=>{const t=Math.max(0,Math.min(1,(p-a)/(b-a)));return t*t*(3-2*t);};
  const p=Number.isFinite(progress)?Math.max(0,Math.min(progress,1)):0;
  const {magazine,arm,cycle,profile,grip,hand,pivot,scratch,target,id}=rig;
  const [arc,roll,yaw,lift,pullX,pullY,pullZ,tilt,start,end,settle]=profile;
  const offer=smooth(.02,start,p)*(1-smooth(settle,1,p));
  const pull=smooth(start,start+.17,p)*(1-smooth(end-.16,end,p));
  const reach=smooth(.035,start+.08,p)*(1-smooth(end+.005,settle+.065,p));
  const tap=smooth(end-.035,end+.039,p)*(1-smooth(end+.039,settle+.035,p));
  magazine.position.set(pullX*pull,pullY*pull,pullZ*pull);
  magazine.rotation.set(tilt*pull,yaw*.38*pull,-roll*.29*pull);
  // Align the gloved wrist to the moving cassette, then ease back into its original pose.
  arm.rotation.set((grip.z-hand.z)*1.66*reach,(-yaw*.33)*reach,-roll*.38*reach);
  const reachX=-.038-(id==='p90'?.006:0);
  target.copy(grip).applyEuler(magazine.rotation).add(magazine.position);
  target.x+=reachX;target.y-=.016;
  scratch.copy(hand).lerp(target,reach).sub(target.copy(hand).applyEuler(arm.rotation));
  arm.position.copy(scratch);
  if(cycle)cycle.position.z=.111*tap;
  if(pos&&rot){
    pos.x-=Math.abs(yaw)*.24*offer;pos.y+=lift*offer-.016*tap;pos.z+=.106*offer;
    rot.x-=arc*offer;rot.y+=yaw*offer;rot.z+=roll*offer+.028*tap;
  }
  return true;
}

function buildViewModels() {
  initVMMaterials();
  VM_MODELS = {
    usp: buildUSP(), p250: buildP250(), fiveseven: buildFiveSeven(), deagle: buildDeagle(),
    ump45: buildUMP45(), mp9: buildMP9(), mp5sd: buildMP5SD(), p90: buildP90(),
    famas: buildFAMAS(), m4a1s: buildM4A1S(), m4a4: buildM4A4(), aug: buildAUG(),
    ssg08: buildSSG08(), awp: buildAWP(), mag7: buildMag7(),
    glock: buildGlock(), mac10: buildMAC10(), ak47: buildAK47(), galil: buildGalil(), sg553: buildSG553(),
    knife: buildKnife(),
    he: buildNadeModel('he'), flash: buildNadeModel('flash'), smoke: buildNadeModel('smoke'), molotov: buildNadeModel('molotov')
  };
  for (const id in VM_MODELS) {
    const m = VM_MODELS[id];
    finishViewModel(id,m);
    const outer = new THREE.Group();
    outer.add(m.inner);
    m.outer = outer;
    m.base = new THREE.Vector3(m.basePos[0], m.basePos[1], m.basePos[2]);
    m.baseRot = new THREE.Euler(m.baseRot[0], m.baseRot[1], m.baseRot[2]);
    outer.position.copy(m.base);
    outer.rotation.copy(m.baseRot);
    outer.scale.setScalar(m.scale || 1);
    outer.visible = false;
    const w=WEAPONS[id], soft=['usp','mp5sd','m4a1s'].includes(id);
    const power=soft?.49:(w?.scope||w?.pellets?1.30:(w?.slot==='secondary'?.81:1));
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(.199*power,.199*power),VM.flash);
    fm.rotation.z=(id.charCodeAt(0)%11)*.28;
    fm.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -0.05));
    fm.visible = false; fm.renderOrder = 5;
    m.inner.add(fm); m.flashMesh = fm;
    const fs=new THREE.Mesh(new THREE.PlaneGeometry(.32*power,.138*power),VM.flashSide);
    fs.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -.132*power));
    fs.rotation.y = Math.PI / 2; fs.visible = false;
    m.inner.add(fs); m.flashSide = fs;
    vmScene.add(outer);
  }
  setViewModelFaction(CT);
}

const BOT_BAKE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.2 });

// Merge all opaque coloured meshes under a group into a single vertex-coloured mesh.
// Keeps draw calls low for dozens of detailed bot parts without losing visual detail.
function collapseGroup(root) {
  const jobs = [];
  const visit = (node, parentMat) => {
    node.updateMatrix();
    const mat = new THREE.Matrix4().multiplyMatrices(parentMat, node.matrix);
    if (node.isMesh) {
      const m = node.material;
      if (m && m.color && !m.transparent && !node.userData.skipMerge) jobs.push({ mesh: node, mat, color: m.color });
      return;
    }
    for (const ch of node.children) visit(ch, mat);
  };
  for (const ch of root.children.slice()) visit(ch, new THREE.Matrix4());
  if (!jobs.length) return;
  const pos = [], nor = [], col = [];
  for (const job of jobs) {
    const src = job.mesh.geometry;
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.applyMatrix4(job.mat);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    const srcColors=job.mesh.material.vertexColors ? g.attributes.color?.array : null;
    const c = job.color;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]);
      nor.push(n[i], n[i + 1], n[i + 2]);
      col.push(c.r*(srcColors?srcColors[i]:1),c.g*(srcColors?srcColors[i+1]:1),c.b*(srcColors?srcColors[i+2]:1));
    }
    g.dispose();
    if (job.mesh.parent) job.mesh.parent.remove(job.mesh);
    src.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, BOT_BAKE_MAT);
  mesh.castShadow = true; mesh.receiveShadow = false;
  root.add(mesh);
}

/* ============================================================
   WORLD GUNS (bots)
   ============================================================ */
function createWorldGun(id) {
  const g = new THREE.Group();
  const dark = VM.dark, poly = VM.polymer, polyL = VM.polymerLight, steel = VM.steelDark, wood = VM.wood, woodD = VM.woodDark;
  let muzzleZ = -0.5, muzzleY = 0.03;
  const isPistol = ['usp', 'p250', 'fiveseven', 'deagle', 'glock'].includes(id);
  const isSmg = ['mp9', 'mac10', 'ump45', 'mp5sd', 'p90'].includes(id);
  const isSniper = ['awp', 'ssg08'].includes(id);
  if (id === 'knife') {
    addBox(g, dark, 0.032, 0.042, 0.16, 0, 0, 0.02);
    addBox(g, steel, 0.03, 0.09, 0.02, 0, 0, -0.065);
    addBox(g, VM.blade, 0.012, 0.056, 0.28, 0, 0.012, -0.2);
    addBox(g, VM.steel, 0.011, 0.02, 0.07, 0, 0.036, -0.29);
    muzzleZ = -0.3;
  } else if (isPistol) {
    if (id === 'deagle') {
      addBox(g, steel, 0.05, 0.075, 0.29, 0, 0.035, -0.06);
      addBox(g, dark, 0.042, 0.05, 0.2, 0, 0.06, -0.09);
      addBox(g, VM.steel, 0.045, 0.065, 0.1, 0, 0.03, -0.25);
      addBox(g, VM.black, 0.026, 0.02, 0.05, 0, 0.03, -0.31);
      addBox(g, poly, 0.044, 0.15, 0.062, 0, -0.06, 0.03, 0.2, 0, 0);
      addBox(g, woodD, 0.05, 0.09, 0.068, 0, -0.065, 0.035, 0.2, 0, 0);
      muzzleZ = -0.34;
    } else {
      const long = id === 'fiveseven';
      const supp = id === 'usp';
      addBox(g, id === 'glock' ? poly : steel, id === 'glock' ? 0.045 : 0.042, id === 'glock' ? 0.072 : 0.066, long ? 0.27 : 0.22, 0, 0.03, -0.06);
      addBox(g, dark, 0.038, 0.026, 0.2, 0, 0.07, -0.07);
      addBox(g, poly, 0.04, 0.14, 0.06, 0, -0.06, 0.03, 0.2, 0, 0);
      if (supp) addSuppressor(g, 0, 0.03, -0.24, 0.026, 0.16, VM.steelDark);
      else addCyl(g, steel, 0.016, 0.016, 0.02, 0, 0.03, long ? -0.2 : -0.175, Math.PI / 2, 0, 0, 8);
      if (id === 'fiveseven') { addBox(g, poly, 0.042, 0.15, 0.062, 0, -0.065, 0.035, 0.2, 0, 0); addBox(g, dark, 0.044, 0.024, 0.07, 0, -0.145, 0.05, 0.2, 0, 0); }
      if(id==='p250') addSculptBox(g,VM.steel,.046,.052,.139,0,.042,-.072,0,0,0,.012);
      if(id==='glock'){
        addSculptBox(g,VM.tanDark,.049,.062,.190,0,.045,-.052,0,0,0,.007);
        addSculptBox(g,woodD,.045,.034,.069,0,-.130,.035,.20,0,0,.004);
      }
      if(long){addSculptBox(g,polyL,.048,.050,.114,0,.015,-.176,0,0,0,.010);}
      muzzleZ = supp ? -0.34 : (long ? -0.21 : -0.19);
    }
  } else if (isSmg) {
    if (id === 'p90') {
      addBox(g, poly, 0.09, 0.12, 0.44, 0, 0.0, -0.08);
      addBox(g, VM.magTint, 0.072, 0.036, 0.34, 0, 0.085, -0.08);
      addBox(g, dark, 0.052, 0.06, 0.08, 0, 0.018, -0.36);
      addBox(g, poly, 0.052, 0.11, 0.065, 0, -0.095, 0.09, 0.2, 0, 0);
      addTorus(g, dark, 0.04, 0.008, 0, 0.155, -0.16, 0, 0, 0, 14);
      addBox(g, dark, 0.06, 0.03, 0.1, 0, 0.1, -0.04);
      addSculptBox(g,VM.tanDark,.087,.065,.085,0,-.042,-.263,-.12,0,0,.012);
      for(const x of [-.038,.038])addSculptBox(g,poly,.018,.122,.072,x,-.058,.138,0,0,0,.008);
      muzzleZ = -0.36;
    } else if (id === 'mp5sd') {
      addBox(g, VM.metalDark, 0.062, 0.08, 0.36, 0, 0.02, -0.06);
      addSuppressor(g, 0, 0.035, -0.34, 0.036, 0.24, steel);
      addBox(g, poly, 0.07, 0.07, 0.19, 0, 0.0, -0.19);
      addBox(g, dark, 0.044, 0.11, 0.066, 0, -0.09, 0.03, 0.1, 0, 0);
      addBox(g, dark, 0.044, 0.1, 0.062, 0, -0.18, 0.052, -0.25, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.06, 0, -0.09, 0.1, 0.25, 0, 0);
      addBox(g, poly, 0.06, 0.11, 0.19, 0, -0.01, 0.28);
      addBox(g, dark, 0.068, 0.13, 0.025, 0, -0.012, 0.385);
      addCyl(g, dark, 0.025, 0.025, 0.02, 0, 0.1, -0.11, 0, 0, 0, 10);
      addSculptBox(g,VM.oliveDark,.065,.055,.136,0,.015,.275,0,0,0,.009);
      muzzleZ = -0.49;
    } else if (id === 'ump45') {
      addBox(g, poly, 0.068, 0.11, 0.34, 0, 0.02, -0.07);
      addBox(g, polyL, 0.058, 0.06, 0.2, 0, -0.005, -0.25);
      addBox(g, dark, 0.05, 0.22, 0.066, 0, -0.15, 0.02, 0.1, 0, 0);
      addBox(g, poly, 0.05, 0.12, 0.06, 0, -0.09, 0.09, 0.2, 0, 0);
      addBox(g, poly, 0.046, 0.04, 0.25, 0, 0.035, 0.25);
      addBox(g, poly, 0.064, 0.11, 0.025, 0, 0.0, 0.375);
      addCyl(g, steel, 0.017, 0.017, 0.07, 0, 0.03, -0.275, Math.PI / 2, 0, 0, 8);
      addSculptBox(g,poly,.043,.027,.237,0,-.026,.251,-.34,0,0,.007);
      muzzleZ = -0.31;
    } else if (id === 'mac10') {
      addBox(g, dark, 0.068, 0.1, 0.26, 0, 0.02, -0.04);
      addBox(g, poly, 0.056, 0.19, 0.064, 0, -0.13, 0.02, 0.08, 0, 0);
      addCyl(g, steel, 0.02, 0.02, 0.07, 0, 0.03, -0.2, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.05, 0.02, 0.2, 0, 0.045, 0.16);
      addBox(g, poly, 0.052, 0.14, 0.025, 0, -0.02, 0.255);
      addSculptBox(g,VM.umber,.070,.060,.077,0,-.015,-.163,0,0,0,.009);
      muzzleZ = -0.24;
    } else {
      addBox(g, poly, 0.065, 0.095, 0.36, 0, 0.03, -0.06);
      addBox(g, dark, 0.05, 0.03, 0.26, 0, 0.09, -0.08);
      addCyl(g, steel, 0.018, 0.018, 0.09, 0, 0.04, -0.29, Math.PI / 2, 0, 0, 8);
      addBox(g, steel, 0.045, 0.19, 0.06, 0, -0.13, 0.02, 0.12, 0, 0);
      addBox(g, poly, 0.05, 0.12, 0.055, 0, -0.09, 0.09, 0.15, 0, 0);
      addBox(g, poly, 0.06, 0.09, 0.04, 0, 0.0, 0.19);
      addBox(g, dark, 0.044, 0.028, 0.08, 0, 0.115, -0.06);
      addSculptBox(g,poly,.051,.094,.059,0,-.085,-.17,-.12,0,0,.007);
      muzzleZ = -0.34;
    }
  } else if (id === 'mag7') {
    addBox(g, VM.metalDark, 0.074, 0.1, 0.28, 0, 0.02, -0.05);
    addCyl(g, steel, 0.027, 0.027, 0.34, 0, 0.045, -0.36, Math.PI / 2, 0, 0, 10);
    addCyl(g, VM.metal, 0.021, 0.021, 0.32, 0, -0.005, -0.35, Math.PI / 2, 0, 0, 10);
    addSculptBox(g,VM.tanDark,.081,.085,.168,0,-.005,-.24,0,0,0,.012);
    for(let i=0;i<3;i++)addSculptBox(g,VM.tan,.083,.064,.013,0,-.005,-.283+i*.045,0,0,0,.004);
    addSculptBox(g,VM.umber,.060,.112,.086,0,-.080,-.08,0,0,0,.010);
    addBox(g, poly, 0.05, 0.12, 0.06, 0, -0.09, 0.07, 0.25, 0, 0);
    addBox(g, poly, 0.058, 0.11, 0.17, 0, -0.015, 0.19);
    addBox(g, dark, 0.066, 0.13, 0.025, 0, -0.02, 0.285);
    muzzleZ = -0.54;
  } else if (isSniper) {
    const slim = id === 'ssg08';
    addBox(g, slim ? VM.oliveDark : VM.olive, slim ? 0.058 : 0.07, slim ? 0.085 : 0.105, slim ? 0.52 : 0.62, 0, 0.01, -0.1);
    addBox(g, slim ? VM.oliveDark : VM.olive, slim ? 0.058 : 0.068, slim ? 0.11 : 0.14, 0.3, 0, -0.015, 0.32);
    addBox(g, dark, slim ? 0.062 : 0.072, slim ? 0.12 : 0.15, 0.028, 0, -0.02, 0.48);
    addCyl(g, steel, slim ? 0.014 : 0.018, slim ? 0.015 : 0.019, slim ? 0.48 : 0.56, 0, 0.03, slim ? -0.62 : -0.72, Math.PI / 2, 0, 0, 10);
    addCyl(g, dark, slim ? 0.024 : 0.028, slim ? 0.024 : 0.028, 0.08, 0, 0.03, slim ? -0.88 : -1.02, Math.PI / 2, 0, 0, 10);
    addCyl(g, dark, slim ? 0.032 : 0.04, slim ? 0.032 : 0.04, slim ? 0.28 : 0.34, 0, 0.125, -0.1, Math.PI / 2, 0, 0, 12);
    addCyl(g, dark, slim ? 0.044 : 0.052, slim ? 0.034 : 0.042, 0.075, 0, 0.125, slim ? -0.27 : -0.31, Math.PI / 2, 0, 0, 12);
    addBox(g, dark, 0.024, 0.05, 0.03, 0, 0.085, -0.18);
    addBox(g, dark, 0.024, 0.05, 0.03, 0, 0.085, 0.01);
    addCyl(g, VM.steel, 0.01, 0.01, 0.085, 0.055, 0.025, 0.06, 0, 0, Math.PI / 2.5, 8);
    addBox(g, dark, slim ? 0.048 : 0.054, 0.09, 0.1, 0, -0.09, 0.0);
    addBox(g, poly, 0.045, 0.11, 0.055, 0, -0.09, 0.075, 0.25, 0, 0);
    muzzleZ = slim ? -0.93 : -1.08;
  } else {
    const isAK = id === 'ak47';
    const isFamas = id === 'famas';
    const isAug = id === 'aug';
    const isM4S = id === 'm4a1s';
    if (isFamas) {
      addBox(g, VM.olive, 0.066, 0.125, 0.54, 0, 0.02, -0.05);
      addBox(g, VM.tanDark, 0.058, 0.09, 0.19, 0, 0.015, -0.36);
      addBox(g, dark, 0.036, 0.03, 0.34, 0, 0.11, -0.1);
      addBox(g, dark, 0.04, 0.06, 0.04, 0, 0.085, 0.03);
      addBox(g, dark, 0.04, 0.06, 0.04, 0, 0.085, -0.24);
      addCyl(g, steel, 0.016, 0.016, 0.22, 0, 0.035, -0.52, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.024, 0.024, 0.075, 0, 0.035, -0.64, Math.PI / 2, 0, 0, 8);
      addBox(g, dark, 0.044, 0.18, 0.068, 0, -0.13, 0.12, 0.1, 0, 0);
      addBox(g, poly, 0.046, 0.11, 0.055, 0, -0.09, 0.02, 0.25, 0, 0);
      addBox(g, dark, 0.068, 0.135, 0.028, 0, 0.0, 0.29);
      muzzleZ = -0.69;
    } else if (isAug) {
      addBox(g, VM.olive, 0.07, 0.13, 0.54, 0, 0.02, -0.05);
      addBox(g, VM.oliveDark, 0.074, 0.05, 0.46, 0, -0.045, -0.04);
      addCyl(g, dark, 0.036, 0.036, 0.24, 0, 0.135, -0.07, Math.PI / 2, 0, 0, 10);
      addCyl(g, steel, 0.016, 0.016, 0.22, 0, 0.035, -0.46, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.024, 0.024, 0.08, 0, 0.035, -0.58, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.038, 0.1, 0.045, 0, -0.09, -0.27);
      addBox(g, dark, 0.044, 0.18, 0.068, 0, -0.13, 0.12, 0.1, 0, 0);
      addBox(g, poly, 0.046, 0.11, 0.055, 0, -0.09, 0.02, 0.25, 0, 0);
      addBox(g, VM.olive, 0.07, 0.13, 0.24, 0, 0.03, 0.22);
      addBox(g, dark, 0.076, 0.15, 0.028, 0, 0.02, 0.35);
      muzzleZ = -0.62;
    } else if (id === 'galil' || id === 'sg553') {
      // Contrasting open triangular tails and offset color panels are read at world distance.
      const sand=id==='galil', shell=sand?VM.tan:VM.olive, shade=sand?VM.tanDark:VM.oliveDark;
      addSculptBox(g,shell,.078,.094,.41,0,.026,-.105,0,0,0,.017);
      addSculptBox(g,shade,.064,.074,.20,0,.017,-.37,0,0,0,.015);
      addBox(g,dark,.061,.027,.37,0,.089,-.15);
      addSculptBox(g,poly,.050,.032,.26,0,.043,.24,0,0,0,.008);
      addSculptBox(g,poly,.057,.025,.245,0,-.020,.252,-.42,0,0,.007);
      addSculptBox(g,poly,.061,.108,.030,0,.005,.368,0,0,0,.007);
      addSculptBox(g,dark,.047,.18,.076,0,-.104,-.105,.23,0,0,.008);
      addSculptBox(g,poly,.047,.117,.057,0,-.085,.062,.28,0,0,.007);
      if(sand){
        addBox(g,poly,.034,.030,.11,0,.117,-.21);
        addCyl(g,steel,.017,.017,.28,0,.035,-.55,Math.PI/2,0,0,8);
        addCyl(g,steel,.025,.021,.075,0,.035,-.71,Math.PI/2,0,0,8);
      }else{
        addSculptBox(g,dark,.061,.069,.142,0,.130,-.06,0,0,0,.012);
        addBox(g,VM.enamel,.033,.041,.013,0,.131,-.132);
        addCyl(g,steel,.016,.016,.19,0,.035,-.51,Math.PI/2,0,0,8);
        addCyl(g,dark,.023,.023,.063,0,.035,-.615,Math.PI/2,0,0,8);
      }
      muzzleZ=sand?-.75:-.65;
    } else if (isAK) {
      addBox(g, steel, 0.062, 0.095, 0.42, 0, 0.025, -0.08);
      addBox(g, wood, 0.06, 0.085, 0.22, 0, 0.012, -0.38);
      addBox(g, wood, 0.056, 0.11, 0.22, 0, -0.015, 0.23);
      addCyl(g, steel, 0.017, 0.017, 0.3, 0, 0.035, -0.61, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.023, 0.023, 0.06, 0, 0.035, -0.78, Math.PI / 2, 0, 0, 8);
      addBox(g, dark, 0.036, 0.03, 0.06, 0, 0.09, 0.02);
      addBox(g, dark, 0.02, 0.055, 0.025, 0, 0.11, -0.42);
      addBox(g, steel, 0.044, 0.19, 0.07, 0, -0.12, -0.1, -0.35, 0, 0);
      addBox(g, steel, 0.044, 0.13, 0.066, 0, -0.2, 0.02, -0.55, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.055, 0, -0.085, 0.075, 0.25, 0, 0);
      muzzleZ = -0.82;
    } else {
      addBox(g, isM4S ? VM.metalDark : VM.metal, 0.064, 0.095, 0.3, 0, 0.025, -0.05);
      addBox(g, poly, 0.066, 0.078, 0.26, 0, 0.022, -0.31);
      addBox(g, dark, 0.056, 0.02, 0.24, 0, 0.068, -0.31);
      if (!isM4S) {
        addBox(g, dark, 0.036, 0.03, 0.28, 0, 0.115, -0.07);
        addBox(g, dark, 0.042, 0.055, 0.045, 0, 0.085, 0.02);
        addBox(g, dark, 0.042, 0.055, 0.04, 0, 0.085, -0.19);
      } else {
        addBox(g, dark, 0.03, 0.02, 0.24, 0, 0.105, -0.07);
        addBox(g, dark, 0.034, 0.04, 0.03, 0, 0.12, -0.19);
      }
      addCyl(g, steel, 0.016, 0.016, 0.2, 0, 0.035, -0.52, Math.PI / 2, 0, 0, 8);
      if (isM4S) addSuppressor(g, 0, 0.035, -0.75, 0.03, 0.24, steel);
      else addCyl(g, dark, 0.024, 0.022, 0.075, 0, 0.035, -0.66, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.058, 0.105, 0.19, 0, -0.005, 0.29);
      addBox(g, dark, 0.064, 0.125, 0.028, 0, -0.01, 0.385);
      addBox(g, poly, 0.052, 0.045, 0.16, 0, 0.045, 0.28);
      addBox(g, steel, isM4S ? 0.042 : 0.046, isM4S ? 0.15 : 0.18, 0.07, 0, -0.125, -0.09, -0.12, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.055, 0, -0.085, 0.075, 0.28, 0, 0);
      muzzleZ = isM4S ? -0.89 : -0.7;
    }
  }
  const emblem=['ak47','galil','mac10','glock','mag7'].includes(id)?VM.umber:VM.enamel;
  if(WEAPONS[id]?.kind==='gun') {
    const main=g.children.find(o=>o.isMesh&&o.geometry.type==='BoxGeometry'&&o.geometry.parameters.depth>.19);
    if(main){
      const d=main.geometry.parameters;
      for(const sign of [-1,1])addSculptBox(g,emblem,.008,.026,d.depth*.42,main.position.x+sign*(d.width/2+.002),main.position.y,main.position.z,0,0,0,.002);
    }
  }
  bevelBoxSurfaces(g,.008);collapseGroup(g);
  return { group: g, muzzle: new THREE.Vector3(0, muzzleY, muzzleZ) };
}

/* ============================================================
   BOT HUMANOIDS
   ============================================================ */
// The uniform tells faction; subdued kit silhouettes tell the actual job.
const BOT_ROLE_VISUAL=Object.freeze({
  entry:'entry',splitLead:'entry',support:'support',escort:'support',rear:'support',trade:'support',
  anchor:'anchor',rotator:'anchor',scout:'scout',flank:'scout',carrier:'support'
});
const BOT_ROLE_ASSETS=new Map();
const BOT_EMPTY_ROLE_GEOMETRY=new THREE.BufferGeometry();
function botRoleAsset(team,role){
  const key=team+':'+role;
  if(BOT_ROLE_ASSETS.has(key))return BOT_ROLE_ASSETS.get(key);
  const g=new THREE.Group(),isCT=team===CT;
  const gear=new THREE.MeshStandardMaterial({color:isCT?0x34414a:0x4b4137});
  const cloth=new THREE.MeshStandardMaterial({color:isCT?0x587182:0x92684c});
  const trim=new THREE.MeshStandardMaterial({color:isCT?0xa4b4a7:0xc1a780});
  const shell=new THREE.MeshStandardMaterial({color:isCT?0x20282d:0x342c24});
  const dull=new THREE.MeshStandardMaterial({color:isCT?0x788e94:0xac8a65});
  function tab(w,h,x,y,z,rz=0){addSculptBox(g,trim,w,h,.015,x,y,z,0,0,rz,.003);}
  if(role==='entry'){
    // Broad one-sided breaker pauldron is readable against the opposing shoulder.
    addSculptBox(g,gear,.230,.115,.218,-.340,1.478,-.018,-.07,-.10,-.25,.029);
    addSculptBox(g,shell,.196,.059,.236,-.345,1.522,-.006,-.08,-.07,-.24,.017);
    addSculptBox(g,dull,.166,.027,.029,-.345,1.493,-.130,0,-.08,-.25,.007);
    tab(.111,.032,-.122,1.348,-.253,.36);
  }else if(role==='support'){
    // Taller fabric radio wallet, short angled stub and divided front organizer.
    addSculptBox(g,cloth,.179,.251,.106,.104,1.383,.315,.12,-.07,-.11,.028);
    addSculptBox(g,shell,.171,.061,.110,.104,1.464,.329,.13,-.06,-.11,.013);
    addCyl(g,shell,.010,.014,.229,.165,1.585,.335,.17,0,-.24,6);
    addCyl(g,dull,.014,.014,.032,.192,1.688,.351,.17,0,-.24,6);
    for(const x of [-.141,-.055,.031]){
      addSculptBox(g,gear,.064,.138,.074,x,1.214,-.223,0,0,.04,.012);
      tab(.040,.017,x,1.243,-.265,.04);
    }
  }else if(role==='anchor'){
    // Low square shoulders and stacked panel, visually planted rather than top-heavy.
    for(const x of [-.285,.285])addSculptBox(g,gear,.146,.093,.20,x,1.478,.035,0,0,x*-.4,.022);
    addSculptBox(g,gear,.263,.208,.086,0,1.164,-.211,0,0,0,.027);
    addSculptBox(g,dull,.264,.066,.036,0,1.212,-.252,0,0,0,.010);
    for(const x of [-.046,.046])tab(.022,.035,x,1.218,-.276);
    addSculptBox(g,shell,.252,.075,.082,0,1.112,.340,0,0,0,.013);
  }else if(role==='scout'){
    // Low-profile asymmetric ear cup and compact diagonal harness, not a bulky pack.
    addSculptBox(g,shell,.071,.101,.116,.162,1.681,-.022,-.07,.08,.15,.027);
    addSculptBox(g,dull,.024,.059,.066,.200,1.685,-.023,-.07,.08,.15,.007);
    addSculptBox(g,shell,.023,.026,.119,.182,1.630,-.081,.27,-.06,.11,.004);
    addSculptBox(g,gear,.078,.347,.036,-.050,1.324,-.218,-.11,.09,-.59,.012);
    tab(.079,.030,-.055,1.306,-.244,-.59);
    addSculptBox(g,cloth,.103,.133,.082,-.197,1.165,.315,-.13,.13,.29,.016);
  }else if(role==='carrier'){
    // Harness only while the objective is actually held; its case remains the existing pack.
    for(const x of [-.151,.151]){
      addSculptBox(g,gear,.051,.306,.046,x,1.354,-.211,.10,0,x*.65,.007);
      tab(.045,.047,x,1.403,-.239,x*.65);
      addSculptBox(g,cloth,.074,.073,.348,x,1.508,.010,-.11,0,0,.013);
    }
    tab(.115,.024,0,1.289,-.233);
  }
  collapseGroup(g);
  const geo=g.children.find(o=>o.isMesh).geometry;
  for(const m of [gear,cloth,trim,shell,dull])m.dispose();
  BOT_ROLE_ASSETS.set(key,geo);
  return geo;
}
function setBotRoleVisual(mesh,role,hasObjective=false){
  if(!mesh?.roleKit)return;
  const visual=hasObjective?'carrier':Object.hasOwn(BOT_ROLE_VISUAL,role)?BOT_ROLE_VISUAL[role]:'';
  if(mesh.roleVisual===visual)return;
  mesh.roleVisual=visual;
  if(!visual){mesh.roleKit.visible=false;return;}
  mesh.roleKit.geometry=botRoleAsset(mesh.team,visual);
  mesh.roleKit.visible=true;
}

function createBotMesh(team, weaponId, variant = 0) {
  const C = (BOT_PALETTES[team] && BOT_PALETTES[team][variant % BOT_PALETTES[team].length]) || BOT_COLORS[team];
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const body = new THREE.Group();
  const isCT=team===CT;
  const matPrimary = new THREE.MeshStandardMaterial({ color: new THREE.Color(C.primary).lerp(new THREE.Color(isCT?0x38596d:0x9b613e),.56), roughness: .9 });
  const matSecondary = new THREE.MeshStandardMaterial({ color: C.secondary, roughness: 0.88 });
  const matAccent = new THREE.MeshStandardMaterial({ color: isCT?0x79bdcc:0xe8a662, roughness: .78 });
  const matSkin = new THREE.MeshStandardMaterial({ color: C.skin, roughness: 0.8 });
  const matGear = new THREE.MeshStandardMaterial({ color: C.gear, roughness: 0.8 });
  const matGearDark = new THREE.MeshStandardMaterial({ color: 0x2b2f2c, roughness: 0.85 });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.9 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.95 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 });
  const matPad = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.75 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x7a8288, roughness: 0.4, metalness: 0.5 });
  const matCloth = new THREE.MeshStandardMaterial({ color: isCT?0x314b5e:0xb57950, roughness: .96 });
  const matVisor = new THREE.MeshStandardMaterial({ color: isCT?0x61aebf:0xbd8951, roughness: .72 });
  const matMark = new THREE.MeshStandardMaterial({ color: isCT?0xc2dfdf:0xf2d2a8, roughness: .9 });

  // ---- legs ----
  const legL = new THREE.Group(); legL.position.set(-0.15, 0.9, 0);
  const legR = new THREE.Group(); legR.position.set(0.15, 0.9, 0);
  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    addBox(leg, matSecondary, 0.2, 0.44, 0.24, 0, -0.22, 0);
    addBox(leg, matPrimary, 0.185, 0.4, 0.22, 0, -0.62, 0);
    addBox(leg, matPad, 0.2, 0.13, 0.08, 0, -0.44, -0.13);
    addBox(leg, matPad, 0.16, 0.025, 0.05, 0, -0.4, -0.175);
    addBox(leg, matDark, 0.19, 0.11, 0.24, 0, -0.83, 0.01);
    addBox(leg, matSole, 0.2, 0.045, 0.34, 0, -0.885, -0.05);
    addBox(leg, matBoot, 0.2, 0.14, 0.33, 0, -0.805, -0.05);
    addBox(leg, matBoot, 0.17, 0.05, 0.09, 0, -0.755, -0.175);
    addBox(leg, matSecondary, 0.07, 0.13, 0.2, side * 0.11, -0.27, 0.0);
  }
  if (team === CT) {
    addBox(legR, matDark, 0.07, 0.18, 0.1, 0.14, -0.2, -0.01);
    addBox(legR, matPad, 0.075, 0.035, 0.21, 0.05, -0.1, 0.01);
    addBox(legR, matPad, 0.075, 0.03, 0.21, 0.05, -0.28, 0.01);
  } else {
    addBox(legL, matGear, 0.07, 0.16, 0.17, -0.1, -0.28, 0.03);
    addBox(legL, matDark, 0.075, 0.03, 0.2, -0.08, -0.2, 0.02);
  }
  for(const leg of [legL,legR]) {
    addSculptBox(leg,matGear,.168,.104,.100,0,-.452,-.124,.1,0,0,.014);
    addBox(leg,matAccent,.125,.013,.014,0,-.44,-.180);
    addSculptBox(leg,matPad,.168,.054,.12,0,-.771,-.073,-.18,0,0,.012);
    bevelBoxSurfaces(leg,.011);
  }
  collapseGroup(legL); collapseGroup(legR);
  tilt.add(legL); tilt.add(legR);

  // ---- hips / belt ----
  addBox(body, matSecondary, 0.48, 0.2, 0.29, 0, 0.9, 0);
  addBox(body, matDark, 0.52, 0.085, 0.32, 0, 0.98, 0);
  addBox(body, matMetal, 0.075, 0.06, 0.025, 0, 0.98, -0.168);
  addBox(body, matGear, 0.11, 0.15, 0.09, 0.21, 0.95, 0.08, 0, 0.2, 0);
  addBox(body, matGear, 0.1, 0.13, 0.08, -0.22, 0.96, 0.04, 0, -0.15, 0);
  addBox(body, matDark, 0.16, 0.15, 0.07, 0, 0.95, 0.16);

  // ---- torso ----
  addBox(body, matPrimary, 0.5, 0.44, 0.28, 0, 1.25, 0);
  addBox(body, matSecondary, 0.53, 0.32, 0.33, 0, 1.28, -0.012);
  addBox(body, matGearDark, 0.4, 0.19, 0.345, 0, 1.27, -0.02);
  for (let i = 0; i < 3; i++) {
    addBox(body, matGear, 0.115, 0.15, 0.075, -0.145 + i * 0.145, 1.08, -0.2);
    addBox(body, matGearDark, 0.12, 0.032, 0.08, -0.145 + i * 0.145, 1.155, -0.2);
  }
  addBox(body, matGear, 0.15, 0.1, 0.05, 0.17, 1.36, -0.185, 0.1, 0, 0);
  addBox(body, matDark, 0.04, 0.09, 0.04, 0.19, 1.45, -0.16);
  addBox(body, matMetal, 0.015, 0.24, 0.015, 0.2, 1.58, 0.25, 0, 0, 0.08);
  addBox(body, matGear, 0.07, 0.36, 0.3, -0.16, 1.38, 0.02, 0.12, 0, 0);
  addBox(body, matGear, 0.07, 0.36, 0.3, 0.16, 1.38, 0.02, 0.12, 0, 0);
  addBox(body, matPrimary, 0.64, 0.14, 0.25, 0, 1.46, 0);
  addSphere(body, matGear, 0.105, -0.33, 1.45, 0, 1.15, 0.8, 1.25, 10);
  addSphere(body, matGear, 0.105, 0.33, 1.45, 0, 1.15, 0.8, 1.25, 10);
  addBox(body, matAccent, 0.19, 0.05, 0.3, team === CT ? -0.33 : 0.33, 1.46, 0);
  addCyl(body, matSecondary, 0.095, 0.11, 0.08, 0, 1.52, 0, 0, 0, 0, 10);
  addBox(body, matGear, 0.36, 0.38, 0.16, 0, 1.23, 0.22);
  addBox(body, matGearDark, 0.3, 0.1, 0.17, 0, 1.1, 0.23);
  addBox(body, matAccent, 0.31, 0.045, 0.18, 0, 1.36, 0.225);
  addBox(body, matGear, 0.26, 0.09, 0.08, 0, 1.46, 0.23);
  if (team === TT) addCyl(body, matGear, 0.085, 0.085, 0.34, 0, 1.53, 0.2, 0, 0, Math.PI / 2, 10);
  else addCyl(body, matDark, 0.05, 0.05, 0.32, 0, 1.26, 0.31, 0, 0, Math.PI / 2, 10);
  addBox(body, matSecondary, 0.2, 0.14, 0.06, 0, 1.14, 0.33);

  // The two teams read by shape rather than color alone: hex armor vs. broad asymmetrical
  // travel wraps. Sizes stay within the existing visual/gameplay silhouette.
  if(isCT){
    addSculptBox(body,matGear,.405,.186,.09,0,1.291,-.173,-.11,0,0,.025);
    addSculptBox(body,matMark,.105,.049,.011,-.09,1.33,-.224,0,0,0,.004);
    addBox(body,matAccent,.013,.024,.004,-.093,1.33,-.232);
    for(const d of [-1,1])addSculptBox(body,matPad,.107,.114,.24,d*.283,1.456,.007,0,0,d*.19,.021);
  } else {
    addSculptBox(body,matCloth,.43,.108,.344,-.011,1.409,.004,-.09,0,-.06,.022);
    addSculptBox(body,matAccent,.096,.32,.033,.053,1.225,-.19,0,-.1,-.56,.013);
    addSculptBox(body,matCloth,.100,.26,.074,-.156,1.295,.306,-.10,0,-.12,.012);
    addSculptBox(body,matMark,.152,.04,.014,.033,1.43,-.169,0,0,-.05,.005);
  }

  // ---- head ----
  const head = new THREE.Group(); head.position.set(0, 1.66, 0);
  addCyl(head, matSkin, 0.07, 0.082, 0.1, 0, -0.12, 0, 0, 0, 0, 10);
  addTorus(head, matCloth, 0.085, 0.032, 0, -0.1, 0, Math.PI / 2, 0, 0, 14);
  addSphere(head, matSkin, 0.152, 0, 0.0, 0, 1, 1.08, 1, 14);
  addBox(head, matSkin, 0.042, 0.055, 0.045, 0, -0.015, -0.15, 0.15, 0, 0);
  addSphere(head, matSkin, 0.035, -0.15, 0.0, 0.01, 0.5, 1, 0.8, 8);
  addSphere(head, matSkin, 0.035, 0.15, 0.0, 0.01, 0.5, 1, 0.8, 8);
  if(isCT){
    addSculptBox(head,matGear,.320,.181,.307,0,.066,.016,0,0,0,.040);
    addSculptBox(head,matPad,.335,.054,.308,0,.067,-.006,0,0,0,.021);
    addSculptBox(head,matDark,.269,.110,.104,0,.014,-.126,.11,0,0,.022);
    addSculptBox(head,matVisor,.245,.059,.021,0,.032,-.183,.18,0,0,.007);
    addBox(head,matMark,.082,.009,.006,-.044,.048,-.194,.18,0,.02);
    addSculptBox(head,matDark,.242,.093,.129,0,-.054,-.095,.14,0,0,.022);
    addSculptBox(head,matMetal,.088,.062,.029,0,-.059,-.169,.14,0,0,.010);
    for(const d of [-1,1]){
      addSculptBox(head,matGearDark,.059,.118,.131,d*.158,.004,.026,0,d*.07,0,.018);
      addBox(head,matAccent,.010,.030,.069,d*.191,.032,-.005,0,d*.07,0);
    }
    if(variant%2===1)addCyl(head,matMetal,.007,.007,.103,-.173,-.034,-.116,.61,0,-.13,6);
  }else{
    addSphere(head,matCloth,.169,0,.027,.005,1.025,.92,1.05,12);
    addSculptBox(head,matCloth,.294,.047,.166,-.008,.095,-.094,.13,-.08,.13,.013);
    addSculptBox(head,matGearDark,.237,.050,.073,0,.020,-.135,.1,0,0,.008);
    for(const d of [-1,1])addSculptBox(head,matVisor,.082,.031,.012,d*.054,.022,-.177,.12,d*.06,0,.003);
    addSculptBox(head,matCloth,.287,.111,.156,-.006,-.061,-.079,.16,-.09,-.07,.019);
    addSculptBox(head,matAccent,.223,.025,.017,-.002,-.078,-.162,.15,0,.08,.004);
    addSculptBox(head,matAccent,.096,.087,.061,.121,-.046,.074,0,.15,.32,.011);
    addSculptBox(head,matCloth,.094,.149,.066,.102,-.118,.112,.19,.09,.24,.012);
    if(variant===2)addCyl(head,matGear,.159,.152,.026,0,.124,.003,0,0,0,10);
  }
  // Shared color remains secondary at range: outline and rear panel shape carry the team read.
  if(isCT){
    for(const side of [-1,1]){
      addSculptBox(body,matGear,.147,.085,.248,side*.326,1.505,.031,0,0,-side*.21,.024);
      addSculptBox(body,matAccent,.106,.027,.177,side*.339,1.552,.035,0,0,-side*.19,.007);
    }
    addSculptBox(head,matGear,.278,.096,.079,0,.072,.150,.08,0,0,.027);
    addSculptBox(head,matMark,.149,.029,.016,0,.075,.188,.08,0,0,.005);
    addSculptBox(body,matGear,.285,.126,.036,0,1.288,.325,0,0,0,.012);
    addSculptBox(body,matMark,.210,.038,.010,0,1.303,.348,0,0,0,.004);
  }else{
    addSculptBox(head,matCloth,.108,.086,.095,.116,.049,.125,.16,.05,-.34,.020);
    addSculptBox(body,matCloth,.108,.254,.063,.151,1.389,.251,.28,-.13,-.26,.016);
    addSculptBox(body,matAccent,.084,.183,.043,.108,1.276,.310,.27,-.13,-.27,.010);
    addSculptBox(body,matGear,.057,.225,.033,-.067,1.243,.325,.12,0,.57,.008);
    addSculptBox(body,matMark,.074,.070,.012,-.117,1.186,.349,.10,0,.79,.008);
  }
  body.add(head);

  bevelBoxSurfaces(body,.012);
  collapseGroup(body);
  tilt.add(body);

  // ---- arms ----
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.355, 1.42, 0);
    addBox(arm, matPrimary, 0.155, 0.33, 0.18, 0, -0.165, 0);
    addSphere(arm, matGear, 0.102, 0, -0.33, 0, 1.05, 0.85, 1.15, 10);
    const fore = new THREE.Group();
    fore.position.set(0, -0.34, 0);
    addBox(fore, matPrimary, 0.135, 0.31, 0.155, 0, -0.155, 0);
    addBox(fore, matPad, 0.142, 0.055, 0.162, 0, -0.06, 0);
    addBox(fore, matSecondary, 0.14, 0.1, 0.16, 0, -0.31, 0);
    addBox(fore, matDark, 0.11, 0.1, 0.12, 0, -0.39, -0.01);
    for (let i = 0; i < 3; i++) addBox(fore, matPad, 0.026, 0.06, 0.04, -0.03 + i * 0.03, -0.42, -0.065, 0.35, 0, 0);
    arm.add(fore);
    if (side < 0) addBox(arm, matAccent, 0.162, 0.06, 0.188, 0, -0.14, 0);
    return arm;
  };
  const armL = makeArm(-1), armR = makeArm(1);
  bevelBoxSurfaces(armL,.009);bevelBoxSurfaces(armR,.009);
  collapseGroup(armL); collapseGroup(armR);
  armR.rotation.set(-1.12, 0.08, 0.2);
  armL.rotation.set(-1.28, -0.1, -0.5);
  tilt.add(armL); tilt.add(armR);

  // ---- weapon ----
  const isPistol = ['usp', 'p250', 'fiveseven', 'deagle', 'glock'].includes(weaponId);
  const gun = createWorldGun(weaponId);
  gun.group.position.set(0.19, 1.29, -0.34);
  tilt.add(gun.group);
  addBox(gun.group, matPad, 0.085, 0.095, 0.11, 0.005, -0.09, 0.075, 0.28, 0, 0);
  addBox(gun.group, matPad, 0.085, 0.085, 0.11, -0.005, -0.06, isPistol ? 0.02 : -0.26, 0.1, 0, 0.5);
  if (!isPistol) addBox(gun.group, matAccent, 0.06, 0.03, 0.07, -0.005, 0.0, -0.26, 0, 0, 0);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flare, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a }));
  flash.position.copy(gun.muzzle).add(new THREE.Vector3(0, 0, -0.05));
  flash.scale.set(0.7, 0.7, 0.7);
  flash.visible = false;
  gun.group.add(flash);
  collapseGroup(gun.group);
  const pack = new THREE.Group();
  addSculptBox(pack,matDark,.298,.208,.102,0,0,0,0,0,0,.022);
  addSculptBox(pack,matGear,.202,.093,.048,-.006,.017,.058,0,0,0,.010);
  addSculptBox(pack,matGearDark,.090,.059,.027,.011,-.055,.061,0,0,0,.007);
  for(const x of [-.117,.117]){
    addSculptBox(pack,matCloth,.038,.202,.025,x,0,.053,0,0,0,.005);
    addSculptBox(pack,matMark,.040,.048,.016,x,.048,.069,0,0,0,.003);
  }
  const led=addBox(pack,new THREE.MeshStandardMaterial({color:0xd45f44,emissive:0xa83828,emissiveIntensity:.65}),.025,.026,.018,.063,.048,.076);
  addSculptBox(pack,matPad,.171,.043,.041,0,.107,.005,0,0,0,.009);
  led.userData.skipMerge = true;
  collapseGroup(pack);
  pack.position.set(0, 1.22, 0.37);
  pack.visible = false;
  tilt.add(pack);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const roleKit=new THREE.Mesh(BOT_EMPTY_ROLE_GEOMETRY,BOT_BAKE_MAT);
  roleKit.name='role-kit';
  roleKit.visible=false;
  tilt.add(roleKit);
  return { root, tilt, legL, legR, armL, armR, head, team, roleKit, roleVisual:'', gun: gun.group, muzzle: gun.muzzle, flash, pack, led, materials: { matPrimary, matSecondary, matAccent }, armLBase: { x: -1.28, y: -0.1, z: -0.5 }, armRBase: { x: -1.12, y: 0.08, z: 0.2 } };
}

/* ---------- bomb prop ---------- */
function createBombMesh() {
  // A clearly fictional objective transponder. No wiring diagram / real-world assembly detail.
  const g=new THREE.Group();
  const caseMat=new THREE.MeshStandardMaterial({color:0x343d40,roughness:.75});
  const guard=new THREE.MeshStandardMaterial({color:0xe69248,roughness:.52});
  const panel=new THREE.MeshStandardMaterial({color:0x162b31,roughness:.34});
  const arrows=new THREE.MeshStandardMaterial({color:0xe9bc80,roughness:.8});
  addSculptBox(g,caseMat,.42,.145,.27,0,.073,0,0,0,0,.029);
  addSculptBox(g,panel,.286,.035,.187,0,.146,0,0,0,0,.012);
  addSculptBox(g,guard,.093,.090,.235,-.169,.075,0,0,0,0,.016);
  addSculptBox(g,guard,.093,.090,.235,.169,.075,0,0,0,0,.016);
  for(const d of [-1,1]){
    addBox(g,arrows,.095,.003,.013,d*.08,.165,-.045,0,d*.46,0);
    addBox(g,arrows,.095,.003,.013,d*.08,.165,.039,0,-d*.46,0);
  }
  addSculptBox(g,caseMat,.11,.019,.071,0,.164,.049,0,0,0,.005);
  const ledMat=new THREE.MeshStandardMaterial({color:0xff2a1a,emissive:0xff2a1a,emissiveIntensity:2.4});
  const led=addCyl(g,ledMat,.033,.034,.017,0,.180,-.041,0,0,0,12);
  led.userData.skipMerge=true;
  collapseGroup(g);
  const glowMat=new THREE.SpriteMaterial({map:TEX.glow,color:0xff3b22,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending});
  const glow=new THREE.Sprite(glowMat);
  glow.position.set(0,.19,-.042);glow.scale.set(.59,.59,1);g.add(glow);
  Object.assign(g.userData,{led,ledMat,ledGlow:glow,glowMat});
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  g.scale.setScalar(1.35);
  return g;
}

/* ---------- palm tree ---------- */
const PALM_CROWN_MAT=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93,side:THREE.DoubleSide});
function createPalm(x,z,height=9.5,scale=1){
  const g=new THREE.Group(), stem=new THREE.Group();g.position.set(x,0,z);
  // Coordinate seed keeps skyline silhouettes independent from spawn/gameplay RNG.
  let seed=Math.imul(Math.round(x*23)^37199,0x45d9f3b)^Math.round(z*47);
  function rnd(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;}
  const bark=new THREE.MeshStandardMaterial({color:0x7f5f45,roughness:.96});
  const scar=new THREE.MeshStandardMaterial({color:0xab8059,roughness:.95});
  const crown=new THREE.MeshStandardMaterial({color:0x627349,roughness:.9});
  const leanX=(rnd()-.5)*1.50*scale,leanZ=(rnd()-.5)*1.25*scale;
  let last=new THREE.Vector3();
  for(let i=1;i<=12;i++){
    const t=i/12,p=new THREE.Vector3(leanX*t*t,height*t,leanZ*t*t);
    const d=p.clone().sub(last), m=addCyl(stem,bark,(.23-.115*t)*scale,(.245-.115*t)*scale,d.length()+.015,
      (p.x+last.x)*.5,(p.y+last.y)*.5,(p.z+last.z)*.5,0,0,0,7);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
    if(i<12)addCyl(stem,scar,(.243-.115*t)*scale,(.267-.115*t)*scale,.069*scale,p.x,p.y,p.z,0,0,0,7);
    last=p;
  }
  addCyl(stem,crown,.225*scale,.137*scale,.49*scale,last.x,last.y-.11*scale,last.z,0,0,0,8);
  collapseGroup(stem);g.add(stem);
  const vertices=[],colors=[];
  const color=new THREE.Color(),dark=new THREE.Color(0x3a593f),lit=new THREE.Color(0x81975c),rib=new THREE.Color(0xa0a16b);
  function tri(a,b,c,ca,cb,cc){vertices.push(...a,...b,...c);colors.push(ca.r,ca.g,ca.b,cb.r,cb.g,cb.b,cc.r,cc.g,cc.b);}
  const spin=rnd()*Math.PI*2;
  for(let tier=0;tier<2;tier++){
    const count=tier?5:8, leaves=tier?6:8;
    for(let f=0;f<count;f++){
      const a=spin+f*2*Math.PI/count+tier*.42+(rnd()-.5)*.21,ux=Math.cos(a),uz=Math.sin(a),sx=-uz,sz=ux;
      const reach=(tier?1.9:3.10)+rnd()*.40, arch=tier?1.92:1.26, fall=tier?.70:2.32;
      const h=(tier?.12:0)*scale;
      function at(t,side=0,lift=0){return[last.x+(ux*t*reach+sx*side)*scale,last.y+h+(arch*t-fall*t*t+lift)*scale,last.z+(uz*t*reach+sz*side)*scale];}
      // Folded tapered leaflets with real gaps (not large rectangular ribbons).
      for(let l=0;l<leaves;l++){
        const t=.14+l*.775/leaves,span=(tier?.39:.53)*Math.sin((.18+t*.82)*Math.PI)+.05;
        const c=color.copy(dark).lerp(lit,.29+rnd()*.61).clone();
        for(const side of [-1,1]){
          const root=at(t),shoulder=at(t+.109,side*span*.53,.032),tip=at(t+.205,side*span,-.067),next=at(t+.076);
          tri(root,shoulder,tip,c,c,lit);tri(root,tip,next,dark,c,c);
        }
      }
      for(let j=0;j<8;j++){
        const t=j/8,u=(j+1)/8,w=.045*(1-t)+.008,n=.045*(1-u)+.008;
        tri(at(t,-w),at(t,w),at(u,-n),dark,rib,dark);
        tri(at(t,w),at(u,n),at(u,-n),rib,rib,dark);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();g.add(new THREE.Mesh(geo,PALM_CROWN_MAT));
  g.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  return g;
}

/* ============================================================
   WORLD PROPS (market stall, fountain, barrels, lanterns)
   ============================================================ */
function createMarketStall(alongZ, variant = 0) {
  // Authored in local coordinates and rotated once; same 3.72 × 1.86 × 1.55 collision envelope.
  const g=new THREE.Group(), W=3.68,D=1.82;
  const frame=variant?VM.umber:VM.enamel;
  const aged=new THREE.MeshStandardMaterial({color:0x745439,roughness:.86});
  const finish=new THREE.MeshStandardMaterial({color:0xaf8155,roughness:.82});
  const fabric=new THREE.MeshStandardMaterial({color:variant?0xab6447:0x437e83,roughness:.96});
  const stitch=new THREE.MeshStandardMaterial({color:0xe3cca0,roughness:.96});
  for(const x of [-1.69,1.69])for(const z of [-.76,.76])
    addSculptBox(g,aged,.19,.98,.18,x,.49,z,0,0,0,.035);
  addSculptBox(g,finish,W,.108,D,0,.985,0,0,0,0,.026);
  addSculptBox(g,aged,3.44,.74,1.51,0,.49,0,0,0,0,.030);
  for(const z of [-.796,.796]){
    addSculptBox(g,frame,3.24,.51,.097,0,.56,z,0,0,0,.033);
    for(let x=-1.3;x<1.5;x+=.26)addBox(g,aged,.028,.49,.012,x,.54,z+Math.sign(z)*.056);
    addBox(g,stitch,3.19,.035,.012,0,.738,z+Math.sign(z)*.057);
  }
  for(const d of [-1,1]){
    const x=d*1.20;
    addSculptBox(g,aged,.87,.15,1.04,x,1.11,0,0,d*.07,0,.018);
    for(let j=0;j<4;j++){
      const col=j%2===0?fabric:stitch;
      addSculptBox(g,col,.18,.26,.64,x+(j-1.5)*.176,1.28,-.03,0,d*.07,d*.035,.025);
    }
  }
  addSculptBox(g,frame,.53,.28,.71,.02,1.185,.14,0,.13,0,.048);
  addSculptBox(g,stitch,.50,.032,.63,.02,1.337,.14,0,.13,0,.012);
  addSculptBox(g,stitch,.46,.093,.028,0,.52,.858,0,0,0,.004);
  addBox(g,frame,.270,.024,.006,0,.52,.877);
  for(const x of [-.17,.17])addBox(g,aged,.030,.037,.007,x,.52,.879);
  batchViewModel(g);
  g.rotation.y=alongZ?Math.PI/2:0;
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

function createFountainProp() {
  const g=new THREE.Group();
  const stone=new THREE.MeshStandardMaterial({color:0xcab394,roughness:.92});
  const cut=new THREE.MeshStandardMaterial({color:0xe4c7a0,roughness:.88});
  const dark=new THREE.MeshStandardMaterial({color:0x705b46,roughness:.92});
  const tile=new THREE.MeshStandardMaterial({color:0x427e83,roughness:.60});
  const copper=new THREE.MeshStandardMaterial({color:0xa57448,roughness:.52,metalness:.36});
  const water=new THREE.MeshStandardMaterial({color:0x2a727d,roughness:.18,metalness:.35,emissive:0x163943,emissiveIntensity:.38});
  addCyl(g,dark,2.07,2.1,.17,0,.085,0,0,0,0,16);
  addCyl(g,stone,2.00,2.05,.65,0,.48,0,0,0,0,16);
  addCyl(g,tile,2.01,2.01,.090,0,.713,0,0,0,0,24);
  addCyl(g,cut,2.09,2.03,.142,0,.891,0,0,0,0,20);
  addCyl(g,water,1.85,1.84,.030,0,.962,0,0,0,0,24);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    addSculptBox(g,i%2!==0?tile:cut,.19,.123,.022,1.997*Math.sin(a),.67,1.997*Math.cos(a),0,a,0,.004);
  }
  addCyl(g,stone,.68,.75,.18,0,1.07,0,0,0,0,8);
  addCyl(g,cut,.37,.53,.69,0,1.485,0,0,0,0,8);
  addCyl(g,tile,.66,.35,.19,0,1.88,0,0,0,0,12);
  addCyl(g,water,.53,.53,.026,0,1.99,0,0,0,0,24);
  addCyl(g,copper,.144,.225,.47,0,2.225,0,0,0,0,8);
  addSphere(g,copper,.18,0,2.43,0,1,.78,1,10);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    addCyl(g,copper,.047,.053,.22,.15*Math.sin(a),2.26,.15*Math.cos(a),Math.PI/2,a,0,8);
  }
  const ripple=new THREE.MeshBasicMaterial({color:0xb8e3df,transparent:true,opacity:.28,depthWrite:false,side:THREE.DoubleSide});
  for(let i=0;i<2;i++){
    const m=new THREE.Mesh(new THREE.RingGeometry(.82+i*.48,.845+i*.48,24),ripple);
    m.rotation.x=-Math.PI/2;m.position.y=.981;g.add(m);
  }
  batchViewModel(g);
  g.traverse(o=>{if(o.isMesh){o.castShadow=!o.material.transparent;o.receiveShadow=!o.material.transparent;}});
  return g;
}

function createBarrelProp(x, z, color = 0x3d5068) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.35 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x6e4a32, roughness: 0.75, metalness: 0.2 });
  addCyl(g, mat, 0.32, 0.32, 0.9, 0, 0.45, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.335, 0.335, 0.05, 0, 0.2, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.335, 0.335, 0.05, 0, 0.7, 0, 0, 0, 0, 14);
  addCyl(g, mat, 0.3, 0.3, 0.03, 0, 0.905, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.06, 0.06, 0.03, 0.12, 0.925, 0.05, 0, 0, 0, 8);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createLanternString(x1,z1,x2,z2,y,count=9,sag=.55){
  const g=new THREE.Group(), merger=new MeshMerger();
  const wire=new THREE.MeshStandardMaterial({color:0x49392c,roughness:.86});
  const frame=new THREE.MeshStandardMaterial({color:0x835a38,metalness:.43,roughness:.53});
  const glass=new THREE.MeshStandardMaterial({color:0xf5b872,emissive:0xca722f,emissiveIntensity:.62,roughness:.45});
  const accent=new THREE.MeshStandardMaterial({color:0x44737a,metalness:.30,roughness:.5});
  let prev;
  const up=new THREE.Vector3(0,1,0);
  for(let i=0;i<=count;i++){
    const t=i/count,x=lerp(x1,x2,t),z=lerp(z1,z2,t),yy=y-Math.sin(Math.PI*t)*sag;
    const p=new THREE.Vector3(x,yy,z);
    if(prev){
      const d=p.clone().sub(prev), geo=new THREE.CylinderGeometry(.012,.012,d.length(),5);
      const q=new THREE.Quaternion().setFromUnitVectors(up,d.clone().normalize());
      merger.add(geo,wire,new THREE.Matrix4().compose(prev.clone().addScaledVector(d,.5),q,new THREE.Vector3(1,1,1)));
      geo.dispose();
    }
    prev=p;
    if(i===0||i===count)continue;
    const a=Math.PI/6+(i%2)*.24;
    merger.addGeo(new THREE.CylinderGeometry(.025,.031,.066,6),wire,x,yy-.038,z);
    merger.addGeo(new THREE.CylinderGeometry(.062,.109,.057,6),frame,x,yy-.096,z,0,a,0);
    merger.addGeo(new THREE.CylinderGeometry(.091,.075,.151,6),glass,x,yy-.189,z,0,a,0);
    merger.addGeo(new THREE.CylinderGeometry(.103,.082,.035,6),frame,x,yy-.264,z,0,a,0);
    merger.addGeo(new THREE.CylinderGeometry(.049,.025,.041,6),accent,x,yy-.300,z,0,a,0);
    for(let j=0;j<6;j++){
      const angle=j*Math.PI/3+a;
      merger.addBox(frame,.013,.168,.013,x+Math.sin(angle)*.086,yy-.182,z+Math.cos(angle)*.086,0,angle,0);
    }
  }
  merger.build(g,false,false);
  return g;
}

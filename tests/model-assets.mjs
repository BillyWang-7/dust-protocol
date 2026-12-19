import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read=(file)=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const ctx=vm.createContext({console,assert});
const engine=read('vendor/three.min.js').replace(/^console\.warn\(/,'void (');
vm.runInContext(engine,ctx,{filename:'three.min.js'});
const assets=['core','textures','models','map-layout','map'].map(n=>read('src/js/'+n+'.js')).join('\n');
vm.runInContext(assets+`
  const meshCount=root=>{let n=0;root.traverse(o=>{if(o.isMesh)n++;});return n;};
  function verifyMesh(root,label){
    root.traverse(o=>{
      if(!o.isMesh || !o.visible)return;
      for(const name of ['position','normal']){
        const attribute=o.geometry.getAttribute(name);
        assert.ok(attribute && attribute.count>0 && attribute.array.every(Number.isFinite),label+': invalid '+name);
      }
    });
    const bounds=new THREE.Box3().setFromObject(root);
    assert.ok(!bounds.isEmpty(),label+': empty bounds');
    return bounds.getSize(new THREE.Vector3());
  }
  // Canvas textures are supplied at runtime; simple placeholders suffice for topology validation.
  TEX.flare=new THREE.Texture();
  TEX.kitWeave=new THREE.Texture();
  TEX.glow=new THREE.Texture();
  vmScene=new THREE.Scene();
  buildViewModels();
  const weapons=Object.keys(WEAPONS).filter(id=>WEAPONS[id].kind==='gun');
  assert.equal(weapons.length,20);
  const outlines=new Map();
  for(const id of weapons){
    const m=VM_MODELS[id],w=createWorldGun(id);
    assert.ok(m&&m.muzzle&&meshCount(m.inner)<35,id+': viewmodel interface/budget');
    verifyMesh(m.inner,id+' first-person');
    assert.ok(meshCount(w.group)<=3,id+': dropped weapon budget');
    const dimensions=verifyMesh(w.group,id+' world');
    // Millimetre-quantized bounds catch accidental fallbacks to the same world model.
    const key=dimensions.toArray().map(x=>Math.round(x*1000)).join(',');
    assert.ok(!outlines.has(key),id+' has same outline bounds as '+outlines.get(key));
    outlines.set(key,id);
  }
  for(const id of ['knife','he','flash','smoke','molotov']){
    assert.ok(VM_MODELS[id],id+': missing');
    verifyMesh(VM_MODELS[id].inner,id);
  }
  assert.notEqual(VM_MODELS.aug.muzzle.z,VM_MODELS.sg553.muzzle.z);
  const paired=new Set();
  for(const id of weapons){
    const m=VM_MODELS[id],offset=new THREE.Vector3(),angles=new THREE.Euler();
    assert.ok(m.reloadRig,id+' has a separately rigged cassette and support arm');
    const {magazine,arm,cycle}=m.reloadRig;
    assert.ok(poseViewModelReload(m,.48,offset,angles));
    assert.ok(magazine.position.length()>.09&&arm.position.length()>.04,id+' visible insert and glove travel');
    paired.add([...magazine.position.toArray(),...angles.toArray().slice(0,3)].map(n=>n.toFixed(4)).join(','));
    if(id==='p90') assert.ok(magazine.position.y>.1,'P90 lifts its top insert');
    else assert.ok(magazine.position.y<-.08,id+' pulls downward');
    if(id==='mag7'){
      poseViewModelReload(m,.699);
      assert.ok(cycle.position.z>.08,'MAG-7 fore-end changes position');
    }
    poseViewModelReload(m,null);
    assert.equal(magazine.position.length(),0,id+' cancellation restores cassette');
    assert.equal(arm.position.length(),0,id+' cancellation restores arm');
  }
  assert.equal(paired.size,weapons.length,'all 20 weapons have distinct poses at the same clock fraction');
  const reloadSlopes=[];
  for(const id of ['m4a4','m4a1s','awp','ssg08']){
    const m=VM_MODELS[id],offset=new THREE.Vector3(),angles=new THREE.Euler();
    assert.ok(m.reloadRig,id+' has animated parts instead of mesh-only sway');
    poseViewModelReload(m,.46,offset,angles);
    const {arm,magazine}=m.reloadRig;
    assert.ok(magazine.position.y<-.13&&arm.position.length()>.10,id+' hand and magazine both move');
    assert.ok(angles.z>.30&&offset.z>.07,id+' reload retains readable presentation pose');
    reloadSlopes.push(angles.z);
    poseViewModelReload(m,null,offset,angles);
    assert.equal(magazine.position.length(),0,id+' cancelled reload reseats magazine');
    assert.equal(arm.position.length(),0,id+' cancelled reload restores arm');
  }
  assert.notEqual(reloadSlopes[0],reloadSlopes[2],'rifle and sniper are differently posed');
  const CTsleeve=VM.sleeve.color.getHex();
  setViewModelFaction(TT);
  assert.notEqual(CTsleeve,VM.sleeve.color.getHex());
  for(const team of [CT,TT]){
    const actor=createBotMesh(team,team===CT?'m4a4':'ak47',0);
    verifyMesh(actor.root,team+' actor');
    const torso=actor.head.parent;
    const baked=torso.children.filter(node=>node.isMesh);
    assert.equal(baked.length,1,team+' added silhouette remains in a single torso draw');
    const pts=baked[0].geometry.getAttribute('position');
    let rearHigh=0,upperShoulderSides=new Set();
    for(let i=0;i<pts.count;i++){const x=pts.getX(i),y=pts.getY(i),z=pts.getZ(i);
      if(y>1.69&&z>.16)rearHigh++;
      if(y>1.545&&Math.abs(x)>.313&&z>.04)upperShoulderSides.add(Math.sign(x));
    }
    if(team===CT){assert.equal(upperShoulderSides.size,2,'CT has visible squared shoulders');assert.ok(rearHigh>0,'CT silhouette has stepped helmet rim');}
    else assert.ok(upperShoulderSides.size<2,'T silhouette is not a second square-shouldered CT');
    assert.equal(actor.roleKit.visible,false,team+' unassigned role has no kit');
    const roleDimensions=new Set(), shared=new Map();
    for(const role of ['entry','support','anchor','scout','carrier']){
      setBotRoleVisual(actor,role,role==='carrier');
      assert.equal(actor.roleVisual,role);
      assert.ok(actor.roleKit.visible&&meshCount(actor.roleKit)===1,role+' draw budget');
      const size=verifyMesh(actor.roleKit,team+' '+role+' costume');
      assert.ok(size.x<.83&&size.y<.67&&size.z<.72,role+' costume envelope');
      roleDimensions.add(size.toArray().map(v=>v.toFixed(3)).join(','));
      shared.set(role,actor.roleKit.geometry);
    }
    assert.equal(roleDimensions.size,5,'five distinct costume silhouette envelopes');
    const roleActor=createBotMesh(team,team===CT?'m4a4':'ak47',2);
    for(const [input,canonical] of Object.entries({splitLead:'entry',trade:'support',rotator:'anchor',flank:'scout',carrier:'support'})){
      setBotRoleVisual(roleActor,input);
      assert.equal(roleActor.roleVisual,canonical,input+' visual alias');
      assert.equal(roleActor.roleKit.geometry,shared.get(canonical),canonical+' baked geometry reuse');
    }
    setBotRoleVisual(roleActor,'entry',true);
    assert.equal(roleActor.roleKit.geometry,shared.get('carrier'),'true objective ownership takes visual precedence');
    setBotRoleVisual(roleActor,'');
    assert.equal(roleActor.roleKit.visible,false,'unassigned role restores base uniform');
    assert.equal(roleActor.pack.visible,false,'kit setter does not mutate objective logic');

  }
  for(const dir of [false,true]){
    const stall=createMarketStall(dir,0);
    assert.ok(meshCount(stall)<=6,'stall draw budget');
    const size=verifyMesh(stall,'stall '+dir);
    assert.ok(size.x<=(dir?1.86:3.72)&&size.z<=(dir?3.72:1.86)&&size.y<=1.55,'stall envelope');
  }
  const fountain=createFountainProp();
  assert.ok(meshCount(fountain)<=8,'fountain draw budget');
  const water=verifyMesh(fountain,'fountain');
  assert.ok(water.x<=4.201&&water.z<=4.201&&water.y<=2.80,'fountain envelope');
  const lantern=createLanternString(-11.5,-3,13.5,-3,5.0);
  assert.ok(meshCount(lantern)<=4,'lantern material batches');
  assert.ok(verifyMesh(lantern,'lantern line').y<.90,'lantern clearance');
  const palm=createPalm(60,6,14.2,1.5);
  assert.equal(meshCount(palm),2);
  const first=verifyMesh(palm,'palm');
  const second=verifyMesh(createPalm(60,6,14.2,1.5),'duplicate palm');
  assert.ok(first.equals(second),'palm coordinate seed');
  const objective=createBombMesh();
  verifyMesh(objective,'objective marker');
  for(const key of ['led','ledMat','ledGlow','glowMat'])assert.ok(objective.userData[key],key+' objective interface');
  console.log('Asset checks passed: 25 first-person models, 20 distinct world dimensions, 2 factions, 10 faction-role kits, 5 prop checks.');
`,ctx,{filename:'model-assets'});

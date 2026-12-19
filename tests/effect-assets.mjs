import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const ctx=vm.createContext({console,assert});
vm.runInContext(read('vendor/three.min.js').replace(/^console\.warn\(/,'void ('),ctx,{filename:'three.min.js'});
vm.runInContext([
  read('src/js/core.js'),
  'const TEX={dust:new THREE.Texture(),hole:new THREE.Texture(),glow:new THREE.Texture(),impactChip:new THREE.Texture(),scorch:new THREE.Texture()};',
  // A mock wall restricts the positive-X sector at 1.8 m; no DOM/GPU is needed for these tests.
  "const losClear=(_x,_z,x)=>x<=1.8;",
  read('src/js/fx.js'),
  `
    scene=new THREE.Scene();
    initFx();
    const origin=new THREE.Vector3(0,.055,0), end=new THREE.Vector3(0,.055,10);
    const smoke=createSmokeVisual(origin,4.25), fire=createFireVisual(origin,3.8);
    scene.add(smoke,fire);
    assert.equal(smoke.geometry,FX_SMOKE_GEO);
    assert.equal(fire.geometry,FX_FIRE_GEO);
    for(const m of [smoke,fire]){
      assert.ok(m.isMesh&&m.children.length===0,'one mesh per area effect');
      assert.ok(m.material.forceSinglePass&&m.material.transparent&&!m.material.depthWrite);
      const mask=m.material.uniforms.uClip.value.image.data;
      assert.ok(mask[32]>60&&mask[32]<128,'positive X clipped to static wall');
      assert.equal(mask[0],255,'negative X still at full radius');
    }
    const effectGeo=fire.geometry,texture=fire.material.uniforms.uClip.value;
    assert.ok(effectGeo.attributes.position.array.every(Number.isFinite),'finite fire topology');
    assert.ok(effectGeo.attributes.position.count<450,'contained fire vertex budget');
    updateSmokeVisual(smoke,{radius:2.15,age:.3,fade:.9,time:9});
    assert.equal(smoke.scale.x,2.15);
    assert.equal(smoke.material.uniforms.uFade.value,.9);
    assert.equal(smoke.material.uniforms.uClipRatio.value,2.15/4.25);
    assert.equal(smoke.material.uniforms.uTime.value,9);
    assert.equal(smoke.material.uniforms.uBreach.value.z,0);
    updateSmokeVisual(smoke,{breach:{x:2.3,z:-1.1,radius:1.4}});
    assert.equal(smoke.material.uniforms.uBreach.value.x,2.3);
    assert.equal(smoke.material.uniforms.uBreach.value.y,-1.1);
    assert.equal(smoke.material.uniforms.uBreach.value.z,1.4);
    updateSmokeVisual(smoke,{breach:{x:2.3,z:-1.1,radius:NaN}});
    assert.equal(smoke.material.uniforms.uBreach.value.z,0);
    updateSmokeVisual(smoke,{breach:{x:2.3,z:-1.1,radius:1.4}});
    updateSmokeVisual(smoke);
    assert.equal(smoke.material.uniforms.uBreach.value.z,0);
    const probeCam=new THREE.PerspectiveCamera();
    probeCam.position.set(0,1,0);probeCam.updateMatrixWorld();
    smoke.onBeforeRender(null,null,probeCam);
    assert.equal(smoke.material.depthTest,false,'inside the volume');
    probeCam.position.set(10,2,0);probeCam.updateMatrixWorld();
    smoke.onBeforeRender(null,null,probeCam);
    assert.equal(smoke.material.depthTest,true,'front walls depth-test exterior');
    updateFireVisual(fire,{radius:3.2,fade:.5,age:2.4});
    assert.equal(fire.scale.z,3.2);
    assert.equal(fire.material.uniforms.uTime.value,2.4);
    let disposed=0;
    texture.addEventListener('dispose',()=>disposed++);
    fire.material.addEventListener('dispose',()=>disposed++);
    disposeAreaFx(fire);
    assert.equal(disposed,2);
    assert.equal(fire.parent,null);
    assert.equal(createFireVisual(origin,2).geometry,effectGeo,'static topology survives prior zone cleanup');
    assert.equal(FX.tracers.length,26);
    const normalShooter={},quietShooter={};
    assert.deepEqual([0,.1,.2,.3,.4].map(t=>weaponTracerStyle(normalShooter,'ak47',t)),[1,0,0,1,0]);
    assert.deepEqual([0,.1,.2,.3,.4].map(t=>weaponTracerStyle(quietShooter,'m4a1s',t)),[2,0,0,0,2]);
    assert.equal(weaponTracerStyle(normalShooter,'ak47',1),1,'first shot after pause');
    assert.equal(weaponTracerStyle(normalShooter,'usp',1.01),2,'first shot after weapon switch');
    spawnTracer(origin,end,0xffe2a0,.06);
    const tr=FX.tracers[0];
    assert.ok(tr.active&&tr.line.visible);
    assert.equal(tr.line.material.uniforms.uTo.value.z,10);
    assert.ok(tr.line.material.uniforms.uLaunch.value<=.53&&tr.line.material.uniforms.uLaunch.value<tr.line.material.uniforms.uSegment.value,'initial ribbon begins at muzzle');
    updateFx(.028);
    assert.ok(tr.line.material.uniforms.uProgress.value>.4);
    updateFx(.05);
    assert.equal(tr.line.visible,false);
    assert.equal(tr.active,false);
    const normal=new THREE.Vector3(1,0,0);
    spawnDustPuff(origin,normal,2);
    assert.equal(FX.particles[0].mat.map,TEX.impactChip,'directional chip precedes lingering dust');
    assert.ok(FX.particles[0].vel.x>0 && FX.particles[0].life<FX.particles[1].life);
    spawnDecal(origin,normal,.15);
    spawnDecal(origin,normal,1.6);
    const [surface,scorch]=FX.decals;
    assert.equal(surface.mesh.material.map,TEX.hole);
    assert.equal(scorch.mesh.material.map,TEX.scorch);
    updateFx(7.8);
    assert.ok(surface.mesh.material.opacity<.20 && surface.mesh.visible);
    updateFx(.3);
    assert.equal(surface.mesh.visible,false);
    assert.equal(scorch.mesh.visible,true);
    console.log('FX checks passed: one mesh per area, radius/fade, wall footprint mask, inside smoke, disposal, tracer lifetime.');
  `
].join('\n'),ctx,{filename:'effect-assets'});

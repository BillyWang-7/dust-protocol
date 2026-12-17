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
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false; line.visible = false;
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

function spawnTracer(from, to, color = 0xffe2a0, dur = 0.075) {
  const tr = FX.tracers[FX.tracerIdx++ % FX.tracers.length];
  const arr = tr.line.geometry.attributes.position.array;
  arr[0] = from.x; arr[1] = from.y; arr[2] = from.z;
  arr[3] = to.x; arr[4] = to.y; arr[5] = to.z;
  tr.line.geometry.attributes.position.needsUpdate = true;
  tr.line.material.color.setHex(color);
  tr.line.material.opacity = 0.85;
  tr.line.visible = true;
  tr.t = 0; tr.dur = dur; tr.active = true;
}

function spawnParticle(pos, vel, opt = {}) {
  const p = FX.particles[FX.partIdx++ % FX.particles.length];
  p.active = true; p.t = 0;
  p.life = opt.life || 0.5;
  p.grav = opt.grav === undefined ? 2 : opt.grav;
  p.size = opt.size || 0.25;
  p.grow = opt.grow === undefined ? 1.8 : opt.grow;
  p.op = opt.opacity === undefined ? 0.65 : opt.opacity;
  p.rotSpd = opt.rotSpd || 0;
  p.vel.copy(vel);
  p.mat.map = opt.tex || (opt.glow ? TEX.glow : TEX.dust);
  p.mat.color.setHex(opt.color === undefined ? 0xffe0b0 : opt.color);
  p.mat.blending = opt.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  p.mat.rotation = rand(0, Math.PI * 2);
  p.mat.opacity = p.op;
  p.mat.needsUpdate = true;
  p.sprite.position.copy(pos);
  p.sprite.scale.setScalar(p.size);
  p.sprite.visible = true;
}

function spawnShellEject(origin, right, up, fwd) {
  const start = origin.clone().addScaledVector(right, 0.2).addScaledVector(up, -0.08).addScaledVector(fwd, 0.35);
  const vel = right.clone().multiplyScalar(rand(1.9, 3.0)).addScaledVector(up, rand(0.9, 1.9)).addScaledVector(fwd, rand(-0.5, 0.2));
  spawnParticle(start, vel, { tex: TEX.casing, life: 0.75, size: 0.075, grow: 0.95, opacity: 0.95, color: 0xffffff, grav: 9.5, rotSpd: rand(-14, 14) });
}

function spawnDustPuff(point, normal, count = 4, color = 0xd9bf94, power = 1) {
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
  d.mesh.material.map = TEX.hole;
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
    else tr.line.material.opacity = k * 0.85;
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
    p.sprite.scale.setScalar(p.size * (1 + (p.grow - 1) * k));
    p.mat.opacity = p.op * (1 - k) * Math.min(1, k * 8 + 0.25);
    p.mat.rotation += p.rotSpd * dt;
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

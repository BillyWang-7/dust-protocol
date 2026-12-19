/* ============================================================
   DUST PROTOCOL — throwables, trajectory, smoke and fire zones
   ============================================================ */
/* ---------------- grenades ---------------- */
const projGeo = {
  he: new THREE.SphereGeometry(0.085, 10, 8),
  flash: new THREE.CylinderGeometry(0.055, 0.055, 0.15, 10),
  smoke: new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10),
  molotov: new THREE.CylinderGeometry(0.058, 0.072, 0.2, 10)
};
function makeProjMat(type) {
  if (type === 'he') return new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.7, metalness: 0.2 });
  if (type === 'flash') return new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.4, metalness: 0.7 });
  if (type === 'molotov') return new THREE.MeshStandardMaterial({ color: 0x8a5a2c, roughness: 0.35, metalness: 0.1, emissive: 0x3a1a05, emissiveIntensity: 0.7 });
  return new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, metalness: 0.4 });
}
const THROW_STEP = 1 / 60;
const THROW_GRAVITY = 13.5;
const THROW_DEFS = {
  he:{fuse:1.7,radius:.085},
  flash:{fuse:1.45,radius:.077},
  smoke:{fuse:1.6,radius:.083},
  molotov:{fuse:2.8,radius:.10}
};
function disposeGrenade(p) {
  scene.remove(p.mesh);
  p.mesh.material.dispose();
}
function launchGrenade(owner, type, pos, vel) {
  const mesh = new THREE.Mesh(projGeo[type], makeProjMat(type));
  mesh.position.copy(pos); mesh.castShadow = true;
  scene.add(mesh);
  projectiles.push({ type, pos: pos.clone(), vel: vel.clone(), t: 0, fuse: THROW_DEFS[type].fuse, mesh, owner, spin: rand(4, 10), bounced: 0 });
}

// Launch origin & velocity of a player grenade — shared by throwNade() and the trajectory preview.
function throwParamsFromCamera() {
  const e = new THREE.Euler(clamp(player.pitch, -1.4, 1.4), player.yaw, 0, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0);
  const eye = camera.position;
  const release = fwd.clone().multiplyScalar(.45).addScaledVector(right,.18).addScaledVector(up,-.08);
  const span = release.length();
  release.multiplyScalar(1 / span);
  const hit = rayWorld(eye, release, span, THROW_DEFS[player.slot]?.radius || .085);
  const pos = eye.clone().addScaledVector(release, hit ? Math.max(0, hit.t - .012) : span);
  const vel = fwd.clone().multiplyScalar(15.2 + Math.max(0, player.pitch) * 2.5).addScaledVector(up, 3.4).addScaledVector(player.vel, 0.35);
  return { pos, vel };
}

/* ---------------- grenade trajectory preview ---------------- */
const trajDots = [];
let trajReady = false, trajPreviewKey = '';
function initTrajPreview() {
  if (trajReady) return;
  trajReady = true;
  const geo = new THREE.SphereGeometry(0.05, 8, 6);
  for (let i = 0; i < 48; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd684, transparent: true, opacity: 0.78, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false; m.frustumCulled = false;
    scene.add(m);
    trajDots.push({ mesh: m, mat });
  }
}
function hideTrajPreview() {
  trajPreviewKey = '';
  for (const d of trajDots) if (d.mesh.visible) d.mesh.visible = false;
}
function updateTrajPreview() {
  if (!trajReady) initTrajPreview();
  const slot = player.slot;
  const show = !!G.traj && player.alive && G.state === 'playing' && !G.paused && !G.buyOpen &&
    (G.phase === 'live' || G.phase === 'planted' || G.phase === 'roundEnd') && (slot === 'he' || slot === 'flash' || slot === 'smoke' || slot === 'molotov') &&
    player.inv.nades[slot] > 0 && player.drawT <= 0.05 && !player.scoped;
  if (!show) { hideTrajPreview(); return; }
  const tp = throwParamsFromCamera(), def = THROW_DEFS[slot];
  const key = [slot, tp.pos.x,tp.pos.y,tp.pos.z,tp.vel.x,tp.vel.y,tp.vel.z].map(n=>typeof n==='number'?n.toFixed(2):n).join('/');
  if (key === trajPreviewKey) return;
  trajPreviewKey = key;
  const sim = {type:slot,fuse:def.fuse,pos:tp.pos,vel:tp.vel,t:0,bounced:0};
  let dot = 0;
  const color = {he:0xffb066,flash:0xd8ecff,molotov:0xff8a3c,smoke:0xd7dde3}[slot];
  const mark = (pos, kind) => {
    if (dot >= trajDots.length) return;
    const d = trajDots[dot++];
    d.mesh.position.copy(pos); d.mesh.visible = true;
    d.mat.color.setHex(kind === 'bounce' ? 0xff925c : color);
    d.mat.opacity = kind ? .96 : .82 - .50 * dot / trajDots.length;
    d.mesh.scale.setScalar(kind === 'end' ? 2.15 : (kind ? 1.55 : 1 - .38 * dot / trajDots.length));
  };
  for (let i = 1; i <= Math.ceil(def.fuse / THROW_STEP); i++) {
    const done = advanceThrow(sim, THROW_STEP, h=>mark(h.point,'bounce'));
    if (done) { mark(sim.pos, 'end'); break; }
    if (i % (slot === 'molotov' ? 5 : 3) === 0 && dot < trajDots.length-2) mark(sim.pos, '');
  }
  for (; dot < trajDots.length; dot++) trajDots[dot].mesh.visible = false;
}

function throwNade() {
  const type = player.slot;
  if (!['he', 'flash', 'smoke', 'molotov'].includes(type)) return;
  if (player.inv.nades[type] <= 0) return;
  if (player.defusing || player.planting) return;
  player.inv.nades[type]--;
  player.nextFire = G.time + 0.85;
  player.throwAnim = 0.36;
  player.vmKick = 0.6;
  Sound.pinPull(); Sound.whoosh();
  const tp = throwParamsFromCamera();
  launchGrenade(player, type, tp.pos, tp.vel);
  hideTrajPreview();
  later(0.3, () => {
    if (player.alive && (player.slot === 'he' || player.slot === 'flash' || player.slot === 'smoke' || player.slot === 'molotov') && player.inv.nades[player.slot] <= 0) {
      switchSlot(slotValid(player.lastGunSlot) ? player.lastGunSlot : 'knife', true);
    }
  });
}

// The preview and actual projectile use the same swept, fixed-step trajectory.
function advanceThrow(p, dt, onBounce) {
  const radius = THROW_DEFS[p.type].radius;
  let remaining = Math.min(dt, Math.max(0, p.fuse - p.t));
  p.t += remaining;
  const dir = new THREE.Vector3();
  for (let i = 0; remaining > 1e-6 && i < 4; i++) {
    dir.set(p.vel.x * remaining, (p.vel.y - THROW_GRAVITY * remaining * .5) * remaining, p.vel.z * remaining);
    const span = dir.length();
    if (span < 1e-8) break;
    dir.multiplyScalar(1 / span);
    const hit = rayWorld(p.pos, dir, span + 1e-6, radius);
    if (!hit) {
      p.pos.addScaledVector(dir, span);
      p.vel.y -= THROW_GRAVITY * remaining;
      break;
    }
    const used = remaining * clamp(hit.t / span, 0, 1);
    p.pos.addScaledVector(dir, hit.t).addScaledVector(hit.normal, .002);
    p.vel.y -= THROW_GRAVITY * used;
    remaining -= used;
    const vn = p.vel.dot(hit.normal), ground = hit.normal.y > .62;
    if (p.type === 'molotov' && (ground || -vn > 2)) return true;
    if (vn < 0) {
      const restitution = ground ? (-vn > 1.35 ? .42 : 0) : .53;
      const drag = ground ? (restitution ? .73 : .90) : .88;
      p.vel.addScaledVector(hit.normal, -vn).multiplyScalar(drag).addScaledVector(hit.normal, -vn * restitution);
      if (-vn > 1.35) { p.bounced++; if (onBounce) onBounce(hit); }
      if (ground && !restitution) {
        // Stay tangent on a rolling contact; gravity will recheck support next tick.
        const speed = p.vel.length();
        if (speed < .055) p.vel.set(0,0,0);
        else {
          const tangent = p.vel.clone().multiplyScalar(1 / speed);
          const possible = remaining * speed;
          const wall = rayWorld(p.pos, tangent, possible + 1e-6, radius);
          if (wall) {
            p.pos.addScaledVector(tangent, wall.t).addScaledVector(wall.normal,.002);
            const toward = p.vel.dot(wall.normal);
            if (toward < 0) p.vel.addScaledVector(wall.normal, -toward * 1.53);
          } else p.pos.addScaledVector(tangent, possible);
        }
        break;
      }
    } else if (used < 1e-6) break;
  }
  if (p.t >= p.fuse - 1e-8) { p.t = p.fuse; return true; }
  return false;
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    const done = advanceThrow(p, dt, () => {
      Sound.grenadeBounce(clamp(1 / (1 + p.pos.distanceTo(camera.position) * .12), .1, 1), spatialPan(p.pos));
    });
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.z += p.spin * .7 * dt;
    if (done) {
      disposeGrenade(p);
      projectiles.splice(i, 1);
      detonateNade(p);
    }
  }
}

function disturbSmokeAt(pos) {
  for(const s of smokes) {
    const active=smokeBlockingRadius(s);
    if(active<=0 || Math.hypot(pos.x-s.pos.x,pos.z-s.pos.z)>active+3.6) continue;
    if(!losClear(pos.x,pos.z,s.pos.x,s.pos.z,true)) continue;
    s.breach={x:pos.x,z:pos.z,at:s.t,r:4.65};
  }
}
function detonateNade(p) {
  const pos = new THREE.Vector3(p.pos.x, Math.max(0.15, p.pos.y), p.pos.z);
  const distToPlayer = pos.distanceTo(camera.position);
  const pan = spatialPan(pos);
  const vol = clamp(1 / (1 + distToPlayer * 0.075), 0.08, 1);
  if (p.type === 'he') {
    disturbSmokeAt(pos);
    spawnExplosionFx(pos, false);
    Sound.explosion(vol, pan);
    if (distToPlayer < 18) G.shake = Math.max(G.shake, clamp(1 - distToPlayer / 18, 0, 1) * 0.8);
    const targets = [player, ...bots];
    for (const t of targets) {
      if (!t.alive) continue;
      // friendly fire is on for everyone: a HE hurts teammates too (AI avoids throwing on top of allies)
      const d = Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z);
      if (d > 10.0) continue;
      if (!losClear(pos.x, pos.z, t.pos.x, t.pos.z, true)) continue;
      // V0.0.2.0: a HE that lands next to you is lethal — ~4 m kill zone (3.5 m vs kevlar), heavy wounds out to 6 m, chip damage to 10 m
      let raw = 430 * Math.pow(Math.max(0, 1 - d / 10.0), 1.55) + 6;
      if (t === player) raw *= 0.82;
      applyDamage(t, raw, 'body', p.owner, 'he');
    }
  } else if (p.type === 'flash') {
    spawnExplosionFx(pos, false);
    const fwd = new THREE.Vector3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
    const applyFlash = (ent, isPlayer) => {
      if (!ent.alive) return;
      const dx = pos.x - ent.pos.x, dz = pos.z - ent.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 20) return;
      if (!losClear(pos.x, pos.z, ent.pos.x, ent.pos.z)) return;
      let factor;
      if (isPlayer) {
        const dir = new THREE.Vector3(dx, 0.4, dz).normalize();
        const dot = fwd.dot(dir);
        factor = clamp((dot + 0.25) / 1.0, 0.12, 1);
      } else {
        const bf = new THREE.Vector3(-Math.sin(ent.yaw), 0, -Math.cos(ent.yaw));
        const dot = bf.dot(new THREE.Vector3(dx, 0, dz).normalize());
        factor = dist < 3.5 ? 1 : clamp((dot + 0.35) / 1.0, 0.1, 1);
      }
      const strength = clamp(1.1 - dist / 22, 0.15, 1) * factor;
      if (isPlayer) {
        G.flashTimer = Math.max(G.flashTimer, 0.7 + strength * 2.6);
        Sound.flashRing();
      } else {
        ent.flashUntil = Math.max(ent.flashUntil || 0, G.time + 0.8 + strength * 2.7);
        ent.target = null;
      }
    };
    applyFlash(player, true);
    for (const b of bots) {
      // friendly fire is on: a flashbang blinds teammates too (AI tries not to throw it at their own squad)
      applyFlash(b, false);
    }
  } else if (p.type === 'molotov') {
    igniteFire(pos, p.owner);
  } else {
    spawnSmoke(pos);
    Sound.smokeBloom(vol, pan);
  }
}

/* ---------------- incendiary fire zones (molotov) ---------------- */
const fires = [];
function areaGroundY(x,z) { return typeof terrainHeightAt === 'function' ? terrainHeightAt(x,z) : 0; }
function smokeSmothersFire(x,z) {
  // A temporary visibility gap does not remove the underlying smoke suppression.
  return smokes.some(s=>{
    const radius=smokeBlockingRadius(s);
    return radius>0 && (x-s.pos.x)**2+(z-s.pos.z)**2<radius*radius && losClear(s.pos.x,s.pos.z,x,z,true);
  });
}
function igniteFire(pos, owner) {
  let x = pos.x, z = pos.z;
  if (isBlockedAt(x, z)) { const wt = worldToTile(x, z); const t = nearestFloorTile(wt.c, wt.r); const c = tileCenter(t.c, t.r); x = c.x; z = c.z; }
  // CS2-style molotov footprint: ~150 units ≈ 3.8 m radius, 7 s burn. Large enough to deny a site corner or a doorway.
  const f = { pos: new THREE.Vector3(x, areaGroundY(x,z)+0.03, z), t: 0, dur: 7, radius: 3.8, tickT: 0.1, owner: owner || null, visual: null };
  f.visual = createFireVisual(f.pos, f.radius);
  scene.add(f.visual);
  fires.push(f);
  Sound.fireIgnite(clamp(1 / (1 + f.pos.distanceTo(camera.position) * .075),.08,1), spatialPan(f.pos));
}
function fireAt(x, z) {
  for (let i = 0; i < fires.length; i++) { const f = fires[i]; if (Math.hypot(f.pos.x - x, f.pos.z - z) < f.radius && losClear(f.pos.x, f.pos.z, x, z, true)) return f; }
  return null;
}
function updateFires(dt) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i];
    f.t += dt;
    const smothered = f.t < f.dur && smokeSmothersFire(f.pos.x,f.pos.z);
    if (f.t >= f.dur || smothered) {
      if(smothered) Sound.fireOut(clamp(1 / (1 + f.pos.distanceTo(camera.position) * .075),.08,1), spatialPan(f.pos));
      disposeThrowableVisual(f);
      fires.splice(i, 1);
      continue;
    }
    const fade = Math.min(1, f.t / 0.35, (f.dur - f.t) / 0.9);
    updateFireVisual(f.visual, {radius:f.radius, age:f.t, fade, time:G.time});
    // burn ticks: fire ignores kevlar (legs zone ≈ 0.75×), ~30 dps → standing in the flames for ~3.3 s is lethal
    f.tickT -= dt;
    if (f.tickT <= 0) {
      f.tickT = 0.3;
      const targets = [player, ...bots];
      for (const e of targets) {
        if (!e.alive) continue;
        // friendly fire is on: fire burns teammates too
        const d = Math.hypot(e.pos.x - f.pos.x, e.pos.z - f.pos.z);
        if (d > f.radius) continue; // use the same radius as the HUD/radar ring
        if (e.pos.y-areaGroundY(e.pos.x,e.pos.z) > 1.5) continue;                       // jumping over the flames avoids the tick
        if (!losClear(f.pos.x, f.pos.z, e.pos.x, e.pos.z, true)) continue;
        applyDamage(e, 12, 'legs', f.owner, 'molotov');
      }
    }
  }
}
function disposeThrowableVisual(zone) {
  scene.remove(zone.visual);
  disposeAreaFx(zone.visual);
}
function clearFires() {
  for (const f of fires) disposeThrowableVisual(f);
  fires.length = 0;
}
function clearSmokes() {
  for (const s of smokes) disposeThrowableVisual(s);
  smokes.length = 0;
}

function spawnSmoke(pos) {
  let x = pos.x, z = pos.z;
  if (isBlockedAt(x, z)) {
    const w = worldToTile(x, z), t = nearestFloorTile(w.c, w.r), c = tileCenter(t.c, t.r);
    x = c.x; z = c.z;
  }
  const center = new THREE.Vector3(x, areaGroundY(x,z)+0.06, z);
  const s = {pos:center, t:0, dur:16, radius:4.25, visual:createSmokeVisual(center,4.25)};
  scene.add(s.visual);
  smokes.push(s);
}

function updateSmokes(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.t += dt;
    if (s.t >= s.dur) {
      disposeThrowableVisual(s);
      smokes.splice(i, 1);
      continue;
    }
    const fade = clamp(s.t / 0.38, 0, 1) * clamp((s.dur - s.t) / 1.35, 0, 1);
    const opening=smokeBreachRadius(s);
    const breach=opening>0 ? {x:s.breach.x,z:s.breach.z,radius:opening} : null;
    updateSmokeVisual(s.visual, {radius:Math.max(0.08, smokeBlockingRadius(s)), age:s.t, fade, time:G.time, breach});
  }
}

// Smoke really blocks the player's view too: any character whose line of sight from the camera crosses an
// active smoke cloud is hidden until the cloud clears (AI sight uses the same smokeBlocksSeg rule in losClear).
function updateSmokeOcclusion() {
  const any = smokes.length > 0;
  const cx = camera.position.x, cz = camera.position.z;
  for (const b of bots) {
    const m = b.mesh;
    if (!m || !m.tilt) continue;
    const hidden = (any && smokeBlocksSeg(cx, cz, b.pos.x, b.pos.z)) || !!b.specHide;
    if (m.tilt.visible === !hidden) continue;
    m.tilt.visible = !hidden;
    if (hidden) {
      if (m.pack) m.pack.visible = false;
      if (m.flash) m.flash.visible = false;
    } else if (m.pack) {
      m.pack.visible = !!(bomb && bomb.state === 'carried' && bomb.carrier === b);
    }
  }
}

const stereoRight = new THREE.Vector3();
function spatialPan(pos) {
  const dx=pos.x-camera.position.x,dz=pos.z-camera.position.z;
  const dist=Math.hypot(dx,dz)||1;
  // Listening orientation follows the actual camera, including spectator mode.
  stereoRight.set(1,0,0).applyQuaternion(camera.quaternion);
  return clamp((dx*stereoRight.x+dz*stereoRight.z)/dist,-.85,.85);
}

/* ============================================================
   DUST PROTOCOL — first-person combat, ballistics and firing intent
   ============================================================ */
/* ---------------- shooting ---------------- */
// The dynamic reticle and actual shot use the same angular envelope.
function effectivePlayerGunSpread(def) { return computeSpread(def); }
function computeSpread(def) {
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const top = 5.3 * (def.speed || 1);
  const ratio = clamp((speed/top - .30) / .70, 0, 1.5);
  let sp;
  if (def.scope) {
    if (player.scoped) {
      const base = def.scopedSpread !== undefined ? def.scopedSpread : 0.00035;
      const mv = def.scopedMoveSpread !== undefined ? def.scopedMoveSpread : 0.09;
      sp = base + ratio * mv + player.bloom * 0.45;
    } else {
      sp = def.unscopedSpread + ratio * def.moveSpread + player.bloom;
    }
  } else {
    sp = def.spread + player.bloom + ratio * def.moveSpread;
  }
  if (!player.onGround) sp += .043 + Math.min(.05, Math.abs(player.vel.y || 0) * .008);
  if (player.crouchK > 0.5) sp *= 0.72;
  return sp;
}

function raycastBots(origin, dir, maxDist, targetTeam) {
  let best = null;
  for (const b of bots) {
    if (!b.alive || b.team !== targetTeam) continue;
    const bx = b.pos.x, bz = b.pos.z, by = b.pos.y || 0;
    const drop = /^(plant|defuse)$/.test(b.state) ? .08 : .30 * (b.crouchK || 0);
    // head sphere
    {
      const cx = bx, cy = by + 1.66 - drop, cz = bz, r = 0.19;
      const ox = origin.x - cx, oy = origin.y - cy, oz = origin.z - cz;
      const bq = ox * dir.x + oy * dir.y + oz * dir.z;
      const cq = ox * ox + oy * oy + oz * oz - r * r;
      const disc = bq * bq - cq;
      if (disc >= 0) {
        const t = -bq - Math.sqrt(disc);
        if (t > 0.05 && t < maxDist && (!best || t < best.t)) best = { t, bot: b, zone: 'head' };
      }
    }
    // Torso hit volumes track the standing/crouching presentation.
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - 0.3, by + 1.10 - drop, bz - .28, bx + .3, by + 1.47 - drop, bz + .28);
      if (h && h.t > 0.05 && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'body' };
    }
    // The stomach is covered by a vest, but is more vulnerable than the chest.
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - .27, by + .86 - drop, bz - .26, bx + .27, by + 1.10 - drop, bz + .26);
      if (h && h.t > 0.05 && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'stomach' };
    }
    // legs
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - .25, by, bz - .25, bx + .25, by + .86 - drop, bz + .25);
      if (h && h.t > 0.05 && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'legs' };
    }
  }
  return best;
}

function fireGun() {
  const def = curGunDef();
  if (!def) return;
  const ammo = curAmmo();
  if (!ammo) return;
  if (ammo.mag <= 0) {
    Sound.dry();
    player.nextFire = G.time + 0.25;
    if (ammo.reserve > 0) startReload();
    return;
  }
  ammo.mag--;
  if (G.phase === 'live' || G.phase === 'planted') reportBotSound(player.pos, player.team, ['usp', 'mp5sd', 'm4a1s'].includes(def.id) ? 13 : 22, 'shot');
  if (G.phase !== 'roundEnd') G.stats.shots++;   // post-round free fire is not part of match accuracy
  player.nextFire = G.time + 60 / def.rpm;
  const firingSpray = (G.time - player.lastShotT) < 0.42;
  if (firingSpray) player.sprayCount++; else player.sprayCount = 1;
  player.lastShotT = G.time;
  // --- 1. capture the exact view direction shown by the crosshair BEFORE applying this shot's recoil ---
  const q = camera.quaternion.clone();
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const origin = camera.position.clone();
  const sp = effectivePlayerGunSpread(def);
  // --- 2. then add recoil so the view kicks after the bullet has left ---
  const pat = [0, 0.7, -0.4, 0.85, -0.6, 0.45, -0.3, 0.2];
  const scopedRec = def.scopeFov && def.scopeFov > 26 ? 0.85 : 0.72;
  const recScale = (player.scoped ? scopedRec : 1) * (player.crouchK > 0.5 ? 0.88 : 1);
  player.recoilP += def.recoilP * recScale * (0.9 + Math.random() * 0.2);
  player.recoilY += (def.recoilY * pat[player.sprayCount % pat.length] + rand(-def.recoilY * 0.35, def.recoilY * 0.35)) * recScale;
  player.recoilP = Math.min(player.recoilP, 0.32);
  player.bloom = Math.min(player.bloom + def.bloom, def.pellets ? 0.04 : 0.055);
  player.vmKick = 1;
  player.muzzleT = 0.055;
  if (view.model) {
    view.model.flashMesh.visible = true;
    view.model.flashMesh.rotation.z = rand(0, 6.28);
    view.model.flashMesh.scale.setScalar(rand(0.8, 1.25) * (def.pellets ? 1.35 : 1));
    view.model.flashSide.visible = true;
    view.model.flashSide.rotation.z = rand(-0.6, 0.6);
  }
  Sound.gun(def.sound, 1, 0);
  const quiet = def.id === 'usp' || def.id === 'm4a1s' || def.id === 'mp5sd';
  muzzleFlashLight(origin, fwd, quiet ? .22 : (def.scope ? 1.5 : (def.pellets ? 1.4 : 1)));
  const muzzleWorld = origin.clone().addScaledVector(right, 0.17).addScaledVector(up, -0.11).addScaledVector(fwd, 0.6);
  spawnShellEject(origin, right, up, fwd);
  // light muzzle smoke
  spawnParticle(origin.clone().addScaledVector(fwd, 0.75).addScaledVector(up, -0.06), fwd.clone().multiplyScalar(1.4).addScaledVector(up, 0.55), { life: 0.45, size: 0.1, grow: 3.2, opacity: 0.22, color: 0xd9cab2, grav: -0.3 });
  const pellets = def.pellets || 1;
  const maxD = 190;
  const fmin = def.falloffMin !== undefined ? def.falloffMin : 0.62;
  let anyHit = false, anyKill = false, anyHead = false;
  for (let pi = 0; pi < pellets; pi++) {
    const dir = fwd.clone();
    const ang = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * sp;
    dir.addScaledVector(right, Math.cos(ang) * rr).addScaledVector(up, Math.sin(ang) * rr).normalize();
    const doTracer = pellets === 1 || pi < 3;
    let o = origin.clone();
    let remaining = maxD;
    let dmgMult = 1;
    let penPower = def.pen || 0;
    let pens = 0;
    let traveled = 0;
    let endPoint = null;
    for (let iter = 0; iter < 5; iter++) {
      const wHit = rayWorld(o, dir, remaining);
      const wT = wHit ? wHit.t : remaining;
      const bHit = raycastBots(o, dir, remaining, player.team === CT ? TT : CT);
      if (bHit && bHit.t < wT) {
        const hitPoint = o.clone().addScaledVector(dir, bHit.t);
        endPoint = hitPoint;
        traveled += bHit.t;
        const falloff = traveled <= def.falloffStart ? 1 : clamp(1 - (traveled - def.falloffStart) / (def.falloffEnd - def.falloffStart) * (1 - fmin), fmin, 1);
        const flags = {
          wallbang: pens > 0,
          smokeKill: smokes.length > 0 && smokeBlocksSeg(origin.x, origin.z, bHit.bot.pos.x, bHit.bot.pos.z),
          blindShooter: G.flashTimer > 0.35
        };
        const res = applyDamage(bHit.bot, def.damage * falloff * dmgMult, bHit.zone, player, def.id, flags);
        anyHit = true; if (res.killed) anyKill = true; if (bHit.zone === 'head') anyHead = true;
        spawnBlood(hitPoint, dir, bHit.zone === 'head' ? 6 : (pellets > 1 ? 2 : 4));
        if (res.absorbed && res.dmg > 0) {
          // metallic sparks when rounds glance off kevlar
          for (let si = 0; si < 3; si++) {
            spawnParticle(hitPoint, new THREE.Vector3(rand(-1.8, 1.8), rand(0.3, 1.7), rand(-1.8, 1.8)), { glow: true, additive: true, color: 0xffd27a, size: rand(0.05, 0.095), grow: 0.5, opacity: 0.95, life: rand(0.1, 0.2), grav: 4.5 });
          }
          if (pi === 0) Sound._click(2300, 0.03, 0.05);
        }
        if (pi === 0) alertBotsNear(hitPoint, player.team, 14);
        break;
      }
      if (!wHit) {
        endPoint = o.clone().addScaledVector(dir, remaining);
        break;
      }
      // world hit
      const hp = wHit.point;
      traveled += wHit.t;
      const wallPen = wHit.pen || 0;
      const penCost = wHit.penCost || 0.8;
      const mat = wHit.isGround ? 'sand' : (wHit.solid && wHit.solid.mat) || (wallPen > 0 ? 'wood' : 'stone');
      const fxCol = mat === 'wood' ? 0xb98a52 : (mat === 'metal' ? 0xd7d9dc : (mat === 'sand' ? 0xd8bd92 : 0xdcc49c));
      const fxDecal = mat === 'wood' ? 0x4a3826 : (mat === 'metal' ? 0x8f979e : 0x3a3229);
      if (wallPen > 0 && penPower >= penCost && pens < 3 && !wHit.isGround) {
        // penetrate this obstacle, lose damage and keep flying
        spawnDustPuff(hp, dir.clone().negate(), 2, fxCol, 0.7);
        spawnDustPuff(o.clone().addScaledVector(dir, wHit.tmax), wHit.normal, 2, fxCol, 0.6);
        spawnDecal(hp, wHit.normal, 0.1, 0.45, fxDecal);
        dmgMult *= 0.62;
        penPower -= penCost;
        pens++;
        const skip = wHit.tmax + 0.03;
        o = o.clone().addScaledVector(dir, skip);
        remaining -= skip;
        traveled += skip - wHit.t; // Include cover thickness in total distance.
        if (remaining <= 0.1) { endPoint = o; break; }
        continue;
      }
      // blocked
      endPoint = hp;
      spawnDecal(hp, wHit.normal, pellets > 1 ? 0.1 : 0.15, 0.92, fxDecal);
      spawnDustPuff(hp, wHit.normal, pellets > 1 ? 2 : 3, fxCol, 0.8);
      if (mat === 'metal' || mat === 'wood') {
        // splinters / metallic sparks fly back out of the impact point
        const n = pellets > 1 ? 1 : 3;
        for (let si = 0; si < n; si++) {
          spawnParticle(hp, new THREE.Vector3(wHit.normal.x * rand(0.5, 1.8) + rand(-0.8, 0.8), rand(0.3, 1.6), wHit.normal.z * rand(0.5, 1.8) + rand(-0.8, 0.8)), {
            glow: mat === 'metal', additive: mat === 'metal', color: mat === 'metal' ? 0xffd27a : 0xa87a48,
            size: mat === 'metal' ? rand(0.045, 0.08) : rand(0.05, 0.1), grow: 0.7, opacity: 0.9, life: rand(0.18, 0.36), grav: 5.5
          });
        }
      }
      if (pi === 0) { Sound.bulletImpact(0.6); alertBotsNear(hp, player.team, 10); }
      break;
    }
    if (doTracer && endPoint) spawnTracer(muzzleWorld, endPoint, 0xffe2a0, 0.06);
  }
  if (anyHit) {
    G.stats.hits++;
    if (anyHead) G.stats.headHits = (G.stats.headHits || 0) + 1;
    showHitmarker(anyKill, anyHead);
    Sound.hit(anyHead, anyKill);
  }
  if (def.bolt) {
    const slotAt = player.slot;
    later(0.45, () => { if (player.alive && player.slot === slotAt) { Sound.reload('bolt'); player.vmKick = 0.5; } });
  } else if (def.sound === 'mag7') {
    const slotAt = player.slot;
    later(0.32, () => { if (player.alive && player.slot === slotAt) { Sound.reload('in'); player.vmKick = 0.35; } });
  }
  if (ammo.mag === 0 && ammo.reserve > 0) player.autoReloadAt = G.time + (def.pellets ? 0.55 : 0.32);
  else if (ammo.mag === 0 && ammo.reserve === 0) later(0.18, () => Sound.dry());
  player.crossKick = 1;
}

function knifeAttack() {
  const def = WEAPONS.knife;
  player.nextFire = G.time + 60 / def.rpm;
  player.knifeAnim = 0.28;
  Sound.knifeSwing();
  const e = new THREE.Euler(clamp(player.pitch + player.recoilP, -1.5, 1.5), player.yaw + player.recoilY, 0, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const flat = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  let best = null;
  for (const b of bots) {
    if (!b.alive || b.team === player.team) continue;
    const dx = b.pos.x - player.pos.x, dz = b.pos.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > def.range + 0.35) continue;
    const dot = (dx * flat.x + dz * flat.z) / (dist || 1);
    if (dot < 0.45 && dist > 1.0) continue;
    if (!losClear(player.pos.x, player.pos.z, b.pos.x, b.pos.z, true)) continue;
    const dy = 1.3 - camera.position.y;
    const dot3 = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dot3 < 0.25) continue;
    if (!best || dist < best.dist) best = { bot: b, dist, dx, dz };
  }
  if (best) {
    const b = best.bot;
    const bf = new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
    const toP = new THREE.Vector3(player.pos.x - b.pos.x, 0, player.pos.z - b.pos.z).normalize();
    const back = bf.dot(toP) < -0.15;
    const raw = back ? def.backstab : def.damage;
    const res = applyDamage(b, raw, 'body', player, 'knife');
    Sound.knifeHit();
    showHitmarker(res.killed, back);
    spawnBlood(new THREE.Vector3(b.pos.x, 1.25, b.pos.z), flat, 6);
    if (res.killed) Sound.hit(false, true);
  }
}

function handleShooting() {
  if (!player || !player.alive) return;
  if (G.state !== 'playing' || G.paused || G.buyOpen || G.phase === 'buy') return;
  if (player.defusing || player.planting) return;
  if (player.drawT > 0.02) return;
  const def = slotDef();
  if (!def) return;
  if (def.kind === 'grenade') {
    if (input.firePressed && G.time >= player.nextFire) throwNade();
  } else if (def.kind === 'melee') {
    if (input.firePressed && G.time >= player.nextFire) knifeAttack();
  } else {
    const want = def.auto ? input.fireHeld : input.firePressed;
    if (want && G.time >= player.nextFire && !player.reloading) fireGun();
  }
}

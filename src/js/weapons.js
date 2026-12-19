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

function raycastBots(origin, dir, maxDist, targetTeam, ignored = null, roster = bots, minDist = .05) {
  let best = null;
  for (const b of roster) {
    if (!b.alive || (targetTeam && b.team !== targetTeam) || ignored?.has(b)) continue;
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
        if (t > minDist && t < maxDist && (!best || t < best.t)) best = { t, bot: b, zone: 'head' };
      }
    }
    // Torso hit volumes track the standing/crouching presentation.
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - 0.3, by + 1.10 - drop, bz - .28, bx + .3, by + 1.47 - drop, bz + .28);
      if (h && h.t > minDist && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'body' };
    }
    // The stomach is covered by a vest, but is more vulnerable than the chest.
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - .27, by + .86 - drop, bz - .26, bx + .27, by + 1.10 - drop, bz + .26);
      if (h && h.t > minDist && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'stomach' };
    }
    // legs
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - .25, by, bz - .25, bx + .25, by + .86 - drop, bz + .25);
      if (h && h.t > minDist && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'legs' };
    }
  }
  return best;
}

// Authored camera response for DUST; separate from the random inaccuracy cone.
// The first shot climbs without a sideways snap, then each weapon has its own sweep.
const DUST_RECOIL_PROFILE = Object.freeze({
  usp: [0,.13,.09,-.14], glock: [0,-.13,-.22,.18], p250: [0,.15,.27,-.18],
  fiveseven: [0,-.12,-.26,.11], deagle: [0,.08,.28,.18,-.26],
  mac10: [0,.18,.35,.52,.64,.20,-.28,-.62,-.55,-.16,.23,.57],
  ump45: [0,-.09,-.18,-.31,-.48,-.42,-.12,.18,.42,.36,.09,-.14],
  mp9: [0,-.12,-.24,-.40,-.30,.09,.43,.62,.46,.02,-.41,-.54],
  mp5sd: [0,.06,.11,.15,.24,.31,.16,-.08,-.23,-.34,-.25,-.04],
  p90: [0,-.07,-.16,-.30,-.44,-.16,.20,.42,.48,.32,.06,-.33],
  galil: [0,-.16,-.31,-.52,-.64,-.38,.12,.51,.63,.32,-.12,-.55],
  famas: [0,.07,.19,.37,.50,.32,-.07,-.38,-.51,-.30,.12,.43],
  ak47: [0,.12,.25,.42,.61,.80,.65,.27,-.21,-.58,-.74,-.35,.12,.43,.66],
  m4a4: [0,-.09,-.15,-.24,-.35,-.40,-.28,.05,.34,.47,.33,.05,-.28,-.34],
  m4a1s: [0,.035,.07,.12,.20,.27,.20,.08,-.13,-.21,-.22,-.12,.04,.16],
  aug: [0,.06,.12,.22,.34,.26,.14,-.15,-.36,-.37,-.19,.11],
  sg553: [0,-.15,-.26,-.44,-.51,-.40,-.18,.18,.46,.47,.32,.08],
  ssg08: [0,.12,-.10], awp: [0,.07,-.10], mag7: [0,-.06,.12]
});
function dustRecoilKick(def, shotNumber, scoped, crouched) {
  const pattern=DUST_RECOIL_PROFILE[def.id]||[0];
  const shot=Math.max(0,(shotNumber|0)-1);
  const cycleStart=def.auto?Math.max(1,Math.floor(pattern.length/2)):1;
  const j=shot<pattern.length?shot:(pattern.length===1?0:cycleStart+(shot-cycleStart)%(pattern.length-cycleStart));
  const scopeScale=scoped?(def.scopeFov>26?.85:.72):1;
  const posture=scopeScale*(crouched?.88:1);
  const climb=def.auto?Math.min(1.12,.88+shot*.052):(shot?1:.94);
  return {pitch:def.recoilP*climb*posture, yaw:def.recoilY*pattern[j]*posture};
}

// DUST body penetration: a separate game tuning layer on the existing shot energy.
// Friendly firearm damage is disabled in this mode; friendly bodies stop the shot.
function bodyExitBudget(def,power,scale) {
  const cost=def.pellets?.26:(def.bolt?.34:.32);
  const keep=def.id==='awp'?.93:(def.bolt?.78:(def.pellets?.47:.56+.13*Math.min(1.1,def.pen||0)));
  if(power+1e-6<cost || def.damage*scale*keep<2) return null;
  return {power:Math.max(0,power-cost),scale:scale*keep};
}
function botBodyFollowThrough(shooter,first,def,eye,endPoint,firstRaw,firstDistance,blindShooter) {
  let budget=bodyExitBudget(def,def.pen||0,1);
  if(!budget)return endPoint;
  const dx=endPoint.x-eye.x,dy=endPoint.y-eye.y,dz=endPoint.z-eye.z;
  const firstRayDistance=Math.hypot(dx,dy,dz);
  if(firstRayDistance<.05)return endPoint;
  const dir=new THREE.Vector3(dx/firstRayDistance,dy/firstRayDistance,dz/firstRayDistance);
  const limit=190;
  const world=rayWorld(eye,dir,limit), stop=world?Math.min(limit,world.t):limit;
  if(stop<=firstRayDistance+.01)return endPoint;
  const seen=new Set([first,shooter]);
  const roster=[player,...bots].filter(Boolean);
  let visualEnd=endPoint;
  for(let i=0;i<4 && budget;i++){
    const hit=raycastBots(eye,dir,stop,null,seen,roster,firstRayDistance);
    if(!hit)break;
    visualEnd=eye.clone().addScaledVector(dir,hit.t);
    if(hit.bot.team===shooter.team)break;
    seen.add(hit.bot);
    const distance=Math.hypot(visualEnd.x-eye.x,visualEnd.z-eye.z);
    const falloff=weaponRangeDamage(def,distance,.70)/weaponRangeDamage(def,firstDistance,.70);
    const raw=firstRaw*budget.scale*falloff;
    if(raw<2)break;
    applyDamage(hit.bot,raw,hit.zone,shooter,def.id,{
      smokeKill:smokes.length>0&&smokeBlocksSeg(eye.x,eye.z,visualEnd.x,visualEnd.z),
      blindShooter:!!blindShooter
    });
    budget=bodyExitBudget(def,budget.power,budget.scale);
  }
  return visualEnd;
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
  const kick=dustRecoilKick(def,player.sprayCount,player.scoped,player.crouchK>0.5);
  player.recoilP += kick.pitch;
  player.recoilY += kick.yaw;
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

  let anyHit = false, anyKill = false, anyHead = false;
  let mostVisibleVictims=0;
  G.lastCollateralFeedback=null;
  const tracerStyle=weaponTracerStyle(player,def.id,G.time);
  for (let pi = 0; pi < pellets; pi++) {
    const dir = fwd.clone();
    const ang = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * sp;
    dir.addScaledVector(right, Math.cos(ang) * rr).addScaledVector(up, Math.sin(ang) * rr).normalize();
    let o = origin.clone();
    let remaining = maxD;
    let dmgMult = 1;
    let penPower = def.pen || 0;
    let pens = 0;
    let traveled = 0;
    let endPoint = null;
    const seen=new Set();
    let visibleVictims=0;
    for (let iter = 0; iter < 10; iter++) {
      const wHit = rayWorld(o, dir, remaining);
      const wT = wHit ? wHit.t : remaining;
      const bHit = raycastBots(o, dir, remaining, null, seen);
      if (bHit && bHit.t < wT) {
        const hitPoint = o.clone().addScaledVector(dir, bHit.t);
        endPoint = hitPoint;
        if(bHit.bot.team===player.team)break;
        seen.add(bHit.bot);
        const falloff = weaponRangeDamage(def, traveled+bHit.t);
        const flags = {
          wallbang: pens > 0,
          smokeKill: smokes.length > 0 && smokeBlocksSeg(origin.x, origin.z, bHit.bot.pos.x, bHit.bot.pos.z),
          blindShooter: G.flashTimer > 0.35
        };
        const res = applyDamage(bHit.bot, def.damage * falloff * dmgMult, bHit.zone, player, def.id, flags);
        if(res.dmg>0&&!flags.wallbang&&!flags.smokeKill&&!flags.blindShooter)visibleVictims++;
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
        const exit=seen.size<=4&&bodyExitBudget(def,penPower,dmgMult);
        if(!exit)break;
        penPower=exit.power;dmgMult=exit.scale;
        continue;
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
    mostVisibleVictims=Math.max(mostVisibleVictims,visibleVictims);
    if(tracerStyle&&pi===0&&endPoint){
      // Decorative muzzle-to-impact line can disagree with the crosshair ray at a tight corner.
      const visualRay=endPoint.clone().sub(muzzleWorld), visualDist=visualRay.length();
      if(visualDist>.03){
        visualRay.divideScalar(visualDist);
        const block=rayWorld(muzzleWorld,visualRay,visualDist);
        const visualEnd=block&&block.t+.06<visualDist?muzzleWorld.clone().addScaledVector(visualRay,block.t):endPoint;
        spawnTracer(muzzleWorld,visualEnd,0xffe2a0,.06,tracerStyle);
      }
    }
  }
  if (anyHit) {
    if(mostVisibleVictims>1)G.lastCollateralFeedback={id:def.id,count:mostVisibleVictims,until:G.time+1.45,round:G.round};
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

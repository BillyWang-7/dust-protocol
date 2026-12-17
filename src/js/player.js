/* ============================================================
   DUST PROTOCOL — player, weapons, movement, grenades, spectate
   ============================================================ */
const keys = {};
const input = { fireHeld: false, firePressed: false, jumpQueued: false, wheelAcc: 0 };
const timers = [];
const view = { id: null, model: null };

function later(delay, fn) { timers.push({ t: G.time + delay, fn }); }
function processTimers() {
  for (let i = timers.length - 1; i >= 0; i--) {
    if (G.time >= timers[i].t) {
      const fn = timers[i].fn;
      timers.splice(i, 1);
      try { fn(); } catch (e) { console.error(e); }
    }
  }
}

/* ---------------- inventory ---------------- */
function initAmmo(id, full = true) {
  const d = WEAPONS[id];
  if (!d || d.kind !== 'gun') return;
  player.ammo[id] = { mag: d.mag, reserve: d.reserve };
}
function refillAllAmmo() {
  const owned = [];
  if (player.inv.primary) owned.push(player.inv.primary);
  if (player.inv.secondary) owned.push(player.inv.secondary);
  for (const id of owned) initAmmo(id);
}
function defaultPistol(team) { return team === TT ? 'glock' : 'usp'; }
function resetLoadoutAfterDeath() {
  const pistol = defaultPistol(player.team);
  player.inv.primary = null;
  player.inv.secondary = pistol;
  player.inv.nades = { he: 0, flash: 0, smoke: 0 };
  player.armor = 0; player.helmet = false;
  player.ammo = {};
  initAmmo(pistol);
  player.slot = 'secondary';
  player.scoped = false;
}
function slotValid(slot) {
  if (!player) return false;
  switch (slot) {
    case 'primary': return !!player.inv.primary;
    case 'secondary': return !!player.inv.secondary;
    case 'knife': return true;
    case 'he': case 'flash': case 'smoke': return player.inv.nades[slot] > 0;
  }
  return false;
}
function slotDef(slot = player.slot) {
  switch (slot) {
    case 'primary': return player.inv.primary ? WEAPONS[player.inv.primary] : null;
    case 'secondary': return player.inv.secondary ? WEAPONS[player.inv.secondary] : null;
    case 'knife': return WEAPONS.knife;
    case 'he': case 'flash': case 'smoke': return NADES[slot];
  }
  return null;
}
function curGunDef() {
  const d = slotDef();
  return d && d.kind === 'gun' ? d : null;
}
function curAmmo() {
  const d = curGunDef();
  return d ? player.ammo[d.id] : null;
}
function modelIdForSlot(slot = player.slot) {
  const d = slotDef(slot);
  if (!d) return null;
  return d.id;
}

function initPlayer() {
  player = {
    id: 'player', name: '你', team: CT, isPlayer: true,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: Math.PI, pitch: 0,
    onGround: true, crouchK: 0, eye: EYE_STAND,
    health: 100, armor: 0, helmet: false, alive: true, money: 800, kills: 0, deaths: 0, assists: 0, teamKills: 0,
    inv: { primary: null, secondary: 'usp', nades: { he: 0, flash: 0, smoke: 0 } },
    ammo: {}, slot: 'secondary', lastGunSlot: 'secondary',
    nextFire: 0, reloading: false, reloadT: 0, reloadDur: 0, reloadStage: 0, autoReloadAt: 0,
    drawT: 0, drawDur: 0, scoped: false,
    bloom: 0, sprayCount: 0, lastShotT: -10,
    recoilP: 0, recoilY: 0,
    stepDist: 0, bobT: 0, landDip: 0, nadeCooldown: 0, throwAnim: 0, knifeAnim: 0,
    vmKick: 0, swayX: 0, swayY: 0, muzzleT: 0,
    defusing: false, nearBomb: false, planting: false, nearPlant: false, nearBombDrop: false, nearPickup: null, wasDead: false,
    flashTimer: 0, lookSens: 1, scopeFov: 22,
    hitFlash: 0, lastHurtT: -10, lastAttacker: null,
    speedNow: 0
  };
  initAmmo('usp');
  camera.rotation.order = 'YXZ';
  player.team = CT;
  player.assists = 0;
}

/* ---------------- buy logic ---------------- */
function findBuyItem(id) {
  for (const sec of getBuySections(player.team)) for (const it of sec.items) if (it.id === id) return it;
  return null;
}
function itemState(item) {
  if (!player) return 'cant';
  if (G.phase !== 'buy' || !player.alive) return 'cant';
  if (item.type === 'kevlar') {
    if (player.armor >= 100) return 'owned';
  } else if (item.type === 'helmet') {
    if (player.armor >= 100 && player.helmet) return 'owned';
  } else if (item.type === 'weapon') {
    const d = WEAPONS[item.id];
    if (d.slot === 'primary' && player.inv.primary === item.id) return 'owned';
    if (d.slot === 'secondary' && player.inv.secondary === item.id) return 'owned';
  } else if (item.type === 'nade') {
    if (player.inv.nades[item.id] >= 1) return 'owned';
  }
  if (player.money < item.price) return 'cant';
  return 'ok';
}
function buyItem(itemId) {
  const item = findBuyItem(itemId);
  if (!item) return;
  const st = itemState(item);
  if (st === 'owned') { Sound.error(); showToast('已拥有该装备'); return; }
  if (st === 'cant') {
    Sound.error();
    if (G.phase !== 'buy') showToast('购买阶段已结束');
    else showToast('资金不足');
    return;
  }
  player.money -= item.price;
  if (item.type === 'kevlar') { player.armor = 100; }
  else if (item.type === 'helmet') { player.armor = 100; player.helmet = true; }
  else if (item.type === 'weapon') {
    const d = WEAPONS[item.id];
    if (d.slot === 'primary') player.inv.primary = item.id;
    else player.inv.secondary = item.id;
    initAmmo(item.id);
    switchSlot(d.slot, true);
  } else if (item.type === 'nade') {
    player.inv.nades[item.id] = 1;
  }
  Sound.buy();
  showMoneyDelta(-item.price);
  refreshBuyMenu();
  updateHUD(true);
}

/* ---------------- weapon slots / viewmodel ---------------- */
function setViewSlot(slot, silent = false) {
  const id = modelIdForSlot(slot);
  if (!id) return;
  if (view.model) view.model.outer.visible = false;
  view.id = id;
  view.model = VM_MODELS[id];
  if (view.model) {
    view.model.outer.visible = true;
    view.model.outer.position.copy(view.model.base);
    view.model.outer.rotation.copy(view.model.baseRot);
  }
  const d = slotDef(slot);
  player.drawDur = (d && d.draw) || 0.35;
  player.drawT = player.drawDur;
  if (!silent) Sound.switchWeapon();
}
function switchSlot(slot, silent = false) {
  if (!player || !player.alive) return false;
  if (!slotValid(slot)) {
    if (!silent) Sound.error();
    return false;
  }
  if (slot === player.slot && view.id === modelIdForSlot(slot)) return false;
  if (player.scoped) { player.scoped = false; $('scopeOverlay').classList.remove('on'); $('crosshair').classList.remove('scoped'); }
  player.reloading = false; player.reloadT = 0; player.autoReloadAt = 0;
  player.throwAnim = 0; player.knifeAnim = 0;
  player.bloom = 0; player.sprayCount = 0;
  player.slot = slot;
  if (slot === 'primary' || slot === 'secondary' || slot === 'knife') player.lastGunSlot = (slot === 'knife' && !player.inv.primary && !player.inv.secondary) ? 'secondary' : slot;
  setViewSlot(slot, silent);
  player.nextFire = G.time + player.drawDur + 0.02;
  return true;
}
function cycleSlot(dir) {
  const order = ['primary', 'secondary', 'knife', 'he', 'flash', 'smoke'].filter(slotValid);
  if (!order.length) return;
  let idx = order.indexOf(player.slot);
  idx = (idx + dir + order.length) % order.length;
  switchSlot(order[idx]);
}
function setScoped(on) {
  if (!player || !player.alive) return;
  const d = curGunDef();
  if (!d || !d.scope) return;
  if (on) {
    if (player.reloading || player.drawT > 0) return;
  }
  if (player.scoped === on) return;
  player.scoped = on;
  if (on) player.scopeFov = d.scopeFov || 22;
  const so = $('scopeOverlay');
  so.classList.toggle('on', on);
  so.dataset.scope = d.id;
  $('crosshair').classList.toggle('scoped', on);
  Sound.scope(on);
}
function startReload() {
  const d = curGunDef();
  if (!d || !player.alive) return;
  if (player.reloading || player.drawT > 0) return;
  const ammo = curAmmo();
  if (!ammo || ammo.mag >= d.mag || ammo.reserve <= 0) return;
  if (player.scoped) setScoped(false);
  player.reloading = true;
  player.reloadT = d.reload; player.reloadDur = d.reload; player.reloadStage = 0;
  player.autoReloadAt = 0;
  Sound.reload('out');
  const slotAt = player.slot;
  later(d.reload * 0.55, () => { if (player.reloading && player.slot === slotAt) { Sound.reload('in'); } });
  later(d.reload * 0.82, () => { if (player.reloading && player.slot === slotAt) { Sound.reload('bolt'); } });
}

/* ---------------- shooting ---------------- */
function computeSpread(def) {
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const ratio = clamp(speed / 5.3, 0, 1.5);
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
  if (!player.onGround) sp += 0.075;
  if (player.crouchK > 0.5) sp *= 0.72;
  return sp;
}

function raycastBots(origin, dir, maxDist, targetTeam) {
  let best = null;
  for (const b of bots) {
    if (!b.alive || b.team !== targetTeam) continue;
    const bx = b.pos.x, bz = b.pos.z;
    // head sphere
    {
      const cx = bx, cy = 1.64, cz = bz, r = 0.19;
      const ox = origin.x - cx, oy = origin.y - cy, oz = origin.z - cz;
      const bq = ox * dir.x + oy * dir.y + oz * dir.z;
      const cq = ox * ox + oy * oy + oz * oz - r * r;
      const disc = bq * bq - cq;
      if (disc >= 0) {
        const t = -bq - Math.sqrt(disc);
        if (t > 0.05 && t < maxDist && (!best || t < best.t)) best = { t, bot: b, zone: 'head' };
      }
    }
    // torso
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - 0.3, 0.86, bz - 0.28, bx + 0.3, 1.47, bz + 0.28);
      if (h && h.t > 0.05 && h.t < maxDist && (!best || h.t < best.t)) best = { t: h.t, bot: b, zone: 'body' };
    }
    // legs
    {
      const h = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, bx - 0.25, 0.0, bz - 0.25, bx + 0.25, 0.86, bz + 0.25);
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
  G.stats.shots++;
  player.nextFire = G.time + 60 / def.rpm;
  const firingSpray = (G.time - player.lastShotT) < 0.42;
  const firstShot = !firingSpray;
  if (firingSpray) player.sprayCount++; else player.sprayCount = 1;
  player.lastShotT = G.time;
  // --- 1. capture the exact view direction shown by the crosshair BEFORE applying this shot's recoil ---
  const q = camera.quaternion.clone();
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const origin = camera.position.clone();
  let sp = computeSpread(def);
  const speedNow = Math.hypot(player.vel.x, player.vel.z);
  // standing still first shot is pinpoint accurate for conventional guns
  if (firstShot && player.onGround && speedNow < 0.35 && !def.pellets && (!def.scope || player.scoped)) {
    sp = Math.min(sp, def.scope ? sp : 0.0008);
  }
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
  muzzleFlashLight(origin, fwd, def.scope ? 1.5 : (def.pellets ? 1.4 : 1.0));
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
        const res = applyDamage(bHit.bot, def.damage * falloff * dmgMult, bHit.zone, player, def.id);
        anyHit = true; if (res.killed) anyKill = true; if (bHit.zone === 'head') anyHead = true;
        spawnBlood(hitPoint, dir, bHit.zone === 'head' ? 6 : (pellets > 1 ? 2 : 4));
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
      if (wallPen > 0 && penPower >= penCost && pens < 3 && !wHit.isGround) {
        // penetrate this obstacle, lose damage and keep flying
        spawnDustPuff(hp, dir.clone().negate(), 2, 0xcbb28d, 0.7);
        spawnDustPuff(o.clone().addScaledVector(dir, wHit.tmax), wHit.normal, 2, 0xcbb28d, 0.6);
        spawnDecal(hp, wHit.normal, 0.1, 0.45, 0x6b5a45);
        dmgMult *= 0.62;
        penPower -= penCost;
        pens++;
        const skip = wHit.tmax + 0.03;
        o = o.clone().addScaledVector(dir, skip);
        remaining -= skip;
        if (remaining <= 0.1) { endPoint = o; break; }
        continue;
      }
      // blocked
      endPoint = hp;
      spawnDecal(hp, wHit.normal, pellets > 1 ? 0.1 : 0.15);
      spawnDustPuff(hp, wHit.normal, pellets > 1 ? 2 : 3, 0xd9bf94, 0.8);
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

/* ---------------- grenades ---------------- */
const projGeo = {
  he: new THREE.SphereGeometry(0.085, 10, 8),
  flash: new THREE.CylinderGeometry(0.055, 0.055, 0.15, 10),
  smoke: new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10)
};
function makeProjMat(type) {
  if (type === 'he') return new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.7, metalness: 0.2 });
  if (type === 'flash') return new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.4, metalness: 0.7 });
  return new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, metalness: 0.4 });
}
function launchGrenade(owner, type, pos, vel) {
  const mesh = new THREE.Mesh(projGeo[type], makeProjMat(type));
  mesh.position.copy(pos); mesh.castShadow = true;
  scene.add(mesh);
  projectiles.push({ type, pos: pos.clone(), vel: vel.clone(), t: 0, fuse: type === 'he' ? 1.7 : (type === 'flash' ? 1.45 : 1.6), mesh, owner, spin: rand(4, 10), bounced: 0 });
}

function throwNade() {
  const type = player.slot;
  if (!['he', 'flash', 'smoke'].includes(type)) return;
  if (player.inv.nades[type] <= 0) return;
  if (player.defusing) return;
  player.inv.nades[type]--;
  player.nextFire = G.time + 0.85;
  player.throwAnim = 0.36;
  player.vmKick = 0.6;
  Sound.pinPull(); Sound.whoosh();
  const e = new THREE.Euler(clamp(player.pitch, -1.4, 1.4), player.yaw, 0, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0);
  const pos = camera.position.clone().addScaledVector(fwd, 0.45).addScaledVector(right, 0.18).addScaledVector(up, -0.08);
  const vel = fwd.clone().multiplyScalar(15.2 + Math.max(0, player.pitch) * 2.5).addScaledVector(up, 3.4).addScaledVector(player.vel, 0.35);
  launchGrenade(player, type, pos, vel);
  later(0.3, () => {
    if (player.alive && (player.slot === 'he' || player.slot === 'flash' || player.slot === 'smoke') && player.inv.nades[player.slot] <= 0) {
      switchSlot(slotValid(player.lastGunSlot) ? player.lastGunSlot : 'knife', true);
    }
  });
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.t += dt;
    p.vel.y -= 13.5 * dt;
    const nx = p.pos.x + p.vel.x * dt, ny = p.pos.y + p.vel.y * dt, nz = p.pos.z + p.vel.z * dt;
    // ground bounce
    if (ny < 0.09) {
      if (p.vel.y < -1.6) {
        Sound.grenadeBounce(clamp(1 / (1 + p.pos.distanceTo(camera.position) * 0.12), 0.1, 1));
        p.vel.y *= -0.42; p.vel.x *= 0.72; p.vel.z *= 0.72; p.bounced++;
      } else { p.vel.y = 0; p.vel.x *= 0.9; p.vel.z *= 0.9; }
      p.pos.y = 0.09;
    } else p.pos.y = ny;
    // wall bounce (axis separated)
    if (physicalBlockedAt(nx, p.pos.z, 0.07)) { p.vel.x *= -0.45; } else p.pos.x = nx;
    if (physicalBlockedAt(p.pos.x, nz, 0.07)) { p.vel.z *= -0.45; } else p.pos.z = nz;
    // clamp inside map bounds
    const gl = GW * TILE / 2 - 1;
    p.pos.x = clamp(p.pos.x, -gl, gl); p.pos.z = clamp(p.pos.z, -gl, gl);
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.z += p.spin * 0.7 * dt;
    if (p.t >= p.fuse) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
      detonateNade(p);
    }
  }
}

function detonateNade(p) {
  const pos = new THREE.Vector3(p.pos.x, Math.max(0.15, p.pos.y), p.pos.z);
  const distToPlayer = pos.distanceTo(camera.position);
  const pan = spatialPan(pos);
  const vol = clamp(1 / (1 + distToPlayer * 0.075), 0.08, 1);
  if (p.type === 'he') {
    spawnExplosionFx(pos, false);
    Sound.explosion(vol, pan);
    if (distToPlayer < 18) G.shake = Math.max(G.shake, clamp(1 - distToPlayer / 18, 0, 1) * 0.8);
    const targets = [player, ...bots];
    for (const t of targets) {
      if (!t.alive) continue;
      if (p.owner && p.owner.isBot && t !== player && t.team === p.owner.team) continue; // bot grenades don't team-kill
      const d = Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z);
      if (d > 9.5) continue;
      if (!losClear(pos.x, pos.z, t.pos.x, t.pos.z, true)) continue;
      let raw = 105 * Math.pow(1 - d / 9.5, 1.15) + 6;
      if (t === player) raw *= 0.72;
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
      if (p.owner && p.owner.isBot && b.team === p.owner.team) continue; // bot flash doesn't blind its own squad
      applyFlash(b, false);
    }
  } else {
    spawnSmoke(pos);
    Sound._noise({ type: 'highpass', freq: 2200, vol: 0.22, dur: 1.1, attack: 0.05, pan });
  }
}

function spawnSmoke(pos) {
  const center = new THREE.Vector3(pos.x, 0.1, pos.z);
  const s = { pos: center, t: 0, dur: 11, radius: 2.8, sprites: [] };
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.SpriteMaterial({ map: TEX.smoke, transparent: true, opacity: 0, depthWrite: false, color: 0xd9d5cc });
    const spr = new THREE.Sprite(mat);
    const a = rand(0, Math.PI * 2), r = rand(0, 1.9);
    spr.userData = { bx: Math.cos(a) * r, bz: Math.sin(a) * r, by: rand(0.3, 2.7), ph: rand(0, 6.28), size: rand(2.4, 3.8), rotSpd: rand(-0.25, 0.25) };
    spr.position.set(center.x + spr.userData.bx, spr.userData.by, center.z + spr.userData.bz);
    spr.scale.setScalar(1);
    scene.add(spr);
    s.sprites.push(spr);
  }
  smokes.push(s);
}

function updateSmokes(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.t += dt;
    let k = s.t / s.dur;
    let alpha;
    if (s.t < 0.6) alpha = s.t / 0.6;
    else if (s.t > s.dur - 1.2) alpha = Math.max(0, (s.dur - s.t) / 1.2);
    else alpha = 1;
    for (const spr of s.sprites) {
      const u = spr.userData;
      const drift = Math.sin(G.time * 0.35 + u.ph) * 0.35;
      spr.position.set(s.pos.x + u.bx * (0.7 + 0.3 * Math.min(1, k * 3)) + drift, u.by + Math.sin(G.time * 0.5 + u.ph) * 0.12, s.pos.z + u.bz * (0.7 + 0.3 * Math.min(1, k * 3)));
      spr.scale.setScalar(u.size * (0.45 + 0.55 * Math.min(1, s.t / 1.1)));
      spr.material.opacity = alpha * 0.6;
      spr.material.rotation += u.rotSpd * dt;
    }
    if (s.t >= s.dur) {
      for (const spr of s.sprites) { scene.remove(spr); spr.material.dispose(); }
      smokes.splice(i, 1);
    }
  }
}

function spatialPan(pos) {
  const dx = pos.x - camera.position.x, dz = pos.z - camera.position.z;
  const dist = Math.hypot(dx, dz) || 1;
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  return clamp((dx * rx + dz * rz) / dist, -0.85, 0.85);
}

/* ---------------- dropped loot & pickups ---------------- */
const pickups = [];
let pickupSeq = 0;

function clearPickups() {
  for (const p of pickups) if (p.group.parent) p.group.parent.remove(p.group);
  pickups.length = 0;
  if (player) player.nearPickup = null;
}

function spawnPickup(kind, id, pos, opt = {}) {
  let fx = pos.x + rand(-0.3, 0.3), fz = pos.z + rand(-0.3, 0.3);
  if (isBlockedAt(fx, fz) || circleBlocked(fx, fz, 0.3)) { fx = pos.x; fz = pos.z; }
  const g = new THREE.Group();
  g.position.set(fx, 0, fz);
  const color = kind === 'weapon' ? 0xffc069 : (id === 'he' ? 0xff9a4a : id === 'flash' ? 0xbfe3ff : 0xc8d0d6);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.47, 26), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring);
  const glowMat = new THREE.SpriteMaterial({ map: TEX.glow, color, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat); glow.position.set(0, 0.42, 0); glow.scale.set(0.85, 0.85, 1); g.add(glow);
  let itemMesh;
  if (kind === 'weapon') {
    const gun = createWorldGun(id);
    itemMesh = gun.group;
    itemMesh.scale.setScalar(0.9);
    itemMesh.rotation.set(0, rand(0, 6.28), Math.PI / 2 * 0.92);
    itemMesh.position.set(0, 0.17, 0);
    itemMesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(itemMesh);
  } else {
    itemMesh = new THREE.Group();
    if (id === 'he') addSphere(itemMesh, VM.green, 0.09, 0, 0, 0, 0.95, 1.15, 0.95, 10);
    else if (id === 'flash') { addCyl(itemMesh, VM.steelDark, 0.055, 0.055, 0.15, 0, 0, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.steel, 0.059, 0.059, 0.03, 0, 0.03, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.dark, 0.03, 0.034, 0.045, 0, 0.11, 0, 0, 0, 0, 10); }
    else { addCyl(itemMesh, VM.polymer, 0.058, 0.058, 0.16, 0, 0, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.tan, 0.061, 0.061, 0.03, 0, 0.03, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.tan, 0.061, 0.061, 0.02, 0, -0.035, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.steelDark, 0.03, 0.034, 0.045, 0, 0.11, 0, 0, 0, 0, 10); }
    itemMesh.position.set(0, 0.2, 0); itemMesh.rotation.z = 1.15;
    itemMesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(itemMesh);
  }
  const p = {
    id: 'pk' + (pickupSeq++), kind, weaponId: kind === 'weapon' ? id : null, nadeType: kind === 'nade' ? id : null,
    count: opt.count || 1, ammo: opt.ammo || null, group: g, ringMat, glowMat, itemMesh,
    x: fx, z: fz, readyAt: G.time + (opt.delay !== undefined ? opt.delay : 0.4), t: rand(0, 6.28)
  };
  scene.add(g);
  pickups.push(p);
  while (pickups.length > 40) { const old = pickups.shift(); if (old.group.parent) old.group.parent.remove(old.group); }
  return p;
}

function pickupDisplayName(p) {
  if (p.kind === 'weapon') { const w = WEAPONS[p.weaponId]; return w ? w.name : p.weaponId; }
  const n = NADES[p.nadeType]; return n ? n.name + (p.count > 1 ? ' ×' + p.count : '') : '投掷物';
}

function updatePickups(dt) {
  player.nearBombDrop = false;
  if (player.nearBomb && bomb && bomb.state === 'planted') player.nearPickup = null;
  else {
    let best = null, bd = 1.9;
    if (player.alive && G.state === 'playing' && G.phase !== 'roundEnd' && G.phase !== 'buy') {
      for (const p of pickups) {
        if (G.time < p.readyAt) continue;
        const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
        if (d < bd) { bd = d; best = p; }
      }
      // dropped C4 can be recovered by a T-side player
      if (player.team === TT && bomb && bomb.state === 'dropped' && G.phase === 'live') {
        if (Math.hypot(bomb.pos.x - player.pos.x, bomb.pos.z - player.pos.z) < 2.2) player.nearBombDrop = true;
      }
    }
    player.nearPickup = best;
  }
  for (const p of pickups) {
    p.t += dt;
    const s = 1 + Math.sin(p.t * 3.4) * 0.08;
    p.ringMat.opacity = 0.45 + 0.2 * Math.sin(p.t * 3.4);
    p.glowMat.opacity = 0.28 + 0.12 * Math.sin(p.t * 3.4 + 1);
    if (p.itemMesh) p.itemMesh.position.y = (p.kind === 'weapon' ? 0.17 : 0.2) + Math.sin(p.t * 2.4) * 0.025;
    if (p === player.nearPickup) { p.group.scale.setScalar(1.0); }
    else p.group.scale.setScalar(1.0);
  }
}

function tryPickupNearby() {
  const p = player.nearPickup;
  if (!p || !player.alive) return false;
  if (p.kind === 'nade') {
    const cur = player.inv.nades[p.nadeType] || 0;
    const add = Math.min(p.count, Math.max(0, 2 - cur));
    if (add <= 0) { showToast('该投掷物已达携带上限（2）'); Sound.error(); return false; }
    player.inv.nades[p.nadeType] = cur + add;
    p.count -= add;
    showToast(`拾取 ${NADES[p.nadeType].name} ×${add}`);
    Sound.buy();
    if (p.count <= 0) { if (p.group.parent) p.group.parent.remove(p.group); pickups.splice(pickups.indexOf(p), 1); }
    player.nearPickup = null; updateHUD(true);
    return true;
  }
  const d = WEAPONS[p.weaponId];
  if (!d) return false;
  const slot = d.slot;
  if (slot !== 'primary' && slot !== 'secondary') return false;
  const oldId = slot === 'primary' ? player.inv.primary : player.inv.secondary;
  if (oldId === p.weaponId) {
    // same weapon: merge reserve ammo instead of dropping a duplicate
    const cur = player.ammo[p.weaponId];
    if (cur && p.ammo) {
      cur.reserve = Math.min(Math.round(d.reserve * 1.5), cur.reserve + p.ammo.reserve);
      cur.mag = Math.max(cur.mag, Math.min(d.mag, p.ammo.mag));
    }
    showToast(`补充弹药 ${d.name}`);
  } else {
    if (oldId) {
      const oldAmmo = player.ammo[oldId] ? { mag: player.ammo[oldId].mag, reserve: player.ammo[oldId].reserve } : { mag: WEAPONS[oldId].mag, reserve: WEAPONS[oldId].reserve };
      const backX = player.pos.x + Math.sin(player.yaw) * 1.05, backZ = player.pos.z + Math.cos(player.yaw) * 1.05;
      spawnPickup('weapon', oldId, { x: backX, z: backZ }, { ammo: oldAmmo, delay: 1.8 });
    }
    if (slot === 'primary') player.inv.primary = p.weaponId; else player.inv.secondary = p.weaponId;
    player.ammo[p.weaponId] = { mag: p.ammo ? p.ammo.mag : d.mag, reserve: p.ammo ? p.ammo.reserve : d.reserve };
    switchSlot(slot, true);
    player.drawT = 0;
    showToast(`拾取 ${d.name}`);
  }
  Sound.switchWeapon();
  if (p.group.parent) p.group.parent.remove(p.group);
  pickups.splice(pickups.indexOf(p), 1);
  player.nearPickup = null;
  updateHUD(true);
  return true;
}

function tryPickupBomb() {
  if (!player.alive || !bomb || bomb.state !== 'dropped' || player.team !== TT) return false;
  if (Math.hypot(bomb.pos.x - player.pos.x, bomb.pos.z - player.pos.z) > 2.4) return false;
  bomb.state = 'carried'; bomb.carrier = player; bomb.retriever = null; bomb.mesh.visible = false;
  bomb.plantProgress = 0;
  player.nearBombDrop = false;
  showToast('已拾取 C4 · 前往 A / B 爆破点按住 E 安放', 2.4);
  addKillfeed({ sys: true, text: '你拾取了 C4', team: TT });
  Sound.buy();
  return true;
}

/* ---------------- player update ---------------- */
function updatePlayer(dt) {
  if (!player) return;
  // decay flash timer even when dead
  if (G.flashTimer > 0) G.flashTimer = Math.max(0, G.flashTimer - dt);
  if (!player.alive) {
    if (view.model) view.model.outer.visible = false;
    return;
  }
  const active = G.state === 'playing' && !G.paused && !G.buyOpen && G.phase !== 'roundEnd';
  const canMove = active && (G.phase === 'live' || G.phase === 'planted');
  const def = slotDef();
  const crouchHeld = !!(keys.ControlLeft || keys.ControlRight || keys.KeyC) && canMove;
  player.crouchK = damp(player.crouchK, crouchHeld ? 1 : 0, 12, dt);
  const crouching = player.crouchK > 0.5;
  const walking = !!(keys.ShiftLeft || keys.ShiftRight);

  // speed
  let speed = 5.3;
  if (def) {
    if (def.kind === 'melee') speed = 5.3 * (def.speed || 1.08);
    else if (def.kind === 'grenade') speed = 5.3 * 1.02;
    else speed = 5.3 * (def.speed || 1);
  }
  if (player.scoped) speed *= 0.58;
  if (crouching) speed *= 0.52;
  if (walking) speed *= 0.52;
  if (player.reloading) speed *= 0.96;
  if (player.defusing) speed = 0;

  // movement input
  let ix = 0, iz = 0;
  if (canMove) {
    if (keys.KeyW) iz += 1;
    if (keys.KeyS) iz -= 1;
    if (keys.KeyD) ix += 1;
    if (keys.KeyA) ix -= 1;
  }
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let wx = fx * iz + rx * ix, wz = fz * iz + rz * ix;
  const wl = Math.hypot(wx, wz);
  if (wl > 1e-4) { wx /= wl; wz /= wl; }
  const targetVx = wx * speed, targetVz = wz * speed;
  if (player.onGround) {
    player.vel.x = damp(player.vel.x, targetVx, wl > 0.01 ? 15 : 12, dt);
    player.vel.z = damp(player.vel.z, targetVz, wl > 0.01 ? 15 : 12, dt);
  } else {
    player.vel.x = damp(player.vel.x, targetVx, 2.6, dt);
    player.vel.z = damp(player.vel.z, targetVz, 2.6, dt);
  }

  // jump
  if (input.jumpQueued) {
    input.jumpQueued = false;
    if (canMove && player.onGround && !player.defusing) {
      player.vel.y = 5.35;
      player.onGround = false;
      Sound.jump();
    }
  }
  // gravity & vertical
  if (!player.onGround) {
    player.vel.y -= 15.5 * dt;
    player.pos.y += player.vel.y * dt;
    if (player.pos.y <= 0) {
      player.pos.y = 0;
      if (player.vel.y < -2.2) {
        const v = clamp(-player.vel.y / 7, 0.3, 1);
        Sound.land(v);
        player.landDip = v;
        G.shake = Math.max(G.shake, v * 0.12);
      }
      player.vel.y = 0; player.onGround = true;
    }
  }
  // horizontal move & collision
  moveEntity(player.pos, player.vel.x * dt, player.vel.z * dt, PLAYER_RADIUS);
  const worldLim = GW * TILE / 2 - 0.6;
  player.pos.x = clamp(player.pos.x, -worldLim, worldLim);
  player.pos.z = clamp(player.pos.z, -worldLim, worldLim);

  const speedNow = Math.hypot(player.vel.x, player.vel.z);
  player.speedNow = speedNow;

  // soft separation from bots
  for (const b of bots) {
    if (!b.alive) continue;
    const dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.001 && d < 0.72) {
      const push = (0.72 - d) * 0.55;
      const nx = player.pos.x + (dx / d) * push, nz = player.pos.z + (dz / d) * push;
      if (!circleBlocked(nx, nz, PLAYER_RADIUS)) { player.pos.x = nx; player.pos.z = nz; }
      const bx = b.pos.x - (dx / d) * push * 0.7, bz = b.pos.z - (dz / d) * push * 0.7;
      if (!circleBlocked(bx, bz, 0.36)) { b.pos.x = bx; b.pos.z = bz; }
    }
  }

  // footsteps
  if (player.onGround && canMove && speedNow > 0.9 && !walking && !crouching && !player.defusing) {
    player.stepDist += speedNow * dt;
    if (player.stepDist > 2.05) {
      player.stepDist = 0;
      Sound.step(clamp(speedNow / 5.0, 0.5, 1.0));
    }
  } else if (speedNow < 0.4) {
    player.stepDist = Math.min(player.stepDist, 1.2);
  }

  // bob & camera
  const speedRatio = clamp(speedNow / 5.3, 0, 1.3);
  if (player.onGround) player.bobT += dt * (2.2 + speedNow * 1.55);
  const bobAmp = player.onGround ? speedRatio * (1 - player.crouchK * 0.35) : 0;
  const bobY = Math.sin(player.bobT * 2.0) * 0.021 * bobAmp;
  player.landDip = damp(player.landDip, 0, 9, dt);
  const eye = lerp(EYE_STAND, EYE_CROUCH, player.crouchK);
  player.eye = eye;

  // recoil recovery
  if (G.time - player.lastShotT > 0.095) {
    player.recoilP = damp(player.recoilP, 0, 8.5, dt);
    player.recoilY = damp(player.recoilY, 0, 8.5, dt);
    if (Math.abs(player.recoilP) < 0.0002) player.recoilP = 0;
    if (Math.abs(player.recoilY) < 0.0002) player.recoilY = 0;
  }
  // bloom decay
  if (G.time - player.lastShotT > 0.24) {
    player.bloom = damp(player.bloom, 0, 5.5, dt);
    if (player.bloom < 0.0001) player.bloom = 0;
  }
  if (G.time - player.lastShotT > 0.45) player.sprayCount = 0;

  // camera shake
  G.shake = damp(G.shake, 0, 7.5, dt);
  const sh = G.shake;
  const shX = sh * 0.03 * Math.sin(G.time * 63.0), shY = sh * 0.03 * Math.sin(G.time * 71.0 + 1.3);
  camera.position.set(player.pos.x, player.pos.y + eye + bobY - player.landDip * 0.055, player.pos.z);
  camera.rotation.y = player.yaw + player.recoilY + shY * 0.6;
  camera.rotation.x = clamp(player.pitch + player.recoilP, -1.53, 1.53) + shX * 0.6;
  camera.rotation.z = -ix * 0.012 * (player.onGround ? 1 : 0.3) + sh * 0.012 * Math.sin(G.time * 57);
  // FOV
  const targetFov = player.scoped ? (player.scopeFov || 22) : 75;
  const newFov = damp(camera.fov, targetFov, 18, dt);
  if (Math.abs(newFov - camera.fov) > 0.005) {
    camera.fov = newFov;
    camera.updateProjectionMatrix();
  }

  // fallback pointer-look: if the cursor is parked against a window edge, keep turning (no dead stop)
  if (player.alive && !G.locked && G.fallbackLock && typeof pointerLook !== 'undefined' && (pointerLook.edgeX || pointerLook.edgeY) && active) {
    const es = 2.1;
    player.yaw -= pointerLook.edgeX * es * dt;
    player.pitch = clamp(player.pitch - pointerLook.edgeY * es * 0.72 * dt, -1.5, 1.5);
    player.swayX = clamp(player.swayX + pointerLook.edgeX * 30, -22, 22);
  }
  if (player.alive && !G.locked && G.fallbackLock && (player.yaw > Math.PI || player.yaw < -Math.PI)) {
    player.yaw = ((player.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  // defuse check
  player.defusing = false;
  player.nearBomb = false;
  if (bomb && bomb.state === 'planted' && (G.phase === 'planted') && active) {
    const dx = player.pos.x - bomb.pos.x, dz = player.pos.z - bomb.pos.z;
    if (Math.hypot(dx, dz) < 2.35) {
      player.nearBomb = true;
      if (keys.KeyE && player.onGround) {
        player.defusing = true;
        if (speedNow > 0.7) player.defusing = false;
      }
    }
  }

  // plant check (T side): hold E anywhere inside bombsite A or B while carrying C4
  player.planting = false;
  player.nearPlant = false;
  player.plantSite = null;
  if (bomb && bomb.state === 'carried' && bomb.carrier === player && active) {
    if (G.phase === 'live' && player.onGround) {
      const ptA = tileCenter(...PLANT_TILES.A), ptB = tileCenter(...PLANT_TILES.B);
      const dA = Math.hypot(player.pos.x - ptA.x, player.pos.z - ptA.z);
      const dB = Math.hypot(player.pos.x - ptB.x, player.pos.z - ptB.z);
      const site = dA < 4.6 ? 'A' : (dB < 4.6 ? 'B' : null);
      if (site) {
        player.nearPlant = true; player.plantSite = site;
        if (keys.KeyE && speedNow < 0.9) {
          player.planting = true;
          bomb.plantProgress = clamp(bomb.plantProgress + dt / PLANT_TIME, 0, 1);
          if (bomb.plantProgress >= 1) plantBombByPlayer(site);
        }
      }
    }
    if (!player.planting) bomb.plantProgress = Math.max(0, bomb.plantProgress - dt * 1.4);
  }

  // viewmodel timers
  player.drawT = Math.max(0, player.drawT - dt);
  player.muzzleT = Math.max(0, player.muzzleT - dt);
  player.nadeCooldown = Math.max(0, player.nadeCooldown - dt);
  player.throwAnim = Math.max(0, player.throwAnim - dt);
  player.knifeAnim = Math.max(0, player.knifeAnim - dt);
  player.vmKick = damp(player.vmKick, 0, 16, dt);
  player.swayX = damp(player.swayX, 0, 9, dt);
  player.swayY = damp(player.swayY, 0, 9, dt);
  if (player.reloading) {
    player.reloadT -= dt;
    if (player.reloadT <= 0) {
      const d = curGunDef();
      const ammo = curAmmo();
      if (d && ammo) {
        const need = d.mag - ammo.mag;
        const take = Math.min(need, ammo.reserve);
        ammo.mag += take; ammo.reserve -= take;
      }
      player.reloading = false; player.reloadT = 0;
    }
  } else if (player.autoReloadAt > 0 && G.time >= player.autoReloadAt) {
    player.autoReloadAt = 0;
    startReload();
  }

  updateViewModel(dt, speedRatio, ix, walking);
}

function updateViewModel(dt, speedRatio, ix, walking) {
  const m = view.model;
  if (!m) return;
  const show = player.alive && G.state === 'playing' && !player.scoped;
  m.outer.visible = show;
  if (m.flashMesh) m.flashMesh.visible = player.muzzleT > 0 && show;
  if (m.flashSide) m.flashSide.visible = player.muzzleT > 0 && show;
  if (!show) return;
  const def = slotDef();
  const pos = m.base.clone();
  const rot = new THREE.Euler(m.baseRot.x, m.baseRot.y, m.baseRot.z);
  // walk bob
  const amp = player.onGround ? clamp(speedRatio, 0, 1.2) * (walking ? 0.55 : 1) : 0.25;
  const bobT = player.bobT;
  pos.x += Math.sin(bobT) * 0.0085 * amp;
  pos.y += -Math.abs(Math.cos(bobT)) * 0.0075 * amp + Math.sin(G.time * 1.5) * 0.0022;
  // look sway
  pos.x += -player.swayX * 0.00035;
  pos.y += player.swayY * 0.00028;
  rot.y += -player.swayX * 0.00075;
  rot.x += player.swayY * 0.0007;
  // strafe tilt
  rot.z += -ix * 0.02 * (player.onGround ? 1 : 0.4);
  // recoil kick
  const k = player.vmKick;
  pos.z += k * 0.062;
  pos.y += k * 0.012;
  rot.x += k * 0.11;
  rot.z += k * 0.02;
  // land dip
  pos.y -= player.landDip * 0.07;
  // draw animation
  if (player.drawT > 0 && player.drawDur > 0) {
    const d = clamp(player.drawT / player.drawDur, 0, 1);
    const e = d * d * (3 - 2 * d);
    pos.y -= e * 0.3;
    pos.z -= e * 0.08;
    rot.x -= e * 0.55;
    rot.z += e * 0.22;
  }
  // reload animation
  if (player.reloading) {
    const p = clamp(1 - player.reloadT / player.reloadDur, 0, 1);
    const s = Math.sin(Math.PI * p);
    pos.y -= s * 0.17;
    pos.x -= s * 0.025;
    rot.x -= s * 0.48;
    rot.z += s * 0.34;
    rot.y += s * 0.12;
  }
  // knife slash
  if (player.knifeAnim > 0) {
    const p = 1 - player.knifeAnim / 0.28;
    const s = Math.sin(Math.PI * clamp(p, 0, 1));
    pos.x -= s * 0.14; pos.z -= s * 0.12; pos.y += s * 0.04;
    rot.y -= s * 0.95; rot.x -= s * 0.3; rot.z += s * 0.25;
  }
  // nade throw
  if (player.throwAnim > 0) {
    const p = 1 - player.throwAnim / 0.36;
    const s = Math.sin(Math.PI * clamp(p, 0, 1));
    pos.z -= s * 0.2; pos.y += s * 0.05;
    rot.x -= s * 0.85;
  }
  // AWP / scoped slight lowering not needed
  m.outer.position.copy(pos);
  m.outer.rotation.copy(rot);
}

function handleShooting() {
  if (!player || !player.alive) return;
  if (G.state !== 'playing' || G.paused || G.buyOpen || G.phase === 'roundEnd' || G.phase === 'buy') return;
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

/* ---------------- spectate camera ---------------- */
function updateSpectate(dt) {
  const alive = player ? bots.filter(b => b.team === player.team && b.alive) : [];
  if (alive.length) {
    G.spectateIdx = ((G.spectateIdx % alive.length) + alive.length) % alive.length;
    const b = alive[G.spectateIdx];
    const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    const desired = new THREE.Vector3(b.pos.x - fx * 3.7 + 0.6, 2.55, b.pos.z - fz * 3.7 + 0.4);
    // avoid camera going into walls
    if (isBlockedAt(desired.x, desired.z)) {
      desired.set(b.pos.x - fx * 1.6, 2.2, b.pos.z - fz * 1.6);
    }
    camera.position.lerp(desired, 1 - Math.exp(-5 * dt));
    const look = new THREE.Vector3(b.pos.x + fx * 5.5, 1.25, b.pos.z + fz * 5.5);
    camera.lookAt(look);
  } else {
    const target = (bomb && (bomb.state === 'planted' || bomb.state === 'defused' || bomb.state === 'exploded')) ? bomb.pos : new THREE.Vector3(0, 0, 0);
    const ang = G.time * 0.25;
    const desired = new THREE.Vector3(target.x + Math.cos(ang) * 9, 9.5, target.z + Math.sin(ang) * 9);
    camera.position.lerp(desired, 1 - Math.exp(-3 * dt));
    camera.lookAt(target.x, 0.5, target.z);
  }
  const newFov = damp(camera.fov, 68, 8, dt);
  if (Math.abs(newFov - camera.fov) > 0.01) { camera.fov = newFov; camera.updateProjectionMatrix(); }
}

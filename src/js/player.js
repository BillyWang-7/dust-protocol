/* ============================================================
   DUST PROTOCOL — player, weapons, movement, grenades, spectate
   ============================================================ */
const keys = {};
const input = { fireHeld: false, firePressed: false, jumpQueued: false, wheelAcc: 0 };
const timers = [];
const view = { id: null, model: null, smPos: null, smRot: null, smValid: false };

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
  player.inv.nades = { he: 0, flash: 0, smoke: 0, molotov: 0 };
  player.armor = 0; player.helmet = false;
  player.ammo = {};
  player.buyLog = [];
  player.defuseKit = false;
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
    case 'he': case 'flash': case 'smoke': case 'molotov': return player.inv.nades[slot] > 0;
  }
  return false;
}
function slotDef(slot = player.slot) {
  switch (slot) {
    case 'primary': return player.inv.primary ? WEAPONS[player.inv.primary] : null;
    case 'secondary': return player.inv.secondary ? WEAPONS[player.inv.secondary] : null;
    case 'knife': return WEAPONS.knife;
    case 'he': case 'flash': case 'smoke': case 'molotov': return NADES[slot];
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
    inv: { primary: null, secondary: 'usp', nades: { he: 0, flash: 0, smoke: 0, molotov: 0 } },
    ammo: {}, slot: 'secondary', lastGunSlot: 'secondary',
    nextFire: 0, reloading: false, reloadT: 0, reloadDur: 0, reloadStage: 0, autoReloadAt: 0,
    drawT: 0, drawDur: 0, scoped: false,
    bloom: 0, sprayCount: 0, lastShotT: -10,
    recoilP: 0, recoilY: 0,
    stepDist: 0, bobT: 0, landDip: 0, nadeCooldown: 0, throwAnim: 0, knifeAnim: 0,
    vmKick: 0, swayX: 0, swayY: 0, muzzleT: 0,
    defusing: false, nearBomb: false, planting: false, nearPlant: false, nearBombDrop: false, nearPickup: null, nearPickups: [], nearPickupIdx: 0, wasDead: false,
    flashTimer: 0, lookSens: 1, scopeFov: 22,
    hitFlash: 0, lastHurtT: -10, lastAttacker: null,
    buyLog: [], defuseKit: false,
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
function purchasePrice(item) {
  if (item.type === 'helmet' && player.armor >= 100 && !player.helmet) {
    // A full vest needs only the helmet upgrade, not another vest.
    return item.price - (findBuyItem('kevlar')?.price || 650);
  }
  return item.price;
}
function buyCredit(item) {
  if (item.type !== 'weapon') return 0;
  const oldId = player.inv[WEAPONS[item.id].slot];
  const i = oldId && oldId !== item.id ? buyRecordIndex(oldId) : -1;
  return i >= 0 ? player.buyLog[i].price : 0;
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
    if (player.inv.nades[item.id] >= (NADE_CAPS[item.id] || 1)) return 'owned';
  } else if (item.type === 'kit') {
    if (player.defuseKit) return 'owned';
  }
  if (player.money + buyCredit(item) < purchasePrice(item)) return 'cant';
  return 'ok';
}
function buyItem(itemId) {
  const item = findBuyItem(itemId);
  if (!item) return;
  const st = itemState(item);
  if (st === 'owned') { Sound.error(); showToast('已拥有该装备 · 点击卡片可退款'); return; }
  if (st === 'cant') {
    Sound.error();
    if (G.phase !== 'buy') showToast('购买阶段已结束');
    else showToast('资金不足');
    return;
  }
  const price = purchasePrice(item);
  const credit = buyCredit(item);
  const rec = { id: item.id, type: item.type, price };
  if (!player.buyLog) player.buyLog = [];
  if (item.type === 'kevlar' || item.type === 'helmet') {
    rec.priorArmor = player.armor;
    rec.priorHelmet = player.helmet;
    player.armor = 100;
    if (item.type === 'helmet') player.helmet = true;
  } else if (item.type === 'kit') {
    player.defuseKit = true;
  } else if (item.type === 'weapon') {
    const d = WEAPONS[item.id];
    const oldId = player.inv[d.slot];
    const oi = oldId ? buyRecordIndex(oldId) : -1;
    const oldRec = oi >= 0 ? player.buyLog[oi] : null;
    rec.priorWeapon = oldRec ? oldRec.priorWeapon : oldId;
    rec.priorAmmo = oldRec ? oldRec.priorAmmo : (oldId && player.ammo[oldId] ? { ...player.ammo[oldId] } : null);
    if (oldRec) {
      player.buyLog.splice(oi, 1);
      delete player.ammo[oldId];
    }
    player.inv[d.slot] = item.id;
    initAmmo(item.id);
    switchSlot(d.slot, true);
  } else if (item.type === 'nade') {
    player.inv.nades[item.id] = (player.inv.nades[item.id] | 0) + 1;
  }
  player.buyLog.push(rec);
  player.money = Math.min(MAX_MONEY, player.money - price + credit);
  Sound.buy();
  showMoneyDelta(credit - price);
  refreshBuyMenu();
  updateHUD(true);
}

/* ---------------- buy-phase refunds ---------------- */
function buyRecordIndex(itemId) {
  const log = player && player.buyLog ? player.buyLog : [];
  for (let i = log.length - 1; i >= 0; i--) if (log[i].id === itemId) return i;
  return -1;
}
function refundInfo(itemId) {
  if (!player || G.phase !== 'buy' || !player.alive) return null;
  const i = buyRecordIndex(itemId);
  return i >= 0 ? player.buyLog[i] : null;
}
function refundItem(itemId) {
  if (!player || !player.alive) return false;
  if (G.phase !== 'buy') { Sound.error(); showToast('购买阶段已结束，无法退款'); return false; }
  const item = findBuyItem(itemId);
  if (!item) return false;
  const log = player.buyLog || [];
  const idx = buyRecordIndex(itemId);
  if (idx < 0) { Sound.error(); showToast('该装备不可退款'); return false; }
  const rec = log[idx];
  log.splice(idx, 1);
  let refund = rec.price;
  if (rec.type === 'kevlar') {
    player.armor = rec.priorArmor;
    player.helmet = rec.priorHelmet;
    const hi = buyRecordIndex('kevlarhelmet');
    if (hi >= 0) { refund += log[hi].price; log.splice(hi, 1); }
  } else if (rec.type === 'helmet') {
    player.armor = rec.priorArmor;
    player.helmet = rec.priorHelmet;
  } else if (rec.type === 'weapon') {
    const d = WEAPONS[rec.id];
    if (d && player.inv[d.slot] === rec.id) {
      player.inv[d.slot] = rec.priorWeapon ?? (d.slot === 'secondary' ? defaultPistol(player.team) : null);
      delete player.ammo[rec.id];
      const restore = player.inv[d.slot];
      if (restore) {
        if (rec.priorAmmo) player.ammo[restore] = { ...rec.priorAmmo };
        else initAmmo(restore);
      }
      if (player.slot === d.slot) {
        clearScope();
        player.slot = '';
        switchSlot(restore ? d.slot : player.inv.secondary ? 'secondary' : 'knife', true);
      }
    }
  } else if (rec.type === 'nade') {
    player.inv.nades[rec.id] = Math.max(0, (player.inv.nades[rec.id] | 0) - 1);
    if (player.inv.nades[rec.id] <= 0 && player.slot === rec.id) { player.slot = ''; switchSlot(slotValid(player.lastGunSlot) ? player.lastGunSlot : 'knife', true); }
  } else if (rec.type === 'kit') {
    player.defuseKit = false;
  }
  player.money = Math.min(MAX_MONEY, player.money + refund);
  showMoneyDelta(refund);
  Sound.buy();
  const nm = item.name || (WEAPONS[item.id] && WEAPONS[item.id].name) || itemId;
  showToast(`已退款 ${nm}  +$${refund}`);
  refreshBuyMenu();
  updateHUD(true);
  return true;
}

/* ---------------- weapon slots / viewmodel ---------------- */
function clearScope() {
  if (!player) return;
  player.scoped = false;
  const so = $('scopeOverlay'); if (so) so.classList.remove('on');
  const ch = $('crosshair'); if (ch) { ch.classList.remove('scoped'); ch.classList.remove('keep'); }
}
function setViewSlot(slot, silent = false) {
  const id = modelIdForSlot(slot);
  if (!id) return;
  if (view.model) view.model.outer.visible = false;
  view.id = id;
  view.model = VM_MODELS[id];
  view.smValid = false;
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
  if (player.scoped) clearScope();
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
  if (player.scoped === on) return;
  const d = curGunDef();
  if (!d || !d.scope) return;
  if (on) {
    // cannot raise the scope mid-reload, while the gun is still coming up, or while planting
    if (player.reloading || player.planting || player.drawT > 0.05 || G.phase === 'buy') return;
  }
  player.scoped = on;
  if (on) player.scopeFov = d.scopeFov || 22;
  const so = $('scopeOverlay');
  so.classList.toggle('on', on);
  if (on) so.dataset.scope = d.id;
  const ch = $('crosshair');
  ch.classList.toggle('scoped', on);
  ch.classList.toggle('keep', on && !(G.cross && G.cross.hideScoped));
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
  if (G.phase === 'live' || G.phase === 'planted') reportBotSound(player.pos, player.team, 7, 'reload');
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
  if (G.phase === 'live' || G.phase === 'planted') reportBotSound(player.pos, player.team, ['usp', 'mp5sd', 'm4a1s'].includes(def.id) ? 13 : 22, 'shot');
  if (G.phase !== 'roundEnd') G.stats.shots++;   // post-round free fire is not part of match accuracy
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
        const flags = {
          wallbang: pens > 0,
          smokeKill: smokes.length > 0 && smokeBlocksSeg(origin.x, origin.z, bHit.bot.pos.x, bHit.bot.pos.z),
          blindShooter: G.flashTimer > 0.35
        };
        const res = applyDamage(bHit.bot, def.damage * falloff * dmgMult, bHit.zone, player, def.id, flags);
        anyHit = true; if (res.killed) anyKill = true; if (bHit.zone === 'head') anyHead = true;
        spawnBlood(hitPoint, dir, bHit.zone === 'head' ? 6 : (pellets > 1 ? 2 : 4));
        if (bHit.bot.armor > 0 && bHit.zone !== 'legs' && res.dmg > 0) {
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
function launchGrenade(owner, type, pos, vel) {
  const mesh = new THREE.Mesh(projGeo[type], makeProjMat(type));
  mesh.position.copy(pos); mesh.castShadow = true;
  scene.add(mesh);
  projectiles.push({ type, pos: pos.clone(), vel: vel.clone(), t: 0, fuse: type === 'he' ? 1.7 : (type === 'flash' ? 1.45 : (type === 'molotov' ? 2.8 : 1.6)), mesh, owner, spin: rand(4, 10), bounced: 0 });
}

// Launch origin & velocity of a player grenade — shared by throwNade() and the trajectory preview.
function throwParamsFromCamera() {
  const e = new THREE.Euler(clamp(player.pitch, -1.4, 1.4), player.yaw, 0, 'YXZ');
  const q = new THREE.Quaternion().setFromEuler(e);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0);
  let pos = camera.position.clone().addScaledVector(fwd, 0.45).addScaledVector(right, 0.18).addScaledVector(up, -0.08);
  // hugging a wall? pull the release point back toward the eye so the grenade never spawns inside geometry
  for (let k = 0; k < 5 && physicalBlockedAt(pos.x, pos.z, 0.06, pos.y); k++) {
    pos = camera.position.clone().addScaledVector(fwd, 0.42 - 0.09 * (k + 1)).addScaledVector(right, 0.18).addScaledVector(up, -0.08);
  }
  const vel = fwd.clone().multiplyScalar(15.2 + Math.max(0, player.pitch) * 2.5).addScaledVector(up, 3.4).addScaledVector(player.vel, 0.35);
  return { pos, vel };
}

/* ---------------- grenade trajectory preview ---------------- */
const trajDots = [];
let trajReady = false;
function initTrajPreview() {
  if (trajReady) return;
  trajReady = true;
  const geo = new THREE.SphereGeometry(0.05, 8, 6);
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd684, transparent: true, opacity: 0.78, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false; m.frustumCulled = false;
    scene.add(m);
    trajDots.push({ mesh: m, mat });
  }
}
function hideTrajPreview() {
  for (const d of trajDots) if (d.mesh.visible) d.mesh.visible = false;
}
function updateTrajPreview() {
  if (!trajReady) initTrajPreview();
  const slot = player.slot;
  const show = !!G.traj && player.alive && G.state === 'playing' && !G.paused && !G.buyOpen &&
    (G.phase === 'live' || G.phase === 'planted' || G.phase === 'roundEnd') && (slot === 'he' || slot === 'flash' || slot === 'smoke' || slot === 'molotov') &&
    player.inv.nades[slot] > 0 && player.drawT <= 0.05 && !player.scoped;
  if (!show) { hideTrajPreview(); return; }
  const tp = throwParamsFromCamera();
  let x = tp.pos.x, y = tp.pos.y, z = tp.pos.z, vx = tp.vel.x, vy = tp.vel.y, vz = tp.vel.z;
  const dt = 0.028, g = 13.5;
  let dot = 0;
  const color = slot === 'he' ? 0xffb066 : (slot === 'flash' ? 0xd8ecff : (slot === 'molotov' ? 0xff8a3c : 0xd7dde3));
  for (let i = 0; i < 90 && dot < trajDots.length; i++) {
    vy -= g * dt; x += vx * dt; y += vy * dt; z += vz * dt;
    const surface = groundHeightAt(x, z) + 0.1;
    if (y <= surface) {
      // lands on the floor, or on top of a crate / stall
      const d = trajDots[dot++]; d.mesh.position.set(x, surface + 0.04, z); d.mesh.visible = true; d.mat.color.setHex(color); d.mat.opacity = 0.9;
      break;
    }
    if (i > 2 && physicalBlockedAt(x, z, 0.07, y)) {
      // hits the side of a wall / obstacle below its top
      const d = trajDots[dot++]; d.mesh.position.set(x, Math.max(0.14, y), z); d.mesh.visible = true; d.mat.color.setHex(0xff7d5c); d.mat.opacity = 0.95;
      break;
    }
    if (i % 2 === 1) {
      const d = trajDots[dot++];
      d.mesh.position.set(x, y, z); d.mesh.visible = true;
      d.mat.color.setHex(color); d.mat.opacity = 0.82 - 0.5 * (dot / trajDots.length);
      const sc = 1 - 0.45 * (dot / trajDots.length);
      d.mesh.scale.setScalar(sc);
    }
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

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.t += dt;
    p.vel.y -= 13.5 * dt;
    const nx = p.pos.x + p.vel.x * dt, ny = p.pos.y + p.vel.y * dt, nz = p.pos.z + p.vel.z * dt;
    // bounce / rest on whatever surface is below: floor, crate top, stall roof or fountain rim
    const support = groundHeightAt(nx, nz) + 0.09;
    if (ny < support) {
      if (p.type === 'molotov') {
        // the bottle shatters on impact and sets the ground ablaze
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
        igniteFire(new THREE.Vector3(nx, 0.05, nz), p.owner);
        continue;
      }
      if (p.vel.y < -1.6) {
        Sound.grenadeBounce(clamp(1 / (1 + p.pos.distanceTo(camera.position) * 0.12), 0.1, 1));
        p.vel.y *= -0.42; p.vel.x *= 0.72; p.vel.z *= 0.72; p.bounced++;
      } else { p.vel.y = 0; p.vel.x *= 0.9; p.vel.z *= 0.9; }
      p.pos.y = support;
    } else p.pos.y = ny;
    // wall / obstacle side bounce (axis separated) — height-aware: nothing bounces off an obstacle the grenade is flying over
    if (physicalBlockedAt(nx, p.pos.z, 0.07, p.pos.y)) { p.vel.x *= -0.45; } else p.pos.x = nx;
    if (physicalBlockedAt(p.pos.x, nz, 0.07, p.pos.y)) { p.vel.z *= -0.45; } else p.pos.z = nz;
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
    Sound._noise({ type: 'highpass', freq: 2200, vol: 0.22, dur: 1.1, attack: 0.05, pan });
  }
}

/* ---------------- incendiary fire zones (molotov) ---------------- */
const fires = [];
function igniteFire(pos, owner) {
  let x = pos.x, z = pos.z;
  if (isBlockedAt(x, z)) { const wt = worldToTile(x, z); const t = nearestFloorTile(wt.c, wt.r); const c = tileCenter(t.c, t.r); x = c.x; z = c.z; }
  // CS2-style molotov footprint: ~150 units ≈ 3.8 m radius, 7 s burn. Large enough to deny a site corner or a doorway.
  const f = { pos: new THREE.Vector3(x, 0.02, z), t: 0, dur: 7.0, radius: 3.8, tickT: 0.1, owner: owner || null, group: new THREE.Group(), sprites: [], light: null, scorch: null };
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(3.65, 30), new THREE.MeshBasicMaterial({ color: 0x1c130d, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  scorch.rotation.x = -Math.PI / 2; scorch.position.set(x, 0.035, z);
  f.group.add(scorch); f.scorch = scorch;
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), rr = Math.sqrt(Math.random()) * 3.3;
    const mat = new THREE.SpriteMaterial({ map: TEX.glow, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, color: i % 3 === 0 ? 0xffd36a : (i % 3 === 1 ? 0xff8a2e : 0xff5a1f) });
    const spr = new THREE.Sprite(mat);
    spr.userData = { bx: Math.cos(a) * rr, bz: Math.sin(a) * rr, baseY: 0.25 + Math.random() * 0.35, w: rand(1.0, 1.9), h: rand(1.0, 2.2), ph: rand(0, 6.28), sp: rand(0.6, 1.5), op: rand(0.55, 0.85) };
    spr.position.set(x + spr.userData.bx, 0.6, z + spr.userData.bz);
    f.group.add(spr); f.sprites.push(spr);
  }
  f.light = new THREE.PointLight(0xff8a3c, 0, 18, 2);
  f.light.position.set(x, 1.2, z);
  f.group.add(f.light);
  scene.add(f.group);
  fires.push(f);
  Sound.whoosh();
}
function fireAt(x, z) {
  for (let i = 0; i < fires.length; i++) { const f = fires[i]; if (Math.hypot(f.pos.x - x, f.pos.z - z) < f.radius + 0.2) return f; }
  return null;
}
function updateFires(dt) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i];
    f.t += dt;
    if (f.t >= f.dur) {
      scene.remove(f.group);
      for (const s of f.sprites) s.material.dispose();
      f.scorch.material.dispose(); f.scorch.geometry.dispose();
      fires.splice(i, 1);
      continue;
    }
    const grow = Math.min(1, f.t / 0.45), fade = Math.min(1, (f.dur - f.t) / 0.9);
    for (const s of f.sprites) {
      const u = s.userData;
      const k = 0.8 + 0.2 * Math.sin(G.time * (6 + u.sp * 4) + u.ph);
      s.scale.set(u.w * grow * k, u.h * grow * k, 1);
      s.position.set(f.pos.x + u.bx + Math.sin(G.time * (2.5 + u.sp) + u.ph) * 0.14, (u.baseY + u.h * 0.35) * grow, f.pos.z + u.bz + Math.cos(G.time * 2.2 + u.ph * 1.3) * 0.12);
      s.material.opacity = u.op * grow * fade * (0.72 + 0.28 * Math.sin(G.time * (9 + u.sp * 3) + u.ph));
      s.material.rotation += dt * (0.3 + u.sp * 0.4);
    }
    f.scorch.material.opacity = 0.55 * fade;
    f.light.intensity = (12 + 5 * Math.sin(G.time * 12)) * grow * fade;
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
        if (e.pos.y > 1.5) continue;                       // jumping over the flames avoids the tick
        if (!losClear(f.pos.x, f.pos.z, e.pos.x, e.pos.z, true)) continue;
        applyDamage(e, 12, 'legs', f.owner, 'molotov');
      }
    }
  }
}
function clearFires() {
  for (const f of fires) { scene.remove(f.group); for (const s of f.sprites) s.material.dispose(); if (f.scorch) { f.scorch.material.dispose(); f.scorch.geometry.dispose(); } }
  fires.length = 0;
}

function spawnSmoke(pos) {
  const center = new THREE.Vector3(pos.x, 0.1, pos.z);
  const s = { pos: center, t: 0, dur: 12, radius: 3.0, sprites: [] };
  const addPuff = (bx, bz, by, size, op, color) => {
    const mat = new THREE.SpriteMaterial({ map: TEX.smoke, transparent: true, opacity: 0, depthWrite: false, color });
    const spr = new THREE.Sprite(mat);
    spr.userData = { bx, bz, by, ph: rand(0, 6.28), size, op, rotSpd: rand(-0.22, 0.22) };
    spr.position.set(center.x + bx, by, center.z + bz);
    spr.scale.setScalar(1);
    scene.add(spr);
    s.sprites.push(spr);
  };
  // dense core: layered puffs add up to an opaque wall of smoke
  for (let i = 0; i < 13; i++) {
    const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 1.1;
    addPuff(Math.cos(a) * r, Math.sin(a) * r, rand(0.9, 2.3), rand(4.6, 5.6), 0.85, i % 3 === 0 ? 0xe9e5dd : 0xdad6ce);
  }
  // mid body
  for (let i = 0; i < 18; i++) {
    const a = rand(0, Math.PI * 2), r = rand(0.7, 2.3);
    addPuff(Math.cos(a) * r, Math.sin(a) * r, rand(0.6, 3.0), rand(2.8, 3.9), 0.8, i % 4 === 0 ? 0xcfcbc3 : 0xdfdbd3);
  }
  // low skirt around the rim so the cloud sits on the ground with a clear silhouette
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rand(-0.2, 0.2), r = rand(2.0, 2.75);
    addPuff(Math.cos(a) * r, Math.sin(a) * r, rand(0.45, 1.15), rand(2.4, 3.2), 0.72, 0xc8c4bc);
  }
  smokes.push(s);
}

function updateSmokes(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.t += dt;
    let alpha;
    if (s.t < 0.55) alpha = s.t / 0.55;
    else if (s.t > s.dur - 1.4) alpha = Math.max(0, (s.dur - s.t) / 1.4);
    else alpha = 1;
    const grow = 0.45 + 0.55 * Math.min(1, s.t / 1.0);
    const expand = 0.72 + 0.28 * Math.min(1, s.t / 1.1);
    for (const spr of s.sprites) {
      const u = spr.userData;
      spr.position.set(
        s.pos.x + u.bx * expand + Math.sin(G.time * 0.35 + u.ph) * 0.2,
        u.by + Math.sin(G.time * 0.5 + u.ph) * 0.09,
        s.pos.z + u.bz * expand + Math.cos(G.time * 0.29 + u.ph * 1.6) * 0.2
      );
      spr.scale.setScalar(u.size * grow);
      spr.material.opacity = alpha * u.op;
      spr.material.rotation += u.rotSpd * dt;
    }
    if (s.t >= s.dur) {
      for (const spr of s.sprites) { scene.remove(spr); spr.material.dispose(); }
      smokes.splice(i, 1);
    }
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
  if (player) { player.nearPickup = null; player.nearPickupIdx = 0; }
}
function removePickupFromWorld(p) {
  const idx = pickups.indexOf(p);
  if (idx < 0) return false;
  if (p.group.parent) p.group.parent.remove(p.group);
  pickups.splice(idx, 1);
  if (player && player.nearPickup === p) { player.nearPickup = null; player.nearPickupIdx = 0; }
  return true;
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
    else if (id === 'molotov') { addCyl(itemMesh, VM.green, 0.06, 0.072, 0.18, 0, 0, 0, 0, 0, 0, 10); addCyl(itemMesh, VM.tan, 0.03, 0.035, 0.05, 0, 0.11, 0, 0, 0, 0, 8); addCyl(itemMesh, VM.dark, 0.014, 0.02, 0.07, 0, 0.17, 0, 0, 0, 0, 6); }
    else { addCyl(itemMesh, VM.polymer, 0.058, 0.058, 0.16, 0, 0, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.tan, 0.061, 0.061, 0.03, 0, 0.03, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.tan, 0.061, 0.061, 0.02, 0, -0.035, 0, 0, 0, 0, 12); addCyl(itemMesh, VM.steelDark, 0.03, 0.034, 0.045, 0, 0.11, 0, 0, 0, 0, 10); }
    itemMesh.position.set(0, 0.2, 0); itemMesh.rotation.z = 1.15;
    itemMesh.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(itemMesh);
  }
  const p = {
    id: 'pk' + (pickupSeq++), kind, weaponId: kind === 'weapon' ? id : null, nadeType: kind === 'nade' ? id : null,
    count: opt.count || 1, ammo: opt.ammo || null, group: g, ring, ringMat, glowMat, itemMesh,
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

function safeDropPoint(fx, fz) {
  for (let d = 1.15; d >= 0.35; d -= 0.2) {
    const x = player.pos.x + fx * d, z = player.pos.z + fz * d;
    if (!isBlockedAt(x, z) && !circleBlocked(x, z, 0.35)) return { x, z };
  }
  return { x: player.pos.x, z: player.pos.z };
}

function updatePickups(dt) {
  player.nearBombDrop = false;
  if (!player.nearPickups) player.nearPickups = [];
  const list = player.nearPickups;
  list.length = 0;
  if (player.nearBomb && bomb && bomb.state === 'planted') {
    player.nearPickup = null;
  } else {
    if (player.alive && G.state === 'playing' && G.phase !== 'buy') {
      for (const p of pickups) {
        if (G.time < p.readyAt) continue;
        const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
        if (d < 2.1) { p._dist = d; list.push(p); }
      }
      list.sort((a, b) => a._dist - b._dist);
      // dropped C4 can be recovered by a T-side player
      if (player.team === TT && bomb && bomb.state === 'dropped' && (G.phase === 'live' || G.phase === 'roundEnd')) {
        if (Math.hypot(bomb.pos.x - player.pos.x, bomb.pos.z - player.pos.z) < 2.2) player.nearBombDrop = true;
      }
    }
    const n = list.length;
    if (player.nearPickupIdx >= n) player.nearPickupIdx = 0;
    const prev = player.nearPickup;
    if (n && prev && prev !== list[player.nearPickupIdx]) {
      const k = list.indexOf(prev);
      if (k >= 0) player.nearPickupIdx = k;
    }
    player.nearPickup = n ? list[player.nearPickupIdx] : null;
  }
  for (const p of pickups) {
    p.t += dt;
    const sel = p === player.nearPickup;
    const beat = p.t * 3.4;
    p.ringMat.opacity = sel ? 0.86 + 0.12 * Math.sin(beat * 1.7) : 0.42 + 0.18 * Math.sin(beat);
    p.glowMat.opacity = sel ? 0.5 + 0.14 * Math.sin(beat * 1.7 + 1) : 0.26 + 0.1 * Math.sin(beat + 1);
    if (p.ring) p.ring.rotation.z += dt * (sel ? 1.8 : 0.45);
    if (p.itemMesh) p.itemMesh.position.y = (p.kind === 'weapon' ? 0.17 : 0.2) + Math.sin(p.t * 2.4) * 0.025 + (sel ? 0.035 : 0);
    p.group.scale.setScalar(sel ? 1.1 + 0.035 * Math.sin(beat * 1.7) : 1);
  }
}

// X key: switch the highlighted loot target when several items lie close together
function cyclePickupTarget() {
  const n = player.nearPickups ? player.nearPickups.length : 0;
  if (n < 2) return false;
  player.nearPickupIdx = (player.nearPickupIdx + 1) % n;
  player.nearPickup = player.nearPickups[player.nearPickupIdx];
  Sound._click(1500, 0.04, 0.035);
  updateHUD(true);
  return true;
}

// G key: drop the weapon / grenade in hand onto the ground (becomes loot for anyone)
function dropCurrentWeapon() {
  if (!player || !player.alive) return false;
  if (G.state !== 'playing' || G.paused || G.buyOpen || G.phase === 'buy' || G.phase === 'roundEnd') return false;
  const slot = player.slot;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  if (slot === 'primary' || slot === 'secondary') {
    const id = slot === 'primary' ? player.inv.primary : player.inv.secondary;
    if (!id) return false;
    const d = WEAPONS[id];
    const a = player.ammo[id] || { mag: d.mag, reserve: d.reserve };
    spawnPickup('weapon', id, safeDropPoint(fx, fz), { ammo: { mag: a.mag, reserve: a.reserve }, delay: 1.0 });
    if (slot === 'primary') player.inv.primary = null; else player.inv.secondary = null;
    delete player.ammo[id];
    clearScope();
    player.slot = '';
    switchSlot(slot === 'primary' ? (player.inv.secondary ? 'secondary' : 'knife') : 'knife', true);
    Sound.switchWeapon();
    showToast(`已丢弃 ${d.name}`);
    updateHUD(true);
    return true;
  }
  if (slot === 'he' || slot === 'flash' || slot === 'smoke' || slot === 'molotov') {
    if ((player.inv.nades[slot] | 0) <= 0) return false;
    player.inv.nades[slot]--;
    spawnPickup('nade', slot, safeDropPoint(fx, fz), { count: 1, delay: 1.0 });
    Sound.pinPull();
    showToast(`已丢弃 ${NADES[slot].name}`);
    if (player.inv.nades[slot] <= 0) {
      player.slot = '';
      switchSlot(slotValid(player.lastGunSlot) ? player.lastGunSlot : 'knife', true);
    }
    updateHUD(true);
    return true;
  }
  return false;
}

function tryPickupNearby() {
  const p = player.nearPickup;
  if (!p || !player.alive) return false;
  if (p.kind === 'nade') {
    const cur = player.inv.nades[p.nadeType] || 0;
    const cap = (typeof NADE_CAPS !== 'undefined' && NADE_CAPS[p.nadeType]) || 2;
    const add = Math.min(p.count, Math.max(0, cap - cur));
    if (add <= 0) { showToast(`该投掷物已达携带上限（${cap}）`); Sound.error(); return false; }
    player.inv.nades[p.nadeType] = cur + add;
    p.count -= add;
    showToast(`拾取 ${NADES[p.nadeType].name} ×${add}`);
    Sound.buy();
    if (p.count <= 0) { if (p.group.parent) p.group.parent.remove(p.group); pickups.splice(pickups.indexOf(p), 1); }
    player.nearPickup = null; player.nearPickupIdx = 0; updateHUD(true);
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
    if (player.slot !== slot) switchSlot(slot, true); // picking up your own gun equips it again
    showToast(`补充弹药 ${d.name}`);
    showKillPop(`补充弹药 ${d.name}`);
  } else {
    if (oldId) {
      const oldAmmo = player.ammo[oldId] ? { mag: player.ammo[oldId].mag, reserve: player.ammo[oldId].reserve } : { mag: WEAPONS[oldId].mag, reserve: WEAPONS[oldId].reserve };
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      spawnPickup('weapon', oldId, safeDropPoint(fx, fz), { ammo: oldAmmo, delay: 1.8 });
    }
    if (slot === 'primary') player.inv.primary = p.weaponId; else player.inv.secondary = p.weaponId;
    player.ammo[p.weaponId] = { mag: p.ammo ? p.ammo.mag : d.mag, reserve: p.ammo ? p.ammo.reserve : d.reserve };
    switchSlot(slot, true); // plays the full raise animation; nextFire is aligned with it
    showToast(`拾取 ${d.name}`);
    showKillPop(`+ ${d.name}`);
  }
  Sound.switchWeapon();
  if (p.group.parent) p.group.parent.remove(p.group);
  pickups.splice(pickups.indexOf(p), 1);
  player.nearPickup = null; player.nearPickupIdx = 0;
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
  updateTrajPreview();
  if (!player.alive) {
    if (view.model) view.model.outer.visible = false;
    return;
  }
  // `active`: interactions such as defuse / plant / C4 pickup are disabled after the round ends
  const active = G.state === 'playing' && !G.paused && !G.buyOpen && G.phase !== 'roundEnd';
  // free movement continues through the 6s post-round looting window (live, planted and roundEnd)
  const canMove = G.state === 'playing' && !G.paused && !G.buyOpen && G.phase !== 'buy';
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
        if (active) reportBotSound(player.pos, player.team, 10, 'land');
        player.landDip = v;
        G.shake = Math.max(G.shake, v * 0.12);
      }
      player.vel.y = 0; player.onGround = true;
    }
  }
  // horizontal move & collision
  const prevX = player.pos.x, prevZ = player.pos.z;
  moveEntity(player.pos, player.vel.x * dt, player.vel.z * dt, PLAYER_RADIUS);
  const worldLim = GW * TILE / 2 - 0.6;
  player.pos.x = clamp(player.pos.x, -worldLim, worldLim);
  player.pos.z = clamp(player.pos.z, -worldLim, worldLim);

  const covered = Math.hypot(player.pos.x - prevX, player.pos.z - prevZ);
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
    player.stepDist += covered;
    if (player.stepDist > 2.05) {
      player.stepDist = 0;
      Sound.step(clamp(speedNow / 5.0, 0.5, 1.0));
      if (active) reportBotSound(player.pos, player.team, 12, 'step');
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
  if (player.alive && !G.locked && G.fallbackLock && typeof pointerLook !== 'undefined' && (pointerLook.edgeX || pointerLook.edgeY) && G.phase !== 'buy') {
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
  if (player.team === CT && bomb && bomb.state === 'planted' && G.phase === 'planted' && active) {
    const dx = player.pos.x - bomb.pos.x, dz = player.pos.z - bomb.pos.z;
    if (Math.hypot(dx, dz) < 2.35 && losClear(player.pos.x, player.pos.z, bomb.pos.x, bomb.pos.z, true)) {
      player.nearBomb = true;
      if (keys.KeyE && player.onGround) {
        player.defusing = true;
        if (speedNow > 0.7) player.defusing = false;
      }
    }
  }

  // plant check (T side): hold E anywhere inside bombsite A or B while carrying C4.
  // The 6s post-round window still allows planting (for the +$300 plant bonus) — the round result stays as it is.
  player.planting = false;
  player.nearPlant = false;
  player.plantSite = null;
  const canPlantNow = G.state === 'playing' && !G.paused && !G.buyOpen && (G.phase === 'live' || G.phase === 'roundEnd');
  if (bomb && bomb.state === 'carried' && bomb.carrier === player && canPlantNow) {
    if (player.onGround) {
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
  // idle breathing — the weapon gently rises and settles even while standing still
  pos.y += Math.sin(G.time * 1.35) * 0.0032;
  rot.x += Math.sin(G.time * 1.05 + 0.6) * 0.0055;
  rot.z += Math.sin(G.time * 0.85 + 1.7) * 0.004;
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
  // grenades: ready sway + wrist twist to pull the pin before the throw swing
  if (def && def.kind === 'grenade') {
    rot.z += Math.sin(G.time * 2.1) * 0.03;
    pos.y += Math.sin(G.time * 2.1 + 0.9) * 0.004;
    if (player.throwAnim > 0) {
      const p = clamp(1 - player.throwAnim / 0.36, 0, 1);
      const pin = p < 0.32 ? Math.sin((p / 0.32) * Math.PI) : 0;
      rot.z -= pin * 0.5; rot.y += pin * 0.22;
    }
  }
  // nade throw
  if (player.throwAnim > 0) {
    const p = 1 - player.throwAnim / 0.36;
    const s = Math.sin(Math.PI * clamp(p, 0, 1));
    pos.z -= s * 0.2; pos.y += s * 0.05;
    rot.x -= s * 0.85;
  }
  // spring smoothing: keeps slot switches, reloads and recoil soft at any frame rate
  if (!view.smValid || !view.smPos || !view.smRot) {
    view.smPos = pos.clone();
    view.smRot = rot.clone();
    view.smValid = true;
  } else {
    const lam = 34;
    view.smPos.x = damp(view.smPos.x, pos.x, lam, dt);
    view.smPos.y = damp(view.smPos.y, pos.y, lam, dt);
    view.smPos.z = damp(view.smPos.z, pos.z, lam, dt);
    view.smRot.x = damp(view.smRot.x, rot.x, lam, dt);
    view.smRot.y = damp(view.smRot.y, rot.y, lam, dt);
    view.smRot.z = damp(view.smRot.z, rot.z, lam, dt);
  }
  m.outer.position.copy(view.smPos);
  m.outer.rotation.copy(view.smRot);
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

/* ---------------- spectate camera ---------------- */
// V toggles third / first person. First person shows the teammate's own weapon view (recoil, reload, throw)
// so you can see what they are doing; both views show their HP / armor / weapon / action in the spectate bar.
function updateSpectateViewModel(bot, dt) {
  const id = bot.weapon;
  const m = VM_MODELS[id];
  if (!m) { if (view.model) view.model.outer.visible = false; return; }
  if (view.id !== id || view.model !== m) {
    if (view.model) view.model.outer.visible = false;
    view.id = id; view.model = m; view.smValid = false;
  }
  m.outer.visible = true;
  const pos = m.base.clone();
  const rot = new THREE.Euler(m.baseRot.x, m.baseRot.y, m.baseRot.z);
  const sp = bot.moving ? clamp(bot.speedNow / 4.2, 0, 1.1) : 0;
  pos.x += Math.sin(bot.walkT) * 0.0085 * sp;
  pos.y += -Math.abs(Math.cos(bot.walkT)) * 0.0075 * sp + Math.sin(G.time * 1.4) * 0.0025;
  const k = bot.gunKick;
  pos.z += k * 0.062; pos.y += k * 0.012; rot.x += k * 0.11; rot.z += k * 0.02;
  if (bot.reloading) {
    const def = WEAPONS[bot.weapon];
    const pr = clamp(1 - bot.reloadT / ((def && def.reload) || 2.3), 0, 1), sn = Math.sin(Math.PI * pr);
    pos.y -= sn * 0.17; rot.x -= sn * 0.48; rot.z += sn * 0.34; rot.y += sn * 0.12;
  }
  if (bot.throwT > 0) {
    const sn = Math.sin(Math.PI * clamp(1 - bot.throwT / 0.35, 0, 1));
    pos.z -= sn * 0.2; pos.y += sn * 0.05; rot.x -= sn * 0.85;
  }
  m.outer.position.copy(pos); m.outer.rotation.copy(rot);
  if (m.flashMesh) m.flashMesh.visible = bot.flashT > 0;
  if (m.flashSide) m.flashSide.visible = bot.flashT > 0;
}

function updateSpectate(dt) {
  for (const b of bots) b.specHide = false;
  const alive = player ? bots.filter(b => b.team === player.team && b.alive) : [];
  G.spectateBot = null;
  if (alive.length) {
    G.spectateIdx = ((G.spectateIdx % alive.length) + alive.length) % alive.length;
    const b = alive[G.spectateIdx];
    G.spectateBot = b;
    const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    if (G.spectateFP) {
      // first person: sit in the teammate's eyes and show their weapon view
      b.specHide = true;
      camera.position.set(b.pos.x + fx * 0.1, 1.62, b.pos.z + fz * 0.1);
      camera.rotation.y = b.yaw; camera.rotation.x = 0; camera.rotation.z = 0;
      updateSpectateViewModel(b, dt);
      const nf = damp(camera.fov, 75, 10, dt);
      if (Math.abs(nf - camera.fov) > 0.01) { camera.fov = nf; camera.updateProjectionMatrix(); }
      return;
    }
    if (view.model) view.model.outer.visible = false;
    // free-look orbit: mouse controls the angle, the teammate stays the focus
    if (G.specYaw === null || G.specYaw === undefined) { G.specYaw = b.yaw; G.specPitch = 0.22; }
    const cp = Math.cos(G.specPitch), sp2 = Math.sin(G.specPitch);
    const cfx = -Math.sin(G.specYaw), cfz = -Math.cos(G.specYaw);
    const orbit = 4.1 * cp;
    const desired = new THREE.Vector3(b.pos.x - cfx * orbit, 1.25 + 2.6 * sp2, b.pos.z - cfz * orbit);
    // avoid camera going into walls — pull it toward the teammate
    if (isBlockedAt(desired.x, desired.z)) {
      const half = new THREE.Vector3(b.pos.x - cfx * orbit * 0.55, 1.8 + 1.4 * sp2, b.pos.z - cfz * orbit * 0.55);
      desired.copy(half);
    }
    camera.position.lerp(desired, 1 - Math.exp(-9 * dt));
    camera.lookAt(b.pos.x, b.pos.y + 1.25, b.pos.z);
  } else {
    if (view.model) view.model.outer.visible = false;
    const target = (bomb && (bomb.state === 'planted' || bomb.state === 'defused' || bomb.state === 'exploded')) ? bomb.pos : new THREE.Vector3(0, 0, 0);
    const ang = G.time * 0.25;
    const desired = new THREE.Vector3(target.x + Math.cos(ang) * 9, 9.5, target.z + Math.sin(ang) * 9);
    camera.position.lerp(desired, 1 - Math.exp(-3 * dt));
    camera.lookAt(target.x, 0.5, target.z);
  }
  const newFov = damp(camera.fov, 68, 8, dt);
  if (Math.abs(newFov - camera.fov) > 0.01) { camera.fov = newFov; camera.updateProjectionMatrix(); }
}

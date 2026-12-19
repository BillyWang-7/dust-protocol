/* ============================================================
   DUST PROTOCOL — equipment, purchases, refunds and selection
   ============================================================ */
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
    if (countGrenades(player.inv.nades)>=NADE_TOTAL_CAP || (player.buyLog||[]).filter(p=>p.type==='nade').length>=NADE_TOTAL_CAP) return 'utilityLimit';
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
  if (st === 'utilityLimit') { Sound.error(); showToast('投掷物已达回合上限'); return; }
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
  cancelPlayerReload();
  player.autoReloadAt = 0;
  player.throwAnim = 0; player.knifeAnim = 0;
  player.bloom = 0; player.sprayCount = 0;
  player.slot = slot;
  if (slot === 'primary' || slot === 'secondary' || slot === 'knife') player.lastGunSlot = (slot === 'knife' && !player.inv.primary && !player.inv.secondary) ? 'secondary' : slot;
  setViewSlot(slot, silent);
  player.nextFire = G.time + player.drawDur + 0.02;
  return true;
}
function cycleSlot(dir) {
  const order = ['primary', 'secondary', 'knife', 'he', 'flash', 'smoke', 'molotov'].filter(slotValid);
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
  if (on) Sound.scope(true);
}
const RELOAD_HOLD_TIME = 0.2;
const RELOAD_SILENT_MULTIPLIER = 1.5;

function cancelPlayerReload() {
  if (!player) return;
  player.reloading = false;
  player.reloadT = player.reloadDur = player.reloadStage = player.reloadHeldFor = 0;
  player.reloadMode = player.reloadWeapon = player.reloadInputMode = null;
}
function commitFastReload() {
  const progress = 1 - player.reloadT / player.reloadDur;
  // If an almost-complete silent reload becomes audible, play the current
  // action instead of sounding like a fresh reload or replaying skipped cues.
  player.reloadStage = progress >= .82 ? 3 : progress >= .55 ? 2 : 1;
  player.reloadMode = 'fast';
  Sound.reload(['out', 'in', 'bolt'][player.reloadStage - 1]);
  if (G.phase === 'live' || G.phase === 'planted') reportBotSound(player.pos, player.team, 7, 'reload');
}
function startReload(mode = 'fast') {
  const d = curGunDef();
  if (!d || !player.alive) return;
  if (player.reloading || player.drawT > 0) return;
  const ammo = curAmmo();
  if (!ammo || ammo.mag >= d.mag || ammo.reserve < d.mag) return;
  if (player.scoped) setScoped(false);
  player.reloading = true;
  player.reloadT = d.reload; player.reloadDur = d.reload; player.reloadStage = 0;
  player.reloadWeapon = d.id;
  player.reloadInputMode = G.reloadPreference === 'toggle' ? 'toggle' : 'hold';
  player.reloadHeldFor = 0;
  player.autoReloadAt = 0;
  if (mode === 'manual') player.reloadMode = 'pending';
  else commitFastReload();
}
function pressPlayerReload() {
  if (!player || !player.alive) return;
  if (!player.reloading) startReload('manual');
  else if (player.reloadMode === 'silent' && player.reloadInputMode === 'toggle') commitFastReload();
}
function cancelHeldPlayerReload() {
  // Losing keyboard focus is not an intentional release into an audible reload.
  if (player?.reloading && (player.reloadMode === 'pending'
      || (player.reloadMode === 'silent' && player.reloadInputMode === 'hold'))) cancelPlayerReload();
}
function advancePlayerReload(dt, held = !!keys.KeyR) {
  if (!player?.reloading) return;
  const d = curGunDef(), ammo = curAmmo();
  if (!player.alive || !d || !ammo || d.id !== player.reloadWeapon) { cancelPlayerReload(); return; }
  if (player.reloadMode === 'pending') {
    if (held) {
      player.reloadHeldFor += dt;
      if (player.reloadHeldFor + 1e-9 >= RELOAD_HOLD_TIME) player.reloadMode = 'silent';
      return; // the decision window grants no banked progress to either mode
    }
    commitFastReload();
  } else if (player.reloadMode === 'silent' && player.reloadInputMode === 'hold' && !held) {
    commitFastReload();
  }
  const fast = player.reloadMode === 'fast';
  player.reloadT = Math.max(0, player.reloadT - dt / (fast ? 1 : RELOAD_SILENT_MULTIPLIER));
  if (fast && player.reloadStage < 2 && player.reloadT <= player.reloadDur * .45) {
    player.reloadStage = 2;
    Sound.reload('in');
  }
  if (fast && player.reloadStage < 3 && player.reloadT <= player.reloadDur * .18) {
    player.reloadStage = 3;
    Sound.reload('bolt');
  }
  if (player.reloadT <= 1e-9) {
    Object.assign(ammo, computeReloadAmmo(d, ammo.mag, ammo.reserve));
    cancelPlayerReload();
  }
}

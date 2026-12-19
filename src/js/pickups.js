/* ============================================================
   DUST PROTOCOL — dropped loot, interaction candidates and transfers
   ============================================================ */
/* ---------------- dropped loot & pickups ---------------- */
const pickups = [];
let pickupSeq = 0;

function disposePickup(p){
  if (p.group.parent) p.group.parent.remove(p.group);
  p.ring?.geometry?.dispose(); p.ringMat?.dispose(); p.glowMat?.dispose();
  if (p.kind === 'kit') p.itemMesh?.traverse(o => o.geometry?.dispose());
}
function clearPickups() {
  for (const p of pickups) disposePickup(p);
  pickups.length = 0;
  if (player) { player.nearPickup = null; player.nearPickupIdx = 0; player.nearPickups = []; }
}
function removePickupFromWorld(p) {
  const idx = pickups.indexOf(p);
  if (idx < 0) return false;
  disposePickup(p);
  pickups.splice(idx, 1);
  if (player && player.nearPickup === p) { player.nearPickup = null; player.nearPickupIdx = 0; }
  return true;
}

function spawnPickup(kind, id, pos, opt = {}) {
  let fx = pos.x + rand(-0.3, 0.3), fz = pos.z + rand(-0.3, 0.3);
  if (isBlockedAt(fx, fz) || circleBlocked(fx, fz, 0.3)) { fx = pos.x; fz = pos.z; }
  const g = new THREE.Group();
  g.position.set(fx, terrainHeightAt(fx,fz), fz);
  const color = kind === 'weapon' ? 0xffc069 : kind === 'kit' ? 0x77deff : (id === 'he' ? 0xff9a4a : id === 'flash' ? 0xbfe3ff : 0xc8d0d6);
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
  } else if (kind === 'kit') {
    itemMesh = new THREE.Group();
    addBox(itemMesh, VM.polymer, 0.39, 0.12, 0.27, 0, 0, 0);
    addBox(itemMesh, VM.steel, 0.27, 0.018, 0.045, 0, 0.067, 0);
    addBox(itemMesh, VM.steel, 0.045, 0.018, 0.18, 0, 0.068, 0);
    addBox(itemMesh, VM.steelDark, 0.16, 0.045, 0.04, 0, 0.025, 0.16);
    itemMesh.position.y = 0.2;
    itemMesh.rotation.y = rand(0, 6.28);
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
  while (pickups.length > 40) removePickupFromWorld(pickups[0]);
  return p;
}

const KIT_PICKUP_RADIUS = 1.2;
function dropDefuseKit(entity) {
  if (entity.team !== CT || !entity.defuseKit) return null;
  entity.defuseKit = false;
  return spawnPickup('kit', 'defusekit', entity.pos, {delay:0.5});
}

function canCollectKit(entity) {
  return entity?.alive && entity.team === CT && !entity.defuseKit && !entity.defusing;
}

function giveDroppedKit(entity,p,maxDist = KIT_PICKUP_RADIUS) {
  if (p?.kind !== 'kit' || !canCollectKit(entity) ||
      !['live','planted','roundEnd'].includes(G.phase) || G.state !== 'playing' || G.paused || G.buyOpen ||
      G.time < p.readyAt || Math.hypot(p.x-entity.pos.x,p.z-entity.pos.z)>=maxDist ||
      !losClear(entity.pos.x,entity.pos.z,p.x,p.z,true) || !removePickupFromWorld(p)) return false;
  entity.defuseKit=true;
  if (entity===player) { showToast('\u5df2\u62fe\u53d6\u62c6\u5f39\u94b3'); Sound.buy(); updateHUD(true); }
  return true;
}

function recoverNearbyKits() {
  if (!['live','planted','roundEnd'].includes(G.phase) || G.state !== 'playing' || G.paused || G.buyOpen) return;
  for (let i=pickups.length-1;i>=0;i--) {
    const p=pickups[i];
    if (p.kind!=='kit' || G.time<p.readyAt) continue;
    let best=null, closest=KIT_PICKUP_RADIUS;
    for (let j=-1;j<bots.length;j++) {
      const actor=j<0?player:bots[j];
      if (!canCollectKit(actor)) continue;
      const d=Math.hypot(p.x-actor.pos.x,p.z-actor.pos.z);
      if (d>=closest || !losClear(actor.pos.x,actor.pos.z,p.x,p.z,true)) continue;
      best=actor;closest=d;
    }
    if (best) giveDroppedKit(best,p);
  }
}

function pickupDisplayName(p) {
  if (p.kind === 'kit') return '\u62c6\u5f39\u94b3';
  if (p.kind === 'weapon') { const w = WEAPONS[p.weaponId]; return w ? w.name : p.weaponId; }
  const n = NADES[p.nadeType]; return n ? n.name + (p.count > 1 ? ' ×' + p.count : '') : '投掷物';
}

function safeDropPoint(fx, fz) {
  for (let d = 1.15; d >= 0.35; d -= 0.2) {
    const x = player.pos.x + fx * d, z = player.pos.z + fz * d;
    if (!isBlockedAt(x, z) && !circleBlocked(x, z, 0.35) &&
        losClear(player.pos.x,player.pos.z,x,z,true)) return { x, z };
  }
  return { x: player.pos.x, z: player.pos.z };
}

function canReachInteraction(x,z,range) {
  const here=player.pos;
  return Math.hypot(here.x-x,here.z-z)<range && losClear(here.x,here.z,x,z,true);
}

function interactPressed(){
  if (!player?.alive || G.state !== 'playing' || G.paused || G.buyOpen || G.phase === 'buy') return false;
  if (G.phase === 'planted' && player.team === CT && bomb.state === 'planted' && canReachInteraction(bomb.pos.x,bomb.pos.z,2.35)) return false;
  if (bomb.state === 'carried' && bomb.carrier === player && plantSiteAt(player.pos.x,player.pos.z)) return false;
  if (tryPickupBomb()) return true;
  return tryPickupNearby();
}

function updatePickups(dt) {
  recoverNearbyKits();
  player.nearBombDrop = false;
  if (!player.nearPickups) player.nearPickups = [];
  const list = player.nearPickups;
  list.length = 0;
  if (player.nearBomb || player.nearPlant) {
    player.nearPickup = null;
  } else {
    if (player.alive && G.state === 'playing' && G.phase !== 'buy') {
      for (const p of pickups) {
        if (G.time < p.readyAt || (p.kind==='kit' && !canCollectKit(player))) continue;
        const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
        if (d < 2.1 && losClear(player.pos.x,player.pos.z,p.x,p.z,true)) { p._dist = d; list.push(p); }
      }
      list.sort((a, b) => a._dist - b._dist);
      // dropped C4 can be recovered by a T-side player
      if (player.team === TT && bomb && bomb.state === 'dropped' && (G.phase === 'live' || G.phase === 'roundEnd')) {
        if (canReachInteraction(bomb.pos.x,bomb.pos.z,2.2)) player.nearBombDrop = true;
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
  if (!p || !player.alive || G.phase === 'buy' || G.paused || G.buyOpen ||
      !pickups.includes(p) || G.time < p.readyAt || !canReachInteraction(p.x,p.z,2.1)) return false;
  if (p.kind === 'kit') return giveDroppedKit(player,p,2.1);
  if (p.kind === 'nade') {
    const cur = player.inv.nades[p.nadeType] || 0;
    const cap = (typeof NADE_CAPS !== 'undefined' && NADE_CAPS[p.nadeType]) || 2;
    const add = Math.min(p.count, Math.max(0, cap - cur), Math.max(0, NADE_TOTAL_CAP-countGrenades(player.inv.nades)));
    if (add <= 0) { showToast(`该投掷物已达携带上限（${cap}）`); Sound.error(); return false; }
    player.inv.nades[p.nadeType] = cur + add;
    p.count -= add;
    showToast(`拾取 ${NADES[p.nadeType].name} ×${add}`);
    Sound.buy();
    if (p.count <= 0) removePickupFromWorld(p);
    player.nearPickup = null; player.nearPickupIdx = 0; updateHUD(true);
    return true;
  }
  const d = WEAPONS[p.weaponId];
  if (!d) return false;
  const slot = d.slot;
  if (slot !== 'primary' && slot !== 'secondary') return false;
  const oldId = slot === 'primary' ? player.inv.primary : player.inv.secondary;
  if (oldId === p.weaponId) {
    const cur = player.ammo[p.weaponId];
    if (cur && p.ammo && !shouldSwapSameGun(d,cur.mag,cur.reserve,p.ammo.mag,p.ammo.reserve)) {
      showToast('当前武器弹药更充足');
      return false;
    }
  }
  {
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
  removePickupFromWorld(p);
  player.nearPickup = null; player.nearPickupIdx = 0;
  updateHUD(true);
  return true;
}

function tryPickupBomb() {
  if (!player.alive || !bomb || bomb.state !== 'dropped' || player.team !== TT) return false;
  if ((G.phase !== 'live' && G.phase !== 'roundEnd') || !canReachInteraction(bomb.pos.x,bomb.pos.z,2.2)) return false;
  bomb.state = 'carried'; bomb.carrier = player; bomb.retriever = null; bomb.mesh.visible = false;
  bomb.plantProgress = 0;
  player.nearBombDrop = false;
  showToast('已拾取 C4 · 前往 A / B 爆破点按住 E 安放', 2.4);
  addKillfeed({ sys: true, text: '你拾取了 C4', team: TT });
  Sound.buy();
  return true;
}

/* ============================================================
   DUST PROTOCOL — C4 lifecycle, plant/defuse and objective assignments
   ============================================================ */
function initBomb() {
  bomb = {
    state: 'carried', carrier: null, planter: null, pos: new THREE.Vector3(),
    timer: BOMB_TIMER, defuseProgress: 0, activeDefuser: null, botDefuser: null, playerDefusing: false,
    retriever: null, nextBeep: 0, nextDefuseTick: 0, plantProgress: 0, site: 'A',
    mesh: createBombMesh()
  };
  scene.add(bomb.mesh);
  bomb.mesh.visible = false;
  // blast radius indicators on the ground (lethal zone solid, falloff zone faint)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4b3b, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  bomb.ring = new THREE.Mesh(new THREE.RingGeometry(C4_BLAST_LETHAL - 0.14, C4_BLAST_LETHAL, 72), ringMat);
  bomb.ring.rotation.x = -Math.PI / 2; bomb.ring.visible = false; bomb.ring.renderOrder = 3;
  scene.add(bomb.ring);
  const outerMat = new THREE.MeshBasicMaterial({ color: 0xff9a6a, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  bomb.outerRing = new THREE.Mesh(new THREE.RingGeometry(C4_BLAST_MAX - 0.1, C4_BLAST_MAX, 96), outerMat);
  bomb.outerRing.rotation.x = -Math.PI / 2; bomb.outerRing.visible = false; bomb.outerRing.renderOrder = 3;
  scene.add(bomb.outerRing);
  bomb.ledMat = bomb.mesh.userData.ledMat;
  bomb.glowMat = bomb.mesh.userData.glowMat;
}

/* ---------------- bomb ---------------- */
function dropBomb(pos) {
  if (!bomb) return;
  if (bomb.state === 'planted' || bomb.state === 'defused' || bomb.state === 'exploded') return;
  const wasCarried = bomb.state === 'carried';
  bomb.state = 'dropped';
  bomb.carrier = null; bomb.planter = null; bomb.plantProgress = 0;
  const wt = worldToTile(pos.x, pos.z);
  const nt = nearestFloorTile(wt.c, wt.r);
  bomb.pos.copy(tileCenter(nt.c, nt.r));
  bomb.pos.y=terrainHeightAt(bomb.pos.x,bomb.pos.z);
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  if (wasCarried&&(player.team===TT||G.cpuOnly)) addKillfeed({ sys:true, kind:'objective', text:'C4 已掉落' });
  assignBombRetriever();
}

function assignBombRetriever() {
  if (bomb.state !== 'dropped') return;
  let best = null, bd = 1e9;
  for (const b of bots) {
    if (b.team !== TT || !b.alive || b.remoteHuman) continue;
    const d = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
    if (d < bd) { bd = d; best = b; }
  }
  if (bomb.retriever && bomb.retriever !== best && bomb.retriever.alive && bomb.retriever.state === 'pickup') {
    bomb.retriever.state = 'hold';
    bomb.retriever.path = [];
    bomb.retriever.holdYaw = tacticalHoldYaw(G.tSite, TT, T_HOLDS[G.tSite][bomb.retriever.teamSlot % 5], bomb.retriever.teamSlot);
  }
  bomb.retriever = best;
  if (best) {
    const st = worldToTile(best.pos.x, best.pos.z), bt = worldToTile(bomb.pos.x, bomb.pos.z);
    const path = planPath([[st.c, st.r], [bt.c, bt.r]]);
    if (path) {
      best.path = path; best.pathIdx = 0; best.goalTile = [bt.c, bt.r];
      best.state = 'pickup'; best.holdReached = false;
    }
  }
}

function pickupBomb(bot) {
  if (bomb.state !== 'dropped') return;
  bomb.state = 'carried'; bomb.carrier = bot; bomb.retriever = null;
  bomb.mesh.visible = false;
  if(player.team===TT||G.cpuOnly) addKillfeed({sys:true,kind:'objective',text:G.cpuOnly?'进攻方已捡回 C4':'队友已捡回 C4'});
  const st = worldToTile(bot.pos.x, bot.pos.z);
  const dest = PLANT_TILES[G.tSite];
  const path = planPath([[st.c, st.r], dest]);
  bot.path = path || []; bot.pathIdx = 0; bot.goalTile = dest;
  bot.state = 'move'; bot.holdReached = false;
}

function plantBomb(bot) {
  bomb.state = 'planted';
  bomb.site = G.tSite;
  bomb.carrier = null; bomb.planter = null; bomb.plantProgress = 0;
  bomb.pos.copy(plantSiteAt(bot.pos.x,bot.pos.z) === bomb.site ? bot.pos : tileCenter(...PLANT_TILES[bomb.site]));
  bomb.pos.y = terrainHeightAt(bomb.pos.x,bomb.pos.z);
  bot.money = Math.min(MAX_MONEY, bot.money + 300);
  bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false; bomb.nextDefuseAlertT = 0;
  bomb.nextBeep = G.time + 0.3; bomb.retriever = null;
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  G.phase = 'planted';
  G.phaseTime = BOMB_TIMER;
  bomb.nextRetakeReview=G.time+1;
  bot.planting = false; bot.state = 'hold'; bot.holdReached = true; bot.path = []; bot.pathIdx = 0;
  bot.holdTile = T_HOLDS[bomb.site][bot.teamSlot % 5];
  bot.holdYaw = tacticalHoldYaw(bomb.site, TT, bot.holdTile, bot.teamSlot);
  Sound.bombPlanted();
  addKillfeed({ sys:true, kind:'objective', text:'炸弹已安放' });
  onBombPlantedUI(bomb.site);
  if (typeof TeamRadio !== 'undefined') TeamRadio.event('planted',{site:bomb.site});
  orderTPostPlant();
  orderCTRetake();
}

function plantBombByPlayer(site) {
  if (bomb.state !== 'carried' || bomb.carrier !== player) return;
  const postRound = G.phase === 'roundEnd';
  const s = (site === 'A' || site === 'B') ? site : (player.plantSite || G.tSite);
  bomb.state = 'planted';
  bomb.site = s;
  G.tSite = s;
  const pos = plantSiteAt(player.pos.x,player.pos.z) === s ? player.pos : tileCenter(...PLANT_TILES[s]);
  bomb.pos.set(pos.x,terrainHeightAt(pos.x,pos.z),pos.z);
  bomb.carrier = null; bomb.planter = player; bomb.plantProgress = 0;
  bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false; bomb.nextDefuseAlertT = 0;
  bomb.nextBeep = G.time + 0.3; bomb.retriever = null;
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  player.planting = false; player.nearPlant = false;
  G.stats.plants = (G.stats.plants || 0) + 1;
  player.money = Math.min(MAX_MONEY, player.money + 300);
  showMoneyDelta(300);
  if (postRound) {
    // planted inside the post-round window: the round result is already decided, but the plant still pays +$300
    showKillPop('C4 已安放（回合已结束）  +$300');
    Sound.bombPlanted();
    addKillfeed({ sys: true, text: `C4 已在 ${bomb.site} 点安放 · 回合已结束` });
    return;
  }
  G.phase = 'planted';
  G.phaseTime = BOMB_TIMER;
  bomb.nextRetakeReview=G.time+1;
  showKillPop('C4 已安放  +$300');
  Sound.bombPlanted();
  addKillfeed({sys:true,kind:'objective',text:'炸弹已安放'});
  onBombPlantedUI(bomb.site);
  if (typeof TeamRadio !== 'undefined') TeamRadio.event('planted',{site:bomb.site});
  orderTPostPlant();
  orderCTRetake();
}

function orderTPostPlant() {
  const site = bomb.site;
  for (const b of bots) {
    if (b.team !== TT || !b.alive) continue;
    const hold = T_HOLDS[site][b.teamSlot % 5];
    b.holdTile = hold;
    b.holdYaw = tacticalHoldYaw(site, TT, hold, b.teamSlot);
    b.anchorTile = hold.slice();
    b.holdT = rand(2.4, 6.0);
    b.postPlant = true;
    b.defusing = false;
    if (b.state === 'hold') { b.holdReached = true; continue; }
    const st = worldToTile(b.pos.x, b.pos.z);
    const path = planPath([[st.c, st.r], hold]);
    if (path) {
      b.path = path; b.pathIdx = 0; b.goalTile = hold; b.state = 'move'; b.holdReached = false;
    } else { b.state = 'hold'; b.holdReached = true; }
  }
}

function routeToDefuse(bot) {
  if (canDefuseAtBomb(bot)) return { path: [], tile: null, metres: 0 };
  const from = worldToTile(bot.pos.x, bot.pos.z);
  const center = worldToTile(bomb.pos.x, bomb.pos.z);
  let best = null;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const c = center.c + dc, r = center.r + dr;
    if (isBlocked(c, r)) continue;
    const point = tileCenter(c, r);
    const near = Math.hypot(point.x - bomb.pos.x, point.z - bomb.pos.z);
    if (near >= 2.0 || !losClear(point.x, point.z, bomb.pos.x, bomb.pos.z, true)) continue;
    const path = planPath([[from.c, from.r], [c, r]]);
    if (!path) continue;
    const waypoints = path.length ? path : [{ c, r, x: point.x, z: point.z }];
    const metres = Math.hypot(waypoints[0].x - bot.pos.x, waypoints[0].z - bot.pos.z) + (waypoints.length - 1) * TILE;
    if (!best || metres + near * 0.25 < best.score) best = { path: waypoints, tile: [c, r], metres, score: metres + near * 0.25 };
  }
  return best;
}

function giveDefuseRoute(bot, route) {
  bot.path = route.path; bot.pathIdx = 0;
  if (route.tile) bot.goalTile = route.tile;
  bot.state = route.path.length ? 'retake_move' : 'retake_hold';
  bot.holdReached = !route.path.length; bot.moving = !!route.path.length;
}

function orderCTRetake() {
  const site=bomb.site, approaches = SITE_TILES[site];
  const roster=bots.filter(b=>b.team===CT && b.alive && !(b.defusing && canDefuseAtBomb(b)));
  const orders=[];
  for (const b of roster) {
    b.retakeDefuser = false; b.defusing = false; b.postPlant = true;
    const st = worldToTile(b.pos.x, b.pos.z);
    const tile = approaches[b.teamSlot % approaches.length];
    const path = planPath([[st.c,st.r],tile]);
    const elbow = site==='B' && st.c>=17 && st.r<15
      ? planPath([[st.c,st.r],[20,12],[18,14],[17,14],[15,14],tile]) : null;
    orders.push({b,tile,path,elbow});
  }
  // Send at most one escort through B's separate side entrance when the detour is sensible.
  const alt=orders.filter(o=>o.elbow?.length && (!o.path || o.elbow.length <= o.path.length+8))
                  .sort((a,b)=>a.elbow.length-b.elbow.length)[0];
  for(const o of orders){
    const {b,tile}=o, path=o===alt?o.elbow:o.path;
    b.holdTile=tile; b.retakeTile=tile; b.goalTile=tile;
    b.holdYaw=tacticalHoldYaw(site,CT,tile,b.teamSlot);
    b.path=path||[]; b.pathIdx=0; b.retakeLane=o===alt?'elbow':'direct';
    b.state=path?.length?'retake_move':'retake_hold';
    b.holdReached=b.state==='retake_hold'; b.moving=!b.holdReached;
  }
  reassignDefuser();
  // Defuser takes the quickest feasible route; keep at least one escort on the elbow when available.
  if(alt?.b.retakeDefuser){
    alt.b.retakeLane='defuse';
    const backup=orders.filter(o=>o!==alt && o.elbow?.length && (!o.path || o.elbow.length<=o.path.length+8))
      .sort((a,b)=>a.elbow.length-b.elbow.length)[0];
    if(backup){backup.b.path=backup.elbow;backup.b.pathIdx=0;backup.b.state='retake_move';backup.b.retakeLane='elbow';}
  }
}

function retakeETA(entity,route) {
  if (!route) return Infinity;
  const travel = route.metres / Math.max(1,entity.moveSpeed || 4.25);
  const interact = entity.defuseKit ? DEFUSE_KIT_TIME : DEFUSE_TIME;
  return travel + interact + Math.max(0,(entity.flashUntil || 0)-G.time);
}
function startDefensiveSave(roster) {
  const exits=SPAWN_TILES.CT.filter(t=>{
    const p=tileCenter(...t);return Math.hypot(p.x-bomb.pos.x,p.z-bomb.pos.z)>C4_BLAST_MAX+3;
  });
  for(const b of roster) {
    if(b.saving)continue;
    const st=worldToTile(b.pos.x,b.pos.z);
    let best=null;
    for(const tile of exits){
      const path=planPath([[st.c,st.r],tile]);
      if(path && (!best || path.length<best.path.length))best={path,tile};
    }
    if(!best)continue;
    b.saving=true; b.retakeDefuser=false; b.defusing=false; b.retakeLane='save';
    b.path=best.path; b.pathIdx=0; b.goalTile=best.tile; b.holdTile=best.tile;
    b.retakeTile=best.tile; b.holdYaw=yawTo(bomb.pos.x-b.pos.x,bomb.pos.z-b.pos.z);
    b.state=best.path.length?'retake_move':'retake_hold'; b.moving=!!best.path.length;
  }
}
function reviewRetakeClock() {
  if(G.phase!=='planted' || bomb.state!=='planted' || bomb.timer>17) return;
  if(bomb.activeDefuser && canDefuseAtBomb(bomb.activeDefuser)) return;
  if(player.defusing && canDefuseAtBomb(player)) return;
  const ct=bots.filter(b=>b.team===CT&&b.alive&&!b.saving&&!b.remoteHuman);
  if(!ct.length)return;
  const assets=player.alive && player.team===CT ? [...ct,player] : ct;
  if(assets.some(e=>retakeETA(e,routeToDefuse(e))+.10<bomb.timer))return;
  bomb.botDefuser=null;
  startDefensiveSave(ct);
}
function reassignDefuser() {
  if (bomb.state !== 'planted') return;
  const ctAlive = bots.filter(b => b.team === CT && b.alive && !b.saving && !b.remoteHuman);
  const current = bomb.activeDefuser?.isBot ? bomb.activeDefuser : bomb.botDefuser;
  if (current && current.defusing && canDefuseAtBomb(current)) {
    for (const b of ctAlive) b.retakeDefuser = b === current;
    return;
  }
  let best = null, bestRoute = null, eta = Infinity, closest = null, closestD = Infinity;
  for (const b of ctAlive) {
    b.retakeDefuser = false;
    const d = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
    if (d < closestD) { closest = b; closestD = d; }
    const route = routeToDefuse(b);
    if (!route) continue;
    const finish = retakeETA(b,route);
    if (finish < eta) { best = b; bestRoute = route; eta = finish; }
  }
  const volunteer = best || closest;
  if (!volunteer) return;
  volunteer.retakeDefuser = true;
  if (bestRoute) giveDefuseRoute(volunteer, bestRoute);
}

function canDefuseAtBomb(entity) {
  return !!entity && entity.alive && entity.team === CT && bomb.state === 'planted' &&
    Math.hypot(entity.pos.x - bomb.pos.x, entity.pos.z - bomb.pos.z) < 2.35 &&
    losClear(entity.pos.x, entity.pos.z, bomb.pos.x, bomb.pos.z, true);
}

function updateBomb(dt) {
  if (!bomb) return;
  if (bomb.state === 'dropped') {
    bomb.retryT = (bomb.retryT || 0) - dt;
    if (bomb.retryT <= 0) {
      bomb.retryT = 0.5;
      if (!bomb.retriever || !bomb.retriever.alive) assignBombRetriever();
    }
  }
  if (bomb.state === 'planted') {
    if (bomb.nextRetakeReview !== undefined && G.time>=bomb.nextRetakeReview && bomb.timer<=17) {
      bomb.nextRetakeReview=G.time+1.1;reviewRetakeClock();
    }
    const fuse = bomb.timer;
    const liveDefuse = G.phase === 'planted';
    const pDef = liveDefuse && player.defusing && canDefuseAtBomb(player);
    const b = bomb.botDefuser;
    const bDef = liveDefuse && b && b.defusing && canDefuseAtBomb(b);
    const owner = bomb.activeDefuser === b && bDef ? b : (pDef ? player : (bDef ? b : null));
    if (owner !== bomb.activeDefuser || !owner) {
      bomb.activeDefuser = owner;
      bomb.defuseProgress = 0;
      bomb.nextDefuseTick = G.time;
      bomb.nextDefuseAlertT = G.time;
    }
    bomb.playerDefusing = owner === player;
    bomb.timer = Math.max(0, fuse - dt);
    if (liveDefuse) G.phaseTime = bomb.timer;  // post-round planting cannot replace the round-end UI clock

    if (owner) {
      const duration = owner.defuseKit ? DEFUSE_KIT_TIME : DEFUSE_TIME;
      const remaining = Math.max(0, (1 - bomb.defuseProgress) * duration);
      // Compare completion times, not event order within a simulation frame. A tie detonates.
      if (remaining <= dt + 1e-7 && remaining < fuse - 1e-7) {
        bomb.defuseProgress = 1;
        defuseBomb();
        return;
      }
      bomb.defuseProgress = Math.min(1, bomb.defuseProgress + Math.min(dt, fuse) / duration);
      if (G.time >= bomb.nextDefuseTick) {
        bomb.nextDefuseTick = G.time + 0.3;
        if (owner === player || typeof camera === 'undefined') Sound.defuseTick();
        else {
          const d = Math.hypot(camera.position.x - bomb.pos.x,camera.position.z - bomb.pos.z);
          Sound.defuseTick(clamp(1-d/28,.1,1), spatialPan(bomb.pos));
        }
      }
      // Audible action reveals the known bomb spot, never the hidden CT's exact position.
      if (G.time >= (bomb.nextDefuseAlertT || 0)) {
        bomb.nextDefuseAlertT = G.time + 0.7;
        for (const b of bots) {
          if (b.team !== TT || !b.alive || !hearBotSound(b, bomb.pos, 21, 'defuse')) continue;
          b.heardDefuseUntil = G.time + 1;
          const distance = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
          if (b.state === 'hold' && !b.target && distance > 6.5) {
            const bt = worldToTile(bomb.pos.x, bomb.pos.z);
            const t = nearestFloorTile(bt.c + randInt(-2, 2), bt.r + randInt(-2, 2));
            const tp = tileCenter(t.c, t.r);
            b.pushUntil = G.time + 2.4; b.pushTarget = { x: tp.x, z: tp.z };
          }
        }
      }
    }
    // beeping
    const interval = clamp(0.16 + 0.84 * (bomb.timer / BOMB_TIMER), 0.14, 1.0);
    if (G.time >= bomb.nextBeep) {
      bomb.nextBeep = G.time + interval;
      const d = typeof camera === 'undefined' ? 0 : Math.hypot(camera.position.x - bomb.pos.x,camera.position.z - bomb.pos.z);
      Sound.beep(bomb.timer < 10 ? 1900 : 1650, 0.06, 0.12 * clamp(1-d/42,.24,1),
        typeof camera === 'undefined' ? 0 : spatialPan(bomb.pos));
    }
    if (bomb.timer <= 0) { explodeBomb(); return; }
  }
  // blast radius rings: shown while the C4 is planted, pulsing faster as the timer runs down
  const plantedNow = bomb.state === 'planted';
  if (bomb.ring) {
    const showRings=plantedNow&&(typeof ObjectiveHUD==='undefined'||!!ObjectiveHUD.marker());
    bomb.ring.visible=showRings;bomb.outerRing.visible=showRings;
    if (plantedNow) {
      bomb.ring.position.set(bomb.pos.x, 0.045, bomb.pos.z);
      bomb.outerRing.position.set(bomb.pos.x, 0.04, bomb.pos.z);
      const urgency = 1 - clamp(bomb.timer / BOMB_TIMER, 0, 1);
      const beat = 0.5 + 0.5 * Math.sin(G.time * (3 + urgency * 9));
      bomb.ring.material.opacity = 0.32 + 0.42 * beat;
      bomb.outerRing.material.opacity = 0.1 + 0.1 * beat;
    }
  }
  // visual LED
  if (bomb.mesh.visible) {
    const fast = bomb.state === 'planted' ? (10 + 20 * (1 - bomb.timer / BOMB_TIMER)) : 5;
    const on = Math.sin(G.time * fast) > 0.15;
    bomb.ledMat.emissiveIntensity = on ? 3.2 : 0.25;
    if (bomb.glowMat) bomb.glowMat.opacity = bomb.state === 'defused' ? 0.45 : (on ? 0.85 : 0.12);
  }
}

function defuseBomb() {
  if (bomb.state !== 'planted') return;
  const byPlayer = !!bomb.playerDefusing;
  const defuser = bomb.activeDefuser || bomb.botDefuser;
  bomb.state = 'defused';
  bomb.defuseProgress = 1;
  bomb.activeDefuser = null;
  if (bomb.botDefuser) { bomb.botDefuser.defusing = false; bomb.botDefuser.state = 'retake_hold'; }
  bomb.botDefuser = null;
  player.defusing = false;
  bomb.ledMat.color.setHex(0x38ff78); bomb.ledMat.emissive.setHex(0x38ff78);
  if (bomb.glowMat) bomb.glowMat.color.setHex(0x38ff78);
  addKillfeed({ sys: true, kind:'objective', text: '炸弹已拆除' });
  if (byPlayer) {
    G.playerDefused = true; G.stats.defuses++;
    player.money = Math.min(MAX_MONEY, player.money + 300);
    showMoneyDelta(300);
  } else if (defuser?.isBot) defuser.money = Math.min(MAX_MONEY, defuser.money + 300);
  endRound(CT, '炸弹已拆除', 'defuse');
}

function explodeBomb() {
  if (bomb.state !== 'planted') return;
  bomb.state = 'exploded';
  bomb.mesh.visible = false;
  if (bomb.ring) { bomb.ring.visible = false; bomb.outerRing.visible = false; }
  spawnExplosionFx(bomb.pos.clone(), true);
  Sound.explosion(1, 0);
  G.shake = 1.3;
  G.flashTimer = Math.max(G.flashTimer, 0.5);
  // V0.0.2.0: the blast hurts everyone in range — lethal inside C4_BLAST_LETHAL, falling off out to C4_BLAST_MAX
  // (solid cover only shelters you in the outer zone). Kills count for the attacking side and can earn assists.
  G.exploding = true;
  const targets = [player, ...bots];
  for (const e of targets) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - bomb.pos.x, e.pos.z - bomb.pos.z);
    if (d > C4_BLAST_MAX) continue;
    if (d <= C4_BLAST_LETHAL) { applyDamage(e, 99999, 'body', null, 'c4'); continue; }
    let raw = C4_BLAST_DAMAGE * Math.pow(1 - (d - C4_BLAST_LETHAL) / (C4_BLAST_MAX - C4_BLAST_LETHAL), 1.2);
    if (!losClear(bomb.pos.x, bomb.pos.z, e.pos.x, e.pos.z, true)) raw *= 0.4;
    if (e === player) raw *= 0.8;
    if (raw >= 1) applyDamage(e, raw, 'legs', null, 'c4');
  }
  G.exploding = false;
  if (!player.alive) showToast('C4 爆炸 · 你已阵亡', 3);
  else if (player.lastDamageT !== undefined && G.time - player.lastDamageT < 0.5 && player.lastDamage > 0) showToast(`C4 爆炸 −${player.lastDamage} · 剩余生命 ${Math.max(0, Math.round(player.health))}`, 3);
  addKillfeed({ sys: true, kind:'objective', text: '炸弹已引爆' });
  endRound(TT, '炸弹已引爆', 'explosion');
}

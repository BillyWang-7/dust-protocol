/* ============================================================
   DUST PROTOCOL — round lifecycle, match scoreboard and economy
   ============================================================ */
/* ---------------- match & round flow ---------------- */
function clearRoundFx() {
  timers.length = 0;
  for (const p of projectiles) disposeGrenade(p);
  projectiles.length = 0;
  clearSmokes();
  for (const tr of FX.tracers) { tr.active = false; tr.line.visible = false; }
  for (const p of FX.particles) { p.active = false; p.sprite.visible = false; }
  for (const e of FX.explosions) { scene.remove(e.light); fxGroup.remove(e.spr); e.spr.material.dispose(); }
  FX.explosions.length = 0;
  for (const d of FX.decals) d.mesh.visible = false;
  FX.muzzleLight.intensity = 0;
  if (typeof clearPickups === 'function') clearPickups();
  if (typeof clearFires === 'function') clearFires();
  if (typeof updateSmokeOcclusion === 'function') updateSmokeOcclusion();
}

let exhibitionBot = null;
function openMatchRoster(startingSide, cpuOnly) {
  const other = startingSide === CT ? TT : CT;
  if (cpuOnly) {
    if (!exhibitionBot) exhibitionBot = createBot('ai_extra', '巡林', CT, 9);
    if (!bots.includes(exhibitionBot)) bots.push(exhibitionBot);
    if (!exhibitionBot.mesh.root.parent) botGroup.add(exhibitionBot.mesh.root);
  } else if (exhibitionBot && bots.includes(exhibitionBot)) {
    bots.splice(bots.indexOf(exhibitionBot), 1);
    exhibitionBot.mesh.root.removeFromParent();
  }
  for (const b of bots) {
    // The human's four regular allies follow their squad's side. Exhibitions never
    // change either roster with observer preference.
    b.team = cpuOnly ? b.baseTeam : (b.baseTeam === CT ? startingSide : other);
    b.baseName ??= b.name;
    b.name = b.baseName;
    b.moveSpeed = 4.2;
    b.kills = b.deaths = b.assists = b.damage = b.hitShake = 0;
    b.enemyDamage = 0;
    b.money = 800; b.looted = b.lootedGun = false;
    ensureBotMesh(b);
  }
}
function startMatch(options = {}) {
  const preference = options.startingSide || G.startSidePreference || 'random';
  const startingSide = preference === CT || preference === TT ? preference : (Math.random()<.5 ? CT : TT);
  G.cpuOnly = options.exhibition === true;
  G.matchStartSide = startingSide;
  clearRoundFx();
  G.state = 'playing';
  G.paused = false;
  G.buyOpen = false;
  G.scoreOpen = false;
  G.round = 0; G.ctScore = 0; G.tScore = 0; G.roundHistory = [];
  G.half = 1; G.roundInHalf = 0; G.justSwapped = false;
  G.ot = 0; G.otScore = { CT: 0, T: 0 }; G.otHalf = 1; G.otRoundInHalf = 0;
  G.exploding = false; G.spectateFP = false;
  G.lossStreak = { CT: 1, T: 1 };
  G.playerDefused = false;
  G.bestStreak = 0; G.currentStreak = 0;
  G.ctRotateSite = ''; G.ctRotateT = 0; G.lastTPlan = null; G.attackHistory = [];
  G.stats = { shots: 0, hits: 0, headHits: 0, headshots: 0, kills: 0, deaths: 0, assists: 0, defuses: 0, plants: 0, damage: 0, enemyDamage: 0 };
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  player.team = startingSide; player.assists = 0;
  player.money = 800; player.kills = 0; player.deaths = 0; player.wasDead = false;
  const pistol = defaultPistol(startingSide);
  player.inv = { primary: null, secondary: pistol, nades: { he: 0, flash: 0, smoke: 0, molotov: 0 } };
  player.ammo = {}; initAmmo(pistol); player.slot = 'secondary'; player.lastGunSlot = 'secondary';
  player.buyLog = [];
  player.armor = 0; player.helmet = false; player.health = 100; player.alive = true;
  player.defuseKit = false;
  openMatchRoster(startingSide, G.cpuOnly);
  player.displayName = null;
  if (typeof MajorMode !== 'undefined') MajorMode.applyRoster(options.major || null);
  startRound(true);
}

function startRound(first) {
  player.damageContrib = {};
  if (typeof TeamRadio !== 'undefined') TeamRadio.reset();
  clearRoundFx();
  G.round++;
  if (G.ot > 0) {
    G.otRoundInHalf++;
    G.roundInHalf = OT_HALF_ROUNDS + G.otRoundInHalf;   // 4..6 → always a full buy for the bots
  } else {
    G.roundInHalf = ((G.round - 1) % HALF_ROUNDS) + 1;
  }
  G.phase = 'buy';
  G.buyTime = BUY_DURATION;
  G.buyDuration = G.buyTime;
  G.liveTime = LIVE_DURATION;
  G.phaseTime = G.buyTime;
  G.roundEndWinner = null; G.roundEndReason = ''; G.roundEndT = 0;
  G.playerDefused = false;
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  G.ctRotateSite = ''; G.ctRotateT = 0;
  G.roundStartT = G.time;
  G.tSite = Math.random() < 0.5 ? 'A' : 'B';
  if (!G.cpuOnly) { G.spectateFree = false; G.spectateFP = false; }
  G.specYaw = null; G.specPitch = 0.22; G.spectateBot = null; G.spectateIdx = 0; G.spectateTargetId = null;
  // player
  if (player.wasDead) resetLoadoutAfterDeath();
  refillAllAmmo();
  player.wasDead = false;
  player.buyLog = [];
  player.alive = !G.cpuOnly; player.health = G.cpuOnly ? 0 : 100;
  const pSpawn = SPAWN_TILES[player.team][0];
  const sp = tileCenter(pSpawn[0], pSpawn[1]);
  player.pos.set(sp.x, 0, sp.z);
  player.vel.set(0, 0, 0); player.onGround = true;
  player.yaw = player.team === CT ? Math.PI : 0; player.pitch = 0;
  player.crouchK = 0; player.landDip = 0; player.bobT = 0; player.stepDist = 0;
  player.reloading = false; player.reloadT = 0; player.autoReloadAt = 0;
  player.scoped = false; player.defusing = false; player.nearBomb = false;
  player.recoilP = 0; player.recoilY = 0; player.bloom = 0; player.sprayCount = 0;
  player.lastShotT = -10; player.nextFire = 0; player.throwAnim = 0; player.knifeAnim = 0;
  player.flashTimer = 0; player.vmKick = 0; player.swayX = 0; player.swayY = 0; player.muzzleT = 0;
  if (!slotValid(player.slot)) player.slot = player.inv.primary ? 'primary' : 'secondary';
  if (player.slot === 'primary' && !player.inv.primary) player.slot = 'secondary';
  setViewSlot(player.slot, true);
  player.drawT = player.drawDur;
  if (G.cpuOnly && view.model) view.model.outer.visible = false;
  camera.fov = 75; camera.updateProjectionMatrix();
  $('scopeOverlay').classList.remove('on');
  $('crosshair').classList.remove('scoped', 'dead', 'flashed');
  $('hitmarker').classList.remove('show');
  $('spectateBar').classList.add('hidden');
  $('bombStrip').classList.add('hidden');
  // Neutral spawn assignment. Live tactical orders use observed information only.
  const ctSpawns = SPAWN_TILES.CT, tSpawns = SPAWN_TILES.T;
  const spawnSlots = { CT: !G.cpuOnly && player.team === CT ? 1 : 0, T: !G.cpuOnly && player.team === TT ? 1 : 0 };
  const ctStartsAtA = Math.random() < 0.5; // defense assignment must not know the attack target
  G.ctSetup = 'balanced';
  let holdCountA = 0, holdCountB = 0;
  const pickHome = () => ((holdCountA + holdCountB) % 2 === 0) === ctStartsAtA ? 'A' : 'B';
  for (const b of bots) {
    const keepLoot = !first && !G.justSwapped && b.alive;
    const keepGun = keepLoot;
    b.alive = true; b.health = 100; b.state = 'idle'; b.target = null; b.path = []; b.pathIdx = 0;
    b.goalTile = null; b.holdTile = null; b.holdYaw = 0; b.holdReached = false;
    b.reloading = false; b.reloadT = 0; b.nextFire = 0; b.reactT = 0; b.aimTime = 0;
    b.burstLeft = 0; b.burstPause = 0; b.flashUntil = 0; b.flashT = 0; b.alertT = 0;
    b.lastHitBy = null; b.lastHitT = -10; b.lastSeenT = -10; b.defusing = false; b.retakeDefuser = false;
    b.heardT = -10; b.heardKind = ''; b.heardQuality = 0; b.stepDist = 0; b.heardDefuseUntil = 0;
    b.plantT = 0; b.planting = false; b.moving = false; b.speedNow = 0; b.walkT = 0;
    b.clearLineUntil = 0; b.nextDefuseRouteT = 0;
    b.saving = false; b.deathT = 0; b.spottedUntil = -1; b.stuckT = 0; b.postPlant = false; b.routeSite = null;
    b.throwT = 0; b.gunKick = 0; b.viewPitch = 0; b.nextPlantRouteT = 0; b.flashT = 0; b.rotating = false; b.rotSite = null;
    b.damageContrib = {};
    b.lastShotT = -10; b.lastNadeRoll = -10; b.nadeCooldown = 0; b.throwT = 0; b.throwKind = null; b.hitShake = 0;
    b.waitUntil = 0; b.pushUntil = 0; b.pushTarget = null; b.retreatUntil = 0; b.retreatFrom = null; b.defuseHoldUntil = 0;
    b.holdT = rand(2.5, 6.0); b.anchorTile = null;
    b.lootTarget = null; b.lootCooldown = 0; b.lootCheckT = rand(0.4, 1.6); b.lootGoal = null; b.specHide = false; b.throughSmoke = false;
    b.smokeSprayUntil = 0; b.smokeSprayCooldown = 0;
    b.crouchK = 0; b.crouch = false; b.strafeMoving = false; b.walking = false;
    b.clutchSwapWanted = false; b.clutchCheckT = rand(0.8, 2.0); b.clutchHoldUntil = 0; b.clutchHoldSwap = false; b.knownWeaponId = null;
    ensureBotMesh(b);
    b.teamSlot = spawnSlots[b.team]++;
    const spawnList = b.team === CT ? ctSpawns : tSpawns;
    const t = spawnList[b.teamSlot % spawnList.length];
    const p = tileCenter(t[0], t[1]);
    b.pos.set(p.x, 0, p.z);
    b.yaw = b.team === CT ? Math.PI : 0;
    if (b.team === CT) {
      b.homeSite = pickHome();
      b.holdIdx = (b.homeSite === 'A' ? holdCountA++ : holdCountB++) % CT_HOLDS[b.homeSite].length;
    } else { b.homeSite = 'A'; b.holdIdx = b.teamSlot % 2; }
    b.lastPos.copy(b.pos);
    assignBotLoadout(b, G.roundInHalf, keepLoot, keepGun);
    b.looted = false; b.lootedGun = keepGun;
    const m = b.mesh;
    m.root.visible = true;
    m.tilt.visible = true;
    m.root.position.copy(b.pos);
    m.root.rotation.y = b.yaw;
    m.tilt.rotation.set(0, 0, 0); m.tilt.position.set(0, 0, 0);
    m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    const alb = m.armLBase || { x: -1.32, y: -0.1, z: -0.55 }, arb = m.armRBase || { x: -1.15, y: 0.1, z: 0.18 };
    m.armL.rotation.set(alb.x, alb.y, alb.z); m.armR.rotation.set(arb.x, arb.y, arb.z);
    if (m.gun) m.gun.position.set(0.19, 1.29, -0.34);
    if (m.flash) m.flash.visible = false;
    m.pack.visible = false;
  }
  // bomb
  bomb.state = 'carried'; bomb.planter = null; bomb.timer = BOMB_TIMER; delete bomb.nextRetakeReview;
  bomb.defuseProgress = 0; bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false; bomb.nextDefuseAlertT = 0;
  bomb.retriever = null; bomb.nextBeep = 0; bomb.nextDefuseTick = 0; bomb.plantProgress = 0;
  bomb.site = G.tSite;
  bomb.pos.set(0, 0, 0);
  bomb.mesh.visible = false;
  bomb.ledMat.color.setHex(0xff2a1a); bomb.ledMat.emissive.setHex(0xff2a1a);
  if (bomb.glowMat) bomb.glowMat.color.setHex(0xff3b22);
  const candidates = bots.filter(b => b.team === TT && b.alive && !b.remoteHuman);
  // Include the attacking player some rounds, not every round. Bots escort the current carrier.
  if (!G.cpuOnly && player.team === TT && (G.round - 1) % 3 === 0) bomb.carrier = player;
  else bomb.carrier = candidates.length ? candidates[(G.round-1 + (G.tSite === 'B' ? 2 : 0)) % candidates.length] : null;
  if (bomb.carrier && bomb.carrier.mesh) bomb.carrier.mesh.pack.visible = true;
  player.planting = false; player.nearPlant = false;
  // state for UI
  onRoundStartUI(first);
}

function beginLivePhase() {
  if (G.phase !== 'buy' || G.state !== 'playing') return;
  G.phase = 'live';
  G.phaseTime = G.liveTime;
  issueOrders();
  Sound.roundStart();
  onLiveStartUI();
}

function countAlive(team) {
  let n = 0;
  if (player && player.alive && player.team === team) n++;
  for (const b of bots) if (b.alive && b.team === team) n++;
  return n;
}

function checkRoundEnd() {
  if (G.exploding) return;
  if (G.state !== 'playing' || G.phase === 'roundEnd' || G.phase === 'buy' || G.phase === 'matchEnd') return;
  const ctAlive = countAlive(CT), tAlive = countAlive(TT);
  // CS2 rules: with the bomb planted the round goes on until it explodes / is defused or all CTs are down;
  // without a plant, wiping either team ends the round immediately.
  if (bomb.state === 'planted') {
    if (ctAlive === 0) endRound(TT, '反恐精英全员阵亡', 'elim');
    return;
  }
  if (tAlive === 0) { endRound(CT, '恐怖分子全员阵亡 · 炸弹未安放', 'elim'); return; }
  if (ctAlive === 0) { endRound(TT, '反恐精英全员阵亡', 'elim'); return; }
}

function lossBonus(team) {
  return 1400 + Math.min(4, Math.max(0, G.lossStreak[team] || 0)) * 500;
}
function competitiveRoundIncome(team, winner, type, alive) {
  if (team === winner) return type === 'defuse' || type === 'explosion' ? 3500 : 3250;
  if (team === TT && type === 'time' && alive) return 0;
  return lossBonus(team) + (team === TT && type === 'defuse' ? 800 : 0);
}

function endRound(winner, reason, type) {
  if (G.phase === 'roundEnd' || G.state !== 'playing') return;
  G.phase = 'roundEnd';
  G.roundEndWinner = winner; G.roundEndReason = reason; G.roundEndType = type;
  if (typeof TeamRadio !== 'undefined') TeamRadio.event('roundEnd',{winner});
  (G.roundHistory ||= []).push({round:G.round,half:G.half,ot:G.ot,otHalf:G.otHalf,winner,
    site:['planted','defused','exploded'].includes(bomb.state) ? bomb.site : null,
    type,remaining:type==='defuse'||type==='explosion'?bomb.timer:G.phaseTime,
    counts:{CT:countAlive(CT),T:countAlive(TT)}});
  if(G.roundHistory.length>120) G.roundHistory.shift();
  G.roundEndT = 0; G.roundEndDur = ROUND_RESTART_DELAY;
  for (const b of bots) {
    if (b.alive) { b.target = null; b.moving = false; b.speedNow = 0; b.defusing = false; b.planting = false; b.path = []; }
    b.specHide = false;
    if (b.mesh.flash) b.mesh.flash.visible = false;
    b.flashT = 0;
  }
  bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false;
  player.defusing = false;
  G.ctRotateSite = '';
  if (player.scoped) {
    player.scoped = false;
    $('scopeOverlay').classList.remove('on');
    $('crosshair').classList.remove('scoped');
  }
  // Calculate payout from pre-result loss counters; then move each team's counter one step.
  const incomes = new Map([player, ...bots].map(e => [e, competitiveRoundIncome(e.team, winner, type, e.alive)]));
  if (winner === CT) G.ctScore++; else G.tScore++;
  for(const team of [CT,TT]) G.lossStreak[team] = clamp((G.lossStreak[team] || 0) + (team===winner ? -1 : 1), 0, 4);
  if (G.ot > 0) {
    if (!G.otScore) G.otScore = { CT: 0, T: 0 };
    G.otScore[winner] = (G.otScore[winner] || 0) + 1;
  }
  const playerWon = winner === player.team;
  const reward = G.cpuOnly ? 0 : incomes.get(player);
  player.money = Math.min(MAX_MONEY, player.money + reward);
  if (reward > 0) showMoneyDelta(reward);
  for (const b of bots) b.money = Math.min(MAX_MONEY, (b.money ?? 800) + incomes.get(b));
  G.lastReward = reward;
  if (playerWon) Sound.roundWin(); else Sound.roundLose();
  onRoundEndUI(winner, reason, reward, type);
}

function endMatch() {
  if (G.state !== 'playing') return;
  G.state = 'matchEnd';
  G.phase = 'matchEnd';
  player.alive = !G.cpuOnly;
  if (player.scoped) setScoped(false);
  if (view.model) view.model.outer.visible = false;
  const win = player.team === CT ? G.ctScore > G.tScore : G.tScore > G.ctScore;
  if (win) Sound.matchWin(); else Sound.matchLose();
  if (G.ctScore !== G.tScore && typeof MajorMode !== 'undefined') MajorMode.complete(win);
  onMatchEndUI();
}

// Swap the player and every bot to the other side; side scores, loss streaks and OT points follow the teams.
function swapSides() {
  const oldScoreCT = G.ctScore, oldScoreT = G.tScore;
  G.ctScore = oldScoreT; G.tScore = oldScoreCT;
  const ls = G.lossStreak.CT; G.lossStreak.CT = G.lossStreak.T; G.lossStreak.T = ls;
  if (G.otScore) { const os = G.otScore.CT; G.otScore.CT = G.otScore.T; G.otScore.T = os; }
  player.team = player.team === CT ? TT : CT;
  for (const b of bots) { b.team = b.team === CT ? TT : CT; b.moveSpeed = 4.2; }
  G.ctRotateSite = ''; G.ctRotateT = 0; G.playerDefused = false;
  player.nearPickup = null;
  if (G.scoreOpen) renderScoreboard();
}

function halftimeSwap() {
  swapSides();
  G.half = 2;
  // fresh half economy/loadout
  G.lossStreak = { CT: 1, T: 1 };
  for (const b of bots) { b.looted = false; b.lootedGun = false; b.money = 800; }
  player.money = 800;
  player.armor = 0; player.helmet = false;
  player.wasDead = true;       // forces loadout reset in startRound
  player.flashTimer = 0; G.flashTimer = 0;
  G.justSwapped = true;
  addKillfeed({ sys: true, text: '半场换边 · 你现在是' + (player.team === CT ? '反恐精英' : '恐怖分子') });
}

function resetForOvertime() {
  G.lossStreak = { CT: 1, T: 1 };
  for (const b of bots) { b.looted = false; b.lootedGun = false; b.money = OT_MONEY; }
  player.money = OT_MONEY;
  player.armor = 0; player.helmet = false;
  player.wasDead = true;       // forces loadout reset in startRound
  player.flashTimer = 0; G.flashTimer = 0;
  G.justSwapped = true;
}

// After a tied regulation, play MR3 overtime (first to four; repeat on ties).
function startOvertime() {
  G.ot = 1; G.otScore = { CT: 0, T: 0 }; G.otHalf = 1; G.otRoundInHalf = 0;
  resetForOvertime();
  addKillfeed({ sys: true, text: `${HALF_ROUNDS} : ${HALF_ROUNDS} · 进入加时赛 OT1（每半场 ${OT_HALF_ROUNDS} 回合，先取 ${OT_WIN} 胜）` });
}
function startNextOvertime() {
  G.ot++;
  G.otScore = { CT: 0, T: 0 }; G.otHalf = 1; G.otRoundInHalf = 0;
  swapSides();
  resetForOvertime();
  addKillfeed({ sys: true, text: `加时赛平局 · 进入 OT${G.ot}` });
}

function updateRound(dt) {
  if (G.state !== 'playing' || G.paused || G.buyOpen) return;
  if (G.phase === 'buy') {
    G.buyTime = Math.max(0, G.buyTime - dt);
    G.phaseTime = G.buyTime;
    if (G.buyTime <= 0) beginLivePhase();
  } else if (G.phase === 'live') {
    G.liveTime = Math.max(0, G.liveTime - dt);
    G.phaseTime = G.liveTime;
    if (G.liveTime <= 0) endRound(CT, '回合时间耗尽', 'time');
    else checkRoundEnd();
  } else if (G.phase === 'roundEnd') {
    G.roundEndT += dt;
    if (G.roundEndT >= G.roundEndDur) {
      const w = G.roundEndWinner;
      if (G.ot > 0) {
        // overtime: first to OT_WIN overtime rounds wins the match
        if (w && (G.otScore[w] || 0) >= OT_WIN) { endMatch(); return; }
        if (G.otHalf === 1 && G.otRoundInHalf >= OT_HALF_ROUNDS) {
          swapSides();
          G.otHalf = 2; G.otRoundInHalf = 0;
          resetForOvertime();
          addKillfeed({ sys: true, text: '加时赛换边 · 你现在是' + (player.team === CT ? '反恐精英' : '恐怖分子') });
        } else if (G.otHalf === 2 && G.otRoundInHalf >= OT_HALF_ROUNDS) {
          startNextOvertime();
        }
        startRound(false);
        return;
      }
      if (G.ctScore >= G.targetScore || G.tScore >= G.targetScore) { endMatch(); return; }
      if (G.round === HALF_ROUNDS && G.half === 1) halftimeSwap();
      else if (G.round === HALF_ROUNDS * 2 && G.half === 2) startOvertime();
      startRound(false);
    }
  }
}

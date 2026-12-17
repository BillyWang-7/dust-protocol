/* ============================================================
   DUST PROTOCOL — round flow, bomb, bot AI, damage & economy
   ============================================================ */
const T_HOLD_YAW = {
  A: [0.95, 0.72, 1.12, 0.58, 0.86],
  B: [-0.85, -1.05, -0.58, -0.95, -0.74]
};

/* ---------------- init ---------------- */
function createBot(id, name, team, index) {
  const mesh = createBotMesh(team, team === CT ? 'usp' : 'glock', index);
  botGroup.add(mesh.root);
  mesh.root.visible = false;
  mesh.gunBaseZ = -0.34;
  const b = {
    id, name, team, baseTeam: team, meshTeam: team, teamSlot: index, index, isBot: true, isPlayer: false,
    alive: false, pos: new THREE.Vector3(), yaw: 0, health: 100, armor: 0, helmet: false,
    weapon: 'usp', ammoMag: 0, nextFire: 0, reloading: false, reloadT: 0, kills: 0, deaths: 0, assists: 0, damageContrib: {},
    nades: { he: 0, flash: 0, smoke: 0 }, nadeCooldown: 0, lastShotT: -10, lastNadeRoll: -10, throwT: 0,
    state: 'idle', path: [], pathIdx: 0, goalTile: null, holdTile: null, holdYaw: 0, holdReached: false,
    routeSite: null, homeSite: 'A', postPlant: false,
    target: null, reactT: 0, aimTime: 0, lastSeenPos: new THREE.Vector3(), lastSeenT: -10,
    burstLeft: 0, burstPause: 0, strafeDir: 1, strafeT: 0,
    flashUntil: 0, flashT: 0, alertT: 0, lastHitBy: null, lastHitT: -10, lastHitFrom: null,
    defusing: false, retakeDefuser: false, plantT: 0, planting: false,
    moveSpeed: team === CT ? 4.25 : 4.15,
    walkT: 0, moving: false, speedNow: 0, gunKick: 0, thinkT: 0,
    deathT: 0, fallSide: 1, spottedUntil: -1, stuckT: 0, lastPos: new THREE.Vector3(), rotating: false, rotSite: null,
    mesh
  };
  return b;
}

function initBots() {
  botGroup = new THREE.Group();
  scene.add(botGroup);
  bots = [];
  for (let i = 0; i < 4; i++) bots.push(createBot('ct' + i, BOT_NAMES.CT[i], CT, i));
  for (let i = 0; i < 5; i++) bots.push(createBot('t' + i, BOT_NAMES.T[i], TT, i));
}

function ensureBotMesh(bot) {
  if (bot.mesh && bot.meshTeam === bot.team) return;
  if (bot.mesh && bot.mesh.root.parent) bot.mesh.root.parent.remove(bot.mesh.root);
  const mesh = createBotMesh(bot.team, bot.team === CT ? 'usp' : 'glock', bot.index % 4);
  mesh.root.visible = true;
  botGroup.add(mesh.root);
  mesh.gunBaseZ = -0.34;
  bot.mesh = mesh;
  bot.meshTeam = bot.team;
  mesh.root.position.copy(bot.pos);
  mesh.root.rotation.y = bot.yaw;
  mesh.pack.visible = false;
}

function replaceBotGun(bot, weaponId) {
  const m = bot.mesh;
  if (m.gun) m.tilt.remove(m.gun);
  const gun = createWorldGun(weaponId);
  gun.group.position.set(0.19, 1.29, -0.34);
  m.tilt.add(gun.group);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flare, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a }));
  flash.position.copy(gun.muzzle).add(new THREE.Vector3(0, 0, -0.05));
  flash.scale.set(0.75, 0.75, 0.75);
  flash.visible = false;
  gun.group.add(flash);
  m.gun = gun.group;
  m.muzzle = gun.muzzle;
  m.flash = flash;
  m.gunBaseZ = -0.34;
}

function initBomb() {
  bomb = {
    state: 'carried', carrier: null, planter: null, pos: new THREE.Vector3(),
    timer: BOMB_TIMER, defuseProgress: 0, botDefuser: null, playerDefusing: false,
    retriever: null, nextBeep: 0, nextDefuseTick: 0, plantProgress: 0, site: 'A',
    mesh: createBombMesh()
  };
  scene.add(bomb.mesh);
  bomb.mesh.visible = false;
  bomb.ledMat = bomb.mesh.userData.ledMat;
  bomb.glowMat = bomb.mesh.userData.glowMat;
}

/* ---------------- match & round flow ---------------- */
function clearRoundFx() {
  timers.length = 0;
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  for (const s of smokes) { for (const spr of s.sprites) { scene.remove(spr); spr.material.dispose(); } }
  smokes.length = 0;
  for (const tr of FX.tracers) { tr.active = false; tr.line.visible = false; }
  for (const p of FX.particles) { p.active = false; p.sprite.visible = false; }
  for (const e of FX.explosions) { scene.remove(e.light); fxGroup.remove(e.spr); e.spr.material.dispose(); }
  FX.explosions.length = 0;
  for (const d of FX.decals) d.mesh.visible = false;
  FX.muzzleLight.intensity = 0;
  if (typeof clearPickups === 'function') clearPickups();
}

function startMatch() {
  clearRoundFx();
  G.state = 'playing';
  G.paused = false;
  G.buyOpen = false;
  G.scoreOpen = false;
  G.round = 0; G.ctScore = 0; G.tScore = 0;
  G.half = 1; G.roundInHalf = 0; G.justSwapped = false;
  G.lossStreak = { CT: 0, T: 0 };
  G.playerDefused = false;
  G.bestStreak = 0; G.currentStreak = 0;
  G.ctRotateSite = ''; G.ctRotateT = 0;
  G.stats = { shots: 0, hits: 0, headHits: 0, headshots: 0, kills: 0, deaths: 0, assists: 0, defuses: 0, plants: 0, damage: 0 };
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  player.team = CT; player.assists = 0;
  player.money = 800; player.kills = 0; player.deaths = 0; player.wasDead = false;
  player.inv = { primary: null, secondary: 'usp', nades: { he: 0, flash: 0, smoke: 0 } };
  player.ammo = {}; initAmmo('usp'); player.slot = 'secondary'; player.lastGunSlot = 'secondary';
  player.armor = 0; player.helmet = false; player.health = 100; player.alive = true;
  for (const b of bots) { b.team = b.baseTeam; b.kills = 0; b.deaths = 0; b.assists = 0; ensureBotMesh(b); }
  startRound(true);
}

function startRound(first) {
  clearRoundFx();
  G.round++;
  G.roundInHalf = ((G.round - 1) % HALF_ROUNDS) + 1;
  G.phase = 'buy';
  G.buyTime = first ? 12 : 10;
  G.buyDuration = G.buyTime;
  G.liveTime = LIVE_DURATION;
  G.phaseTime = G.buyTime;
  G.roundEndWinner = null; G.roundEndReason = ''; G.roundEndT = 0;
  G.playerDefused = false;
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  G.ctRotateSite = ''; G.ctRotateT = 0;
  G.roundStartT = G.time;
  G.tSite = Math.random() < 0.5 ? 'A' : 'B';
  // player
  if (player.wasDead) resetLoadoutAfterDeath();
  refillAllAmmo();
  player.wasDead = false;
  player.alive = true; player.health = 100;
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
  camera.fov = 75; camera.updateProjectionMatrix();
  $('scopeOverlay').classList.remove('on');
  $('crosshair').classList.remove('scoped', 'dead', 'flashed');
  $('spectateBar').classList.add('hidden');
  $('bombStrip').classList.add('hidden');
  // bots
  const ctSpawns = SPAWN_TILES.CT, tSpawns = SPAWN_TILES.T;
  const spawnSlots = { CT: player.team === CT ? 1 : 0, T: player.team === TT ? 1 : 0 };
  for (const b of bots) {
    b.alive = true; b.health = 100; b.state = 'idle'; b.target = null; b.path = []; b.pathIdx = 0;
    b.goalTile = null; b.holdTile = null; b.holdYaw = 0; b.holdReached = false;
    b.reloading = false; b.reloadT = 0; b.nextFire = 0; b.reactT = 0; b.aimTime = 0;
    b.burstLeft = 0; b.burstPause = 0; b.flashUntil = 0; b.flashT = 0; b.alertT = 0;
    b.lastHitBy = null; b.lastSeenT = -10; b.defusing = false; b.retakeDefuser = false;
    b.plantT = 0; b.planting = false; b.moving = false; b.speedNow = 0; b.walkT = 0;
    b.deathT = 0; b.spottedUntil = -1; b.stuckT = 0; b.postPlant = false; b.routeSite = null;
    b.throwT = 0; b.gunKick = 0; b.flashT = 0; b.rotating = false; b.rotSite = null;
    b.damageContrib = {};
    b.lastShotT = -10; b.lastNadeRoll = -10; b.nadeCooldown = 0; b.throwT = 0;
    ensureBotMesh(b);
    b.teamSlot = spawnSlots[b.team]++;
    const spawnList = b.team === CT ? ctSpawns : tSpawns;
    const t = spawnList[b.teamSlot % spawnList.length];
    const p = tileCenter(t[0], t[1]);
    b.pos.set(p.x, 0, p.z);
    b.yaw = b.team === CT ? Math.PI : 0;
    if (b.team === CT) b.homeSite = b.teamSlot < 2 ? 'A' : 'B'; else b.homeSite = 'A';
    b.lastPos.copy(b.pos);
    assignBotLoadout(b, G.roundInHalf);
    const m = b.mesh;
    m.root.visible = true;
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
  bomb.state = 'carried'; bomb.planter = null; bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.botDefuser = null; bomb.playerDefusing = false;
  bomb.retriever = null; bomb.nextBeep = 0; bomb.nextDefuseTick = 0; bomb.plantProgress = 0;
  bomb.site = G.tSite;
  bomb.pos.set(0, 0, 0);
  bomb.mesh.visible = false;
  bomb.ledMat.color.setHex(0xff2a1a); bomb.ledMat.emissive.setHex(0xff2a1a);
  if (bomb.glowMat) bomb.glowMat.color.setHex(0xff3b22);
  if (player.team === TT) {
    bomb.carrier = player;
  } else {
    const tAlive = bots.filter(b => b.team === TT);
    bomb.carrier = tAlive.length ? tAlive[randInt(0, tAlive.length - 1)] : null;
  }
  if (bomb.carrier && bomb.carrier.mesh) bomb.carrier.mesh.pack.visible = true;
  player.planting = false; player.nearPlant = false;
  // state for UI
  onRoundStartUI(first);
}

function assignBotLoadout(bot, roundNum) {
  let id;
  if (roundNum <= 1) {
    id = bot.team === CT ? 'usp' : 'glock';
  } else if (bot.team === CT) {
    id = pick(['m4a4', 'm4a4', 'm4a1s', 'famas', 'mp5sd', 'ump45', 'aug']);
    if (roundNum >= 3 && bot.teamSlot === 0) {
      const r = Math.random();
      if (r < 0.2) id = 'awp'; else if (r < 0.4) id = 'ssg08';
    }
  } else {
    id = pick(['ak47', 'ak47', 'ak47', 'galil', 'mp9', 'mac10']);
    if (roundNum >= 3 && bot.teamSlot === 1 && Math.random() < 0.26) id = 'awp';
  }
  bot.weapon = id;
  bot.ammoMag = WEAPONS[id].mag;
  bot.armor = roundNum >= 2 ? 100 : 0;
  bot.helmet = roundNum >= 3;
  bot.nades = { he: 0, flash: 0, smoke: 0 };
  if (roundNum >= 2 && Math.random() < 0.72) bot.nades.flash = bot.team === CT ? 2 : 1;
  if (roundNum >= 3 && (bot.teamSlot === 0 || Math.random() < 0.4)) bot.nades.he = 1;
  if (roundNum >= 5 && (bot.teamSlot === 1 || Math.random() < 0.35)) bot.nades.smoke = 1;
  bot.nadeCooldown = rand(2.5, 8.5);
  replaceBotGun(bot, id);
}

function issueOrders() {
  const site = G.tSite;
  const plantTile = PLANT_TILES[site];
  for (const b of bots) {
    if (!b.alive) continue;
    const slot = b.teamSlot;
    if (b.team === TT) {
      const routes = T_ROUTES[site];
      const routeIdx = site === 'A' ? (slot < 2 ? 0 : 1) : (slot < 3 ? 0 : 1);
      const st = worldToTile(b.pos.x, b.pos.z);
      const isCarrier = bomb.carrier === b;
      const dest = isCarrier ? plantTile : T_HOLDS[site][slot % 5];
      b.holdTile = T_HOLDS[site][slot % 5];
      b.holdYaw = T_HOLD_YAW[site][slot % 5];
      b.routeSite = site;
      const tiles = [[st.c, st.r], ...routes[routeIdx], dest];
      let path = planPath(tiles);
      if (!path) path = planPath([[st.c, st.r], dest]);
      b.path = path || []; b.pathIdx = 0; b.goalTile = dest;
      b.state = 'move'; b.holdReached = false; b.target = null; b.rotating = false; b.rotSite = null;
    } else {
      const home = b.homeSite;
      const hold = CT_HOLDS[home][slot % 2];
      b.holdTile = hold;
      if (home === 'A') b.holdYaw = (slot === 0 ? 2.38 : Math.PI - 0.12) + rand(-0.08, 0.08);
      else b.holdYaw = (slot === 0 ? Math.PI : 2.43) + rand(-0.08, 0.08);
      const st = worldToTile(b.pos.x, b.pos.z);
      const path = planPath([[st.c, st.r], hold]);
      b.path = path || []; b.pathIdx = 0; b.goalTile = hold;
      b.state = 'move'; b.holdReached = false; b.target = null; b.rotating = false; b.rotSite = null;
    }
  }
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
  if (team === CT && player && player.alive) n++;
  for (const b of bots) if (b.alive && b.team === team) n++;
  return n;
}

function checkRoundEnd() {
  if (G.state !== 'playing' || G.phase === 'roundEnd' || G.phase === 'buy' || G.phase === 'matchEnd') return;
  const ctAlive = countAlive(CT), tAlive = countAlive(TT);
  if (bomb.state === 'planted') {
    if (ctAlive === 0) endRound(TT, '反恐精英全员阵亡', 'elim');
    return;
  }
  if (tAlive === 0) { endRound(CT, '恐怖分子全员阵亡', 'elim'); return; }
  if (ctAlive === 0) { endRound(TT, '反恐精英全员阵亡', 'elim'); return; }
}

function endRound(winner, reason, type) {
  if (G.phase === 'roundEnd' || G.state !== 'playing') return;
  G.phase = 'roundEnd';
  G.roundEndWinner = winner; G.roundEndReason = reason; G.roundEndType = type;
  G.roundEndT = 0; G.roundEndDur = 4.8;
  for (const b of bots) {
    if (b.alive) { b.target = null; b.moving = false; b.speedNow = 0; b.defusing = false; b.planting = false; b.path = []; }
    if (b.mesh.flash) b.mesh.flash.visible = false;
    b.flashT = 0;
  }
  bomb.botDefuser = null;
  player.defusing = false;
  G.ctRotateSite = '';
  if (player.scoped) {
    player.scoped = false;
    $('scopeOverlay').classList.remove('on');
    $('crosshair').classList.remove('scoped');
  }
  if (winner === CT) { G.ctScore++; G.lossStreak.CT = 0; G.lossStreak.T = Math.min(4, G.lossStreak.T + 1); }
  else { G.tScore++; G.lossStreak.T = 0; G.lossStreak.CT = Math.min(4, G.lossStreak.CT + 1); }
  const playerWon = winner === player.team;
  let reward;
  if (playerWon) reward = 3250;
  else reward = 1400 + Math.min(3, Math.max(0, G.lossStreak[player.team] - 1)) * 500;
  player.money = Math.min(MAX_MONEY, player.money + reward);
  showMoneyDelta(reward);
  G.lastReward = reward;
  if (playerWon) Sound.roundWin(); else Sound.roundLose();
  onRoundEndUI(winner, reason, reward, type);
}

function endMatch() {
  if (G.state !== 'playing') return;
  G.state = 'matchEnd';
  G.phase = 'matchEnd';
  player.alive = true;
  if (player.scoped) setScoped(false);
  if (view.model) view.model.outer.visible = false;
  const win = player.team === CT ? G.ctScore > G.tScore : G.tScore > G.ctScore;
  if (win) Sound.matchWin(); else Sound.matchLose();
  onMatchEndUI();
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
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  if (wasCarried) addKillfeed({ sys: true, text: 'C4 掉落' });
  assignBombRetriever();
}

function assignBombRetriever() {
  if (bomb.state !== 'dropped') return;
  let best = null, bd = 1e9;
  for (const b of bots) {
    if (b.team !== TT || !b.alive) continue;
    const d = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
    if (d < bd) { bd = d; best = b; }
  }
  if (bomb.retriever && bomb.retriever !== best && bomb.retriever.alive && bomb.retriever.state === 'pickup') {
    bomb.retriever.state = 'hold';
    bomb.retriever.path = [];
    bomb.retriever.holdYaw = T_HOLD_YAW[G.tSite][bomb.retriever.teamSlot % 5];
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
  addKillfeed({ sys: true, text: 'C4 已被恐怖分子拾取' });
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
  bomb.pos.copy(tileCenter(...PLANT_TILES[bomb.site]));
  bomb.pos.y = 0;
  bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.botDefuser = null; bomb.playerDefusing = false;
  bomb.nextBeep = G.time + 0.3; bomb.retriever = null;
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  G.phase = 'planted';
  G.phaseTime = BOMB_TIMER;
  bot.planting = false; bot.state = 'hold'; bot.holdReached = true; bot.path = []; bot.pathIdx = 0;
  bot.holdTile = T_HOLDS[bomb.site][bot.teamSlot % 5];
  bot.holdYaw = T_HOLD_YAW[bomb.site][bot.teamSlot % 5];
  Sound.bombPlanted();
  addKillfeed({ sys: true, text: `C4 已在 ${bomb.site} 点安放` });
  onBombPlantedUI(bomb.site);
  orderTPostPlant();
  orderCTRetake();
}

function plantBombByPlayer(site) {
  if (bomb.state !== 'carried' || bomb.carrier !== player) return;
  const s = (site === 'A' || site === 'B') ? site : (player.plantSite || G.tSite);
  bomb.state = 'planted';
  bomb.site = s;
  G.tSite = s;
  const pt = tileCenter(...PLANT_TILES[s]);
  const dx = player.pos.x - pt.x, dz = player.pos.z - pt.z, d = Math.hypot(dx, dz) || 1;
  const off = Math.min(d, 1.15);
  bomb.pos.set(player.pos.x - dx / d * off, 0, player.pos.z - dz / d * off);
  bomb.carrier = null; bomb.planter = player; bomb.plantProgress = 0;
  bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.botDefuser = null; bomb.playerDefusing = false;
  bomb.nextBeep = G.time + 0.3; bomb.retriever = null;
  bomb.mesh.position.copy(bomb.pos);
  bomb.mesh.visible = true;
  G.phase = 'planted';
  G.phaseTime = BOMB_TIMER;
  player.planting = false; player.nearPlant = false;
  G.stats.plants = (G.stats.plants || 0) + 1;
  player.money = Math.min(MAX_MONEY, player.money + 300);
  showMoneyDelta(300);
  showKillPop('C4 已安放  +$300');
  Sound.bombPlanted();
  addKillfeed({ sys: true, text: `C4 已在 ${bomb.site} 点安放` });
  onBombPlantedUI(bomb.site);
  orderTPostPlant();
  orderCTRetake();
}

function orderTPostPlant() {
  const site = bomb.site;
  for (const b of bots) {
    if (b.team !== TT || !b.alive) continue;
    const hold = T_HOLDS[site][b.teamSlot % 5];
    b.holdTile = hold;
    b.holdYaw = T_HOLD_YAW[site][b.teamSlot % 5];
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

function orderCTRetake() {
  const site = bomb.site;
  const approaches = SITE_TILES[site];
  const ctAlive = bots.filter(b => b.team === CT && b.alive);
  let defuser = null, bestD = 1e9;
  for (const b of ctAlive) {
    b.retakeDefuser = false; b.defusing = false;
    const d = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
    if (d < bestD) { bestD = d; defuser = b; }
  }
  if (defuser) defuser.retakeDefuser = true;
  for (const b of ctAlive) {
    const tile = approaches[b.teamSlot % approaches.length];
    b.holdTile = tile; b.retakeTile = tile;
    b.holdYaw = yawTo(bomb.pos.x - b.pos.x, bomb.pos.z - b.pos.z);
    b.postPlant = true;
    const st = worldToTile(b.pos.x, b.pos.z);
    const path = planPath([[st.c, st.r], tile]);
    b.path = path || []; b.pathIdx = 0; b.goalTile = tile;
    b.state = 'retake_move'; b.holdReached = false; b.moving = true;
  }
}

function reassignDefuser() {
  if (bomb.state !== 'planted') return;
  const ctAlive = bots.filter(b => b.team === CT && b.alive);
  let best = null, bd = 1e9;
  for (const b of ctAlive) {
    b.retakeDefuser = false;
    const d = Math.hypot(b.pos.x - bomb.pos.x, b.pos.z - bomb.pos.z);
    if (d < bd) { bd = d; best = b; }
  }
  if (!best) return;
  best.retakeDefuser = true;
  if (best.state === 'defuse' || best.state === 'retake_hold') return;
  if (bd > 2.25) {
    // if far, path toward the nearest approach tile
    const approaches = SITE_TILES[bomb.site];
    let tile = approaches[best.teamSlot % approaches.length], td = 1e9;
    for (const t of approaches) {
      const c = tileCenter(t[0], t[1]);
      const d = Math.hypot(c.x - bomb.pos.x, c.z - bomb.pos.z);
      if (d < td) { td = d; tile = t; }
    }
    const st = worldToTile(best.pos.x, best.pos.z);
    const path = planPath([[st.c, st.r], tile]);
    if (path) { best.path = path; best.pathIdx = 0; best.goalTile = tile; best.state = 'retake_move'; best.moving = true; }
  }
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
    bomb.timer = Math.max(0, bomb.timer - dt);
    G.phaseTime = bomb.timer;
    const pDef = player.alive && player.defusing;
    const bDef = bomb.botDefuser && bomb.botDefuser.alive && bomb.botDefuser.defusing;
    if (bomb.defuseProgress <= 0) bomb.playerDefusing = pDef;
    else if (pDef) bomb.playerDefusing = true;
    if (pDef || bDef) {
      if (!bDef) bomb.botDefuser = null;
      bomb.defuseProgress += dt / DEFUSE_TIME;
      if (G.time >= bomb.nextDefuseTick) {
        bomb.nextDefuseTick = G.time + 0.3;
        Sound.defuseTick();
      }
      if (bomb.defuseProgress >= 1) { bomb.defuseProgress = 1; defuseBomb(); return; }
    } else if (bomb.defuseProgress > 0) {
      bomb.defuseProgress = Math.max(0, bomb.defuseProgress - dt * 1.3);
      if (bomb.defuseProgress <= 0) bomb.playerDefusing = false;
      bomb.botDefuser = null;
    }
    // beeping
    const interval = clamp(0.16 + 0.84 * (bomb.timer / BOMB_TIMER), 0.14, 1.0);
    if (G.time >= bomb.nextBeep) {
      bomb.nextBeep = G.time + interval;
      Sound.beep(bomb.timer < 10 ? 1900 : 1650, 0.06, 0.12);
    }
    if (bomb.timer <= 0) { explodeBomb(); return; }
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
  bomb.state = 'defused';
  bomb.defuseProgress = 1;
  if (bomb.botDefuser) { bomb.botDefuser.defusing = false; bomb.botDefuser.state = 'retake_hold'; }
  bomb.botDefuser = null;
  player.defusing = false;
  bomb.ledMat.color.setHex(0x38ff78); bomb.ledMat.emissive.setHex(0x38ff78);
  if (bomb.glowMat) bomb.glowMat.color.setHex(0x38ff78);
  addKillfeed({ sys: true, text: '炸弹已拆除' });
  if (byPlayer) {
    G.playerDefused = true; G.stats.defuses++;
    player.money = Math.min(MAX_MONEY, player.money + 300);
    showMoneyDelta(300);
  }
  endRound(CT, '炸弹已拆除', 'defuse');
}

function explodeBomb() {
  if (bomb.state !== 'planted') return;
  bomb.state = 'exploded';
  bomb.mesh.visible = false;
  spawnExplosionFx(bomb.pos.clone(), true);
  Sound.explosion(1, 0);
  G.shake = 1.3;
  G.flashTimer = Math.max(G.flashTimer, 0.5);
  addKillfeed({ sys: true, text: 'C4 已引爆' });
  endRound(TT, '炸弹已引爆', 'explosion');
}

/* ---------------- damage & kills ---------------- */
function applyDamage(entity, raw, zone, attacker, weaponId) {
  if (!entity || !entity.alive) return { killed: false, dmg: 0 };
  const wdef = WEAPONS[weaponId];
  let dmg = raw;
  if (zone === 'head') {
    const hm = wdef && wdef.headMult ? wdef.headMult : 3.0;
    dmg *= hm;
    if (entity.helmet && entity.armor > 0) {
      dmg *= 0.62;
      entity.armor = Math.max(0, entity.armor - raw * 0.5);
    }
  } else if (zone === 'legs') {
    dmg *= 0.75;
  } else if (zone === 'body') {
    if (entity.armor > 0) {
      dmg *= 0.55;
      entity.armor = Math.max(0, entity.armor - raw * 0.5);
    }
  }
  dmg = Math.max(1, Math.round(dmg));
  entity.health -= dmg;
  if (entity.isPlayer) {
    G.dmgFlash = 1;
    G.shake = Math.min(1, G.shake + 0.2);
    if (attacker && attacker.pos) addDamageIndicator(attacker.pos);
    player.lastHurtT = G.time;
    player.lastAttacker = attacker || null;
    Sound.hurt();
    if (entity.health <= 0) {
      entity.health = 0;
      killPlayer(attacker, weaponId, zone === 'head');
      return { killed: true, dmg };
    }
    return { killed: false, dmg };
  }
  // bot
  entity.lastHitBy = attacker; entity.lastHitT = G.time; entity.alertT = G.time + 2.8;
  if (attacker && attacker.pos) { entity.lastSeenPos.copy(attacker.pos); entity.lastSeenT = G.time; }
  if (attacker && attacker !== entity) {
    const aid = attacker.isPlayer ? 'player' : attacker.id;
    if (!entity.damageContrib) entity.damageContrib = {};
    entity.damageContrib[aid] = (entity.damageContrib[aid] || 0) + dmg;
  }
  if (attacker && attacker.isPlayer) G.stats.damage = (G.stats.damage || 0) + dmg;
  if (entity.health <= 0) {
    entity.health = 0;
    killBot(entity, attacker, weaponId, zone === 'head');
    return { killed: true, dmg };
  }
  return { killed: false, dmg };
}

function killPlayer(attacker, weaponId, headshot) {
  if (!player.alive) return;
  player.alive = false; player.wasDead = true; player.defusing = false;
  G.stats.deaths++; player.deaths++;
  G.currentStreak = 0;
  if (player.scoped) { player.scoped = false; $('scopeOverlay').classList.remove('on'); $('crosshair').classList.remove('scoped'); }
  $('crosshair').classList.add('dead');
  if (view.model) view.model.outer.visible = false;
  if (bomb.state === 'carried' && bomb.carrier === player) dropBomb(player.pos);
  G.spectateIdx = 0;
  const pTeam = player.team, eTeam = pTeam === CT ? TT : CT;
  if (attacker && attacker.isBot) {
    attacker.kills++;
    addKillfeed({ killerName: attacker.name, killerTeam: attacker.team, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), headshot, me: true });
  } else if (attacker === player) {
    addKillfeed({ killerName: '高爆手雷', killerTeam: eTeam, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), headshot: false, me: true });
  } else {
    addKillfeed({ killerName: 'C4', killerTeam: TT, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), headshot: false, me: true });
  }
  $('spectateBar').classList.remove('hidden');
  Sound.hurt();
  checkRoundEnd();
}

function grantAssists(bot, attacker) {
  const contrib = bot.damageContrib || {};
  for (const id of Object.keys(contrib)) {
    if (contrib[id] < 40) continue;
    if (attacker === player && id === 'player') continue;
    if (attacker && attacker.isBot && id === attacker.id) continue;
    const helper = id === 'player' ? player : bots.find(b => b.id === id);
    if (!helper) continue;
    if (helper === player) {
      player.assists++; G.stats.assists = (G.stats.assists || 0) + 1;
      const rew = 300;
      player.money = Math.min(MAX_MONEY, player.money + rew);
      showMoneyDelta(rew);
      addKillfeed({ sys: true, text: `助攻 ${bot.name}  +$${rew}`, assist: true });
      showKillPop(`助攻 ${bot.name}  +$${rew}`);
    } else if (helper.isBot) {
      helper.assists++;
    }
  }
}

function dropBotLoot(bot) {
  if (!bot || !bot.pos) return;
  const dropPos = { x: bot.pos.x, z: bot.pos.z };
  // remaining grenades drop as individual pickups at the body
  if (bot.nades) {
    for (const type of ['he', 'flash', 'smoke']) {
      const n = bot.nades[type] | 0;
      if (n > 0) {
        spawnPickup('nade', type, dropPos, { count: Math.min(2, n), delay: 0.5 });
        bot.nades[type] = 0;
      }
    }
  }
  const w = WEAPONS[bot.weapon];
  if (!w || w.kind !== 'gun') return;
  // default pistols are only worth dropping if they still have a decent magazine
  if ((bot.weapon === 'usp' || bot.weapon === 'glock') && (bot.ammoMag | 0) <= 0) return;
  spawnPickup('weapon', bot.weapon, dropPos, {
    ammo: { mag: Math.max(1, bot.ammoMag | 0), reserve: w.reserve },
    delay: 0.55
  });
}

function killBot(bot, attacker, weaponId, headshot) {
  if (!bot.alive) return;
  bot.alive = false; bot.health = 0; bot.state = 'dead'; bot.deathT = 0;
  bot.moving = false; bot.speedNow = 0; bot.defusing = false; bot.planting = false; bot.target = null;
  bot.deaths++;
  bot.fallSide = Math.random() < 0.5 ? -1 : 1;
  if (bot.mesh.flash) bot.mesh.flash.visible = false;
  bot.mesh.pack.visible = false;
  const wShort = fmtWeaponShort(weaponId);
  const teamkill = attacker === player && bot.team === player.team;
  if (teamkill) {
    player.money = Math.max(0, player.money - 300);
    showMoneyDelta(-300);
    addKillfeed({ killerName: '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, weapon: wShort, headshot, me: true });
    showKillPop(`误伤队友 ${bot.name}  -$300`);
    G.currentStreak = 0;
  } else if (attacker === player) {
    player.kills++; G.stats.kills++;
    if (headshot) G.stats.headshots++;
    const reward = wdefKillReward(weaponId);
    player.money = Math.min(MAX_MONEY, player.money + reward);
    showMoneyDelta(reward);
    G.currentStreak++;
    if (G.currentStreak > G.bestStreak) G.bestStreak = G.currentStreak;
    let streakTxt = '';
    if (G.currentStreak === 2) streakTxt = ' · 双杀';
    else if (G.currentStreak === 3) streakTxt = ' · 三连杀';
    else if (G.currentStreak === 4) streakTxt = ' · 四连杀';
    else if (G.currentStreak >= 5) streakTxt = ' · 五连绝世';
    addKillfeed({ killerName: '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, weapon: wShort, headshot, reward, me: true });
    showKillPop(`击杀 ${bot.name}${headshot ? ' · 爆头' : ''}${streakTxt}  +$${reward}`);
  } else if (attacker && attacker.isBot) {
    attacker.kills++;
    addKillfeed({ killerName: attacker.name, killerTeam: attacker.team, victimName: bot.name, victimTeam: bot.team, weapon: wShort, headshot });
  } else {
    addKillfeed({ killerName: 'C4', killerTeam: TT, victimName: bot.name, victimTeam: bot.team, weapon: wShort, headshot: false });
  }
  if (!teamkill) grantAssists(bot, attacker);
  // drop weapon & remaining grenades for pickup
  dropBotLoot(bot);
  // bomb interactions
  if (bomb.state === 'carried' && bomb.carrier === bot) {
    dropBomb(bot.pos);
  } else if (bomb.state === 'dropped' && bot.team === TT && (bomb.retriever === bot || !bomb.retriever || !bomb.retriever.alive)) {
    assignBombRetriever();
  }
  if (bomb.state === 'planted' && bot.team === CT) {
    if (bomb.botDefuser === bot) { bomb.botDefuser = null; }
    reassignDefuser();
  }
  checkRoundEnd();
}

function wdefKillReward(weaponId) {
  if (weaponId === 'he') return 300;
  const w = WEAPONS[weaponId];
  return w && w.killReward !== undefined ? w.killReward : 300;
}

function alertBotsNear(point, attackerTeam, radius) {
  for (const b of bots) {
    if (!b.alive || b.team === attackerTeam) continue;
    const d = Math.hypot(b.pos.x - point.x, b.pos.z - point.z);
    if (d < radius) {
      b.alertT = Math.max(b.alertT || 0, G.time + 2.2);
      if (!b.target) { b.lastSeenPos.copy(point); b.lastSeenT = G.time; }
    }
  }
}

/* ---------------- bot perception & combat ---------------- */
function botThink(bot, flashed) {
  if (flashed) { bot.target = null; return; }
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const alert = G.time < (bot.alertT || 0);
  let best = null, bestScore = 1e9;
  const consider = (e) => {
    if (!e.alive) return;
    const dx = e.pos.x - bot.pos.x, dz = e.pos.z - bot.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 46) return;
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dist > 3.4 && !alert && dot < 0.2) return;
    if (!losClear(bot.pos.x, bot.pos.z, e.pos.x, e.pos.z)) return;
    let score = dist * (e.isPlayer ? 0.8 : 1.0);
    if (bot.target === e) score *= 0.72;
    if (score < bestScore) { bestScore = score; best = e; }
  };
  if (player.alive && player.team !== bot.team) consider(player);
  for (const b of bots) if (b.alive && b.team !== bot.team) consider(b);
  if (best) {
    if (bot.target !== best) {
      const diff = DIFFICULTY[G.difficulty];
      bot.reactT = (bot.team === CT ? diff.ctReact : diff.reaction) * rand(0.85, 1.3);
      bot.aimTime = 0; bot.burstLeft = 0; bot.burstPause = rand(0.05, 0.2);
      bot.target = best;
      // call out the target to nearby teammates
      for (const ally of bots) {
        if (ally === bot || !ally.alive || ally.team !== bot.team) continue;
        if (Math.hypot(ally.pos.x - bot.pos.x, ally.pos.z - bot.pos.z) < 16) {
          ally.alertT = Math.max(ally.alertT || 0, G.time + 2.4);
          if (!ally.target) { ally.lastSeenPos.copy(best.pos); ally.lastSeenT = G.time; }
        }
      }
    }
    bot.lastSeenPos.copy(best.pos); bot.lastSeenT = G.time;
  } else {
    bot.target = null;
  }
}

function botStartReload(bot, def) {
  if (bot.reloading) return;
  bot.reloading = true;
  bot.reloadT = def.reload || 2.3;
  bot.burstLeft = 0;
}

function botConsiderGrenade(bot, target) {
  if (!bot || !target || !target.alive || !bot.nades) return;
  if (G.time < (bot.nadeCooldown || 0)) return;
  if (bot.throwT > 0 || bot.planting || bot.state === 'plant' || bot.state === 'defuse') return;
  const dx = target.pos.x - bot.pos.x, dz = target.pos.z - bot.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 7.5 || dist > 27) return;
  if (G.time - (bot.lastNadeRoll || -10) < 1.4) return;
  bot.lastNadeRoll = G.time;
  const hasHe = (bot.nades.he | 0) > 0, hasFlash = (bot.nades.flash | 0) > 0, hasSmoke = (bot.nades.smoke | 0) > 0;
  if (!hasHe && !hasFlash && !hasSmoke) { bot.nadeCooldown = 999; return; }
  const r = Math.random();
  let type = null;
  if (hasHe && r < 0.34) type = 'he';
  else if (hasFlash && r < 0.66) type = 'flash';
  else if (hasSmoke && r > 0.82) type = 'smoke';
  if (!type) return;
  // never throw high-explosive into a cluster that includes our own squadmates
  if (type === 'he') {
    for (const a of bots) {
      if (a === bot || !a.alive || a.team === target.team) continue;
      if (Math.hypot(a.pos.x - target.pos.x, a.pos.z - target.pos.z) < 5.5) return;
      if (Math.hypot(a.pos.x - bot.pos.x, a.pos.z - bot.pos.z) < 4.5) return;
    }
  }
  bot.nades[type]--;
  bot.nadeCooldown = type === 'smoke' ? rand(9, 15) : rand(6, 12);
  bot.throwT = 0.35;
  bot.burstLeft = 0;
  bot.burstPause = rand(0.55, 0.85);
  bot.nextFire = Math.max(bot.nextFire, G.time + 0.75);
  bot.aimTime = Math.min(bot.aimTime, 0.3);
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const sx = Math.cos(bot.yaw), sz = -Math.sin(bot.yaw);
  const origin = new THREE.Vector3(bot.pos.x + fx * 0.42 + sx * 0.2, 1.42, bot.pos.z + fz * 0.42 + sz * 0.2);
  const err = clamp(dist * 0.055, 0.35, 1.6);
  const aim = new THREE.Vector3(target.pos.x + rand(-1, 1) * err, 0.16, target.pos.z + rand(-1, 1) * err);
  if (type === 'smoke') { aim.x = bot.pos.x + dx * 0.58; aim.z = bot.pos.z + dz * 0.58; }
  const fuse = type === 'he' ? 1.7 : (type === 'flash' ? 1.45 : 1.6);
  const t = type === 'smoke' ? clamp(dist / 13, 0.5, 1.25) : clamp(dist / 12.5, 0.5, fuse - 0.12);
  const g = 13.5;
  const vel = new THREE.Vector3(
    (aim.x - origin.x) / t,
    (aim.y - origin.y + 0.5 * g * t * t) / t,
    (aim.z - origin.z) / t
  );
  launchGrenade(bot, type, origin, vel);
  Sound.pinPull();
}

function botFire(bot, def, dt) {
  const target = bot.target;
  if (!target || !target.alive) return;
  if (bot.reloading) return;
  if (bot.burstPause > 0) { bot.burstPause -= dt; return; }
  if (G.time < bot.nextFire) return;
  if (bot.ammoMag <= 0) { botStartReload(bot, def); return; }
  // do not fire through a teammate standing in the line of fire
  {
    const tdx = target.pos.x - bot.pos.x, tdz = target.pos.z - bot.pos.z;
    const tlen2 = tdx * tdx + tdz * tdz || 1;
    let blocked = false;
    for (const a of bots) {
      if (a === bot || !a.alive || a.team !== bot.team) continue;
      const ax = a.pos.x - bot.pos.x, az = a.pos.z - bot.pos.z;
      const tp = (ax * tdx + az * tdz) / tlen2;
      if (tp > 0.08 && tp < 0.82) {
        const px = bot.pos.x + tdx * tp, pz = bot.pos.z + tdz * tp;
        if (Math.hypot(a.pos.x - px, a.pos.z - pz) < 0.58) { blocked = true; break; }
      }
    }
    if (blocked) { bot.nextFire = G.time + 0.14; return; }
  }
  if (bot.burstLeft <= 0) {
    const diff = DIFFICULTY[G.difficulty];
    bot.burstLeft = randInt(diff.burstMin, diff.burstMax);
  }
  bot.ammoMag--;
  bot.burstLeft--;
  bot.nextFire = G.time + 60 / def.rpm;
  if (bot.burstLeft <= 0) {
    const diff = DIFFICULTY[G.difficulty];
    bot.burstPause = rand(diff.pauseMin, diff.pauseMax);
  }
  bot.gunKick = 1;
  bot.lastShotT = G.time;
  bot.flashT = 0.055;
  if (bot.mesh.flash) {
    bot.mesh.flash.visible = true;
    bot.mesh.flash.material.rotation = rand(0, 6.28);
    bot.mesh.flash.scale.setScalar(rand(0.65, 1.0));
  }
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const rx = Math.cos(bot.yaw), rz = -Math.sin(bot.yaw);
  const muzzle = new THREE.Vector3(bot.pos.x + fx * 0.92 + rx * 0.19, 1.3, bot.pos.z + fz * 0.92 + rz * 0.19);
  const camDist = muzzle.distanceTo(camera.position);
  const pan = spatialPan(bot.pos);
  Sound.gun(def.sound, clamp(1 / (1 + camDist * 0.085), 0.05, 1), pan);
  bot.spottedUntil = Math.max(bot.spottedUntil, G.time + 1.2);
  // gunfire makes nearby bots of both teams alert
  alertBotsNear(bot.pos, bot.team, 22);
  for (const ally of bots) {
    if (ally === bot || !ally.alive || ally.team !== bot.team) continue;
    if (Math.hypot(ally.pos.x - bot.pos.x, ally.pos.z - bot.pos.z) < 16) {
      ally.alertT = Math.max(ally.alertT || 0, G.time + 1.6);
      if (!ally.target) { ally.lastSeenPos.copy(target.pos); ally.lastSeenT = G.time; }
    }
  }

  // hit chance
  const diff = DIFFICULTY[G.difficulty];
  const dist = Math.hypot(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
  let acc = bot.team === CT ? diff.ctAim : diff.aim;
  acc *= clamp(1.12 - dist / 55, 0.4, 1.08);
  if (target.isPlayer) {
    const sp = Math.hypot(player.vel.x, player.vel.z);
    acc *= clamp(0.97 - sp * 0.036, 0.6, 1.0);
    if (player.crouchK > 0.5) acc *= 0.86;
    if (!player.onGround) acc *= 0.7;
  } else {
    acc *= (bot.team === CT ? 0.82 : 0.74);
    if (target.moving) acc *= 0.8;
  }
  if (bot.moving) acc *= 0.55;
  acc *= 0.5 + 0.5 * Math.min(1, bot.aimTime / 0.85);
  if (dist > 28) acc *= 0.82;
  acc = clamp(acc, 0.03, 0.8);
  const hit = Math.random() < acc;
  const aimY = target.isPlayer ? (player.eye + player.pos.y - 0.12) : 1.22;
  const endPoint = new THREE.Vector3(target.pos.x, aimY, target.pos.z);
  if (hit) {
    endPoint.x += rand(-0.12, 0.12); endPoint.z += rand(-0.12, 0.12);
    spawnTracer(muzzle, endPoint, 0xffd49a, 0.07);
    let zone = 'body';
    const r = Math.random();
    const headChance = 0.045 + 0.075 * Math.min(1, bot.aimTime / 1.2) + (target.isPlayer ? 0.015 : 0);
    if (r < headChance) zone = 'head';
    else if (r < headChance + 0.2) zone = 'legs';
    const dmgMult = bot.team === TT ? diff.dmg : 1.0;
    const raw = def.damage * dmgMult * rand(0.92, 1.06);
    applyDamage(target, raw, zone, bot, def.id);
  } else {
    // miss: whiz past target
    const side = rand(-1, 1) > 0 ? 1 : -1;
    const off = rand(0.55, 2.0);
    endPoint.x += rx * side * off + rand(-0.4, 0.4);
    endPoint.z += rz * side * off + rand(-0.4, 0.4);
    endPoint.y += rand(-0.7, 1.0);
    spawnTracer(muzzle, endPoint, 0xffd49a, 0.07);
    if (target.isPlayer && off < 1.2) {
      Sound._noise({ type: 'bandpass', freq: 2600, q: 2.2, vol: 0.13, dur: 0.07, pan });
    }
  }
  if (def.bolt) { bot.burstLeft = 0; bot.burstPause = rand(0.3, 0.6); }
  if (bot.ammoMag <= 0) botStartReload(bot, def);
}

/* ---------------- bot movement ---------------- */
function botFollowPath(bot, dt, speed) {
  if (!bot.path || bot.pathIdx >= bot.path.length) return true;
  let wp = bot.path[bot.pathIdx];
  let dx = wp.x - bot.pos.x, dz = wp.z - bot.pos.z;
  let dist = Math.hypot(dx, dz);
  while (dist < 0.34) {
    bot.pathIdx++;
    if (bot.pathIdx >= bot.path.length) return true;
    wp = bot.path[bot.pathIdx];
    dx = wp.x - bot.pos.x; dz = wp.z - bot.pos.z;
    dist = Math.hypot(dx, dz);
  }
  const vx = dx / dist * speed, vz = dz / dist * speed;
  moveEntity(bot.pos, vx * dt, vz * dt, 0.36);
  const desiredYaw = yawTo(dx, dz);
  bot.yaw += clamp(angDiff(bot.yaw, desiredYaw), -7.5 * dt, 7.5 * dt);
  bot.moving = true; bot.speedNow = speed;
  bot.walkT += dt * speed * 1.95;
  bot.stuckT += dt;
  if (bot.stuckT > 0.85) {
    const moved = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
    if (moved < 0.16) {
      const st = worldToTile(bot.pos.x, bot.pos.z);
      let replanned = false;
      if (bot.goalTile) {
        const p = planPath([[st.c, st.r], bot.goalTile]);
        if (p) { bot.path = p; bot.pathIdx = 0; replanned = true; }
      }
      if (!replanned) bot.pathIdx++;
    }
    bot.stuckT = 0; bot.lastPos.copy(bot.pos);
  }
  return false;
}

function botStateUpdate(bot, dt, def) {
  const movingState = bot.state === 'move' || bot.state === 'retake_move' || bot.state === 'pickup';
  if (movingState) {
    // pickup check
    if (bot.state === 'pickup') {
      if (bomb.state !== 'dropped') {
        bot.state = bomb.carrier === bot ? 'move' : 'hold';
      } else {
        const d = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
        if (d < 1.15) { pickupBomb(bot); return; }
      }
    }
    const speed = bot.state === 'retake_move' ? 4.45 : bot.moveSpeed;
    const done = botFollowPath(bot, dt, speed);
    if (done) {
      bot.moving = false; bot.speedNow = 0;
      if (bot.state === 'pickup') {
        // path ended but not yet picked up (rare) — retry or go hold
        if (bomb.state === 'dropped') {
          const d = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
          if (d < 1.4) { pickupBomb(bot); return; }
          assignBombRetriever();
        }
        bot.state = 'hold';
        return;
      }
      if (bot.state === 'move') {
        if (bot.team === TT && bomb.state === 'carried' && bomb.carrier === bot) {
          bot.state = 'plant';
          bot.plantT = PLANT_TIME;
          bot.planting = true;
          bomb.planter = bot;
          bot.moving = false; bot.speedNow = 0;
          return;
        }
        bot.state = 'hold'; bot.holdReached = true;
      } else if (bot.state === 'retake_move') {
        bot.state = 'retake_hold'; bot.holdReached = true;
      }
    }
    return;
  }
  // standing states: hold / retake_hold / idle
  bot.moving = false; bot.speedNow = 0;
  let wantYaw = bot.holdYaw || 0;
  if (bot.state === 'retake_hold' && bomb.state === 'planted') {
    wantYaw = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
  } else if (G.time < (bot.alertT || 0) && bot.lastSeenPos) {
    const d = Math.hypot(bot.lastSeenPos.x - bot.pos.x, bot.lastSeenPos.z - bot.pos.z);
    if (d > 0.5) wantYaw = yawTo(bot.lastSeenPos.x - bot.pos.x, bot.lastSeenPos.z - bot.pos.z);
  }
  bot.yaw += clamp(angDiff(bot.yaw, wantYaw), -3.6 * dt, 3.6 * dt);
  // if T bot idle/hold but bomb dropped and retriever is me -> pickup
  if (bot.team === TT && bomb.state === 'dropped' && bomb.retriever === bot) {
    assignBombRetriever();
  }
  // CT bot holding before plant when bomb gets planted -> safety net
  if (bot.team === CT && bomb.state === 'planted' && !bot.postPlant) {
    orderCTRetake();
  }
}

/* ---------------- per-bot update ---------------- */
function updateBot(bot, dt) {
  const def = WEAPONS[bot.weapon];
  if (bot.flashT > 0) { bot.flashT -= dt; if (bot.flashT <= 0 && bot.mesh.flash) bot.mesh.flash.visible = false; }
  bot.gunKick = damp(bot.gunKick, 0, 18, dt);
  if (bot.throwT > 0) bot.throwT = Math.max(0, bot.throwT - dt);
  if (!bot.alive) {
    bot.deathT += dt;
    updateBotVisual(bot, dt);
    return;
  }
  const flashed = G.time < (bot.flashUntil || 0);
  // Flashbangs only blind AI; they intentionally do NOT interrupt an ongoing defuse.
  if (bot.reloading) {
    bot.reloadT -= dt;
    if (bot.reloadT <= 0) { bot.reloading = false; bot.ammoMag = def.mag; }
  }
  // planting
  if (bot.state === 'plant') {
    bot.planting = true; bot.moving = false; bot.speedNow = 0;
    const pt = tileCenter(...PLANT_TILES[bomb.site || G.tSite]);
    const dy = yawTo(pt.x - bot.pos.x, pt.z - bot.pos.z);
    bot.yaw += clamp(angDiff(bot.yaw, dy), -6 * dt, 6 * dt);
    bot.plantT -= dt;
    bomb.plantProgress = clamp(1 - bot.plantT / PLANT_TIME, 0, 1);
    if (bot.plantT <= 0) { bot.planting = false; plantBomb(bot); }
    updateBotVisual(bot, dt);
    return;
  }
  bot.planting = false;
  // perception
  bot.thinkT -= dt;
  if (bot.thinkT <= 0) {
    bot.thinkT = 0.09 + rand(0.05);
    botThink(bot, flashed);
  }
  if (bot.target && (!bot.target.alive || flashed)) bot.target = null;

  // clutch defuse: when the bomb is about to blow and no enemy is in your face, keep defusing
  if (bot.state === 'defuse' && bomb.state === 'planted' && bot.retakeDefuser) {
    const tDist = bot.target ? Math.hypot(bot.target.pos.x - bot.pos.x, bot.target.pos.z - bot.pos.z) : 99;
    if (bomb.timer < 7 && tDist > 2.7) {
      bot.defusing = true; bomb.botDefuser = bot; bot.moving = false; bot.speedNow = 0;
      const dy = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
      bot.yaw += clamp(angDiff(bot.yaw, dy), -6 * dt, 6 * dt);
      updateBotVisual(bot, dt);
      return;
    }
  }

  if (bot.target) {
    const target = bot.target;
    bot.aimTime += dt;
    const desiredYaw = yawTo(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
    bot.yaw += clamp(angDiff(bot.yaw, desiredYaw), -9 * dt, 9 * dt);
    if (bot.reactT > 0) bot.reactT -= dt;
    else {
      botConsiderGrenade(bot, target);
      botFire(bot, def, dt);
    }
    bot.moving = false; bot.speedNow = 0;
    // cancel defuse when engaging (unless clutch rule above kept us on the bomb)
    if (bot.state === 'defuse') {
      bot.defusing = false; bot.state = 'retake_hold';
      if (bomb.botDefuser === bot) bomb.botDefuser = null;
    }
    // combat strafing for all fighting states
    if (bot.state !== 'plant' && bot.state !== 'defuse') {
      bot.strafeT -= dt;
      if (bot.strafeT <= 0) { bot.strafeT = rand(0.45, 1.05); bot.strafeDir = Math.random() < 0.5 ? -1 : 1; }
      const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
      const sx = -fz * bot.strafeDir, sz = fx * bot.strafeDir;
      moveEntity(bot.pos, sx * 1.8 * dt, sz * 1.8 * dt, 0.36);
    }
    updateBotVisual(bot, dt);
    return;
  }

  // no target: decay aim time
  bot.aimTime = damp(bot.aimTime, 0, 5, dt);
  // CT defuse trigger (a flashed bot may continue defusing, but won't start a new one while blind)
  if (bomb.state === 'planted' && bot.team === CT) {
    const distB = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
    if (bot.retakeDefuser && distB < 2.3 && (bot.state === 'retake_hold' || bot.state === 'defuse' || bot.state === 'retake_move' || bot.state === 'hold') && (!flashed || bot.state === 'defuse')) {
      bot.state = 'defuse'; bot.defusing = true; bot.moving = false; bot.speedNow = 0; bot.reloading = false;
      bomb.botDefuser = bot;
      const dy = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
      bot.yaw += clamp(angDiff(bot.yaw, dy), -6 * dt, 6 * dt);
      updateBotVisual(bot, dt);
      return;
    }
  }
  if (bot.state === 'defuse') {
    bot.defusing = false;
    bot.state = bomb.state === 'planted' ? 'retake_hold' : 'hold';
    if (bomb.botDefuser === bot) bomb.botDefuser = null;
  }
  // reload when safe: empty, or below 38% magazine after a lull in the fight
  if (!bot.reloading && def && def.mag && (bot.ammoMag <= 0 || (bot.ammoMag < Math.ceil(def.mag * 0.38) && G.time - (bot.lastShotT || -10) > 1.4))) botStartReload(bot, def);
  botStateUpdate(bot, dt, def);
  updateBotVisual(bot, dt);
}

function updateBotVisual(bot, dt) {
  const m = bot.mesh;
  if (!m.root.visible) return;
  m.root.position.copy(bot.pos);
  m.root.rotation.y = bot.yaw;
  if (!bot.alive) {
    const k = clamp(bot.deathT / 0.45, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    m.tilt.rotation.x = -Math.PI / 2 * e;
    m.tilt.rotation.z = bot.fallSide * 0.22 * e;
    m.tilt.position.y = 0.18 * e;
    m.legL.rotation.x = -0.25 * e; m.legR.rotation.x = 0.35 * e;
    const dl = m.armLBase || { x: -1.32, y: -0.1, z: -0.55 }, dr = m.armRBase || { x: -1.15, y: 0.1, z: 0.18 };
    m.armL.rotation.set(dl.x - 0.4 * e, dl.y, dl.z - 0.5 * e);
    m.armR.rotation.set(dr.x - 0.5 * e, dr.y, dr.z + 0.4 * e);
    if (m.flash) m.flash.visible = false;
    return;
  }
  // alive
  m.tilt.rotation.x = 0; m.tilt.rotation.z = 0;
  const spd = bot.moving ? bot.speedNow : 0;
  if (spd > 0.3) {
    const sw = Math.sin(bot.walkT) * 0.62 * clamp(spd / 4, 0.5, 1);
    m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
    m.tilt.position.y = Math.abs(Math.sin(bot.walkT)) * 0.035;
  } else {
    m.legL.rotation.x = damp(m.legL.rotation.x, 0, 10, dt);
    m.legR.rotation.x = damp(m.legR.rotation.x, 0, 10, dt);
    m.tilt.position.y = Math.sin(G.time * 1.6 + bot.index) * 0.012;
  }
  // gun kick
  if (m.gun) {
    m.gun.position.z = m.gunBaseZ + bot.gunKick * 0.06;
    m.gun.rotation.x = bot.gunKick * 0.07;
  }
  // pack
  const hasBomb = bomb.state === 'carried' && bomb.carrier === bot;
  m.pack.visible = hasBomb;
  if (hasBomb) {
    const on = Math.sin(G.time * 9) > 0;
    if (m.led && m.led.material) m.led.material.emissiveIntensity = on ? 2.6 : 0.3;
  }
  // flash visible timer handled in updateBot, but ensure hidden when not firing
  if (m.flash && bot.flashT <= 0) m.flash.visible = false;
  // defusing pose (crouch-ish lower)
  if (bot.state === 'defuse') {
    m.tilt.position.y = -0.08 + Math.sin(G.time * 3) * 0.01;
    m.armL.rotation.set(-1.7, -0.1, -0.45);
    m.armR.rotation.set(-1.6, 0.1, 0.3);
    m.legL.rotation.x = -0.7; m.legR.rotation.x = -0.35;
  } else if (bot.state === 'plant') {
    m.tilt.position.y = -0.08 + Math.sin(G.time * 3) * 0.01;
    m.armL.rotation.set(-1.7, -0.1, -0.45);
    m.armR.rotation.set(-1.6, 0.1, 0.3);
    m.legL.rotation.x = -0.7; m.legR.rotation.x = -0.35;
  } else if (bot.throwT > 0) {
    const tl = m.armLBase || { x: -1.32, y: -0.1, z: -0.55 }, tr = m.armRBase || { x: -1.15, y: 0.1, z: 0.18 };
    const k = Math.sin(Math.PI * clamp(1 - bot.throwT / 0.35, 0, 1));
    m.armR.rotation.set(tr.x - k * 1.15, tr.y, tr.z + k * 0.3);
    m.armL.rotation.set(tl.x, tl.y, tl.z + k * 0.15);
  } else {
    const bl = m.armLBase || { x: -1.32, y: -0.1, z: -0.55 }, br = m.armRBase || { x: -1.15, y: 0.1, z: 0.18 };
    m.armL.rotation.set(bl.x, bl.y, bl.z);
    m.armR.rotation.set(br.x, br.y, br.z);
  }
}

/* ---------------- update all bots & round ---------------- */
function updateBots(dt) {
  if (G.state === 'playing' && G.phase !== 'buy' && G.phase !== 'roundEnd') updatePickups(dt);
  for (const b of bots) {
    if (!b.mesh.root.visible) continue;
    if (G.phase === 'buy' || G.phase === 'roundEnd' || G.state !== 'playing') {
      if (!b.alive) { b.deathT += dt; updateBotVisual(b, dt); }
      else {
        if (b.flashT > 0) { b.flashT -= dt; if (b.flashT <= 0 && b.mesh.flash) b.mesh.flash.visible = false; }
        updateBotVisual(b, dt);
      }
      continue;
    }
    updateBot(b, dt);
  }
  if (G.phase === 'live' || G.phase === 'planted') {
    updateCTRotation();
    separateEntities();
  }
}

function separateEntities() {
  const alive = [];
  for (const b of bots) if (b.alive) alive.push(b);
  for (let i = 0; i < alive.length; i++) {
    const a = alive[i];
    for (let j = i + 1; j < alive.length; j++) {
      const b = alive[j];
      let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      let d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.72) {
        if (a.state === 'plant' || a.state === 'defuse' || b.state === 'plant' || b.state === 'defuse') continue;
        const push = (0.72 - d) * 0.5;
        dx /= d; dz /= d;
        const ax = a.pos.x - dx * push, az = a.pos.z - dz * push;
        const bx = b.pos.x + dx * push, bz = b.pos.z + dz * push;
        if (!circleBlocked(ax, az, 0.36)) { a.pos.x = ax; a.pos.z = az; }
        if (!circleBlocked(bx, bz, 0.36)) { b.pos.x = bx; b.pos.z = bz; }
      }
    }
    if (player.alive) {
      let dx = a.pos.x - player.pos.x, dz = a.pos.z - player.pos.z;
      let d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.7) {
        const push = (0.7 - d) * 0.6;
        const nx = a.pos.x + dx / d * push, nz = a.pos.z + dz / d * push;
        if (!circleBlocked(nx, nz, 0.36)) { a.pos.x = nx; a.pos.z = nz; }
      }
    }
  }
}

function triggerCTRotation(site) {
  if (G.ctRotateSite === site && G.time - G.ctRotateT < 6) return;
  G.ctRotateSite = site; G.ctRotateT = G.time;
  for (const b of bots) {
    if (b.team !== CT || !b.alive || b.homeSite === site) continue;
    if (b.state !== 'hold' && !(b.rotating && b.rotSite !== site)) continue;
    const tile = CT_REINFORCE[site][b.teamSlot % 2];
    const st = worldToTile(b.pos.x, b.pos.z);
    const path = planPath([[st.c, st.r], tile]);
    if (!path) continue;
    b.path = path; b.pathIdx = 0; b.goalTile = tile; b.holdTile = tile;
    b.state = 'move'; b.holdReached = false; b.target = null;
    b.rotating = true; b.rotSite = site;
    b.holdYaw = site === 'A' ? (b.teamSlot % 2 === 0 ? Math.PI + 0.2 : Math.PI - 0.1) : (b.teamSlot % 2 === 0 ? 2.42 : 2.95);
  }
}

function updateCTRotation() {
  if (G.phase !== 'live' || !G.ctRotateSite) return;
  if (G.time - G.ctRotateT > 7) { G.ctRotateSite = ''; return; }
  // safety: if a CT bot is idle/holding at home site but rotation was requested for the other site, move it
  for (const b of bots) {
    if (b.team !== CT || !b.alive || b.homeSite === G.ctRotateSite) continue;
    if (b.state === 'hold' && !b.rotating) {
      const tile = CT_REINFORCE[G.ctRotateSite][b.teamSlot % 2];
      const st = worldToTile(b.pos.x, b.pos.z);
      const path = planPath([[st.c, st.r], tile]);
      if (path) {
        b.path = path; b.pathIdx = 0; b.goalTile = tile; b.holdTile = tile;
        b.state = 'move'; b.holdReached = false; b.rotating = true; b.rotSite = G.ctRotateSite;
        b.holdYaw = G.ctRotateSite === 'A' ? (b.teamSlot % 2 === 0 ? Math.PI + 0.2 : Math.PI - 0.1) : (b.teamSlot % 2 === 0 ? 2.42 : 2.95);
      }
    }
  }
}

function botSeenBy(b, viewer) {
  const dx = b.pos.x - viewer.pos.x, dz = b.pos.z - viewer.pos.z;
  const dist = Math.hypot(dx, dz);
  if (viewer.isPlayer) {
    if (dist >= 46) return false;
    const fx = -Math.sin(viewer.yaw), fz = -Math.cos(viewer.yaw);
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (!(dot > 0.3 || dist < 5)) return false;
  } else if (dist >= 42) return false;
  return losClear(viewer.pos.x, viewer.pos.z, b.pos.x, b.pos.z);
}

function updateSpotted() {
  const myTeam = player.team, enemyTeam = myTeam === CT ? TT : CT;
  // radar: enemies spotted by the player or by the player's AI teammates
  for (const b of bots) {
    if (b.team !== enemyTeam || !b.alive) { b.spottedUntil = -1; continue; }
    let seen = player.alive && botSeenBy(b, player);
    if (!seen) {
      for (const a of bots) {
        if (a.team === myTeam && a.alive && botSeenBy(b, a)) { seen = true; break; }
      }
    }
    if (seen) b.spottedUntil = Math.max(b.spottedUntil, G.time + 0.7);
  }
  if (G.phase !== 'live') return;
  // CT defensive rotations: two or more T-side bots spotted near a site
  let spotA = 0, spotB = 0;
  for (const b of bots) {
    if (b.team !== TT || !b.alive) continue;
    let seen = player.alive && player.team === CT && botSeenBy(b, player);
    if (!seen) {
      for (const a of bots) {
        if (a.team === CT && a.alive && botSeenBy(b, a)) { seen = true; break; }
      }
    }
    if (!seen) continue;
    const wt = worldToTile(b.pos.x, b.pos.z);
    if (wt.c >= 31) spotA++; else if (wt.c <= 14) spotB++;
  }
  if (spotA >= 2 && spotA >= spotB) triggerCTRotation('A');
  else if (spotB >= 2) triggerCTRotation('B');
}

function halftimeSwap() {
  // swap player and every bot to the other side; swap side scores & loss streaks
  const oldScoreCT = G.ctScore, oldScoreT = G.tScore;
  G.ctScore = oldScoreT; G.tScore = oldScoreCT;
  const ls = G.lossStreak.CT; G.lossStreak.CT = G.lossStreak.T; G.lossStreak.T = ls;
  player.team = player.team === CT ? TT : CT;
  for (const b of bots) { b.team = b.team === CT ? TT : CT; b.moveSpeed = b.team === CT ? 4.25 : 4.15; }
  G.half = 2;
  G.ctRotateSite = ''; G.ctRotateT = 0; G.playerDefused = false;
  player.nearPickup = null;
  // fresh half economy/loadout
  player.money = 800;
  player.armor = 0; player.helmet = false;
  player.kills = player.kills; // career stats carry over
  player.wasDead = true;       // forces loadout reset in startRound
  player.flashTimer = 0; G.flashTimer = 0;
  G.justSwapped = true;
  addKillfeed({ sys: true, text: '半场换边 · 你现在是' + (player.team === CT ? '反恐精英' : '恐怖分子') });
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
  } else if (G.phase === 'roundEnd') {
    G.roundEndT += dt;
    if (G.roundEndT >= G.roundEndDur) {
      if (G.ctScore >= G.targetScore || G.tScore >= G.targetScore) { endMatch(); return; }
      if (G.round === HALF_ROUNDS && G.half === 1) halftimeSwap();
      startRound(false);
    }
  }
  updateBomb(dt);
}

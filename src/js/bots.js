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
    nades: { he: 0, flash: 0, smoke: 0, molotov: 0 }, nadeCooldown: 0, lastShotT: -10, lastNadeRoll: -10, throwT: 0,
    lootTarget: null, lootCooldown: 0, lootCheckT: 0, lootGoal: null, lootStyle: 'any', lootGreed: 0.6, specHide: false, throughSmoke: false, looted: false,
    smokeSprayUntil: 0, smokeSprayCooldown: 0, memTarget: null,
    crouchK: 0, crouch: false, strafeMoving: false, walking: false,
    clutchSwapWanted: false, clutchCheckT: 0, clutchHoldUntil: 0, clutchHoldSwap: false, holdIdx: 0, money: 800, knownWeaponId: null,
    damage: 0, hitShake: 0,
    waitUntil: 0, pushUntil: 0, pushTarget: null, retreatUntil: 0, retreatFrom: null, defuseHoldUntil: 0, defuseKit: false,
    holdT: 0, anchorTile: null,
    state: 'idle', path: [], pathIdx: 0, goalTile: null, holdTile: null, holdYaw: 0, holdReached: false,
    routeSite: null, homeSite: 'A', postPlant: false,
    target: null, reactT: 0, aimTime: 0, lastSeenPos: new THREE.Vector3(), lastSeenT: -10,
    heardPos: new THREE.Vector3(), heardT: -10, heardKind: '', heardQuality: 0, stepDist: 0, heardDefuseUntil: 0,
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
  if (typeof clearFires === 'function') clearFires();
  if (typeof updateSmokeOcclusion === 'function') updateSmokeOcclusion();
}

function startMatch() {
  clearRoundFx();
  G.state = 'playing';
  G.paused = false;
  G.buyOpen = false;
  G.scoreOpen = false;
  G.round = 0; G.ctScore = 0; G.tScore = 0;
  G.half = 1; G.roundInHalf = 0; G.justSwapped = false;
  G.ot = 0; G.otScore = { CT: 0, T: 0 }; G.otHalf = 1; G.otRoundInHalf = 0;
  G.exploding = false; G.spectateFP = false;
  G.lossStreak = { CT: 0, T: 0 };
  G.playerDefused = false;
  G.bestStreak = 0; G.currentStreak = 0;
  G.ctRotateSite = ''; G.ctRotateT = 0;
  G.stats = { shots: 0, hits: 0, headHits: 0, headshots: 0, kills: 0, deaths: 0, assists: 0, defuses: 0, plants: 0, damage: 0 };
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  player.team = CT; player.assists = 0;
  player.money = 800; player.kills = 0; player.deaths = 0; player.wasDead = false;
  player.inv = { primary: null, secondary: 'usp', nades: { he: 0, flash: 0, smoke: 0, molotov: 0 } };
  player.ammo = {}; initAmmo('usp'); player.slot = 'secondary'; player.lastGunSlot = 'secondary';
  player.buyLog = [];
  player.armor = 0; player.helmet = false; player.health = 100; player.alive = true;
  player.defuseKit = false;
  for (const b of bots) { b.team = b.baseTeam; b.kills = 0; b.deaths = 0; b.assists = 0; b.damage = 0; b.hitShake = 0; b.money = 800; b.looted = false; ensureBotMesh(b); }
  startRound(true);
}

function startRound(first) {
  clearRoundFx();
  G.round++;
  if (G.ot > 0) {
    G.otRoundInHalf++;
    G.roundInHalf = OT_HALF_ROUNDS + G.otRoundInHalf;   // 4..6 → always a full buy for the bots
  } else {
    G.roundInHalf = ((G.round - 1) % HALF_ROUNDS) + 1;
  }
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
  G.specYaw = null; G.specPitch = 0.22; G.spectateBot = null;
  // player
  if (player.wasDead) resetLoadoutAfterDeath();
  refillAllAmmo();
  player.wasDead = false;
  player.buyLog = [];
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
  // bots — choose a fresh CT defensive setup each round (2-2 / stack / lopsided / geared to the likely hit site)
  const ctSpawns = SPAWN_TILES.CT, tSpawns = SPAWN_TILES.T;
  const spawnSlots = { CT: player.team === CT ? 1 : 0, T: player.team === TT ? 1 : 0 };
  const setups = ['2-2', '2-2', '2-2', '3A', '3B', '1A3B', 'stack'];
  G.ctSetup = pick(setups);
  if (G.ctSetup === 'stack') G.ctSetup = G.tSite === 'A' ? '3A' : '3B';
  let holdCountA = 0, holdCountB = 0;
  const pickHome = () => {
    if (G.ctSetup === '3A') return holdCountA < 3 ? 'A' : 'B';
    if (G.ctSetup === '3B') return holdCountB < 3 ? 'B' : 'A';
    if (G.ctSetup === '1A3B') return holdCountA < 1 ? 'A' : 'B';
    return (holdCountA + holdCountB) % 2 === 0 ? 'A' : 'B';   // 2-2 alternating
  };
  for (const b of bots) {
    const keepLoot = b.alive && !!b.looted;   // survivors carry what they picked up into the next round
    b.alive = true; b.health = 100; b.state = 'idle'; b.target = null; b.path = []; b.pathIdx = 0;
    b.goalTile = null; b.holdTile = null; b.holdYaw = 0; b.holdReached = false;
    b.reloading = false; b.reloadT = 0; b.nextFire = 0; b.reactT = 0; b.aimTime = 0;
    b.burstLeft = 0; b.burstPause = 0; b.flashUntil = 0; b.flashT = 0; b.alertT = 0;
    b.lastHitBy = null; b.lastSeenT = -10; b.defusing = false; b.retakeDefuser = false;
    b.heardT = -10; b.heardKind = ''; b.heardQuality = 0; b.stepDist = 0; b.heardDefuseUntil = 0;
    b.plantT = 0; b.planting = false; b.moving = false; b.speedNow = 0; b.walkT = 0;
    b.deathT = 0; b.spottedUntil = -1; b.stuckT = 0; b.postPlant = false; b.routeSite = null;
    b.throwT = 0; b.gunKick = 0; b.flashT = 0; b.rotating = false; b.rotSite = null;
    b.damageContrib = {};
    b.lastShotT = -10; b.lastNadeRoll = -10; b.nadeCooldown = 0; b.throwT = 0; b.hitShake = 0;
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
    assignBotLoadout(b, G.roundInHalf, keepLoot);
    b.looted = false;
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
  bomb.state = 'carried'; bomb.planter = null; bomb.timer = BOMB_TIMER;
  bomb.defuseProgress = 0; bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false; bomb.nextDefuseAlertT = 0;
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

function assignBotLoadout(bot, roundNum, keepLoot = false) {
  // a bot that survived and picked up a gun / grenades keeps them into the next round
  const keptWeapon = keepLoot && bot.weapon && WEAPONS[bot.weapon] && WEAPONS[bot.weapon].kind === 'gun' ? bot.weapon : null;
  const keptNades = keepLoot && bot.nades ? { he: bot.nades.he | 0, flash: bot.nades.flash | 0, smoke: bot.nades.smoke | 0, molotov: bot.nades.molotov | 0 } : null;
  let id;
  if (keptWeapon) {
    id = keptWeapon;
  } else if (roundNum <= 1) {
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
  bot.defuseKit = bot.team === CT && roundNum >= 2 && Math.random() < 0.55;   // CT bots often carry a defuse kit
  bot.nades = { he: 0, flash: 0, smoke: 0, molotov: 0 };
  if (roundNum >= 2 && Math.random() < 0.78) bot.nades.flash = bot.team === CT ? 2 : 1;
  if (roundNum >= 3 && (bot.teamSlot === 0 || Math.random() < 0.45)) bot.nades.he = 1;
  if (roundNum >= 4 && (bot.teamSlot === 1 || Math.random() < 0.4)) bot.nades.smoke = 1;
  if (roundNum >= 4 && (bot.teamSlot === 2 || Math.random() < 0.32)) bot.nades.molotov = 1;
  if (keptNades) for (const k of ['he', 'flash', 'smoke', 'molotov']) bot.nades[k] = Math.max(bot.nades[k] | 0, keptNades[k] | 0);
  bot.nadeCooldown = rand(2.0, 7.0);
  // looting personality for this round: weapon taste + how eager the bot is to go shopping
  bot.lootStyle = pick(['any', 'any', 'rush', 'awp']);
  bot.lootGreed = rand(0.25, 1.0);
  replaceBotGun(bot, id);
}

function issueOrders() {
  const site = G.tSite;
  const plantTile = PLANT_TILES[site];
  // T-side round plan: rush (fast hit), split (two lanes at once) or default (staggered) — adds variety to every round
  G.tPlan = pick(['default', 'default', 'rush', 'split']);
  for (const b of bots) {
    if (!b.alive) continue;
    const slot = b.teamSlot;
    if (b.team === TT) {
      const routes = T_ROUTES[site];
      let routeIdx;
      if (G.tPlan === 'split' && routes.length > 1) {
        // 0/1/2 take the main lane, 3/4 the other; slot 2 keeps the flank route
        routeIdx = routes.length > 2 && slot === 2 ? 2 : (slot < 3 ? 0 : 1);
      } else {
        // route 2 is the flank route through the new districts (A courtyard / B back alley)
        routeIdx = routes.length > 2 && slot === 2 ? 2 : (site === 'A' ? (slot < 2 ? 0 : 1) : (slot < 3 ? 0 : 1));
      }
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
      // staggered entry depends on the plan: rush leaves together, split hits both lanes at once, default waits a beat
      let wait;
      if (G.tPlan === 'rush') {
        wait = (isCarrier || slot === 0) ? 0 : rand(0.05, 0.45);
      } else if (G.tPlan === 'split') {
        wait = (isCarrier || slot < 2) ? 0 : rand(0.25, 1.1);
      } else {
        wait = (isCarrier || slot === 0 || !bomb.carrier || bomb.carrier === player) ? (slot === 0 ? 0 : rand(0.8, 2.6)) : rand(1.4, 4.4) + (slot % 3) * 0.45;
      }
      b.waitUntil = wait > 0 ? G.time + wait : 0;
      b.anchorTile = (isCarrier ? dest : b.holdTile).slice();
      b.holdT = rand(2.5, 5.5);
    } else {
      const home = b.homeSite;
      const hi = b.holdIdx || 0;
      const hold = CT_HOLDS[home][hi];
      b.holdTile = hold;
      if (home === 'A') b.holdYaw = (hi === 0 ? 2.38 : Math.PI - 0.12) + rand(-0.08, 0.08);
      else b.holdYaw = (hi === 0 ? Math.PI : 2.43) + rand(-0.08, 0.08);
      const st = worldToTile(b.pos.x, b.pos.z);
      const path = planPath([[st.c, st.r], hold]);
      b.path = path || []; b.pathIdx = 0; b.goalTile = hold;
      b.state = 'move'; b.holdReached = false; b.target = null; b.rotating = false; b.rotSite = null;
      b.anchorTile = hold.slice();
      b.holdT = rand(2.2, 5.5);
      // occasional early peek by one CT to keep attackers honest (not every round, not on a stack)
      b.pushUntil = 0; b.pushTarget = null;
      if (G.ctSetup !== 'stack' && hi === 1 && Math.random() < 0.25) {
        const watch = CT_WATCH[home];
        const wp = tileCenter(watch[0], watch[1]);
        b.pushUntil = G.time + rand(4, 7);
        b.pushTarget = new THREE.Vector3(wp.x, 0, wp.z);
      }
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

function endRound(winner, reason, type) {
  if (G.phase === 'roundEnd' || G.state !== 'playing') return;
  G.phase = 'roundEnd';
  G.roundEndWinner = winner; G.roundEndReason = reason; G.roundEndType = type;
  G.roundEndT = 0; G.roundEndDur = 6.0;   // 6s post-round window: move freely and loot enemy weapons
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
  if (winner === CT) { G.ctScore++; G.lossStreak.CT = 0; G.lossStreak.T = Math.min(4, G.lossStreak.T + 1); }
  else { G.tScore++; G.lossStreak.T = 0; G.lossStreak.CT = Math.min(4, G.lossStreak.CT + 1); }
  if (G.ot > 0) {
    if (!G.otScore) G.otScore = { CT: 0, T: 0 };
    G.otScore[winner] = (G.otScore[winner] || 0) + 1;
  }
  const playerWon = winner === player.team;
  let reward;
  if (playerWon) reward = 3250;
  else reward = 1400 + Math.min(3, Math.max(0, G.lossStreak[player.team] - 1)) * 500;
  player.money = Math.min(MAX_MONEY, player.money + reward);
  showMoneyDelta(reward);
  for (const b of bots) b.money = Math.min(MAX_MONEY, (b.money || 800) + (b.team === winner ? 3250 : 1400));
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
  bomb.defuseProgress = 0; bomb.activeDefuser = null; bomb.botDefuser = null; bomb.playerDefusing = false; bomb.nextDefuseAlertT = 0;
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
  const postRound = G.phase === 'roundEnd';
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
        Sound.defuseTick();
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
      Sound.beep(bomb.timer < 10 ? 1900 : 1650, 0.06, 0.12);
    }
    if (bomb.timer <= 0) { explodeBomb(); return; }
  }
  // blast radius rings: shown while the C4 is planted, pulsing faster as the timer runs down
  const plantedNow = bomb.state === 'planted';
  if (bomb.ring) {
    bomb.ring.visible = plantedNow; bomb.outerRing.visible = plantedNow;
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
  bomb.state = 'defused';
  bomb.defuseProgress = 1;
  bomb.activeDefuser = null;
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
  addKillfeed({ sys: true, text: 'C4 已引爆' });
  endRound(TT, '炸弹已引爆', 'explosion');
}

/* ---------------- damage & kills ---------------- */
function applyDamage(entity, raw, zone, attacker, weaponId, flags) {
  if (!entity || !entity.alive) return { killed: false, dmg: 0 };
  // post-round window: players may keep moving and shooting, but nothing can be damaged any more
  if (G.phase === 'roundEnd' || G.state !== 'playing') return { killed: false, dmg: 0 };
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
  const hpBefore = entity.health;
  const eff = Math.min(dmg, Math.max(0, entity.health));   // overkill is not credited as damage
  entity.health -= dmg;
  // per-unit damage dealt (scoreboard + match stats); self-inflicted damage never counts
  if (attacker && attacker !== entity) {
    if (attacker.isPlayer) G.stats.damage = (G.stats.damage || 0) + eff;
    else if (attacker.isBot) attacker.damage = (attacker.damage || 0) + eff;
  }
  if (entity.isPlayer) {
    player.lastDamage = Math.max(0, Math.round(hpBefore - Math.max(0, entity.health)));
    player.lastDamageT = G.time;
    G.dmgFlash = 1;
    G.shake = Math.min(1, G.shake + 0.2);
    if (attacker && attacker.pos) addDamageIndicator(attacker.pos);
    player.lastHurtT = G.time;
    player.lastAttacker = attacker || null;
    Sound.hurt();
    if (entity.health <= 0) {
      entity.health = 0;
      killPlayer(attacker, weaponId, zone === 'head', flags);
      return { killed: true, dmg };
    }
    return { killed: false, dmg };
  }
  // bot
  entity.lastHitBy = attacker; entity.lastHitT = G.time; entity.alertT = G.time + 2.8;
  entity.hitShake = Math.min(1.4, (entity.hitShake || 0) + 0.55 + dmg / 90);
  if (attacker && attacker.pos && attacker.team !== entity.team) hearBotSound(entity, attacker.pos, 32, 'impact');
  if (attacker && attacker !== entity) {
    const aid = attacker.isPlayer ? 'player' : attacker.id;
    if (!entity.damageContrib) entity.damageContrib = {};
    entity.damageContrib[aid] = (entity.damageContrib[aid] || 0) + dmg;
  }
  if (entity.health <= 0) {
    entity.health = 0;
    killBot(entity, attacker, weaponId, zone === 'head', flags);
    return { killed: true, dmg };
  }
  return { killed: false, dmg };
}

// Enemy loadout is hidden intel: only record the weapon when our side actually sees the bot using it.
function markWeaponKnown(bot) {
  if (!bot || !bot.alive || !player.alive || bot.team === player.team) return;
  if (bot.knownWeaponId) return;
  const d = Math.hypot(bot.pos.x - player.pos.x, bot.pos.z - player.pos.z);
  if (d < 46 && losClear(player.pos.x, player.pos.z, bot.pos.x, bot.pos.z, true)) bot.knownWeaponId = bot.weapon;
}
function collectAssists(victim, attacker) {
  const out = [];
  const contrib = victim.damageContrib || {};
  for (const id of Object.keys(contrib)) {
    if (contrib[id] < 40) continue;
    if (attacker === player && id === 'player') continue;
    if (attacker && attacker.isBot && id === attacker.id) continue;
    const helper = id === 'player' ? player : bots.find(b => b.id === id);
    if (!helper) continue;
    out.push(helper === player ? '你' : helper.name);
  }
  return out;
}
function killFlags(flags) {
  const f = flags || {};
  return { wallbang: !!f.wallbang, smokeKill: !!f.smokeKill, blindShooter: !!f.blindShooter };
}

function killPlayer(attacker, weaponId, headshot, flags) {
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
  if (attacker && attacker.isBot && attacker.team === pTeam) {
    // a bot teammate killed the player with friendly fire (grenades hurt allies too)
    addKillfeed({ sys: true, text: `${attacker.name} 误伤队友 你` });
  } else if (attacker && attacker.isBot) {
    attacker.kills++;
    addKillfeed(Object.assign({ killerName: attacker.name, killerTeam: attacker.team, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId, headshot, me: true }, killFlags(flags)));
  } else if (attacker === player) {
    const selfSrc = weaponId === 'molotov' ? '燃烧瓶' : (weaponId === 'he' ? '高爆手雷' : fmtWeaponShort(weaponId));
    addKillfeed(Object.assign({ killerName: selfSrc, killerTeam: eTeam, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId, headshot: false, me: true }, killFlags(flags)));
  } else {
    addKillfeed(Object.assign({ killerName: 'C4', killerTeam: TT, victimName: '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId: null, headshot: false, me: true }, killFlags(flags)));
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
    for (const type of ['he', 'flash', 'smoke', 'molotov']) {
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

function killBot(bot, attacker, weaponId, headshot, flags) {
  if (!bot.alive) return;
  bot.alive = false; bot.health = 0; bot.state = 'dead'; bot.deathT = 0;
  bot.moving = false; bot.speedNow = 0; bot.defusing = false; bot.planting = false; bot.target = null;
  bot.deaths++;
  bot.fallSide = Math.random() < 0.5 ? -1 : 1;
  if (bot.mesh.flash) bot.mesh.flash.visible = false;
  bot.mesh.pack.visible = false;
  const wShort = weaponId === 'c4' ? 'C4' : fmtWeaponShort(weaponId);
  const selfKill = !!attacker && attacker === bot;
  const teamkill = !!attacker && !selfKill && attacker.team === bot.team;
  const playerTK = teamkill && attacker === player;
  const botTK = teamkill && attacker && attacker.isBot;
  const assistNames = teamkill ? [] : collectAssists(bot, attacker);
  const kf = Object.assign({ weapon: wShort, weaponId, headshot, assists: assistNames }, killFlags(flags));
  if (playerTK) {
    player.money = Math.max(0, player.money - 300);
    showMoneyDelta(-300);
    addKillfeed(Object.assign({ killerName: '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, me: true }, kf));
    showKillPop(`误伤队友 ${bot.name}  -$300`);
    G.currentStreak = 0;
  } else if (botTK) {
    // friendly fire is on for every grenade — a bot that kills its own teammate gets no kill credit
    addKillfeed({ sys: true, text: `${attacker.name} 误伤队友 ${bot.name}` });
  } else if (selfKill) {
    addKillfeed({ sys: true, text: `${bot.name} 被自己的投掷物炸死` });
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
    addKillfeed(Object.assign({ killerName: '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, reward, me: true }, kf));
    const tags = [];
    if (kf.wallbang) tags.push('穿墙');
    if (kf.smokeKill) tags.push('穿烟');
    if (kf.blindShooter) tags.push('盲杀');
    showKillPop(`击杀 ${bot.name}${headshot ? ' · 爆头' : ''}${tags.length ? ' · ' + tags.join('/') : ''}${streakTxt}  +$${reward}`);
  } else if (attacker && attacker.isBot) {
    attacker.kills++;
    attacker.money = Math.min(MAX_MONEY, (attacker.money || 800) + wdefKillReward(weaponId));
    addKillfeed(Object.assign({ killerName: attacker.name, killerTeam: attacker.team, victimName: bot.name, victimTeam: bot.team }, kf));
  } else {
    addKillfeed(Object.assign({ killerName: 'C4', killerTeam: TT, victimName: bot.name, victimTeam: bot.team, weaponId: null, headshot: false }, kf));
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

// A virtual sound is a fallible position hint. It cannot grant line of sight.
function hearBotSound(bot, point, radius, kind) {
  const dx = point.x - bot.pos.x, dz = point.z - bot.pos.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return false;
  const clear = losClear(bot.pos.x, bot.pos.z, point.x, point.z, true);
  const loud = kind === 'shot' || kind === 'impact' || kind === 'defuse';
  const reach = radius * (clear ? 1 : (loud ? 0.64 : 0.43));
  if (distance >= reach) return false;
  const quality = (loud ? 1 : 0.68) * (1 - distance / reach * 0.65);
  bot.alertT = Math.max(bot.alertT || 0, G.time + (loud ? 2.2 : 1.4));
  if (G.time - (bot.heardT ?? -10) < 0.25 && quality < (bot.heardQuality || 0) * 0.72) return true;
  const r = Math.min(4.2, (0.75 + distance * 0.09) * (clear ? 1 : 1.7));
  // Stable error per listener and event window avoids tracking a stream of noisy coordinates exactly.
  const a = (bot.index || 0) * 2.399963 + Math.floor(G.time * 1.5) * 1.91;
  if (!bot.heardPos) bot.heardPos = new THREE.Vector3();
  bot.heardPos.set(point.x + Math.cos(a) * r, point.y || 0, point.z + Math.sin(a) * r);
  bot.heardT = G.time; bot.heardKind = kind; bot.heardQuality = quality;
  return true;
}

function reportBotSound(point, team, radius, kind) {
  if (G.phase !== 'live' && G.phase !== 'planted') return;
  for (const b of bots) if (b.alive && b.team !== team) hearBotSound(b, point, radius, kind);
}

function alertBotsNear(point, attackerTeam, radius) {
  reportBotSound(point, attackerTeam, radius, 'impact');
}

function botThreatCue(bot) {
  if (G.time - (bot.lastSeenT ?? -10) < 2.8) return bot.lastSeenPos;
  if (G.time - (bot.heardT ?? -10) < 1.8) return bot.heardPos;
  return null;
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
    // Sight only: smoke and solid cover really hide enemies — no "magic feel" through a wall.
    if (dist > 3.4 && dot < (alert ? -0.22 : 0.2)) return;
    if (!losClear(bot.pos.x, bot.pos.z, e.pos.x, e.pos.z)) return;
    let score = dist * (e.isPlayer ? 0.8 : 1.0);
    if (bot.target === e) score *= 0.72;
    if (score < bestScore) { bestScore = score; best = e; }
  };
  if (player.alive && player.team !== bot.team) consider(player);
  for (const b of bots) if (b.alive && b.team !== bot.team) consider(b);
  bot.throughSmoke = false;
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
    // Smoke memory: if we saw an enemy just before a cloud swallowed them, a human may put a short burst into that
    // spot. It is a judgement call (personality / range / weapon), not an obligation, and it always aims at the
    // remembered position — never at the enemy's real-time position behind the smoke.
    const canSpray = (G.phase === 'live' || G.phase === 'planted') && !bot.defusing && bot.state !== 'defuse' && bot.state !== 'plant';
    const heardDefuse = bot.team === TT && bomb.state === 'planted' && G.time < (bot.heardDefuseUntil || 0);
    const recentSight = G.time - (bot.lastSeenT ?? -10) < 2.2;
    const freshShot = (bot.heardKind === 'shot' || bot.heardKind === 'impact') && G.time - (bot.heardT ?? -10) < 0.95;
    const sprayPos = heardDefuse ? bomb.pos : (recentSight ? bot.lastSeenPos : (freshShot ? bot.heardPos : null));
    if (canSpray && (sprayPos || (bot.memTarget && G.time < bot.smokeSprayUntil))) {
      if (bot.smokeSprayUntil && G.time < bot.smokeSprayUntil) {
        bot.target = bot.memTarget; bot.throughSmoke = true;
      } else {
        if (bot.smokeSprayUntil && G.time >= bot.smokeSprayUntil) bot.smokeSprayUntil = 0;
        if (sprayPos && G.time >= (bot.smokeSprayCooldown || 0)) {
          const w = WEAPONS[bot.weapon];
          const mx = sprayPos.x, mz = sprayPos.z;
          const md = Math.hypot(mx - bot.pos.x, mz - bot.pos.z);
          // the memory spot is hidden by smoke (ignoring smoke it is still a clear line, so it is the cloud doing the hiding)
          const bySmoke = md > 3.5 && md < 30 && !losClear(bot.pos.x, bot.pos.z, mx, mz) && losClear(bot.pos.x, bot.pos.z, mx, mz, true);
          if (w && w.kind === 'gun' && !w.scope && bot.ammoMag > 0 && !bot.reloading && bySmoke) {
            const skill = G.difficulty === 'hard' ? 1.0 : (G.difficulty === 'easy' ? 0.5 : 0.8);
            let chance = heardDefuse ? 0.64 : (freshShot && !recentSight ? 0.2 : 0.24 + 0.2 * skill);
            if (bot.state === 'hold' || bot.state === 'retake_hold') chance += 0.16;   // holding an angle: pre-fire the spot
            if (bot.lootStyle === 'rush') chance += 0.12;
            if (md > 22) chance *= 0.6;
            if (Math.random() < chance) {
              if (!bot.memTarget) bot.memTarget = { pos: new THREE.Vector3(), alive: true, isMemory: true, moving: true };
              bot.memTarget.pos.copy(sprayPos);
              bot.smokeSprayUntil = G.time + rand(0.55, 1.25);
              bot.smokeSprayCooldown = G.time + rand(1.6, 3.0);
              bot.reactT = rand(0.1, 0.28);
              bot.throughSmoke = true;
              bot.target = bot.memTarget;
            }
          }
        }
      }
    }
  }
}

function botStartReload(bot, def) {
  if (bot.reloading) return;
  bot.reloading = true;
  bot.reloadT = def.reload || 2.3;
  bot.burstLeft = 0;
  reportBotSound(bot.pos, bot.team, 7, 'reload');
}

/* ---------------- tactical grenade planner ----------------
   Every bot uses all three grenade types depending on the situation:
     · smoke → cover a retake / bomb defuse, hide the planted C4 from CT, or break line of sight when hurt
     · HE    → punish a defusing CT, blow up a visible target or a called-out / last-known position
     · flash → blind an angle before pushing it (sets bot.pushUntil so the bot actually advances afterwards)
   Throws are lobbed with real ballistics and a skill-scaled aim error so easy bots scatter them more. */
function botLobPlan(origin, tx, tz, fuse) {
  const dx0 = tx - origin.x, dz0 = tz - origin.z, d0 = Math.hypot(dx0, dz0);
  const dirx = dx0 / (d0 || 1), dirz = dz0 / (d0 || 1);
  let ax = tx, az = tz, best = null;
  for (let it = 0; it < 7; it++) {
    const dx = ax - origin.x, dz = az - origin.z, dist = Math.hypot(dx, dz);
    // long soft lobs for close targets, flatter throws for far ones; always timed to pop right after landing
    const t = Math.max(0.5, Math.min(fuse - 0.24, 0.46 + dist * 0.08));
    const vx = dx / t, vz = dz / t, vy = (0.16 - origin.y + 0.5 * 13.5 * t * t) / t;
    // dry-run the real grenade physics (gravity + ground bounces + slide) up to the fuse
    let x = origin.x, y = origin.y, z = origin.z, sx = vx, sy = vy, sz = vz, tt = 0;
    const sdt = 0.02;
    while (tt < fuse) {
      sy -= 13.5 * sdt; x += sx * sdt; y += sy * sdt; z += sz * sdt; tt += sdt;
      if (y < 0.09) { y = 0.09; if (sy < -1.6) { sy *= -0.42; sx *= 0.72; sz *= 0.72; } else { sy = 0; sx *= 0.9; sz *= 0.9; } }
    }
    const ex = tx - x, ez = tz - z, err = Math.hypot(ex, ez);
    if (!best || err < best.err) best = { vx, vy, vz, err };
    if (err < 0.3) break;
    ax += ex * 0.8; az += ez * 0.8;
    let ox = ax - origin.x, oz = az - origin.z;
    let along = ox * dirx + oz * dirz, side = Math.abs(ox * dirz - oz * dirx);
    along = Math.max(0.4, Math.min(d0 * 1.2, along));
    side = Math.min(side, 2.5);
    ax = origin.x + dirx * along - dirz * side; az = origin.z + dirz * along + dirx * side;
  }
  return best;
}

function botThrowSetup(bot, type, aim, t, err) {
  bot.nades[type]--;
  bot.nadeCooldown = rand(5.0, 10.0);
  bot.throwT = 0.35;
  bot.burstLeft = 0;
  bot.burstPause = rand(0.5, 0.8);
  bot.nextFire = Math.max(bot.nextFire, G.time + 0.7);
  bot.aimTime = Math.min(bot.aimTime, 0.3);
  const fuse = type === 'he' ? 1.7 : (type === 'flash' ? 1.45 : (type === 'molotov' ? 1.3 : 1.6));
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const sx2 = Math.cos(bot.yaw), sz2 = -Math.sin(bot.yaw);
  const origin = new THREE.Vector3(bot.pos.x + fx * 0.42 + sx2 * 0.2, 1.42, bot.pos.z + fz * 0.42 + sz2 * 0.2);
  // skill-scaled aim jitter first, then a bounce-compensated lob so the grenade really comes to rest on the aim point
  const ax = aim.x + rand(-1, 1) * (err || 0), az = aim.z + rand(-1, 1) * (err || 0);
  const plan = botLobPlan(origin, ax, az, fuse);
  launchGrenade(bot, type, origin, new THREE.Vector3(plan.vx, plan.vy, plan.vz));
  Sound.pinPull();
  return true;
}

function botConsiderGrenade(bot, target) {
  if (!bot || !bot.nades) return false;
  if (target && target.isMemory) return false;   // smoke-memory spray: bullets only, no grenades at a guess
  if (G.time < (bot.nadeCooldown || 0)) return false;
  if (bot.throwT > 0 || bot.planting || bot.state === 'plant' || bot.state === 'defuse') return false;
  if (G.time - (bot.lastNadeRoll || -10) < 1.2) return false;
  bot.lastNadeRoll = G.time;
  const n = bot.nades;
  const hasHe = (n.he | 0) > 0, hasFlash = (n.flash | 0) > 0, hasSmoke = (n.smoke | 0) > 0, hasMolt = (n.molotov | 0) > 0;
  if (!hasHe && !hasFlash && !hasSmoke && !hasMolt) { bot.nadeCooldown = 999; return false; }
  const skill = G.difficulty === 'hard' ? 1.0 : (G.difficulty === 'easy' ? 0.55 : 0.82);
  const errScale = 1.55 - skill;
  const distTo = (x, z) => Math.hypot(x - bot.pos.x, z - bot.pos.z);
  const allyNear = (x, z, r) => {
    for (const a of bots) if (a !== bot && a.alive && a.team === bot.team && Math.hypot(a.pos.x - x, a.pos.z - z) < r) return true;
    return false;
  };
  const smokeOver = (x, z, r) => smokes.some(sm => Math.hypot(sm.pos.x - x, sm.pos.z - z) < r);

  // 1) SMOKE — CT retake: smoke the bomb so the defuse is hidden; T post-plant: smoke the bomb to blind the retake
  if (hasSmoke && bomb && bomb.state === 'planted') {
    const db = distTo(bomb.pos.x, bomb.pos.z);
    if (bot.team === CT && bot.retakeDefuser && db > 3.0 && db < 19 && !smokeOver(bomb.pos.x, bomb.pos.z, 3.0)) {
      if (Math.random() < 0.55 + 0.35 * skill) {
        return botThrowSetup(bot, 'smoke', { x: bomb.pos.x, z: bomb.pos.z, y: 0.12 }, clamp(db / 13, 0.45, 1.25), clamp(db * 0.05, 0.3, 1.1) * errScale);
      }
    }
    if (bot.team === TT && bot.postPlant && !bot.target && db > 3.2 && db < 15 && !smokeOver(bomb.pos.x, bomb.pos.z, 3.0)) {
      if (Math.random() < 0.28 + 0.2 * skill) {
        return botThrowSetup(bot, 'smoke', { x: bomb.pos.x, z: bomb.pos.z, y: 0.12 }, clamp(db / 13, 0.45, 1.2), clamp(db * 0.06, 0.3, 0.9) * errScale);
      }
    }
  }

  // 2) HE — T defenders grenade a CT who is defusing the bomb ("手雷逼拆")
  if (hasHe && bot.team === TT && bomb && bomb.state === 'planted') {
    const heardDefuse = G.time < (bot.heardDefuseUntil || 0);
    const dd = distTo(bomb.pos.x, bomb.pos.z);
    if (heardDefuse && dd > 7.5 && dd < 27 && !allyNear(bomb.pos.x, bomb.pos.z, 6.5) &&
      Math.random() < 0.45 + 0.35 * skill) {
      return botThrowSetup(bot, 'he', { x: bomb.pos.x, z: bomb.pos.z, y: 0.16 }, clamp(dd / 12.5, 0.5, 1.55), clamp(dd * 0.045, 0.3, 1.0) * errScale);
    }
  }

  // Deny the fixed objective after setup or a nearby defuse cue; don't track a smoke-hidden player.
  if (hasMolt && bot.team === TT && bomb && bomb.state === 'planted') {
    const heardDefuse = G.time < (bot.heardDefuseUntil || 0);
    const tx = bomb.pos.x, tz = bomb.pos.z;
    const dd = distTo(tx, tz);
    const burning = typeof fireAt === 'function' && fireAt(tx, tz);
    const fresh = bomb.timer > BOMB_TIMER - 9 && !burning;
    if (dd > 6.5 && dd < 24 && !allyNear(tx, tz, 5.0) && (heardDefuse || fresh) &&
      Math.random() < (heardDefuse ? 0.7 : 0.3)) {
      return botThrowSetup(bot, 'molotov', { x: tx, z: tz, y: 0.1 }, clamp(dd / 13, 0.45, 1.1), clamp(dd * 0.04, 0.25, 0.9) * errScale);
    }
  }

  // 3) SMOKE — hurt and under fire: drop smoke between us and the shooter, then fall back
  if (hasSmoke && target && target.alive) {
    const dd = distTo(target.pos.x, target.pos.z);
    const hurt = bot.health <= 50 && (G.time - (bot.lastHitT || -10) < 1.7);
    if (dd > 10 && dd < 30 && hurt && Math.random() < 0.45 + 0.3 * skill) {
      const mx = bot.pos.x + (target.pos.x - bot.pos.x) * 0.42, mz = bot.pos.z + (target.pos.z - bot.pos.z) * 0.42;
      bot.retreatUntil = G.time + 3.0; bot.retreatFrom = { x: target.pos.x, z: target.pos.z };
      return botThrowSetup(bot, 'smoke', { x: mx, z: mz, y: 0.12 }, clamp(dd * 0.42 / 13, 0.35, 0.95), 0.5);
    }
    // no smoke? still break off when badly hurt so the bot doesn't stand in the open
    if (!hasSmoke && dd > 9 && dd < 26 && bot.health <= 40 && (G.time - (bot.lastHitT || -10) < 1.5)) {
      bot.retreatUntil = G.time + 2.2; bot.retreatFrom = { x: target.pos.x, z: target.pos.z };
    }
  }

  // 4) FLASH — blind an angle before pushing: visible target, or a called-out / last-known enemy when attacking or retaking
  if (hasFlash) {
    let fx = 0, fz = 0, fd = 0, push = false;
    if (target && target.alive) {
      fd = distTo(target.pos.x, target.pos.z);
      if (fd >= 9 && fd <= 26) { fx = target.pos.x; fz = target.pos.z; push = true; }
    } else if (G.time < (bot.alertT || 0) && bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 3.5) {
      fd = distTo(bot.lastSeenPos.x, bot.lastSeenPos.z);
      if (fd >= 8 && fd <= 24) {
        fx = bot.lastSeenPos.x; fz = bot.lastSeenPos.z;
        push = bot.team === TT || !!bot.retakeDefuser || bot.state === 'retake_move';
      }
    }
    if (fd > 0 && push && Math.random() < 0.26 + 0.18 * skill) {
      const err = clamp(fd * 0.05, 0.35, 1.4) * errScale;
      bot.pushUntil = G.time + 2.7; bot.pushTarget = { x: fx, z: fz };
      return botThrowSetup(bot, 'flash', { x: fx, z: fz, y: 0.55 }, clamp(fd / 13, 0.5, 1.42), err);
    }
  }

  // 5) HE — visible target, or a last-known position behind cover (10–26 m, clear of teammates)
  if (hasHe) {
    let ax = 0, az = 0, ad = 0;
    if (target && target.alive) {
      ad = distTo(target.pos.x, target.pos.z);
      if (ad >= 7.5 && ad <= 27) { ax = target.pos.x; az = target.pos.z; }
    } else if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 4.0) {
      ad = distTo(bot.lastSeenPos.x, bot.lastSeenPos.z);
      if (ad >= 10 && ad <= 26) { ax = bot.lastSeenPos.x; az = bot.lastSeenPos.z; }
    }
    if (ad > 0 && !allyNear(ax, az, 6.5) && Math.random() < 0.3 + 0.2 * skill) {
      return botThrowSetup(bot, 'he', { x: ax, z: az, y: 0.16 }, clamp(ad / 12.5, 0.5, 1.55), clamp(ad * 0.05, 0.35, 1.4) * errScale);
    }
  }

  // 6) MOLOTOV — area denial on a visible / last-known enemy position (nobody from our squad near the landing spot)
  if (hasMolt) {
    let mx = 0, mz = 0, md = 0;
    if (target && target.alive) {
      md = distTo(target.pos.x, target.pos.z);
      if (md >= 8 && md <= 24) { mx = target.pos.x; mz = target.pos.z; }
    } else if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 4.0) {
      md = distTo(bot.lastSeenPos.x, bot.lastSeenPos.z);
      if (md >= 10 && md <= 24) { mx = bot.lastSeenPos.x; mz = bot.lastSeenPos.z; }
    }
    if (md > 0 && !allyNear(mx, mz, 4.5) && Math.random() < 0.24 + 0.14 * skill) {
      return botThrowSetup(bot, 'molotov', { x: mx, z: mz, y: 0.1 }, clamp(md / 13, 0.45, 1.1), clamp(md * 0.045, 0.3, 1.2) * errScale);
    }
  }
  return false;
}

function botFire(bot, def, dt) {
  const target = bot.target;
  if (!target || !target.alive) return;
  if (target.isMemory && G.time > (bot.smokeSprayUntil || 0)) { bot.target = null; return; }
  if (bot.reloading) return;
  if (bot.burstPause > 0) { bot.burstPause -= dt; return; }
  if (G.time < bot.nextFire) return;
  if (bot.ammoMag <= 0) { botStartReload(bot, def); return; }
  // The target may have moved behind cover since the last batched perception update.
  if (!losClear(bot.pos.x, bot.pos.z, target.pos.x, target.pos.z, !!target.isMemory)) {
    bot.target = null;
    return;
  }
  const aimYaw = yawTo(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
  if (Math.abs(angDiff(bot.yaw, aimYaw)) > (target.isMemory ? 0.28 : 0.18)) return;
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
  if (!bot.knownWeaponId && player.alive && player.team !== bot.team) {
    const dp = Math.hypot(bot.pos.x - player.pos.x, bot.pos.z - player.pos.z);
    if (dp < 32 || losClear(player.pos.x, player.pos.z, bot.pos.x, bot.pos.z, true)) bot.knownWeaponId = bot.weapon;
  }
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
  // Nearby enemies hear an uncertain bearing, not a sighting.
  reportBotSound(bot.pos, bot.team, 22, 'shot');
  for (const ally of bots) {
    if (target.isMemory || ally === bot || !ally.alive || ally.team !== bot.team) continue;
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
  if (bot.moving) acc *= 0.5;                                                       // run-and-gun is a bad idea (CS rule)
  if (bot.strafeMoving) acc *= 0.72;                                                // side-stepping between bursts still costs accuracy
  if ((bot.crouchK || 0) > 0.5) acc *= 1.12;                                        // crouch-shooting is more accurate
  if (bot.throughSmoke && !losClear(bot.pos.x, bot.pos.z, target.pos.x, target.pos.z)) acc *= 0.45;   // blind fire through a cloud
  acc *= 0.5 + 0.5 * Math.min(1, bot.aimTime / 0.85);
  if (dist > 28) acc *= 0.82;
  acc = clamp(acc, 0.03, 0.8);
  const hit = Math.random() < acc;
  const aimY = target.isPlayer ? (player.eye + player.pos.y - 0.12) : 1.22;
  const endPoint = new THREE.Vector3(target.pos.x, aimY, target.pos.z);
  // a memory spray only hurts a real enemy who is actually standing at the remembered spot
  let victim = target;
  if (target.isMemory) {
    victim = null;
    const nearSpot = (e) => e && e.alive && e.team !== bot.team && Math.hypot(e.pos.x - target.pos.x, e.pos.z - target.pos.z) < 1.0 && losClear(bot.pos.x, bot.pos.z, e.pos.x, e.pos.z, true);
    if (nearSpot(player)) victim = player;
    if (!victim) for (const b of bots) if (nearSpot(b)) { victim = b; break; }
  }
  if (hit && victim) {
    endPoint.x += rand(-0.12, 0.12); endPoint.z += rand(-0.12, 0.12);
    spawnTracer(muzzle, endPoint, 0xffd49a, 0.07);
    let zone = 'body';
    const r = Math.random();
    const headChance = 0.045 + 0.075 * Math.min(1, bot.aimTime / 1.2) + (victim.isPlayer ? 0.015 : 0);
    if (r < headChance) zone = 'head';
    else if (r < headChance + 0.2) zone = 'legs';
    const dmgMult = bot.team === TT ? diff.dmg : 1.0;
    const raw = def.damage * dmgMult * rand(0.92, 1.06);
    const flags = {
      smokeKill: smokes.length > 0 && smokeBlocksSeg(bot.pos.x, bot.pos.z, victim.pos.x, victim.pos.z),
      blindShooter: G.time < (bot.flashUntil || 0)
    };
    applyDamage(victim, raw, zone, bot, def.id, flags);
  } else {
    // miss: whiz past target
    const side = rand(-1, 1) > 0 ? 1 : -1;
    const off = rand(0.55, 2.0);
    endPoint.x += rx * side * off + rand(-0.4, 0.4);
    endPoint.z += rz * side * off + rand(-0.4, 0.4);
    endPoint.y += rand(-0.7, 1.0);
    spawnTracer(muzzle, endPoint, 0xffd49a, 0.07);
    if (victim && victim.isPlayer && off < 1.2) {
      Sound._noise({ type: 'bandpass', freq: 2600, q: 2.2, vol: 0.13, dur: 0.07, pan });
    }
  }
  if (def.bolt) { bot.burstLeft = 0; bot.burstPause = rand(0.3, 0.6); }
  if (bot.ammoMag <= 0) botStartReload(bot, def);
}

/* ---------------- dynamic holding: patrol, re-peek & angle shuffling ----------------
   Real players rarely stand on the exact same pixel for a whole round. Holding bots now cycle between
   their anchor tile, nearby cover / off-angles and (after a callout) angles that watch the called-out spot,
   while still spending most of the time holding a line. */
const CT_WATCH = { A: [44, 23], B: [10, 26] };   // where attackers normally appear from, per site (56×56 tiles)

function tileOccupiedByAlly(bot, c, r) {
  const p = tileCenter(c, r);
  for (const a of bots) {
    if (a === bot || !a.alive || a.team !== bot.team) continue;
    if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 2.0) return true;
  }
  if (player.alive && player.team === bot.team && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 2.0) return true;
  return false;
}

function pickPatrolTile(bot, cx, cz, minR, maxR, curC, curR) {
  for (let k = 0; k < 16; k++) {
    const a = rand(0, Math.PI * 2), rr = rand(minR, maxR);
    const c = Math.round(cx + Math.cos(a) * rr), r = Math.round(cz + Math.sin(a) * rr);
    if (c < 2 || r < 2 || c >= GW - 2 || r >= GH - 2) continue;
    if (staticWorld.grid[r][c] !== 1) continue;
    if (c === curC && r === curR) continue;
    if (tileOccupiedByAlly(bot, c, r)) continue;
    if (typeof fireAt === 'function') { const pc = tileCenter(c, r); if (fireAt(pc.x, pc.z)) continue; }
    return { c, r };
  }
  return null;
}

function botReposition(bot) {
  const st = worldToTile(bot.pos.x, bot.pos.z);
  let anchor = bot.anchorTile || bot.holdTile;
  if (!anchor) anchor = [st.c, st.r];
  const known = G.time < (bot.alertT || 0) && bot.lastSeenPos && (G.time - (bot.lastSeenT || -10) < 6);
  const r = Math.random();
  let target = null;
  if (known && r < 0.5) {
    // an enemy was called out: slide to an angle that watches or flanks that position
    const lt = worldToTile(bot.lastSeenPos.x, bot.lastSeenPos.z);
    const bc = Math.round((anchor[0] + lt.c) / 2), br = Math.round((anchor[1] + lt.r) / 2);
    target = pickPatrolTile(bot, bc, br, 1.2, 4.0, st.c, st.r) || pickPatrolTile(bot, anchor[0], anchor[1], 1.5, 4.0, st.c, st.r);
  } else if (r < 0.56) {
    target = pickPatrolTile(bot, anchor[0], anchor[1], 1.5, 4.2, st.c, st.r);
  } else if (r < 0.8 && !(st.c === anchor[0] && st.r === anchor[1])) {
    target = { c: anchor[0], r: anchor[1] };
  } else {
    bot.holdT = rand(3.0, 6.5);   // keep watching this line — holding still is also a valid move
    return;
  }
  if (!target) { bot.holdT = rand(2.5, 5.0); return; }
  const path = planPath([[st.c, st.r], [target.c, target.r]]);
  if (!path || !path.length) { bot.holdT = rand(2.5, 5.0); return; }
  bot.path = path; bot.pathIdx = 0; bot.goalTile = [target.c, target.r];
  bot.state = 'move'; bot.holdReached = false; bot.moving = true;
  // look toward the expected threat when arriving (replaces the old static hold yaw)
  const dest = tileCenter(target.c, target.r);
  let look = null;
  if (known) look = bot.lastSeenPos;
  else if (bomb && bomb.state === 'planted') { const pt = PLANT_TILES[bomb.site] || PLANT_TILES.A; look = tileCenter(pt[0], pt[1]); }
  else {
    const siteKey = bot.team === CT ? (bot.homeSite || G.tSite) : G.tSite;
    const w = CT_WATCH[siteKey] || CT_WATCH.A;
    look = tileCenter(w[0], w[1]);
  }
  if (look) bot.holdYaw = yawTo(look.x - dest.x, look.z - dest.z) + rand(-0.4, 0.4);
  bot.holdT = rand(3.5, 8.0);
}

// Weapon judgement: keeping a sniper when holding an angle is smart; pushing a close point with one is not.
// It stays probabilistic — personality decides how eagerly a bot trades the AWP for a nearby rifle.
function botConsiderClutchWeapon(bot) {
  if (!bot || !bot.alive) return;
  const cur = WEAPONS[bot.weapon];
  bot.clutchSwapWanted = false;
  if (!cur || !cur.scope || (G.phase !== 'live' && G.phase !== 'planted')) return;
  const myAlive = countAlive(bot.team), enemyAlive = countAlive(bot.team === CT ? TT : CT);
  const clutch = myAlive <= 2 || enemyAlive <= 2;
  if (!clutch) return;                                  // no need to rethink the loadout in a normal round
  const visible = (bot.target && !bot.target.isMemory) ? Math.hypot(bot.target.pos.x - bot.pos.x, bot.target.pos.z - bot.pos.z) : 99;
  const called = G.time < (bot.alertT || 0) && bot.lastSeenPos && (G.time - (bot.lastSeenT || -10) < 3) &&
    Math.hypot(bot.lastSeenPos.x - bot.pos.x, bot.lastSeenPos.z - bot.pos.z);
  const threat = Math.min(visible, called || 99);
  // holding an angle / watching a site: the AWP usually wins that duel, but it is not a hard rule —
  // a bot may still feel a rifle is the safer pick (rushers more often than dedicated snipers).
  // The call is sticky for several seconds so it does not flip-flop on every think tick.
  const holding = !bot.moving && (bot.state === 'hold' || bot.state === 'retake_hold' || bot.state === 'retake_move') && threat > 16;
  if (holding) {
    if (G.time < (bot.clutchHoldUntil || 0)) { bot.clutchSwapWanted = !!bot.clutchHoldSwap; return; }
    const keepP = bot.lootStyle === 'awp' ? 0.92 : (bot.lootStyle === 'rush' ? 0.66 : 0.82);
    bot.clutchHoldSwap = Math.random() >= keepP;
    bot.clutchHoldUntil = G.time + rand(6, 11);
    bot.clutchSwapWanted = bot.clutchHoldSwap;
    return;
  }
  // close point or mid-round push: a rifle gives faster follow-ups, but it is still a judgement call
  if (threat > 16) return;
  const pushing = bot.moving || bot.state === 'move' || bot.state === 'retake_move' || (bomb && bomb.state === 'planted' && bot.team === CT);
  const close = threat < 10;
  if (!close && !pushing) return;
  const chance = (bot.lootStyle === 'rush' ? 0.78 : (bot.lootStyle === 'awp' ? 0.22 : 0.52)) * (close ? 1 : 0.7);
  if (Math.random() < chance) bot.clutchSwapWanted = true;
}

/* ---------------- AI looting: bots pick up upgrades and grenades ---------------- */
function botWeaponFit(bot, w) {
  // personal taste for this round: AWPers want scoped rifles, rushers like cheap/compact guns, everyone else is flexible
  if (bot.lootStyle === 'awp') return (w.id === 'awp' || w.id === 'ssg08') ? 1.6 : ((w.price || 0) < 2000 ? 0.85 : 0.55);
  if (bot.lootStyle === 'rush') return w.id === 'awp' ? 0.35 : ((w.price || 0) <= 2700 ? 1.2 : 0.8);
  return 1;
}

function botFindLoot(bot) {
  if (!bot || !bot.alive || !pickups.length) return null;
  if (bomb && bomb.state === 'carried' && bomb.carrier === bot) return null;
  if (bomb && bomb.state === 'planted' && bot.team === CT) return null;            // CTs are retaking, not looting
  if (G.time < (bot.lootCooldown || 0)) return null;
  if (G.time - (bot.lastHitT || -10) < 1.4) return null;                           // under fire: no shopping
  const cur = WEAPONS[bot.weapon];
  const curPrice = cur ? (cur.price || 0) : 0;
  const dry = !bot.reloading && (bot.ammoMag | 0) <= 0;                            // out of ammo → any gun is worth a lot
  const lowAmmo = (bot.ammoMag | 0) <= Math.ceil(((cur && cur.mag) || 10) * 0.2);
  const anchor = bot.anchorTile || bot.holdTile;
  const apos = anchor ? tileCenter(anchor[0], anchor[1]) : bot.pos;
  const greed = bot.lootGreed === undefined ? 0.6 : bot.lootGreed;
  const thr = 95 - 60 * greed;                                                     // pickier bots need a clearly better deal
  let best = null, bs = 0;
  for (const p of pickups) {
    if (G.time < p.readyAt) continue;
    const d = Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z);
    if (d > 11 || d < 0.2) continue;
    if (typeof fireAt === 'function' && fireAt(p.x, p.z)) continue;                // not running into flames for a gun
    if (bot.postPlant && bomb && bomb.state === 'planted' && Math.hypot(p.x - bomb.pos.x, p.z - bomb.pos.z) > 9) continue;   // post-plant: stay near the C4
    if (Math.hypot(p.x - apos.x, p.z - apos.z) > 13) continue;                      // don't abandon the post
    if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 3.5 && Math.hypot(p.x - bot.lastSeenPos.x, p.z - bot.lastSeenPos.z) < 10) continue;  // freshly called-out spot: too hot
    let score = 0;
    if (p.kind === 'weapon') {
      const w = WEAPONS[p.weaponId];
      if (!w || w.kind !== 'gun') continue;
      if (cur && w.id === cur.id) continue;
      const gain = (w.price || 0) - curPrice;
      const clutchRifle = bot.clutchSwapWanted && cur && cur.scope && !w.scope && w.slot === 'primary' && (w.price || 0) >= 1800;
      if (gain <= 0 && !clutchRifle) continue;
      const close = d < 3.5;
      if (gain < 350 && !clutchRifle && !close && !dry && !lowAmmo) continue;
      score = ((clutchRifle ? 520 : gain) + (dry ? 900 : (lowAmmo ? 250 : 0)) + (close ? 120 : 0)) * botWeaponFit(bot, w);
    } else if (p.kind === 'nade') {
      const have = (bot.nades && bot.nades[p.nadeType]) | 0;
      const cap = (typeof NADE_CAPS !== 'undefined' && NADE_CAPS[p.nadeType]) || 1;
      if (have >= cap) continue;
      let base = p.nadeType === 'molotov' ? 420 : (p.nadeType === 'he' ? 380 : (p.nadeType === 'smoke' ? 320 : 300));
      if (bot.team === CT && (p.nadeType === 'smoke' || p.nadeType === 'flash')) base += 80;      // retake utility
      if (bot.team === TT && (p.nadeType === 'molotov' || p.nadeType === 'he')) base += 80;        // post-plant denial
      if (bot.health <= 45 && p.nadeType === 'smoke') base += 120;                               // an escape tool when hurt
      score = base * (1 - have / cap);
    } else continue;
    const sc = score / (1 + d * 0.16);
    if (sc > thr && sc > bs) { bs = sc; best = p; }
  }
  return best;
}

function botTakeLoot(bot, p) {
  if (!p || pickups.indexOf(p) < 0) return false;
  if (p.kind === 'weapon') {
    const w = WEAPONS[p.weaponId];
    if (!w) return false;
    const oldId = bot.weapon, oldMag = bot.ammoMag;
    bot.weapon = p.weaponId;
    bot.ammoMag = p.ammo ? Math.max(1, Math.min(w.mag, p.ammo.mag | 0)) : w.mag;
    bot.reloading = false; bot.reloadT = 0;
    replaceBotGun(bot, p.weaponId);
    bot.looted = true;           // keep this gun into the next round
    removePickupFromWorld(p);
    // the old gun stays on the ground for the player / other bots
    const ow = WEAPONS[oldId];
    if (ow && ow.kind === 'gun') spawnPickup('weapon', oldId, { x: bot.pos.x, z: bot.pos.z }, { ammo: { mag: Math.max(1, oldMag | 0), reserve: ow.reserve }, delay: 1.2 });
  } else {
    const have = (bot.nades && bot.nades[p.nadeType]) | 0;
    const cap = (typeof NADE_CAPS !== 'undefined' && NADE_CAPS[p.nadeType]) || 1;
    const take = Math.min(p.count || 1, Math.max(0, cap - have));
    if (take <= 0) return false;
    bot.nades[p.nadeType] = have + take;
    bot.looted = true;           // keep these grenades into the next round
    p.count -= take;
    if (p.count > 0) { bot.lootCooldown = G.time + rand(2.5, 5); return true; }
    removePickupFromWorld(p);
  }
  bot.lootCooldown = G.time + rand(2.5, 5.0);
  bot.lootCheckT = rand(1.5, 2.5);
  return true;
}

function botLootPath(bot, target) {
  const st = worldToTile(bot.pos.x, bot.pos.z);
  let pt = worldToTile(target.x, target.z);
  if (!staticWorld.grid[pt.r] || staticWorld.grid[pt.r][pt.c] !== 1) pt = nearestFloorTile(pt.c, pt.r);
  return planPath([[st.c, st.r], [pt.c, pt.r]]);
}

// 6s post-round window: alive bots go shopping — value × personality ÷ distance, and no racing for the same item
function updateBotRoundEnd(bot, dt) {
  let lp = bot.lootTarget;
  if (lp && (pickups.indexOf(lp) < 0 || G.time < lp.readyAt)) lp = bot.lootTarget = null;
  if (!lp) {
    const cur = WEAPONS[bot.weapon];
    const curPrice = cur ? (cur.price || 0) : 0;
    const greed = bot.lootGreed === undefined ? 0.6 : bot.lootGreed;
    const dry = (bot.ammoMag | 0) <= 0;
    const thr = 130 * (0.6 + greed);              // pickier bots need a clearly better deal
    let best = null, bs = 0;
    for (const p of pickups) {
      if (G.time < p.readyAt) continue;
      const d = Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z);
      if (d > 28) continue;
      // a teammate already claimed it and is closer — don't race for it
      let claimed = false;
      for (const o of bots) {
        if (o === bot || !o.alive || o.lootTarget !== p) continue;
        if (Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < d) { claimed = true; break; }
      }
      if (claimed) continue;
      let score = 0;
      if (p.kind === 'weapon') {
        const w = WEAPONS[p.weaponId];
        if (!w || w.kind !== 'gun') continue;
        if (cur && w.id === cur.id) continue;
        const gain = (w.price || 0) - curPrice;
        if (gain <= 0 && !dry) continue;
        score = ((gain > 0 ? gain : 0) + (dry ? 800 : 0)) * botWeaponFit(bot, w);
        if (score <= 0) continue;
      } else if (p.kind === 'nade') {
        const have = (bot.nades && bot.nades[p.nadeType]) | 0;
        const cap = (typeof NADE_CAPS !== 'undefined' && NADE_CAPS[p.nadeType]) || 1;
        if (have >= cap) continue;
        const base = p.nadeType === 'molotov' ? 420 : (p.nadeType === 'he' ? 380 : (p.nadeType === 'smoke' ? 320 : 300));
        score = base * (1 - have / cap);
      } else continue;
      const sc = score / (1 + d * 0.07);
      if (sc > thr && sc > bs) { bs = sc; best = p; }
    }
    lp = bot.lootTarget = best;
    bot.lootGoal = null; bot.path = []; bot.pathIdx = 0;
  }
  if (lp) {
    let pt = worldToTile(lp.x, lp.z);
    if (!staticWorld.grid[pt.r] || staticWorld.grid[pt.r][pt.c] !== 1) pt = nearestFloorTile(pt.c, pt.r);
    // (re)plan whenever the goal changed or the old route was for a different destination
    if (!bot.lootGoal || bot.lootGoal[0] !== pt.c || bot.lootGoal[1] !== pt.r || !bot.path || !bot.path.length || bot.pathIdx >= bot.path.length) {
      const path = botLootPath(bot, lp);
      if (path && path.length) { bot.path = path; bot.pathIdx = 0; bot.lootGoal = [pt.c, pt.r]; } else { bot.lootTarget = null; lp = null; }
    }
  }
  if (lp) {
    bot.moving = true; bot.speedNow = 5.4;
    botFollowPath(bot, dt, 5.4);
    if (Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.3) {
      botTakeLoot(bot, lp);
      bot.lootTarget = null; bot.lootGoal = null; bot.path = []; bot.pathIdx = 0;
      bot.moving = false; bot.speedNow = 0;
    }
  } else { bot.moving = false; bot.speedNow = 0; }
  updateBotVisual(bot, dt);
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
  const prevX = bot.pos.x, prevZ = bot.pos.z;
  moveEntity(bot.pos, vx * dt, vz * dt, 0.36);
  if (bot.walking || bot.crouch) bot.stepDist = 0;
  else {
    bot.stepDist = (bot.stepDist || 0) + Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ);
    if (bot.stepDist >= 2.05) {
      bot.stepDist -= 2.05;
      reportBotSound(bot.pos, bot.team, 12, 'step');
      const distToCamera = Math.hypot(bot.pos.x - camera.position.x, bot.pos.z - camera.position.z);
      if (distToCamera < 12) {
        const clear = losClear(bot.pos.x, bot.pos.z, camera.position.x, camera.position.z, true);
        Sound.step((1 - distToCamera / 12) * (clear ? 0.5 : 0.17), spatialPan(bot.pos));
      }
    }
  }
  const desiredYaw = yawTo(dx, dz);
  bot.yaw += clamp(angDiff(bot.yaw, desiredYaw), -7.5 * dt, 7.5 * dt);
  bot.moving = true; bot.speedNow = speed;
  bot.walkT += dt * speed * 1.95;
  bot.stuckT += dt;
  if (bot.stuckT > 0.5) {
    const moved = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
    if (moved < 0.2) {
      // wedged against a teammate or a corner? step to a free side before re-planning so two bots never deadlock head-on
      let side = ((bot.index || 0) % 2 ? 1 : -1);
      const px = -dz / dist, pz = dx / dist;
      const allyNear = (sx, sz) => {
        for (const o of bots) {
          if (o === bot || !o.alive || o.team !== bot.team) continue;
          if (Math.hypot(o.pos.x - (bot.pos.x + sx), o.pos.z - (bot.pos.z + sz)) < 0.8) return true;
        }
        return false;
      };
      if (circleBlocked(bot.pos.x + px * side * 0.6, bot.pos.z + pz * side * 0.6, 0.36) || allyNear(px * side * 0.9, pz * side * 0.9)) side = -side;
      if (!circleBlocked(bot.pos.x + px * side * 0.6, bot.pos.z + pz * side * 0.6, 0.36)) moveEntity(bot.pos, px * side * 0.8, pz * side * 0.8, 0.36);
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
  bot.walking = false;
  const movingState = bot.state === 'move' || bot.state === 'retake_move' || bot.state === 'pickup' || bot.state === 'loot';
  if (movingState) {
    // staggered entry: support players hold at the choke for a beat so the team arrives together
    if (bot.waitUntil && G.time < bot.waitUntil && bot.state === 'move') {
      bot.moving = false; bot.speedNow = 0;
      return;
    }
    // pickup check
    if (bot.state === 'pickup') {
      if (bomb.state !== 'dropped') {
        bot.state = bomb.carrier === bot ? 'move' : 'hold';
      } else {
        const d = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
        if (d < 1.15) { pickupBomb(bot); return; }
      }
    }
    // loot run: grab the item, then walk back to the anchor
    if (bot.state === 'loot') {
      const lp = bot.lootTarget;
      if (!lp || pickups.indexOf(lp) < 0) {
        bot.lootTarget = null; bot.lootCooldown = G.time + rand(1.5, 3);
        const anchor = bot.anchorTile || bot.holdTile;
        const st = worldToTile(bot.pos.x, bot.pos.z);
        const path = anchor ? planPath([[st.c, st.r], anchor]) : null;
        if (path) { bot.path = path; bot.pathIdx = 0; bot.goalTile = anchor; bot.state = 'move'; bot.holdReached = false; }
        else { bot.state = 'hold'; bot.path = []; }
        return;
      }
      if (Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.15) {
        botTakeLoot(bot, lp);
        bot.lootTarget = null;
        const anchor = bot.anchorTile || bot.holdTile;
        const st = worldToTile(bot.pos.x, bot.pos.z);
        const path = anchor ? planPath([[st.c, st.r], anchor]) : null;
        if (path) { bot.path = path; bot.pathIdx = 0; bot.goalTile = anchor; bot.state = 'move'; bot.holdReached = false; }
        else { bot.state = 'hold'; bot.path = []; }
        return;
      }
    }
    let speed = (bot.state === 'retake_move' || bot.state === 'loot') ? 4.45 : bot.moveSpeed;
    // sneak the last few metres into a site / the bomb so the approach is quiet and less exposed
    let sneak = false;
    if (bot.state === 'move' && bot.goalTile) {
      const gp = tileCenter(bot.goalTile[0], bot.goalTile[1]);
      const gd = Math.hypot(gp.x - bot.pos.x, gp.z - bot.pos.z);
      if (gd > 1.2 && gd < 9) sneak = true;
    } else if (bot.state === 'retake_move' && bomb && bomb.state === 'planted') {
      const bd = Math.hypot(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
      if (bd < 11) sneak = true;
    }
    bot.walking = sneak;
    if (sneak) speed *= 0.55;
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
      } else if (bot.state === 'loot') {
        bot.lootTarget = null; bot.state = 'hold'; bot.holdReached = true;
      }
    }
    return;
  }
  // flash-assisted push: advance onto the angle we just flashed / called out
  if (G.time < (bot.pushUntil || 0) && bot.pushTarget && !bot.target) {
    bot.pushUntil = 0;
    const pt = worldToTile(bot.pushTarget.x, bot.pushTarget.z);
    const dest = nearestFloorTile(pt.c, pt.r);
    const dp = tileCenter(dest.c, dest.r);
    const nearBomb = bomb && bomb.state === 'planted' && Math.hypot(bot.pushTarget.x - bomb.pos.x, bot.pushTarget.z - bomb.pos.z) < 10;
    const allow = bomb !== null && (bot.team === TT || !bot.retakeDefuser || nearBomb);
    if (allow && Math.hypot(dp.x - bot.pos.x, dp.z - bot.pos.z) > 1.8) {
      const st = worldToTile(bot.pos.x, bot.pos.z);
      const path = planPath([[st.c, st.r], [dest.c, dest.r]]);
      if (path && path.length) {
        bot.path = path; bot.pathIdx = 0; bot.goalTile = [dest.c, dest.r];
        bot.state = (bot.team === CT && bomb && bomb.state === 'planted') ? 'retake_move' : 'move';
        bot.holdReached = false; bot.moving = true;
        return;
      }
    }
  }
  // hurt & outgunned: fall back toward cover instead of standing in the line of fire
  if (G.time < (bot.retreatUntil || 0) && bot.retreatFrom && !bot.target) {
    bot.retreatUntil = 0;
    const st = worldToTile(bot.pos.x, bot.pos.z);
    let tx = bot.pos.x - bot.retreatFrom.x, tz = bot.pos.z - bot.retreatFrom.z;
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const dest = nearestFloorTile(Math.floor((bot.pos.x + tx * 6) / TILE + HALF_W), Math.floor((bot.pos.z + tz * 6) / TILE + HALF_H));
    const path = planPath([[st.c, st.r], [dest.c, dest.r]]);
    if (path && path.length > 2) {
      bot.path = path.slice(0, Math.max(2, Math.ceil(path.length * 0.55))); bot.pathIdx = 0;
      bot.goalTile = [bot.path[bot.path.length - 1].c, bot.path[bot.path.length - 1].r];
      bot.state = (bot.team === CT && bomb && bomb.state === 'planted') ? 'retake_move' : 'move';
      bot.holdReached = false; bot.moving = true;
      return;
    }
  }
  // dynamic holding: defenders & post-plant holders keep adjusting their angle instead of freezing on one tile
  if (bot.state === 'hold' && !bot.target && !(bot.team === CT && bomb && bomb.state === 'planted')) {
    if (!(bomb && bomb.state === 'carried' && bomb.carrier === bot)) {
      bot.holdT = (bot.holdT || rand(2.5, 6.0)) - dt;
      if (bot.holdT <= 0) botReposition(bot);
    }
  }
  // standing states: hold / retake_hold / idle
  bot.moving = false; bot.speedNow = 0;
  let wantYaw = bot.holdYaw || 0;
  if (bot.state === 'retake_hold' && bomb.state === 'planted') {
    wantYaw = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
  } else {
    const cue = botThreatCue(bot);
    if (cue && Math.hypot(cue.x - bot.pos.x, cue.z - bot.pos.z) > 0.5) wantYaw = yawTo(cue.x - bot.pos.x, cue.z - bot.pos.z);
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

/* ---------------- defuse decision making ----------------
   A defusing CT bot weighs the clock against what it can currently perceive:
     commit → keep both hands on the C4 (even blind or under fire) because there is no time to waste;
     abort  → let go, step off the bomb and wait for sight / cover before resuming;
     fight  → an enemy is visible: drop the defuse and shoot back.
   A flashed bot is never forced to stop — it just loses sight and has to decide with the clock. */
function smokeCovers(x, z, r = 3.0) {
  return smokes.length > 0 && smokes.some(sm => Math.hypot(sm.pos.x - x, sm.pos.z - z) < r);
}
function defuseDecision(bot, flashed) {
  const dtime = bot.defuseKit ? DEFUSE_KIT_TIME : DEFUSE_TIME;
  const need = Math.max(0, 1 - bomb.defuseProgress) * dtime + 0.2;
  const slack = bomb.timer - need;                       // spare seconds after a full defuse
  if (slack <= 0.7) return 'commit';                     // 炸弹马上要响：摸黑/顶着交火也得拆
  const underFire = G.time - (bot.lastHitT || -10) < 1.4;
  const lowHp = bot.health <= 35;
  // Only credible cues: a visible target, or a recently called-out / shot-at position. No hidden-enemy sixth sense.
  const hint = botThreatCue(bot);
  const cue = hint && Math.hypot(hint.x - bomb.pos.x, hint.z - bomb.pos.z) < 13;
  const enemyNear = bot.target ? Math.hypot(bot.target.pos.x - bot.pos.x, bot.target.pos.z - bot.pos.z)
    : (cue ? Math.hypot(hint.x - bot.pos.x, hint.z - bot.pos.z) : 99);
  // if the bomb is smoked AND we have fresh info that someone is around, wait for sight instead of blindly defusing
  if (smokeCovers(bomb.pos.x, bomb.pos.z) && cue && slack > 2.2) return 'abort';
  if (flashed) {
    if (slack <= 1.5) return 'commit';                   // 闪光结束前炸弹就要响：继续拆完
    if (underFire || lowHp || enemyNear < 10) return 'abort'; // 被压制 / 残血 / 敌人贴近：先退开等恢复
    return slack > 3.6 ? 'abort' : 'commit';             // 周围安全：时间充裕就等视野，时间中等就接着拆
  }
  if (bot.target && !bot.target.isMemory) return 'fight'; // 看得见敌人：先处理目标
  if (underFire && (lowHp || enemyNear < 6.5) && slack > 2.2) return 'abort';
  return 'commit';
}

function abortDefuse(bot, flashed) {
  bot.defusing = false;
  if (bomb.botDefuser === bot) bomb.botDefuser = null;
  bot.state = 'retake_hold'; bot.holdReached = true;
  // blind: wait until sight returns; otherwise a short cooldown so we don't flicker between states
  bot.defuseHoldUntil = G.time + (flashed ? Math.max(0.45, (bot.flashUntil || G.time) - G.time + 0.25) : 1.1);
  // step away from the threat / bomb to break the line of fire, staying close enough to come back quickly
  const db = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
  if (db < 3.3) {
    let tx = bot.pos.x - bomb.pos.x, tz = bot.pos.z - bomb.pos.z;
    if (!flashed && bot.lastHitBy && bot.lastHitBy.pos) { tx = bot.pos.x - bot.lastHitBy.pos.x; tz = bot.pos.z - bot.lastHitBy.pos.z; }
    let tl = Math.hypot(tx, tz);
    if (tl < 0.05) { tx = Math.sin(bot.yaw + Math.PI); tz = Math.cos(bot.yaw + Math.PI); tl = 1; }
    tx /= tl; tz /= tl;
    for (let s = 0; s < 3; s++) {
      const nx = bot.pos.x + tx * 0.32, nz = bot.pos.z + tz * 0.32;
      if (circleBlocked(nx, nz, 0.36)) break;
      bot.pos.x = nx; bot.pos.z = nz;
    }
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
  // scramble out of an incendiary fire unless already committed to planting / defusing
  if (typeof fireAt === 'function') {
    const fire = fireAt(bot.pos.x, bot.pos.z);
    if (fire && bot.state !== 'plant' && bot.state !== 'defuse') {
      let ax = bot.pos.x - fire.pos.x, az = bot.pos.z - fire.pos.z;
      const al = Math.hypot(ax, az) || 1;
      moveEntity(bot.pos, ax / al * 2.8 * dt, az / al * 2.8 * dt, 0.36);
      if (!bot.target) { bot.moving = true; bot.speedNow = 2.8; }
    }
  }
  // perception
  bot.thinkT -= dt;
  if (bot.thinkT <= 0) {
    bot.thinkT = 0.09 + rand(0.05);
    botThink(bot, flashed);
  }
  if (bot.target && (!bot.target.alive || flashed)) bot.target = null;

  // defuse decision: commit (stay on the C4), abort (step off and wait) or fight (enemy in sight)
  if (bot.state === 'defuse' && bot.retakeDefuser && canDefuseAtBomb(bot)) {
    const dec = defuseDecision(bot, flashed);
    if (dec === 'commit') {
      bot.defusing = true; bomb.botDefuser = bot; bot.moving = false; bot.speedNow = 0;
      const dy = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
      bot.yaw += clamp(angDiff(bot.yaw, dy), -6 * dt, 6 * dt);
      updateBotVisual(bot, dt);
      return;
    }
    if (dec === 'abort') {
      abortDefuse(bot, flashed);
      // fall through: this frame may still end up fighting if a target is visible
    } else {
      bot.defusing = false; bot.state = 'retake_hold';
      if (bomb.botDefuser === bot) bomb.botDefuser = null;
      bot.defuseHoldUntil = G.time + 0.5;
    }
  }

  if (bot.target) {
    const target = bot.target;
    const tdist = Math.hypot(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
    bot.aimTime += dt;
    const desiredYaw = yawTo(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
    bot.yaw += clamp(angDiff(bot.yaw, desiredYaw), -9 * dt, 9 * dt);
    // CS-style firing: stop to shoot. A moving bot is inaccurate, so it plants its feet first (急停),
    // crouches for long-range duels, and only side-steps between bursts — never run-and-gun.
    bot.moving = false; bot.speedNow = 0;
    if (bot.reactT > 0) bot.reactT -= dt;
    else {
      botConsiderGrenade(bot, target);
      botFire(bot, def, dt);
    }
    // crouch decision: long-range duels while holding an angle, stand up when the fight gets close
    const wantCrouch = tdist > 12 && bot.state !== 'move' && bot.state !== 'retake_move' && bot.state !== 'loot' && !bot.walking;
    if (wantCrouch !== !!bot.crouch) bot.crouch = wantCrouch;
    bot.crouchK = damp(bot.crouchK || 0, bot.crouch ? 1 : 0, 9, dt);
    // cancel defuse when engaging (unless clutch rule above kept us on the bomb)
    if (bot.state === 'defuse') {
      bot.defusing = false; bot.state = 'retake_hold';
      if (bomb.botDefuser === bot) bomb.botDefuser = null;
    }
    // side-step only between bursts (and never while crouched / planting / defusing)
    bot.strafeMoving = false;
    if (bot.state !== 'plant' && bot.state !== 'defuse' && !bot.crouch && bot.reactT <= 0 && bot.burstPause > 0) {
      bot.strafeT -= dt;
      if (bot.strafeT <= 0) { bot.strafeT = rand(0.45, 1.05); bot.strafeDir = Math.random() < 0.5 ? -1 : 1; }
      const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
      const sx = -fz * bot.strafeDir, sz = fx * bot.strafeDir;
      moveEntity(bot.pos, sx * 1.7 * dt, sz * 1.7 * dt, 0.36);
      bot.strafeMoving = true;
    }
    updateBotVisual(bot, dt);
    return;
  }

  // no target: decay aim time
  bot.aimTime = damp(bot.aimTime, 0, 5, dt);
  // clutch weapon judgement (the AWP can stay deadly in a long clutch)
  bot.clutchCheckT = (bot.clutchCheckT === undefined ? rand(0.8, 2) : bot.clutchCheckT) - dt;
  if (bot.clutchCheckT <= 0) { bot.clutchCheckT = rand(0.8, 1.6); botConsiderClutchWeapon(bot); }
  // AI looting: grab an upgrade / a needed grenade lying nearby when it is safe to do so
  if (bot.state === 'hold' && !(bomb && bomb.state === 'carried' && bomb.carrier === bot)) {
    bot.lootCheckT = (bot.lootCheckT === undefined ? rand(0.4, 1.4) : bot.lootCheckT) - dt;
    if (bot.lootCheckT <= 0) {
      bot.lootCheckT = rand(0.9, 1.7);
      const lp = botFindLoot(bot);
      if (lp) {
        const path = botLootPath(bot, lp);
        if (path && path.length) {
          const pt = path[path.length - 1];
          bot.lootTarget = lp; bot.path = path; bot.pathIdx = 0; bot.goalTile = [pt.c, pt.r];
          bot.state = 'loot'; bot.holdReached = false; bot.moving = true;
          bot.lootCheckT = rand(1.5, 2.5);
        } else bot.lootCooldown = G.time + rand(2, 4);
      }
    }
  }
  botConsiderGrenade(bot, null);   // situational utility: smoke screens, HE on called-out spots, flash before a push
  if (bomb.state === 'planted' && bot.team === CT && bot.retakeDefuser && !flashed && !bot.target && G.time >= (bot.defuseHoldUntil || 0)) {
    const distB = Math.hypot(bot.pos.x - bomb.pos.x, bot.pos.z - bomb.pos.z);
    // stepped away after aborting? walk back onto the C4 to resume defusing
    if (bot.state === 'retake_hold' && distB > 2.25 && distB < 9) {
      const bt = worldToTile(bomb.pos.x, bomb.pos.z), st = worldToTile(bot.pos.x, bot.pos.z);
      const path = planPath([[st.c, st.r], [bt.c, bt.r]]);
      if (path) { bot.path = path; bot.pathIdx = 0; bot.goalTile = [bt.c, bt.r]; bot.state = 'retake_move'; bot.holdReached = false; }
    }
    // CT defuse trigger: only starts a new defuse with clear sight (blind bots must decide via defuseDecision)
    if (distB < 2.3 && !player.defusing && canDefuseAtBomb(bot) && (bot.state === 'retake_hold' || bot.state === 'defuse' || bot.state === 'retake_move' || bot.state === 'hold')) {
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
  bot.hitShake = damp(bot.hitShake || 0, 0, 9, dt);
  if (!bot.alive) {
    const k = clamp(bot.deathT / 0.45, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    // brief upward jolt right after the killing blow, then the body settles
    const jolt = Math.sin(clamp(bot.deathT / 0.26, 0, 1) * Math.PI) * 0.08;
    m.tilt.rotation.x = -Math.PI / 2 * e;
    m.tilt.rotation.z = bot.fallSide * 0.22 * e;
    m.tilt.position.y = 0.18 * e + jolt;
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
  // hit flinch: short torso recoil wobble when taking damage
  const hs = bot.hitShake || 0;
  if (hs > 0.004) {
    const w = Math.sin(G.time * 58 + bot.index * 1.3);
    m.tilt.rotation.x += w * 0.055 * hs;
    m.tilt.rotation.z += Math.sin(G.time * 47 + bot.index * 1.7) * 0.07 * hs;
    m.tilt.position.y -= 0.028 * hs;
    if (m.gun) m.gun.rotation.x -= w * 0.06 * hs;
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
  // crouch pose: sink the torso and bend the knees a little when crouch-shooting
  const ck = (bot.state === 'defuse' || bot.state === 'plant') ? 0 : (bot.crouchK || 0);
  if (ck > 0.02) {
    m.tilt.position.y -= 0.30 * ck;
    m.legL.rotation.x = 0.55 * ck; m.legR.rotation.x = 0.55 * ck;
  }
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
  if (G.state === 'playing' && G.phase !== 'buy') updatePickups(dt);
  for (const b of bots) {
    if (!b.mesh.root.visible) continue;
    if (G.phase === 'buy' || G.state !== 'playing') {
      if (!b.alive) { b.deathT += dt; updateBotVisual(b, dt); }
      else {
        if (b.flashT > 0) { b.flashT -= dt; if (b.flashT <= 0 && b.mesh.flash) b.mesh.flash.visible = false; }
        updateBotVisual(b, dt);
      }
      continue;
    }
    if (G.phase === 'roundEnd') {
      if (!b.alive) { b.deathT += dt; updateBotVisual(b, dt); }
      else {
        if (b.flashT > 0) { b.flashT -= dt; if (b.flashT <= 0 && b.mesh.flash) b.mesh.flash.visible = false; }
        updateBotRoundEnd(b, dt);
      }
      continue;
    }
    updateBot(b, dt);
    if (b.alive && player.alive && b.team !== player.team && !b.knownWeaponId) markWeaponKnown(b);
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
        // slide past each other instead of pushing head-on: a little tangent keeps two bots walking in
        // opposite directions from deadlocking in a doorway
        const tx = -dz, tz = dx;
        const sideA = (a.index || 0) % 2 ? 1 : -1;
        const ax = a.pos.x - dx * push + tx * sideA * push * 0.85, az = a.pos.z - dz * push + tz * sideA * push * 0.85;
        const bx = b.pos.x + dx * push - tx * sideA * push * 0.85, bz = b.pos.z + dz * push - tz * sideA * push * 0.85;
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
    const spots = CT_REINFORCE[site] || CT_REINFORCE.A;
    const tile = spots[(b.holdIdx || 0) % spots.length];
    if (!tile) continue;
    const st = worldToTile(b.pos.x, b.pos.z);
    const path = planPath([[st.c, st.r], tile]);
    if (!path) continue;
    b.path = path; b.pathIdx = 0; b.goalTile = tile; b.holdTile = tile;
    b.anchorTile = tile.slice(); b.holdT = rand(2.5, 6.0);
    b.state = 'move'; b.holdReached = false; b.target = null;
    b.rotating = true; b.rotSite = site;
    b.holdYaw = site === 'A' ? ((b.holdIdx || 0) === 0 ? Math.PI + 0.2 : Math.PI - 0.1) : ((b.holdIdx || 0) === 0 ? 2.42 : 2.95);
  }
}

function updateCTRotation() {
  if (G.phase !== 'live' || !G.ctRotateSite) return;
  if (G.time - G.ctRotateT > 7) { G.ctRotateSite = ''; return; }
  // safety: if a CT bot is idle/holding at home site but rotation was requested for the other site, move it
  for (const b of bots) {
    if (b.team !== CT || !b.alive || b.homeSite === G.ctRotateSite) continue;
    if (b.state === 'hold' && !b.rotating) {
      const spots = CT_REINFORCE[G.ctRotateSite] || CT_REINFORCE.A;
      const tile = spots[(b.holdIdx || 0) % spots.length];
      if (!tile) continue;
      const st = worldToTile(b.pos.x, b.pos.z);
      const path = planPath([[st.c, st.r], tile]);
      if (path) {
        b.path = path; b.pathIdx = 0; b.goalTile = tile; b.holdTile = tile;
        b.anchorTile = tile.slice(); b.holdT = rand(2.5, 6.0);
        b.state = 'move'; b.holdReached = false; b.rotating = true; b.rotSite = G.ctRotateSite;
        b.holdYaw = G.ctRotateSite === 'A' ? ((b.holdIdx || 0) === 0 ? Math.PI + 0.2 : Math.PI - 0.1) : ((b.holdIdx || 0) === 0 ? 2.42 : 2.95);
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

let lastSpottedT = -1;
function updateSpotted() {
  // 12 Hz is plenty for radar dots and CT rotation triggers — full-rate LOS scans for every enemy × every ally were a real CPU cost
  if (G.time - lastSpottedT < 0.08) return;
  lastSpottedT = G.time;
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
    if (wt.c >= 35) spotA++; else if (wt.c <= 18) spotB++;
  }
  if (spotA >= 2 && spotA >= spotB) triggerCTRotation('A');
  else if (spotB >= 2) triggerCTRotation('B');
}

// Swap the player and every bot to the other side; side scores, loss streaks and OT points follow the teams.
function swapSides() {
  const oldScoreCT = G.ctScore, oldScoreT = G.tScore;
  G.ctScore = oldScoreT; G.tScore = oldScoreCT;
  const ls = G.lossStreak.CT; G.lossStreak.CT = G.lossStreak.T; G.lossStreak.T = ls;
  if (G.otScore) { const os = G.otScore.CT; G.otScore.CT = G.otScore.T; G.otScore.T = os; }
  player.team = player.team === CT ? TT : CT;
  for (const b of bots) { b.team = b.team === CT ? TT : CT; b.moveSpeed = b.team === CT ? 4.25 : 4.15; }
  G.ctRotateSite = ''; G.ctRotateT = 0; G.playerDefused = false;
  player.nearPickup = null;
}

function halftimeSwap() {
  swapSides();
  G.half = 2;
  // fresh half economy/loadout
  G.lossStreak = { CT: 0, T: 0 };
  for (const b of bots) { b.looted = false; b.money = 800; }
  player.money = 800;
  player.armor = 0; player.helmet = false;
  player.wasDead = true;       // forces loadout reset in startRound
  player.flashTimer = 0; G.flashTimer = 0;
  G.justSwapped = true;
  addKillfeed({ sys: true, text: '半场换边 · 你现在是' + (player.team === CT ? '反恐精英' : '恐怖分子') });
}

function resetForOvertime() {
  G.lossStreak = { CT: 0, T: 0 };
  for (const b of bots) { b.looted = false; b.money = OT_MONEY; }
  player.money = OT_MONEY;
  player.armor = 0; player.helmet = false;
  player.wasDead = true;       // forces loadout reset in startRound
  player.flashTimer = 0; G.flashTimer = 0;
  G.justSwapped = true;
}

// 常规时间 8:8 → 加时赛 OT1（MR3：每半场 3 回合，先取 4 个加时回合胜者赢下比赛；3:3 则再打一个加时）
function startOvertime() {
  G.ot = 1; G.otScore = { CT: 0, T: 0 }; G.otHalf = 1; G.otRoundInHalf = 0;
  swapSides();
  resetForOvertime();
  addKillfeed({ sys: true, text: `8 : 8 · 进入加时赛 OT1（每半场 ${OT_HALF_ROUNDS} 回合，先取 ${OT_WIN} 胜）` });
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
          G.justSwapped = true;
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
  updateBomb(dt);
}

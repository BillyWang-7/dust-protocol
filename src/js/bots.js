/* ============================================================
   DUST PROTOCOL — bot creation, tactics, perception and AI update
   ============================================================ */
/* ---------------- init ---------------- */
function createBot(id, name, team, index) {
  const mesh = createBotMesh(team, team === CT ? 'usp' : 'glock', index);
  botGroup.add(mesh.root);
  mesh.root.visible = false;
  mesh.gunBaseZ = -0.34;
  const b = {
    id, name, team, baseTeam: team, meshTeam: team, teamSlot: index, index, isBot: true, isPlayer: false,
    alive: false, pos: new THREE.Vector3(), yaw: 0, viewPitch: 0, health: 100, armor: 0, helmet: false,
    weapon: 'usp', ammoMag: 0, ammoReserve: 0, clearLineUntil: 0, nextDefuseRouteT: 0, nextFire: 0, reloading: false, reloadT: 0, kills: 0, deaths: 0, assists: 0, damageContrib: {},
    nades: { he: 0, flash: 0, smoke: 0, molotov: 0 }, nadeCooldown: 0, lastShotT: -10, lastNadeRoll: -10, throwT: 0,
    lootTarget: null, lootCooldown: 0, lootCheckT: 0, lootGoal: null, lootStyle: 'any', lootGreed: 0.6, specHide: false, throughSmoke: false, looted: false, lootedGun: false,
    smokeSprayUntil: 0, smokeSprayCooldown: 0, memTarget: null,
    crouchK: 0, crouch: false, strafeMoving: false, walking: false,
    clutchSwapWanted: false, clutchCheckT: 0, clutchHoldUntil: 0, clutchHoldSwap: false, holdIdx: 0, money: 800, knownWeaponId: null,
    damage: 0, hitShake: 0,
    waitUntil: 0, pushUntil: 0, pushTarget: null, retreatUntil: 0, retreatFrom: null, defuseHoldUntil: 0, defuseKit: false,
    holdT: 0, anchorTile: null,
    state: 'idle', path: [], pathIdx: 0, goalTile: null, holdTile: null, holdYaw: 0, holdReached: false,
    routeSite: null, homeSite: 'A', postPlant: false, tacticalRole: '', tacticalLane: -1, stageIndex: -1, stageReleaseT: 0, shortSync: null, navReplans: 0,
    target: null, reactT: 0, aimTime: 0, lastSeenPos: new THREE.Vector3(), lastSeenT: -10,
    heardPos: new THREE.Vector3(), heardT: -10, heardKind: '', heardQuality: 0, stepDist: 0, heardDefuseUntil: 0,
    burstLeft: 0, burstPause: 0, strafeDir: 1, strafeT: 0,
    flashUntil: 0, flashT: 0, alertT: 0, lastHitBy: null, lastHitT: -10, lastHitFrom: null,
    defusing: false, retakeDefuser: false, plantT: 0, planting: false,
    moveSpeed: 4.2,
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

const BOT_GEAR_COST = { vest: 650, helmet: 1000, kit: 400, flash: 200, smoke: 300, he: 300, molotov: 400 };
const BOT_BUY_STYLE = ['entry', 'utility', 'rifle', 'scope', 'rifle'];
const BOT_BUY_ORDER = {
  CT: { rifle: ['m4a4','m4a1s','famas','mp9'], scope: ['awp','ssg08','famas','mp9'], utility: ['m4a1s','famas','mp9','ump45'] },
  T: { rifle: ['ak47','sg553','galil','mac10'], scope: ['awp','ssg08','galil','mac10'], utility: ['ak47','galil','mac10','ump45'] }
};
function pickBotPurchase(bot, roundNum, carryGear = false, carryGun = carryGear) {
  const style = bot.majorRole?.buy || BOT_BUY_STYLE[(bot.index || 0) % BOT_BUY_STYLE.length];
  const pistol = bot.team === CT ? 'usp' : 'glock';
  const order = BOT_BUY_ORDER[bot.team] || BOT_BUY_ORDER.T;
  const moneyBefore = Math.max(0, Math.floor(bot.money ?? 800));
  let cash = moneyBefore, armor = carryGear ? (bot.armor || 0) : 0;
  let helmet = carryGear && !!bot.helmet, kit = bot.team === CT && carryGear && !!bot.defuseKit;
  let id = carryGun && WEAPONS[bot.weapon]?.kind === 'gun' ? bot.weapon : pistol;
  const nades = { he:0, flash:0, smoke:0, molotov:0 };
  if (carryGear) for (const k of Object.keys(nades)) nades[k] = Math.max(0, Math.min(NADE_CAPS[k], bot.nades?.[k] | 0));
  // Light saves keep a path to a rifle next round. A well-funded round or a win buys off the same ladder on either side.
  const stance = roundNum <= 1 ? 'pistol' : (cash >= 3250 ? 'full' : (cash >= 1900 ? 'light' : 'save'));
  if (roundNum > 1 && WEAPONS[id]?.slot !== 'primary') {
    const bag = stance === 'save' ? [] : (order[style] || order.rifle);
    let reserve = stance === 'full' ? (style === 'utility' ? 1150 : 650) : (style === 'utility' ? 500 : 300);
    for (const key of bag) {
      const w = WEAPONS[key];
      if (!w || w.price > cash - reserve) continue;
      id = key; cash -= w.price; break;
    }
  }
  const equipped = WEAPONS[id]?.slot === 'primary';
  if (roundNum === 1 && style !== 'utility' && armor < 50 && cash >= BOT_GEAR_COST.vest) {
    cash -= BOT_GEAR_COST.vest; armor = 100;
  } else if (equipped && cash >= BOT_GEAR_COST.vest && armor < 62) {
    const full = cash >= BOT_GEAR_COST.helmet && !helmet && style !== 'utility';
    cash -= full ? BOT_GEAR_COST.helmet : BOT_GEAR_COST.vest;
    armor = 100; helmet = helmet || full;
  } else if (equipped && armor >= 62 && stance === 'full' && cash >= 1000 && !helmet && style !== 'utility') {
    cash -= 350; helmet = true;
  }
  if (bot.team === CT && !kit && cash >= BOT_GEAR_COST.kit &&
      (style === 'utility' || ((style === 'entry' || style === 'rifle') && equipped && cash >= 600))) {
    cash -= BOT_GEAR_COST.kit; kit = true;
  }
  const equipment = style === 'utility' ? ['smoke','flash','he','flash'] : (style === 'entry' ? ['flash','smoke','he'] : ['smoke','flash','molotov']);
  const minSave = stance === 'save' ? 900 : 0;
  for (const k of equipment) {
    if (countGrenades(nades) >= NADE_TOTAL_CAP) break;
    if (cash - BOT_GEAR_COST[k] < minSave || nades[k] >= Math.min(NADE_CAPS[k], k === 'flash' && style === 'utility' ? 2 : 1)) continue;
    if (roundNum === 1 && style !== 'utility') break;
    cash -= BOT_GEAR_COST[k]; nades[k]++;
    if (stance === 'light') break;
  }
  return { id, nades, armor, helmet, kit, style, stance, spent: moneyBefore - cash, cash };
}

function assignBotLoadout(bot, roundNum, keepLoot = false, keepGun = keepLoot) {
  const buy = pickBotPurchase(bot, roundNum, keepLoot, keepGun);
  const w = WEAPONS[buy.id];
  bot.weapon = buy.id;
  bot.money = buy.cash;
  bot.ammoMag = w.mag; bot.ammoReserve = w.reserve || 0;
  bot.armor = buy.armor; bot.helmet = buy.helmet; bot.defuseKit = buy.kit; bot.nades = buy.nades;
  bot.buyStyle = buy.style; bot.buyStance = buy.stance; bot.buySpent = buy.spent;
  bot.nadeCooldown = rand(1.2, 3.2);
  bot.lootStyle = buy.style === 'scope' ? 'awp' : (buy.style === 'entry' ? 'rush' : 'any');
  bot.lootGreed = rand(0.35, 0.82);
  replaceBotGun(bot, buy.id);
}

const ATTACK_TEMPO = {
  rush: { spread: 2.2, staggers: [0, 0.30, 0.70, 1.05, 1.40], silent: false },
  split: { spread: 6.2, staggers: [0, 0.42, 0.88, 1.22, 1.55], silent: true },
  default: { spread: 4.7, staggers: [0, 0.72, 1.48, 2.10, 2.65], silent: true }
};
function attackPlayKind(team) {
  const light = team.length > 0 && team.filter(b => b.buyStance === 'save' || b.buyStance === 'pistol').length >= team.length / 2;
  const order = light ? ['rush','split','default'] : ['default','split','rush'];
  let kind = pick([order[0], order[0], order[1], order[1], order[2]]);
  if (kind === G.lastTPlan) kind = order.find(k => k !== kind);
  G.lastTPlan = kind;
  return kind;
}

function botPathFrom(bot, goal, via = []) {
  const st = worldToTile(bot.pos.x, bot.pos.z);
  return planPath([[st.c, st.r], ...via, goal]);
}
function setOrder(bot, path, goal) {
  bot.path = path || []; bot.pathIdx = 0; bot.goalTile = goal;
  bot.state = bot.path.length ? 'move' : 'hold';
  bot.holdReached = !bot.path.length; bot.target = null;
  bot.rotating = false; bot.rotSite = null; bot.rotationOrder=null; bot.disengageUntil=0; bot.nextDisengage=0; bot.waitUntil = 0;
  bot.stageIndex = -1; bot.stageReleaseT = 0; bot.shortSync = null;
  bot.navReplans = 0; bot.stuckT = 0; bot.nextPlantRouteT = 0; bot.planUtilityUsed = false; bot.lastPos.copy(bot.pos);
}

function assignAttackOrders(team, site, kind) {
  const carrier = bomb.carrier;
  const lanes = T_ROUTES[site], tempo = ATTACK_TEMPO[kind], remaining = team.filter(b => b !== carrier);
  const roles = [];
  const pickRole = (role, lane) => {
    if (!remaining.length) return;
    const wp = tileCenter(...lanes[lane][0]);
    const score = b => {
      let v = Math.hypot(b.pos.x - wp.x, b.pos.z - wp.z);
      if (role === 'entry' || role === 'splitLead') v += WEAPONS[b.weapon]?.scope ? 12 : (b.buyStyle === 'entry' ? -5 : 0);
      if (role === 'support') v -= (b.nades?.flash || b.nades?.smoke ? 8 : 0) + (b.buyStyle === 'utility' ? 4 : 0);
      if (role === 'flank') v += b.buyStyle === 'scope' ? 3 : 0;
      const pref=b.majorRole;
      if (pref) v -= role==='entry'||role==='splitLead' ? pref.entry : role==='support' ? pref.support : role==='lurk' ? pref.lurk : 0;
      return v;
    };
    remaining.sort((a,b)=>score(a)-score(b) || a.teamSlot-b.teamSlot);
    roles.push({ bot: remaining.shift(), role, lane });
  };
  const alternate = Math.min(1, lanes.length - 1);
  const wide = Math.min(2, lanes.length - 1);
  pickRole('entry', 0);
  if (kind === 'split') pickRole('splitLead', alternate);
  if (team.includes(carrier)) roles.push({ bot: carrier, role: 'carrier', lane: 0 });
  // Default A attacks always apply short pressure, even if the carrier plus lurker
  // leave no spare trader in a human-led four-bot squad. Long keeps the entry and C4.
  pickRole('support', site === 'A' && kind === 'default' ? alternate : 0);
  if (kind === 'default') pickRole('lurk', wide);
  if (!team.includes(carrier) && kind === 'rush') pickRole('escort', 0);
  while (remaining.length) pickRole(kind === 'rush' ? 'rear' : 'trade', kind === 'split' ? alternate : (kind === 'default' ? alternate : 0));
  const holds = T_HOLDS[site].map(t=>t.slice());
  let slowest = 0;
  for (let i=0; i<roles.length; i++) {
    const rec = roles[i], b = rec.bot;
    const other=site==='A'?'B':'A';
    const lurk=rec.role==='lurk';
    const route=lurk ? T_ROUTES[other][0].slice(0,-3) : lanes[rec.lane];
    const checkpoint = route[route.length - 1], tile = tileCenter(...checkpoint);
    holds.sort((a,c) => Math.hypot(tileCenter(...a).x-tile.x,tileCenter(...a).z-tile.z) -
                         Math.hypot(tileCenter(...c).x-tile.x,tileCenter(...c).z-tile.z));
    const hold = lurk ? checkpoint : (rec.role === 'carrier' ? holds[holds.length - 1] : holds.shift());
    const goal = rec.role === 'carrier' ? PLANT_TILES[site] : hold;
    let path = botPathFrom(b, goal, route);
    rec.fallback = !path;
    if (!path) path = botPathFrom(b, goal);
    setOrder(b, path, goal);
    b.tacticalRole = rec.role; b.tacticalLane = rec.lane; b.routeSite = lurk ? other : site;
    b.lurkReleaseT=lurk ? G.time+51 : 0;
    b.holdTile = hold; b.holdYaw = lurk ? watchAttackLurk(other,hold) : tacticalHoldYaw(site,TT,hold,i);
    b.anchorTile = (rec.role === 'carrier' ? goal : hold).slice();
    b.holdT = rand(3.1, 6.5);
    if (rec.role === 'support' && (b.nades.flash || b.nades.smoke)) b.nadeCooldown = Math.min(b.nadeCooldown, 0.8);
    let stageIndex = path?.findIndex(p => p.c === checkpoint[0] && p.r === checkpoint[1]) ?? -1;
    if (stageIndex < 1 && path?.length >= 6) stageIndex = Math.max(1, path.length - 5);
    rec.stageIndex = stageIndex;
    // Synchronize staged lanes by travel distance, not spawn slot. All waits are bounded.
    rec.eta = (stageIndex < 0 ? (path?.length || 0) : stageIndex + 1) * TILE / (b.moveSpeed || 4.2);
    if (!lurk) slowest = Math.max(slowest, rec.eta);
  }
  for (let i = 0; i < roles.length; i++) {
    const rec = roles[i], b = rec.bot;
    const phaseDelay = tempo.staggers[Math.min(i, tempo.staggers.length - 1)];
    const sync = (kind === 'rush' || rec.role==='lurk') ? 0 : Math.max(0, Math.min(tempo.spread, (slowest - rec.eta) * 0.8));
    const wait = sync + phaseDelay;
    b.waitUntil = G.time + wait;
    b.stageIndex = kind === 'rush' || rec.role==='lurk' || rec.stageIndex < 0 ? -1 : rec.stageIndex;
    b.stageReleaseT = G.time + wait + rec.eta + (kind === 'split' ? 0.65 : 0.95);
    if (site === 'A' && kind === 'default' && rec.role === 'support' && rec.lane === 1 && !rec.fallback) {
      const short = lanes[1].at(-3), long = lanes[0].at(-3), longExit = lanes[0].at(-1);
      if (b.path.some(p => p.c === short[0] && p.r === short[1])) {
        b.shortSync = { short: short.slice(), long: long.slice(), longExit: longExit.slice(), longBend: lanes[0].at(-4).slice(),
          arrivedAt: null, releasedAt: null, reason: null };
      }
    }
  }
  return { kind, site, carrier: carrier?.id || (carrier?.isPlayer ? 'player' : null), roles: roles.map(r=>({
    id:r.bot.id, role:r.role, lane:r.lane, target:r.bot.goalTile.slice(),
    startIn:Math.round((r.bot.waitUntil-G.time)*100)/100, estimatedStage:Math.round(r.eta*100)/100, fallback:r.fallback
  })) };
}

function watchAttackLurk(other,hold) {
  const p=tileCenter(...hold), checkpoint=T_ROUTES[other][0].at(-3), q=tileCenter(...checkpoint);
  return yawTo(q.x-p.x,q.z-p.z);
}

function releaseAttackLurk(bot) {
  if (G.phase!=='live'||bot.tacticalRole!=='lurk'||bot.team!==TT||!bot.lurkReleaseT||G.time<bot.lurkReleaseT||bot.target) return;
  if (bomb.state!=='carried') return;
  const actual=G.tSite, next=T_HOLDS[actual].at(-1), route=botPathFrom(bot,next);
  bot.lurkReleaseT=0;
  if (!route?.length) return;
  setOrder(bot,route,next);
  bot.tacticalRole='flank';bot.routeSite=actual;
  bot.holdTile=next;bot.anchorTile=next.slice();bot.holdYaw=tacticalHoldYaw(actual,TT,next,2);
}
function assignDefenseOrders(team) {
  const shape = pick(['balanced','balanced','balanced','leanA','leanB','forward']);
  const n = team.length;
  const aCount = n === 4 ? (shape === 'leanA' ? 3 : shape === 'leanB' ? 1 : 2)
    : (shape === 'leanA' ? Math.min(3,n-1) : shape === 'leanB' ? Math.max(1,n-3) : (G.round % 2 ? Math.ceil(n/2) : Math.floor(n/2)));
  const available = team.slice(), roles = [];
  const reserve = n === 5 && (shape === 'balanced' || shape === 'forward');
  if (reserve) {
    const hold=[27,9], pt=tileCenter(...hold);
    const reserveScore=b=>Math.hypot(b.pos.x-pt.x,b.pos.z-pt.z)-(b.majorRole?.reserve || 0);
    available.sort((a,b)=>reserveScore(a)-reserveScore(b) || a.teamSlot-b.teamSlot);
    const b=available.shift();
    b.homeSite='MID'; b.holdIdx=0; b.holdTile=hold; b.anchorTile=hold.slice();
    b.holdYaw=0; b.holdT=12;
    b.tacticalRole='reserve'; b.tacticalLane=-1; b.routeSite='MID';
    b.pushUntil=0; b.pushTarget=null;
    setOrder(b,botPathFrom(b,hold),hold);
    roles.push({id:b.id,role:b.tacticalRole,site:'MID',target:hold.slice()});
  }
  for (const site of ['A','B']) {
    const count = reserve ? 2 : (site === 'A' ? aCount : n - aCount);
    for (let i=0; i<count; i++) {
      const slot = Math.min(i, CT_HOLDS[site].length - 1);
      const hold = CT_HOLDS[site][slot];
      const pt = tileCenter(...hold);
      const score = b => Math.hypot(b.pos.x-pt.x,b.pos.z-pt.z) -
        (i === 0 && (b.defuseKit || b.buyStyle === 'scope') ? 3.5 : 0) -
        (i === 0 ? b.majorRole?.anchor || 0 : 0);
      available.sort((a,b)=>score(a)-score(b) || a.teamSlot-b.teamSlot);
      const b = available.shift();
      if (!b) continue;
      b.homeSite = site; b.holdIdx = slot; b.holdTile = hold; b.anchorTile = hold.slice();
      b.holdYaw = tacticalHoldYaw(site, CT, hold, slot); b.holdT = rand(3.6, 7.5);
      b.tacticalRole = i === 0 ? 'anchor' : (shape === 'forward' && i === 1 ? 'scout' : 'rotator');
      b.tacticalLane = -1; b.routeSite = site;
      b.pushUntil = 0; b.pushTarget = null;
      setOrder(b, botPathFrom(b, hold), hold);
      if (b.tacticalRole === 'scout') {
        const watch = CT_WATCH[site], wp = tileCenter(...watch);
        b.pushUntil = G.time + 10;
        b.pushTarget = new THREE.Vector3(wp.x, 0, wp.z);
      }
      roles.push({id:b.id,role:b.tacticalRole,site,target:hold.slice()});
    }
  }
  return { kind:shape, roles };
}

function issueOrders() {
  const party = bots.filter(b => b.alive);
  const t = party.filter(b => b.team === TT), ct = party.filter(b => b.team === CT);
  const kind = attackPlayKind(t);
  G.tPlan = kind;
  G.attackOrders = assignAttackOrders(t, G.tSite, kind);
  G.defenseOrders = assignDefenseOrders(ct);
  G.ctSetup = G.defenseOrders.kind;
  G.ctTacticalContacts = Object.create(null);
  G.tTacticalContacts = Object.create(null);
  G.nextAttackSupport = 0;
  G.nextBotIntel = 0;
  G.nextCTPlanCheck = 0;
  G.botUtility = null;
  G.nextHumanBotContact = 0;
  G.humanAutoContact = null;
  for (const b of bots) { b.teamIntel = null; b.supportOrder = null; b.utilityCover = null; b.nextPanicUtility=0; }
}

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
  if (bot.teamIntel && bot.teamIntel.expires > G.time) return bot.teamIntel;
  return null;
}

// Only the observer publishes. The packet stores numbers rather than the target
// entity so a receiver cannot track its movement or weapon through smoke/cover.
function botContactKey(target) {
  return target?.id || (target?.isPlayer ? 'human' : target?.name);
}
function publishBotContact(observer,target,distance,source='bot') {
  if ((G.phase !== 'live' && G.phase !== 'planted') || !observer.alive ||
      G.time < (observer.flashUntil || 0) || !target.alive || target.isMemory ||
      observer.team === target.team) return;
  const board = observer.team === CT ? G.ctTacticalContacts : G.tTacticalContacts;
  const key = botContactKey(target);
  if (!board || !key) return;
  const previous = board[key];
  const observerNearby = previous && observer === previous.observer &&
    G.time-previous.seenAt < .22 && Math.hypot(previous.x-target.pos.x,previous.z-target.pos.z)<1.2;
  if (observerNearby && source!=='manual') return;
  const eye = new THREE.Vector3(observer.pos.x, observer.pos.y + (observer.isPlayer ? (observer.eye || 1.62) : 1.62-(observer.crouchK || 0)*.44), observer.pos.z);
  const dx = target.pos.x-eye.x, dy = target.pos.y+1.15-eye.y, dz = target.pos.z-eye.z;
  const d = Math.hypot(dx,dy,dz);
  if (d > .06 && rayWorld(eye,new THREE.Vector3(dx/d,dy/d,dz/d),d-.03)) return;
  const packet = Object.freeze({x:target.pos.x, y:target.pos.y, z:target.pos.z,
    seenAt:G.time, expires:G.time+2.1, observer, key, source,
    fromX:observer.pos.x, fromZ:observer.pos.z,
    carries:observer.team===CT && distance<=24 && bomb?.state==='carried' && bomb.carrier===target,
    site:plantSiteAt(target.pos.x,target.pos.z)});
  board[key]=packet;
  return packet;
}

// Local sight is independent of spectators, minimap data and ally observations.
function canReportHumanContact() {
  return !!player?.alive&&!G.cpuOnly&&G.state==='playing'&&!G.paused&&!G.buyOpen&&
    (G.phase==='live'||G.phase==='planted')&&G.flashTimer<=.2;
}
function findHumanContact(manual) {
  const yaw=(player.yaw||0)+(player.recoilY||0),pitch=(player.pitch||0)+(player.recoilP||0),cp=Math.cos(pitch);
  const fx=-Math.sin(yaw)*cp,fy=Math.sin(pitch),fz=-Math.cos(yaw)*cp;
  const from=new THREE.Vector3(player.pos.x,player.pos.y+(player.eye||1.62),player.pos.z);
  // Conservative central cone becomes narrower inside a scope instead of
  // reporting outside the lens. Z deliberately selects a tighter cone.
  const fov=typeof camera!=='undefined' ? (camera?.fov||75) : 75;
  const maxAngle=Math.min(manual?.36:.54,fov*Math.PI/360*.87);
  const minDot=Math.cos(maxAngle);
  let best=null,score=-Infinity;
  for (const b of bots) {
    if (!b.alive||b.team===player.team) continue;
    const dx=b.pos.x-from.x,dy=b.pos.y+1.15-from.y,dz=b.pos.z-from.z;
    const d=Math.hypot(dx,dy,dz);
    if (d<.08||d>42) continue;
    const dot=(dx*fx+dy*fy+dz*fz)/d;
    if (dot<minDot||!botSeenBy(b,player)||rayWorld(from,new THREE.Vector3(dx/d,dy/d,dz/d),d-.03)) continue;
    const rank=dot-d*.0012;
    if (rank>score) {score=rank;best={b,d};}
  }
  return best;
}
function reportHumanBotContact() {
  if (!canReportHumanContact()||G.time<(G.nextHumanBotContact||0)) return null;
  const best=findHumanContact(true);
  if (!best) return null;
  const p=publishBotContact(player,best.b,best.d,'manual');
  if (p) G.nextHumanBotContact=G.time+3.1;
  return p||null;
}
function updateHumanAutoContact() {
  if (!canReportHumanContact()) {
    // Preserve rate limits, but never let a blackout, buy menu or a dead
    // viewpoint count toward uninterrupted verification.
    if (G.humanAutoContact) G.humanAutoContact.key=null;
    return;
  }
  const state=G.humanAutoContact||={nextScan:0,nextIntel:0,nextVoice:0,lastSeen:-1,key:null,since:0,spokenKey:null};
  if (G.time<state.nextScan) return;
  state.nextScan=G.time+.07;
  const best=findHumanContact(false);
  const key=best&&botContactKey(best.b);
  if (!key) {
    state.key=null;
    if (G.time-state.lastSeen>.55) state.spokenKey=null;
    return;
  }
  if (G.time-state.lastSeen>.55) state.spokenKey=null;
  if (state.key!==key||G.time-state.lastSeen>.16) {state.key=key;state.since=G.time;}
  state.lastSeen=G.time;
  if (G.time-state.since<.22||G.time<state.nextIntel) return;
  const sight=publishBotContact(player,best.b,best.d,'automatic');
  if (!sight) return;
  state.nextIntel=G.time+1.35;
  if (G.time>=state.nextVoice&&key!==state.spokenKey&&typeof TeamRadio!=='undefined') {
    state.spokenKey=key;
    state.nextVoice=G.time+12;
    TeamRadio.event('playerContact',{sight,automatic:true,valid:()=>{
      if (!canReportHumanContact()||G.humanAutoContact!==state||state.key!==key||
          G.time-state.lastSeen>.16) return false;
      const still=findHumanContact(false);
      return !!still&&botContactKey(still.b)===key;
    }});
  }
}

function dispatchBotIntel() {
  for (const [side, board] of [[CT,G.ctTacticalContacts],[TT,G.tTacticalContacts]]) {
    if (!board) continue;
    for (const [key,p] of Object.entries(board)) if (G.time >= p.expires) delete board[key];
    for (const b of bots) {
      if (!b.alive || b.team!==side || G.time<(b.flashUntil||0)) continue;
      let best=null, nearest=22;
      for (const p of Object.values(board)) {
        if (p.observer===b) continue;
        const d = Math.hypot(p.x-b.pos.x,p.z-b.pos.z);
        if (d < nearest) { nearest=d; best=p; }
      }
      // Solo anchors can acknowledge nearby contact, but cannot have their
      // crossfire yaw pulled off the site by a remote teammate report.
      b.teamIntel = b.tacticalRole==='anchor' ? null : best;
      // Nearby radio recipients ready their peripheral vision, but never get
      // the observer's own sight memory or a target that could trigger fire.
      if (b.teamIntel && best.seenAt+1.25>G.time &&
          Math.hypot(best.fromX-b.pos.x,best.fromZ-b.pos.z)<16) {
        b.alertT=Math.max(b.alertT||0,best.seenAt+1.25);
      }
    }
  }
}
function announceBotTeamOrder(bot, action, site, order, valid) {
  if (typeof TeamRadio !== 'undefined') TeamRadio.event('aiOrder',{
    team:bot.team,action,site,speaker:bot,valid:()=>bot.alive&&G.phase==='live'&&valid(bot,order)
  });
}

function updateAttackSupport() {
  if (G.phase !== 'live' || G.time < (G.nextAttackSupport || 0)) return;
  G.nextAttackSupport = G.time + .45;
  for (const bot of bots) {
    const order=bot.supportOrder;
    if (!order) continue;
    if (!bot.alive || bot.goalTile!==order.tile || bomb?.state==='planted' ||
        bomb?.carrier===bot || bomb?.retriever===bot) {
      bot.supportOrder=null;continue;
    }
    if ((G.time < order.until && bomb?.state==='carried') || bot.target || G.time<(bot.flashUntil||0)) return;
    if (order.originalGoal) {
      const path=botPathFrom(bot,order.originalGoal);
      if (path) {
        setOrder(bot,path,order.originalGoal);
        bot.holdYaw=order.originalYaw;
        announceBotTeamOrder(bot,'return',bot.routeSite,order.originalGoal,(b,t)=>b.goalTile===t);
      }
    }
    bot.supportOrder=null;
    G.nextAttackSupport=G.time+2;
    return;
  }
  if (bomb?.state!=='carried' || G.phaseTime<=10) return;
  const reports=Object.values(G.tTacticalContacts||{}).filter(p=>p.observer?.alive&&G.time-p.seenAt<.85);
  let choice=null;
  for (const p of reports) {
    const lead=p.observer;
    if (lead.team!==TT || !['entry','splitLead','carrier','trade','support','escort','rear'].includes(lead.tacticalRole) ||
        G.time<(lead.flashUntil||0) || !lead.target || lead.target.isMemory || p.key!==botContactKey(lead.target) || lead.tacticalLane<0) continue;
    const dx=p.x-lead.pos.x,dz=p.z-lead.pos.z,d=Math.hypot(dx,dz);
    if (d<5 || d>25) continue;
    const ux=dx/d,uz=dz/d;
    for (const b of bots) {
      if (!b.alive || b===lead || b.team!==TT || !['support','trade','escort','rear'].includes(b.tacticalRole) ||
          b.tacticalLane!==lead.tacticalLane || b.routeSite!==lead.routeSite || b===bomb.carrier ||
          b.target || b.planting || b.defusing || G.time<(b.flashUntil||0) || G.time<(b.disengageUntil||0) ||
          !b.goalTile || (b.state!=='hold'&&b.state!=='move') || G.time<(b.waitUntil||0) ||
          (b.stageIndex>=0&&G.time<b.stageReleaseT) ||
          (b.ammoMag|0)+(b.ammoReserve|0)<=0 || Math.hypot(b.pos.x-lead.pos.x,b.pos.z-lead.pos.z)>14) continue;
      // Both shoulders are considered; place the partner outside the lead's
      // firing line and reject spots already held, unreachable or behind cover.
      for (const side of [-1,1]) {
        const target=worldToTile(lead.pos.x-ux*2-uz*3*side,lead.pos.z-uz*2+ux*3*side);
        const tile=[target.c,target.r], point=tileCenter(...tile);
        const offset=Math.abs((point.x-lead.pos.x)*uz-(point.z-lead.pos.z)*ux);
        if (offset<1.65 || isBlocked(...tile) || circleBlocked(point.x,point.z,.43) ||
            !losClear(point.x,point.z,p.x,p.z) ||
            tileOccupiedByAlly(b,...tile) ||
            bots.some(a=>a!==b&&a.alive&&a.team===TT&&a.goalTile?.[0]===tile[0]&&a.goalTile?.[1]===tile[1])) continue;
        const path=botPathFrom(b,tile), distance=Math.hypot(b.pos.x-point.x,b.pos.z-point.z);
        if (!path || path.length>8 || distance<1.2) continue;
        const score=path.length+(b.tacticalRole==='support'?0:1);
        if (!choice || score<choice.score) choice={b,tile,path,p,point,score};
      }
    }
  }
  if (!choice) return;
  const {b,tile,path,p,point}=choice;
  const order={tile,originalGoal:b.goalTile,originalYaw:b.holdYaw,until:G.time+6.2};
  setOrder(b,path,tile);
  b.supportOrder=order;
  b.holdYaw=yawTo(p.x-point.x,p.z-point.z);
  b.holdT=7;
  announceBotTeamOrder(b,'support',b.routeSite,order,(o,r)=>o.supportOrder===r&&o.goalTile===r.tile&&G.time<r.until);
}

/* ---------------- bot perception & combat ---------------- */
function botDifficulty() {
  return Object.hasOwn(DIFFICULTY, G.difficulty) ? DIFFICULTY[G.difficulty] : DIFFICULTY.normal;
}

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
    publishBotContact(bot,e,dist);
    let score = dist;
    if (bot.target === e) score *= 0.72;
    if (score < bestScore) { bestScore = score; best = e; }
  };
  if (player.alive && player.team !== bot.team) consider(player);
  for (const b of bots) if (b.alive && b.team !== bot.team) consider(b);
  bot.throughSmoke = false;
  if (best) {
    if (bot.target !== best) {
      const diff = botDifficulty();
      const preAim = !bot.moving && (bot.state==='hold' || bot.state==='retake_hold') &&
        Math.abs(angDiff(bot.yaw,yawTo(best.pos.x-bot.pos.x,best.pos.z-bot.pos.z))) < 0.38;
      bot.reactT = diff.reaction * rand(0.85, 1.3) * (preAim ? 0.60 : 1);
      bot.aimTime = preAim ? 0.18 : 0; bot.burstLeft = 0; bot.burstPause = rand(0.05, 0.2);
      bot.target = best;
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
            const skill = botDifficulty().skill ?? 0.8;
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
  if (bot.reloading || !def || bot.ammoMag >= def.mag || bot.ammoReserve < def.mag) return;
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

// Collect short-lived bids before selecting a single announced throw per side.
// Utility locations never follow an opponent after the proposal.
const BOT_UTILITY_TYPES=Object.freeze({
  smoke:{radius:4.2,repeat:3.5,fuse:1.6,safe:1.4},
  flash:{radius:5,repeat:2.55,fuse:1.45,safe:4.8},
  he:{radius:5.5,repeat:2.3,fuse:1.7,safe:6.5},
  molotov:{radius:4.8,repeat:3.3,fuse:1.3,safe:4.5}
});
const BOT_UTILITY_PRIORITY=Object.freeze({personal:9,retake:8,deny:7,entry:6,postPlant:5,contact:3});
function botUtilityBoard(team) {
  if (!G.botUtility) G.botUtility=Object.create(null);
  return G.botUtility[team] ||= {bids:[],reservation:null,committed:[],batchAt:0,nextThrowAt:0};
}
function botUtilityClash(board,order) {
  const {type,point}=order, spec=BOT_UTILITY_TYPES[type];
  const near=(o,r)=>Math.hypot(o.x-point.x,o.z-point.z)<r;
  if (board.committed.some(x=>x.type===type&&x.until>G.time&&near(x,spec.radius))) return true;
  if ((type==='smoke'||type==='molotov')&&smokeCovers(point.x,point.z,type==='smoke'?2.6:2.2)) return true;
  if (type==='molotov'&&typeof fireAt==='function'&&fireAt(point.x,point.z)) return true;
  if (order.reason!=='personal'&&(type==='smoke'||type==='molotov')&&
      board.committed.some(x=>x.type===(type==='smoke'?'molotov':'smoke')&&x.flightUntil>G.time&&near(x,3.8))) return true;
  return false;
}
function botUtilityEligible(order) {
  const {bot,type,point,reason}=order;
  if (G.phase!==order.phase || !bot.alive || bot.planting || bot.defusing ||
      ['plant','defuse','pickup','loot'].includes(bot.state) || G.time<(bot.flashUntil||0) ||
      bot.throwT>0 || G.time<(bot.nadeCooldown||0) || !(bot.nades?.[type]>0) || G.time>order.expires ||
      Math.hypot(bot.pos.x-order.fromX,bot.pos.z-order.fromZ)>4.1) return false;
  const dist=Math.hypot(bot.pos.x-point.x,bot.pos.z-point.z);
  if (dist<2.6||dist>28) return false;
  if (reason==='entry'&&(G.phase!=='live'||bot.planUtilityUsed||bot.routeSite!==order.site||
                         bot.target?.alive&&!bot.target.isMemory)) return false;
  if ((reason==='deny'||reason==='retake'||reason==='postPlant') &&
      (bomb?.state!=='planted'||Math.hypot(bomb.pos.x-point.x,bomb.pos.z-point.z)>2)) return false;
  if (reason==='retake'&&(!bot.retakeDefuser||bomb.timer<(bot.defuseKit?5.3:10.3))) return false;
  if (reason==='contact' && bot.target?.alive && !bot.target.isMemory &&
      Math.hypot(bot.target.pos.x-point.x,bot.target.pos.z-point.z)>5.5) return false;
  const safe=BOT_UTILITY_TYPES[type].safe;
  return reason==='personal'||![player,...bots].some(a=>a && a!==bot && a.alive && a.team===bot.team &&
        Math.hypot(a.pos.x-point.x,a.pos.z-point.z)<safe);
}
function commitBotUtility(board,order) {
  const {bot,type,point,t,err,onThrown}=order;
  if (!botUtilityEligible(order)||botUtilityClash(board,order)||!botThrowSetup(bot,type,point,t,err)) return false;
  const spec=BOT_UTILITY_TYPES[type];
  board.committed.push({type,x:point.x,z:point.z,until:G.time+spec.repeat,flightUntil:G.time+spec.fuse,at:G.time,speaker:bot.name});
  board.nextThrowAt=Math.max(board.nextThrowAt,G.time+.48);
  order.didThrow=true;
  order.releaseAt=G.time+spec.fuse+(type==='smoke'?.2:.06);
  if (onThrown) onThrown();
  return true;
}
function requestBotUtility(bot,type,aim,t,err,reason='contact',onThrown,sourceExpires=Infinity) {
  if ((G.phase!=='live'&&G.phase!=='planted') || !Object.hasOwn(BOT_UTILITY_TYPES,type) ||
      !Number.isFinite(aim?.x) || !Number.isFinite(aim?.z)) return false;
  const board=botUtilityBoard(bot.team);
  const order={bot,type,point:Object.freeze({x:aim.x,y:aim.y||0,z:aim.z}),t,err,reason,onThrown,
    phase:G.phase,expires:Math.min(G.time+2.25,sourceExpires),fromX:bot.pos.x,fromZ:bot.pos.z,site:bot.routeSite,didThrow:false,cancelled:false,releaseAt:0};
  if (!botUtilityEligible(order)||botUtilityClash(board,order)) return false;
  // The immediate escape smoke may skip the team's reservation, but not duplicate an existing cloud.
  if (reason==='personal') return commitBotUtility(board,order);
  if (reason==='retake' && board.reservation && board.reservation.reason!=='retake') {
    board.reservation.cancelled=true;
    board.reservation=null;
  }
  if (board.reservation?.bot===bot || board.bids.some(x=>x.bot===bot)) return false;
  if (!board.bids.length) board.batchAt=G.time+.16;
  board.bids.push(order);
  return true;
}
function updateBotUtility() {
  if (!G.botUtility || (G.phase!=='live'&&G.phase!=='planted')) return;
  for (const team of [CT,TT]) {
    const board=G.botUtility[team];
    if (!board || (!board.reservation&&!board.bids.length&&!board.committed.length)) continue;
    if (board.committed.length) board.committed=board.committed.filter(x=>x.until>G.time);
    if (board.bids.length) board.bids=board.bids.filter(x=>botUtilityEligible(x)&&!botUtilityClash(board,x));
    const reserved=board.reservation;
    if (reserved) {
      if (!botUtilityEligible(reserved)||botUtilityClash(board,reserved)) {
        reserved.cancelled=true;
        board.reservation=null;
      } else if (G.time>=reserved.launchAt && (reserved.reason==='retake'||G.time>=board.nextThrowAt)) {
        board.reservation=null;
        if (!commitBotUtility(board,reserved)) reserved.cancelled=true;
        else board.bids=board.bids.filter(x=>!botUtilityClash(board,x));
      }
    }
    if (board.reservation||!board.bids.length||G.time<board.batchAt) continue;
    const rank=o=>BOT_UTILITY_PRIORITY[o.reason]*10-Math.hypot(o.fromX-o.point.x,o.fromZ-o.point.z)*.20+
      (o.bot.tacticalRole==='support'||o.bot.buyStyle==='utility'?1:0);
    board.bids.sort((a,b)=>rank(b)-rank(a)||(a.bot.teamSlot||0)-(b.bot.teamSlot||0));
    const order=board.bids[0];
    if (G.time<board.nextThrowAt&&order.reason!=='retake') continue;
    board.bids.shift();
    order.launchAt=G.time+(order.reason==='retake'?.4:.68);
    board.reservation=order;
    if (order.reason==='entry'&&(order.type==='flash'||order.type==='smoke')) {
      for (const ally of bots) {
        if (ally===order.bot||!ally.alive||ally.team!==team||ally.routeSite!==order.site||
            ally.tacticalLane!==order.bot.tacticalLane||ally.target||
            Math.hypot(ally.pos.x-order.fromX,ally.pos.z-order.fromZ)>12) continue;
        ally.utilityCover=order;
      }
    }
    if (typeof TeamRadio!=='undefined') TeamRadio.event('utilityOrder',{
      team,action:order.type,speaker:order.bot,
      valid:()=>board.reservation===order&&botUtilityEligible(order)&&!botUtilityClash(board,order)
    });
  }
}

function botThrowSetup(bot, type, aim, t, err) {
  bot.nades[type]--;
  bot.nadeCooldown = rand(5.0, 10.0);
  bot.throwT = 0.35;
  bot.throwKind = type;
  bot.burstLeft = 0;
  bot.burstPause = rand(0.5, 0.8);
  bot.nextFire = Math.max(bot.nextFire, G.time + 0.7);
  bot.aimTime = Math.min(bot.aimTime, 0.3);
  const fuse = type === 'he' ? 1.7 : (type === 'flash' ? 1.45 : (type === 'molotov' ? 1.3 : 1.6));
  const fx = -Math.sin(bot.yaw), fz = -Math.cos(bot.yaw);
  const sx2 = Math.cos(bot.yaw), sz2 = -Math.sin(bot.yaw);
  const origin = new THREE.Vector3(bot.pos.x + fx * 0.42 + sx2 * 0.2, bot.pos.y + 1.42, bot.pos.z + fz * 0.42 + sz2 * 0.2);
  // skill-scaled aim jitter first, then a bounce-compensated lob so the grenade really comes to rest on the aim point
  const ax = aim.x + rand(-1, 1) * (err || 0), az = aim.z + rand(-1, 1) * (err || 0);
  const plan = botLobPlan(origin, ax, az, fuse);
  launchGrenade(bot, type, origin, new THREE.Vector3(plan.vx, plan.vy, plan.vz));
  Sound.pinPull();
  return true;
}

function botConsiderGrenade(bot, target) {
  if (!bot || !bot.nades || G.time<(bot.flashUntil||0)) return false;
  if (target?.isMemory) return false; // smoke-memory spray is not a utility cue.
  if (G.time < (bot.nadeCooldown || 0)) return false;
  if (bot.throwT > 0 || bot.planting || bot.state === 'plant' || bot.state === 'defuse') return false;
  if (target && (!target.alive || !botSeenBy(target,bot))) target=null;
  const board=G.botUtility?.[bot.team];
  const utilityPending=board?.reservation?.bot===bot || board?.bids.some(x=>x.bot===bot);
  const n=bot.nades;
  const hasHe=(n.he|0)>0,hasFlash=(n.flash|0)>0,hasSmoke=(n.smoke|0)>0,hasMolt=(n.molotov|0)>0;
  const skill=botDifficulty().skill??.82;
  // Urgent escape smoke is evaluated independently of the voluntary bid/roll clock.
  if (hasSmoke && target && bot.health<=50 && G.time-(bot.lastHitT??-10)<1.7 &&
      G.time>=(bot.nextPanicUtility||0)) {
    const dd=Math.hypot(target.pos.x-bot.pos.x,target.pos.z-bot.pos.z);
    if (dd>10&&dd<30) {
      bot.nextPanicUtility=G.time+.8;
      const x=bot.pos.x+(target.pos.x-bot.pos.x)*.42,z=bot.pos.z+(target.pos.z-bot.pos.z)*.42;
      if (Math.random()<.45+.3*skill && requestBotUtility(bot,'smoke',{x,z,y:.12},clamp(dd*.42/13,.35,.95),.5,'personal',
          ()=>{bot.retreatUntil=G.time+3;bot.retreatFrom={x:target.pos.x,z:target.pos.z};})) return true;
    }
  }
  if ((utilityPending && !bot.retakeDefuser) || G.time-(bot.lastNadeRoll??-10)<1.2) return false;
  bot.lastNadeRoll=G.time;
  if (!hasHe&&!hasFlash&&!hasSmoke&&!hasMolt) {bot.nadeCooldown=999;return false;}
  const errScale = 1.55 - skill;
  const distTo = (x, z) => Math.hypot(x - bot.pos.x, z - bot.pos.z);
  const allyNear = (x, z, r) => {
    if (player.alive && player.team === bot.team && Math.hypot(player.pos.x - x, player.pos.z - z) < r) return true;
    for (const a of bots) if (a !== bot && a.alive && a.team === bot.team && Math.hypot(a.pos.x - x, a.pos.z - z) < r) return true;
    return false;
  };
  const smokeOver = (x, z, r) => smokes.some(sm => Math.hypot(sm.pos.x - x, sm.pos.z - z) < r);

  // A support-role T spends one planned utility at the entry checkpoint. This is a finite,
  // map-tagged cue, not a shot at a hidden opponent, and never changes a living carrier's goal.
  if (bot.team === TT && G.phase === 'live' && bot.tacticalRole === 'support' &&
      !bot.planUtilityUsed && bot.routeSite && bot.stageIndex >= 0 &&
      bot.pathIdx + 1 >= bot.stageIndex && !target) {
    const lane = T_ROUTES[bot.routeSite][bot.tacticalLane] || T_ROUTES[bot.routeSite][0];
    const point = tileCenter(...lane[lane.length - 1]);
    const site = tileCenter(...PLANT_TILES[bot.routeSite]);
    const dx = site.x - point.x, dz = site.z - point.z, len = Math.hypot(dx,dz) || 1;
    const x = point.x + dx/len*2.5, z = point.z + dz/len*2.5, d = distTo(x,z);
    if (d > 5 && d < 19 && losClear(bot.pos.x,bot.pos.z,x,z,true) && !allyNear(x,z,hasSmoke ? 1.4 : 6)) {
      const type = hasSmoke && !smokeOver(x,z,2.6) ? 'smoke' : (hasFlash && !allyNear(x,z,6) ? 'flash' : '');
      if (type) {
        if (requestBotUtility(bot,type,{x,z,y:0.13},clamp(d/13,0.45,1.25),0.32*errScale,'entry',
          ()=>{bot.planUtilityUsed=true;})) return true;
      }
    }
  }

  // 1) SMOKE — CT retake: smoke the bomb so the defuse is hidden; T post-plant: smoke the bomb to blind the retake
  if (hasSmoke && bomb && bomb.state === 'planted') {
    const db = distTo(bomb.pos.x, bomb.pos.z);
    if (bot.team === CT && bot.retakeDefuser && db > 3.0 && db < 19 && !smokeOver(bomb.pos.x, bomb.pos.z, 3.0)) {
      if (Math.random() < 0.55 + 0.35 * skill) {
        if (requestBotUtility(bot,'smoke',{x:bomb.pos.x,z:bomb.pos.z,y:.12},clamp(db/13,.45,1.25),clamp(db*.05,.3,1.1)*errScale,'retake')) return true;
      }
    }
    if (bot.team === TT && bot.postPlant && !bot.target && db > 3.2 && db < 15 && !smokeOver(bomb.pos.x, bomb.pos.z, 3.0)) {
      if (Math.random() < 0.28 + 0.2 * skill) {
        if (requestBotUtility(bot,'smoke',{x:bomb.pos.x,z:bomb.pos.z,y:.12},clamp(db/13,.45,1.2),clamp(db*.06,.3,.9)*errScale,'postPlant')) return true;
      }
    }
  }

  // 2) HE — T defenders grenade a CT who is defusing the bomb ("手雷逼拆")
  if (hasHe && bot.team === TT && bomb && bomb.state === 'planted') {
    const heardDefuse = G.time < (bot.heardDefuseUntil || 0);
    const dd = distTo(bomb.pos.x, bomb.pos.z);
    if (heardDefuse && dd > 7.5 && dd < 27 && !allyNear(bomb.pos.x, bomb.pos.z, 6.5) &&
      Math.random() < 0.45 + 0.35 * skill) {
      if (requestBotUtility(bot,'he',{x:bomb.pos.x,z:bomb.pos.z,y:.16},clamp(dd/12.5,.5,1.55),clamp(dd*.045,.3,1)*errScale,'deny')) return true;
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
      if (requestBotUtility(bot,'molotov',{x:tx,z:tz,y:.1},clamp(dd/13,.45,1.1),clamp(dd*.04,.25,.9)*errScale,'deny')) return true;
    }
  }

  if (utilityPending) return false;

  // 4) FLASH — blind an angle before pushing: visible target, or a called-out / last-known enemy when attacking or retaking
  if (hasFlash) {
    let fx=0,fz=0,fd=0,push=false,sourceExpires=Infinity;
    if (target && target.alive) {
      fd = distTo(target.pos.x, target.pos.z);
      if (fd >= 9 && fd <= 26) { fx = target.pos.x; fz = target.pos.z; push = true; }
    } else {
      const own=G.time<(bot.alertT||0)&&G.time-(bot.lastSeenT??-10)<3.5 ? bot.lastSeenPos : null;
      const shared=bot.teamIntel?.expires>G.time&&bot.tacticalRole==='support'?bot.teamIntel:null;
      const cue=own||shared;
      fd=cue?distTo(cue.x,cue.z):0;
      if (fd >= 8 && fd <= 24) {
        fx=cue.x;fz=cue.z;
        if (cue===shared) sourceExpires=shared.expires;
        push = bot.team === TT || !!bot.retakeDefuser || bot.state === 'retake_move';
      }
    }
    if (fd >= 8 && push && !allyNear(fx,fz,4.8) && Math.random() < 0.26 + 0.18 * skill) {
      const err = clamp(fd * 0.05, 0.35, 1.4) * errScale;
      if (requestBotUtility(bot,'flash',{x:fx,z:fz,y:.55},clamp(fd/13,.5,1.42),err,'contact',
        ()=>{bot.pushUntil=G.time+2.7;bot.pushTarget={x:fx,z:fz};},sourceExpires)) return true;
    }
  }

  // 5) HE — visible target, or a last-known position behind cover (10–26 m, clear of teammates)
  if (hasHe) {
    let ax = 0, az = 0, ad = 0;
    if (target && target.alive) {
      ad = distTo(target.pos.x, target.pos.z);
      if (ad >= 7.5 && ad <= 27) { ax = target.pos.x; az = target.pos.z; } else ad = 0;
    } else if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 4.0) {
      ad = distTo(bot.lastSeenPos.x, bot.lastSeenPos.z);
      if (ad >= 10 && ad <= 26) { ax = bot.lastSeenPos.x; az = bot.lastSeenPos.z; } else ad = 0;
    }
    if (ad > 0 && !allyNear(ax, az, 6.5) && Math.random() < 0.3 + 0.2 * skill) {
      if (requestBotUtility(bot,'he',{x:ax,z:az,y:.16},clamp(ad/12.5,.5,1.55),clamp(ad*.05,.35,1.4)*errScale)) return true;
    }
  }

  // 6) MOLOTOV — area denial on a visible / last-known enemy position (nobody from our squad near the landing spot)
  if (hasMolt) {
    let mx = 0, mz = 0, md = 0;
    if (target && target.alive) {
      md = distTo(target.pos.x, target.pos.z);
      if (md >= 8 && md <= 24) { mx = target.pos.x; mz = target.pos.z; } else md = 0;
    } else if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 4.0) {
      md = distTo(bot.lastSeenPos.x, bot.lastSeenPos.z);
      if (md >= 10 && md <= 24) { mx = bot.lastSeenPos.x; mz = bot.lastSeenPos.z; } else md = 0;
    }
    if (md > 0 && !allyNear(mx, mz, 4.5) && Math.random() < 0.24 + 0.14 * skill) {
      if (requestBotUtility(bot,'molotov',{x:mx,z:mz,y:.1},clamp(md/13,.45,1.1),clamp(md*.045,.3,1.2)*errScale)) return true;
    }
  }
  return false;
}

function botLineBlockedByAlly(bot, target) {
  const dx = target.pos.x - bot.pos.x, dz = target.pos.z - bot.pos.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.25) return false;
  const ux = dx / length, uz = dz / length;
  const blocks = a => {
    if (a === bot || !a.alive || a.team !== bot.team) return false;
    const ax = a.pos.x - bot.pos.x, az = a.pos.z - bot.pos.z;
    const along = ax * ux + az * uz;
    return along > 0.06 && along < length && Math.abs(ax * uz - az * ux) < 0.54;
  };
  return blocks(player) || bots.some(blocks);
}

function botAccuracy(bot, target, diff, dist) {
  let acc = diff.aim * clamp(1.12 - dist / 55, 0.40, 1.08) * 0.84;
  const speed = Math.max(0, target.speedNow ?? (target.moving ? 4.2 : 0));
  acc *= clamp(1 - speed * 0.044, 0.62, 1);
  if (target.crouchK > 0.5) acc *= 0.86;
  if (target.onGround === false) acc *= 0.70;
  if (bot.moving) acc *= 0.54;
  if (bot.strafeMoving) acc *= 0.75;
  if (bot.crouchK > 0.5) acc *= 1.12;
  if (bot.throughSmoke) acc *= 0.45;
  acc *= 0.50 + 0.50 * Math.min(1, bot.aimTime / 0.85);
  if (dist > 28) acc *= 0.82;
  const weapon=WEAPONS[bot.weapon];
  // The probability model still respects the actual equipped gun: at range,
  // a wider base cone covers more screen than a tight one, for either faction.
  if (weapon?.spread) acc *= 1 + (clamp(0.007 / weapon.spread,0.58,1.52)-1) * clamp((dist-5)/21,0,1);
  return acc;
}

function botShotAimY(target) { return target.isPlayer ? (target.eye + target.pos.y - 0.12) : (target.pos.y || 0) + 1.22; }

function botTraceSegment(from, to) {
  const dx=to.x-from.x, dy=to.y-from.y, dz=to.z-from.z;
  const length=Math.hypot(dx,dy,dz);
  if (length<=0.01 || !Number.isFinite(length)) return null;
  return rayWorld(from,new THREE.Vector3(dx/length,dy/length,dz/length),length);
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
  // Don't treat the human as transparent, and don't stop checking before the end of the shot.
  if (botLineBlockedByAlly(bot, target)) {
    bot.nextFire = G.time + 0.15;
    bot.burstPause = Math.max(bot.burstPause, 0.3);
    bot.clearLineUntil = G.time + 0.38; // stay standing so our existing burst sidestep can clear the lane
    return;
  }
  if (bot.burstLeft <= 0) {
    const diff = botDifficulty();
    bot.burstLeft = randInt(diff.burstMin, diff.burstMax);
  }
  bot.ammoMag--;
  bot.burstLeft--;
  bot.nextFire = G.time + 60 / def.rpm;
  if (bot.burstLeft <= 0) {
    const diff = botDifficulty();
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
  const eye = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.62 - (bot.crouchK || 0) * 0.44, bot.pos.z);
  const muzzle = new THREE.Vector3(bot.pos.x + fx * 0.92 + rx * 0.19, eye.y - 0.30, bot.pos.z + fz * 0.92 + rz * 0.19);
  const tracerStart = botTraceSegment(eye,muzzle) ? eye : muzzle;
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
  const diff = botDifficulty();
  const dist = Math.hypot(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
  const acc = clamp(botAccuracy(bot, target, diff, dist), 0.03, 0.8);
  const hit = Math.random() < acc;
  const aimY = botShotAimY(target);
  const endPoint = new THREE.Vector3(target.pos.x, aimY, target.pos.z);
  // a memory spray only hurts a real enemy who is actually standing at the remembered spot
  let victim = target;
  if (target.isMemory) {
    victim = null;
    let nearest = 1.0;
    for (let i=-1;i<bots.length;i++) {
      const e=i<0 ? player : bots[i];
      if (!e || !e.alive || e.team===bot.team) continue;
      const d=Math.hypot(e.pos.x-target.pos.x,e.pos.z-target.pos.z);
      if (d<nearest && losClear(bot.pos.x,bot.pos.z,e.pos.x,e.pos.z,true)) { nearest=d; victim=e; }
    }
  }
  const cover = hit && victim ? botTraceSegment(eye,endPoint) : null;
  const memoryBlocked = hit && victim && target.isMemory && !cover &&
    botTraceSegment(eye,new THREE.Vector3(victim.pos.x,botShotAimY(victim),victim.pos.z));
  const tracerStyle=weaponTracerStyle(bot,bot.weapon,G.time);
  if (hit && victim && !cover && !memoryBlocked) {
    let zone = 'body';
    const r = Math.random();
    const headChance = 0.045 + 0.075 * Math.min(1, bot.aimTime / 1.2);
    if (r < headChance) zone = 'head';
    else if (r < headChance + 0.2) zone = 'legs';
    const dmgMult = def.id === "awp" ? 1 : diff.dmg;
    const falloff = weaponRangeDamage(def, dist, .70);
    const raw = def.damage * dmgMult * falloff * (def.id === "awp" ? 1 : rand(0.92, 1.06));
    const flags = {
      smokeKill: smokes.length > 0 && smokeBlocksSeg(bot.pos.x, bot.pos.z, victim.pos.x, victim.pos.z),
      blindShooter: G.time < (bot.flashUntil || 0)
    };
    applyDamage(victim, raw, zone, bot, def.id, flags);
    const visibleEnd=botBodyFollowThrough(bot,victim,def,eye,endPoint,raw,dist,flags.blindShooter);
    const muzzleCover=tracerStart===eye?null:botTraceSegment(muzzle,visibleEnd);
    if(tracerStyle)spawnTracer(muzzleCover?eye:tracerStart,visibleEnd,0xffd49a,.07,tracerStyle);
  } else {
    // miss: whiz past target
    const side = rand(-1, 1) > 0 ? 1 : -1;
    const off = rand(0.55, 2.0);
    endPoint.x += rx * side * off + rand(-0.4, 0.4);
    endPoint.z += rz * side * off + rand(-0.4, 0.4);
    endPoint.y += rand(-0.7, 1.0);
    const blocked = cover || botTraceSegment(eye,endPoint);
    if (blocked) endPoint.copy(blocked.point);
    const muzzleCover = tracerStart === eye ? null : botTraceSegment(muzzle,endPoint);
    if(tracerStyle)spawnTracer(muzzleCover ? eye : tracerStart,muzzleCover ? muzzleCover.point : endPoint,0xffd49a,.07,tracerStyle);
    if (!blocked && !muzzleCover && victim && victim.isPlayer && off < 1.2) {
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
    const siteKey = bot.team === CT ? (bot.homeSite || (anchor[0] < GW / 2 ? 'B' : 'A')) : G.tSite;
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
  const dry = (bot.ammoMag | 0) + (bot.ammoReserve | 0) <= 0;                            // out of ammo → any gun is worth a lot
  const lowAmmo = (bot.ammoMag | 0) <= Math.ceil(((cur && cur.mag) || 10) * 0.2);
  const anchor = bot.anchorTile || bot.holdTile;
  const apos = anchor ? tileCenter(anchor[0], anchor[1]) : bot.pos;
  const greed = bot.lootGreed === undefined ? 0.6 : bot.lootGreed;
  const thr = 95 - 60 * greed;                                                     // pickier bots need a clearly better deal
  let best = null, bs = 0;
  for (const p of pickups) {
    if (G.time < p.readyAt) continue;
    const d = Math.hypot(p.x - bot.pos.x, p.z - bot.pos.z);
    if (d > 11) continue;
    if (typeof fireAt === 'function' && fireAt(p.x, p.z)) continue;                // not running into flames for a gun
    if (bot.postPlant && bomb && bomb.state === 'planted' && Math.hypot(p.x - bomb.pos.x, p.z - bomb.pos.z) > 9) continue;   // post-plant: stay near the C4
    if (Math.hypot(p.x - apos.x, p.z - apos.z) > 13) continue;                      // don't abandon the post
    if (bot.lastSeenPos && G.time - (bot.lastSeenT || -10) < 3.5 && Math.hypot(p.x - bot.lastSeenPos.x, p.z - bot.lastSeenPos.z) < 10) continue;  // freshly called-out spot: too hot
    let score = 0;
    if (p.kind === 'weapon') {
      const w = WEAPONS[p.weaponId];
      if (!w || w.kind !== 'gun') continue;
      if (cur && w.id === cur.id && !dry) continue;
      const gain = (w.price || 0) - curPrice;
      const clutchRifle = bot.clutchSwapWanted && cur && cur.scope && !w.scope && w.slot === 'primary' && (w.price || 0) >= 1800;
      if ((!dry && gain <= 0 && !clutchRifle) || (p.ammo && (p.ammo.mag | 0) + (p.ammo.reserve | 0) <= 0)) continue;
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
  if (!p || pickups.indexOf(p) < 0 || G.time < p.readyAt) return false;
  if (p.kind === 'weapon') {
    const w = WEAPONS[p.weaponId];
    if (!w) return false;
    const oldId = bot.weapon, oldMag = bot.ammoMag, oldReserve = bot.ammoReserve;
    const incomingMag = p.ammo ? Math.max(0, Math.min(w.mag, p.ammo.mag | 0)) : w.mag;
    const incomingReserve = p.ammo ? Math.max(0, p.ammo.reserve | 0) : (w.reserve || 0);
    if (oldId === p.weaponId && typeof shouldSwapSameGun === 'function' &&
        !shouldSwapSameGun(w,oldMag,oldReserve,incomingMag,incomingReserve)) return false;
    bot.weapon = p.weaponId;
    bot.ammoMag = incomingMag; bot.ammoReserve = incomingReserve;
    bot.reloading = false; bot.reloadT = 0;
    replaceBotGun(bot, p.weaponId);
    bot.lootedGun = true;        // keep this gun into the next round
    removePickupFromWorld(p);
    // the old gun stays on the ground for the player / other bots
    const ow = WEAPONS[oldId];
    if (ow && ow.kind === 'gun') spawnPickup('weapon', oldId, { x: bot.pos.x, z: bot.pos.z }, { ammo: { mag: Math.max(0, oldMag | 0), reserve: Math.max(0, oldReserve | 0) }, delay: 1.2 });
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
  const path = planPath([[st.c, st.r], [pt.c, pt.r]]);
  if (!path) return null;
  const last = path[path.length - 1] || bot.pos;
  if (Math.hypot(target.x - last.x, target.z - last.z) > 0.35 &&
      !circleBlocked(target.x, target.z, 0.36) &&
      losClear(last.x, last.z, target.x, target.z, true)) {
    path.push({ c: pt.c, r: pt.r, x: target.x, z: target.z });
  }
  return path;
}

// 6s post-round window: alive bots go shopping — value × personality ÷ distance, and no racing for the same item
function updateBotRoundEnd(bot, dt) {
  let lp = bot.lootTarget;
  if (lp && (pickups.indexOf(lp) < 0 || G.time < lp.readyAt)) lp = bot.lootTarget = null;
  if (!lp) {
    const cur = WEAPONS[bot.weapon];
    const curPrice = cur ? (cur.price || 0) : 0;
    const greed = bot.lootGreed === undefined ? 0.6 : bot.lootGreed;
    const dry = (bot.ammoMag | 0) + (bot.ammoReserve | 0) <= 0;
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
        if (cur && w.id === cur.id && !dry) continue;
        if (p.ammo && (p.ammo.mag | 0) + (p.ammo.reserve | 0) <= 0) continue;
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
  if (lp && Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.3 && losClear(bot.pos.x, bot.pos.z, lp.x, lp.z, true)) {
    botTakeLoot(bot, lp);
    lp = bot.lootTarget = null; bot.lootGoal = null; bot.path = []; bot.pathIdx = 0;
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
    if (Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.3 && losClear(bot.pos.x, bot.pos.z, lp.x, lp.z, true)) {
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
  const ux = dx / dist, uz = dz / dist;
  const prevX = bot.pos.x, prevZ = bot.pos.z;
  let forward = Math.min(speed * dt, dist), side = 0;
  // Queue behind allies in a narrow lane; if there's room, choose the unobstructed shoulder.
  for (let i = -1; i < bots.length; i++) {
    const a = i < 0 ? player : bots[i];
    if (a === bot || !a.alive || a.team !== bot.team) continue;
    const ax = a.pos.x - prevX, az = a.pos.z - prevZ;
    const ahead = ax * ux + az * uz, across = -ax * uz + az * ux;
    if (ahead <= 0.06 || ahead >= 1.40 || Math.abs(across) >= 0.65) continue;
    forward *= Math.max(0.18, Math.min(0.84, (ahead - 0.42) / 0.90));
    const desired = across >= 0 ? -1 : 1;
    const room = d => !circleBlocked(prevX + ux*0.18 - uz*d*0.66, prevZ + uz*0.18 + ux*d*0.66, 0.36);
    if (room(desired)) side = desired * speed * dt * 0.52;
    else if (room(-desired)) side = -desired * speed * dt * 0.43;
    break;
  }
  moveGroundedEntity(bot.pos, ux*forward - uz*side, uz*forward + ux*side, 0.36);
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
  const movedNow = Math.hypot(bot.pos.x-prevX, bot.pos.z-prevZ);
  bot.moving = movedNow > 0.001; bot.speedNow = movedNow / Math.max(dt, 1e-4);
  bot.walkT += movedNow * 1.95;
  bot.stuckT += dt;
  if (bot.stuckT > 0.60) {
    const moved = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
    if (moved < 0.18) {
      bot.navReplans = (bot.navReplans || 0) + 1;
      // A blocked corner is not a reached waypoint. First recover to open floor, then replan the objective.
      let route = bot.goalTile && botPathFrom(bot, bot.goalTile);
      if (route && bot.navReplans >= 2) {
        const st = worldToTile(bot.pos.x, bot.pos.z);
        const shifts = [[1,0],[0,1],[-1,0],[0,-1]];
        for (let k=0; k<shifts.length; k++) {
          const [dc,dr] = shifts[(k+(bot.index||0))%shifts.length];
          const tile = [st.c+dc,st.r+dr], point = tileCenter(...tile);
          if (isBlocked(...tile) || circleBlocked(point.x,point.z,0.42) ||
              !losClear(bot.pos.x,bot.pos.z,point.x,point.z,true) ||
              tileOccupiedByAlly(bot,tile[0],tile[1])) continue;
          const detour = planPath([tile, bot.goalTile]);
          if (detour) { route=[{ c:tile[0], r:tile[1], x:point.x,z:point.z }, ...detour]; break; }
        }
      }
      if (route?.length) {
        bot.path = route; bot.pathIdx = 0; bot.stageIndex = -1;
      } else if (bot.path[bot.pathIdx+1] && losClear(bot.pos.x,bot.pos.z,bot.path[bot.pathIdx+1].x,bot.path[bot.pathIdx+1].z,true)) {
        bot.pathIdx++;
      }
    } else bot.navReplans = 0;
    bot.stuckT = 0; bot.lastPos.copy(bot.pos);
  }
  return false;
}

const A_SHORT_SYNC_WINDOW = 2.4;
function waitForALong(bot) {
  const order = bot.shortSync;
  if (!order || order.releasedAt !== null || G.phase !== 'live' ||
      bot.team !== TT || bot.routeSite !== 'A' || bot.tacticalLane !== 1 || bot.tacticalRole !== 'support' ||
      bot.state !== 'move' || bot === bomb.carrier || bot.supportOrder) return false;
  const near = (entity,tile,radius) => {
    const p = tileCenter(...tile);
    return Math.hypot(entity.pos.x-p.x,entity.pos.z-p.z) <= TILE*radius;
  };
  const a=tileCenter(...order.long),z=tileCenter(...order.longExit);
  const bend=tileCenter(...order.longBend);
  const along=(ally,from,to)=>{
    const dx=to.x-from.x,dz=to.z-from.z;
    const px=ally.pos.x-from.x,pz=ally.pos.z-from.z;
    const f=clamp((px*dx+pz*dz)/Math.max(1,dx*dx+dz*dz),0,1);
    return Math.hypot(px-dx*f,pz-dz*f)<=1.4*TILE;
  };
  const ready=ally=>along(ally,a,z);
  const playerLocal=!G.cpuOnly&&player?.alive&&player.team===bot.team;
  const playerReady=playerLocal&&ready(player);
  const playerParticipating=playerReady||(playerLocal&&along(player,bend,a));
  if (order.arrivedAt === null) {
    if (!playerParticipating||!near(bot,order.short,.85)) return false;
    order.arrivedAt=G.time;
  }
  const long = bots.filter(b=>b!==bot&&b.alive&&b.team===bot.team&&b.routeSite==='A'&&b.tacticalLane===0&&
    (b.tacticalRole==='entry'||b.tacticalRole==='carrier')&&
    b.state!=='loot'&&b.state!=='pickup'&&G.time>=(b.flashUntil||0));
  const fresh=(stamp,limit)=>Number.isFinite(stamp)&&stamp<=G.time&&G.time-stamp<=limit;
  const pressure=ally=>{
    if(!near(ally,order.longBend,2.0))return false;
    const opponent=ally.target;
    const tookFire=ally.lastHitBy&&ally.lastHitBy.team!==ally.team&&fresh(ally.lastHitT,.8);
    const returnedFire=opponent?.alive&&!opponent.isMemory&&opponent.team!==ally.team&&
      fresh(ally.lastSeenT,.65)&&fresh(ally.lastShotT,.8);
    return tookFire||returnedFire;
  };
  let reason=null;
  if (!playerParticipating) reason='player-left';
  else if ((bot.target?.alive&&!bot.target.isMemory&&bot.target.team!==bot.team)||
      (bot.lastHitBy?.team!==bot.team&&bot.lastHitBy&&fresh(bot.lastHitT,.6))) reason='contact';
  else if (playerReady) reason='player-ready';
  else if (long.some(ready)) reason='long-ready';
  else if (long.some(pressure)) reason='long-contact';
  else if (!long.length) reason='no-partner';
  else if (G.time-order.arrivedAt>=A_SHORT_SYNC_WINDOW) reason='timeout';
  if (!reason) return true;
  order.releasedAt=G.time;order.reason=reason;
  // The physical handshake replaces, rather than stacks on, the old ETA wait.
  bot.stageReleaseT=Math.min(bot.stageReleaseT,G.time);
  return false;
}

function botStateUpdate(bot, dt, def) {
  bot.walking = false;
  const movingState = bot.state === 'move' || bot.state === 'retake_move' || bot.state === 'pickup' || bot.state === 'loot';
  if (movingState) {
    const cover=bot.utilityCover;
    // Only the designated entry lane pauses, never retrieval, duels or other lanes.
    if (cover && G.phase==='live' && !cover.cancelled && !bot.target &&
        bot.state==='move' && bot.routeSite===cover.site &&
        (!cover.didThrow ? G.time<=cover.launchAt+.1 : G.time<cover.releaseAt)) {
      bot.moving=false; bot.speedNow=0;
      return;
    }
    bot.utilityCover=null;
    // staggered entry: support players hold at the choke for a beat so the team arrives together
    const staging = waitForALong(bot) || (bot.stageIndex >= 0 && bot.pathIdx > bot.stageIndex && G.time < bot.stageReleaseT);
    if (bot.state === 'move' && ((bot.waitUntil && G.time < bot.waitUntil) || staging)) {
      bot.moving = false; bot.speedNow = 0;
      if (staging) bot.yaw += clamp(angDiff(bot.yaw, bot.holdYaw), -3.7 * dt, 3.7 * dt);
      return;
    }
    if (bot.stageIndex >= 0 && bot.pathIdx > bot.stageIndex) bot.stageIndex = -1;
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
      if (Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.15 && losClear(bot.pos.x, bot.pos.z, lp.x, lp.z, true)) {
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
      if (gd > 1.2 && gd < 9 && !(bot.team === TT && G.tPlan === 'rush' && bot.routeSite && !bot.postPlant)) sneak = true;
    } else if (bot.state === 'retake_move' && bomb && bomb.state === 'planted') {
      const bd = Math.hypot(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
      if (!bot.saving && bd < 11 && (!bot.retakeDefuser || bomb.timer > (bot.defuseKit ? 10 : 15))) sneak = true;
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
          const goal = PLANT_TILES[G.tSite], at = tileCenter(...goal);
          if (Math.hypot(at.x-bot.pos.x,at.z-bot.pos.z) >= 3.3 || !losClear(bot.pos.x,bot.pos.z,at.x,at.z,true)) {
            const path = botPathFrom(bot, goal);
            if (path?.length) { bot.path=path; bot.pathIdx=0; bot.goalTile=goal; bot.stageIndex=-1; return; }
            bot.state='hold'; bot.holdReached=true; bot.nextPlantRouteT=G.time+0.8; return;
          }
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
      if (bot.holdT <= 0) {
        // Preserve site crossfire instead of wandering into a lane alone.
        const homeGuard=bot.team===CT && G.phase==='live' && (bot.tacticalRole==='anchor' || (bot.tacticalRole==='reserve' && !bot.rotating));
        const lurking=bot.team===TT && G.phase==='live' && bot.tacticalRole==='lurk' && bot.lurkReleaseT>G.time;
        if ((homeGuard || lurking) && bot.goalTile?.[0]===bot.holdTile?.[0] && bot.goalTile?.[1]===bot.holdTile?.[1]) bot.holdT=8;
        else botReposition(bot);
      }
    }
  }
  // standing states: hold / retake_hold / idle
  bot.moving = false; bot.speedNow = 0;
  let wantYaw = bot.holdYaw || 0;
  if (bot.state === 'retake_hold' && bomb.state === 'planted' && bot.retakeDefuser) {
    wantYaw = yawTo(bomb.pos.x - bot.pos.x, bomb.pos.z - bot.pos.z);
  } else {
    if (bot.state === 'retake_hold' && bomb.state === 'planted' && bot.retakeTile)
      wantYaw=tacticalHoldYaw(bomb.site,CT,bot.retakeTile,bot.teamSlot || 0);
    const cue = botThreatCue(bot);
    if (cue && Math.hypot(cue.x - bot.pos.x, cue.z - bot.pos.z) > 0.5) wantYaw = yawTo(cue.x - bot.pos.x, cue.z - bot.pos.z);
  }
  bot.yaw += clamp(angDiff(bot.yaw, wantYaw), -3.6 * dt, 3.6 * dt);
  // if T bot idle/hold but bomb dropped and retriever is me -> pickup
  if (bot.team === TT && bomb.state === 'dropped' && bomb.retriever === bot) {
    assignBombRetriever();
  }
  if (bot.team === TT && bomb.state === 'carried' && bomb.carrier === bot &&
      bot.state === 'hold' && G.time >= (bot.nextPlantRouteT || 0)) {
    bot.nextPlantRouteT = G.time + 0.85;
    const goal=PLANT_TILES[G.tSite], p=tileCenter(...goal), path=botPathFrom(bot,goal);
    if (path?.length || (Math.hypot(p.x-bot.pos.x,p.z-bot.pos.z)<3.3 && losClear(bot.pos.x,bot.pos.z,p.x,p.z,true))) {
      bot.path=path || []; bot.pathIdx=0; bot.goalTile=goal; bot.state='move'; bot.stageIndex=-1;
    }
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
  const ownProgress = bomb.activeDefuser === bot ? bomb.defuseProgress : 0;
  const need = Math.max(0, 1 - ownProgress) * dtime + 0.2;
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
    const hint = flashed ? null : botThreatCue(bot);
    if (hint) { tx = bot.pos.x - hint.x; tz = bot.pos.z - hint.z; }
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
function tryBotDisengage(bot, threat) {
  if (!threat || threat.isMemory || bot.health>38 || G.time-(bot.lastHitT ?? -10)>1.35 ||
      G.time<(bot.nextDisengage || 0) || bot.state==='plant' || bot.state==='defuse' ||
      (bomb?.state==='carried' && bomb.carrier===bot) ||
      (bomb?.state==='planted' && bot.retakeDefuser && bomb.timer<(bot.defuseKit?7:12))) return false;
  const {x,z}=bot.pos, e=threat.pos;
  const range=Math.hypot(e.x-x,e.z-z);
  if (range<8 || range>26) return false;
  bot.nextDisengage=G.time+4;
  const origin=worldToTile(x,z);
  let chosen=null;
  for (let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) {
    if (!(dc||dr)) continue;
    const tile=[origin.c+dc,origin.r+dr];
    if (tileAt(...tile)!==1 || tileOccupiedByAlly(bot,...tile)) continue;
    const t=tileCenter(...tile);
    if (Math.hypot(t.x-e.x,t.z-e.z)<range-1 || losClear(e.x,e.z,t.x,t.z,true) ||
        !losClear(x,z,t.x,t.z,true) || (typeof fireAt==='function'&&fireAt(t.x,t.z))) continue;
    const path=botPathFrom(bot,tile);
    if (!path?.length || path.length>5) continue;
    const cost=path.length*2+Math.hypot(t.x-x,t.z-z);
    if (!chosen || cost<chosen.cost) chosen={tile,path,cost};
  }
  if (!chosen) return false;
  bot.target=null; bot.disengageUntil=G.time+1.15;
  bot.path=chosen.path; bot.pathIdx=0; bot.goalTile=chosen.tile;
  bot.state=bomb?.state==='planted' && bot.team===CT?'retake_move':'move';
  bot.holdReached=false;bot.moving=true;
  bot.holdYaw=yawTo(e.x-x,e.z-z);
  return true;
}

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
    if (bot.reloadT <= 0) {
      bot.reloading = false;
      const next = computeReloadAmmo(def, bot.ammoMag, bot.ammoReserve);
      bot.ammoMag = next.mag; bot.ammoReserve = next.reserve;
    }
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
      moveGroundedEntity(bot.pos, ax / al * 2.8 * dt, az / al * 2.8 * dt, 0.36);
      if (!bot.target) { bot.moving = true; bot.speedNow = 2.8; }
    }
  }
  // perception
  bot.thinkT -= dt;
  if (bot.thinkT <= 0) {
    const pace = botDifficulty();
    bot.thinkT = (pace.thinkMin ?? 0.09) + rand(pace.thinkJitter ?? 0.05);
    botThink(bot, flashed);
  }
  if (bot.target && (!bot.target.alive || flashed)) bot.target = null;
  if (bot.target && bot.ammoMag <= 0 && bot.ammoReserve <= 0) {
    // A dry bot stops staring at its target and can move or scavenge; it cannot invent spare ammo.
    bot.target = null;
  }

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

  if (bot.target && G.time<(bot.disengageUntil || 0) &&
      Math.hypot(bot.target.pos.x-bot.pos.x,bot.target.pos.z-bot.pos.z)>6) bot.target=null;
  if (bot.target) tryBotDisengage(bot,bot.target);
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
    const wantCrouch = tdist > 12 && bot.state !== 'move' && bot.state !== 'retake_move' && bot.state !== 'loot' && !bot.walking && G.time >= (bot.clearLineUntil || 0);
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
      moveGroundedEntity(bot.pos, sx * 1.7 * dt, sz * 1.7 * dt, 0.36);
      bot.strafeMoving = true;
    }
    updateBotVisual(bot, dt);
    return;
  }

  releaseAttackLurk(bot);
  // no target: decay aim time
  bot.aimTime = damp(bot.aimTime, 0, 5, dt); bot.strafeMoving=false;
  // clutch weapon judgement (the AWP can stay deadly in a long clutch)
  bot.clutchCheckT = (bot.clutchCheckT === undefined ? rand(0.8, 2) : bot.clutchCheckT) - dt;
  if (bot.clutchCheckT <= 0) { bot.clutchCheckT = rand(0.8, 1.6); botConsiderClutchWeapon(bot); }
  // AI looting: grab an upgrade / a needed grenade lying nearby when it is safe to do so
  const dry = (bot.ammoMag | 0) + (bot.ammoReserve | 0) <= 0;
  const setupGuard=bot.team===CT && G.phase==='live' && !dry &&
    (bot.tacticalRole==='anchor' || bot.tacticalRole==='reserve' || (bot.alertT || 0)>G.time);
  if (!setupGuard && (bot.state === 'hold' || (dry && bot.state === 'move')) && !(bomb && bomb.state === 'carried' && bomb.carrier === bot)) {
    bot.lootCheckT = (bot.lootCheckT === undefined ? rand(0.4, 1.4) : bot.lootCheckT) - dt;
    if (bot.lootCheckT <= 0) {
      bot.lootCheckT = rand(0.9, 1.7);
      const lp = botFindLoot(bot);
      if (lp) {
        const path = botLootPath(bot, lp);
        if (Math.hypot(lp.x - bot.pos.x, lp.z - bot.pos.z) < 1.15 && losClear(bot.pos.x, bot.pos.z, lp.x, lp.z, true)) {
          botTakeLoot(bot, lp);
        } else if (path && path.length) {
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
    // Once a route ends or the bot steps off, retry pathfinding at a bounded rate.
    if (!canDefuseAtBomb(bot) && bot.state === 'retake_hold' && G.time >= (bot.nextDefuseRouteT || 0)) {
      bot.nextDefuseRouteT = G.time + 0.65 + rand(0.1, 0.4);
      const route = routeToDefuse(bot);
      if (route) giveDefuseRoute(bot, route);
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
  const target = bot.alive && bot.state !== 'plant' && bot.state !== 'defuse' ? bot.target : null;
  const eyeY = bot.pos.y + 1.62 - (bot.crouchK || 0) * 0.44;
  const desiredPitch = target ? Math.atan2(botShotAimY(target) - eyeY, Math.max(0.2,Math.hypot(target.pos.x-bot.pos.x,target.pos.z-bot.pos.z))) : 0;
  bot.viewPitch = damp(bot.viewPitch || 0, clamp(desiredPitch,-0.62,0.62), 11, dt);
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
  if (typeof setBotRoleVisual === 'function') setBotRoleVisual(m, bot.tacticalRole==='reserve'?'rotator':bot.tacticalRole==='lurk'?'flank':bot.tacticalRole, hasBomb);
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

/* ---------------- update all bots & shared perception ---------------- */
function updateBots(dt) {
  for (const b of bots) {
    if (!b.mesh.root.visible) continue;
    if (typeof NetHost !== 'undefined' && NetHost.owns(b)) { NetHost.tick(dt); continue; }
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
  updateHumanAutoContact();
  if (G.phase === 'live' || G.phase === 'planted') {
    if (G.time >= (G.nextBotIntel || 0)) {
      G.nextBotIntel=G.time+.22;
      dispatchBotIntel();
    }
    updateCTRotation();
    updateAttackSupport();
    updateBotUtility();
    separateEntities();
  }
}

function separateEntities() {
  const living = bots.filter(b=>b.alive);
  const inAction = b=>b.state==='plant' || b.state==='defuse';
  const moveClear = (bot,dx,dz) => {
    if (inAction(bot)) return;
    const x=bot.pos.x+dx,z=bot.pos.z+dz;
    if (!circleBlocked(x,z,0.36)) { bot.pos.x=x;bot.pos.z=z; }
  };
  for (let i=0;i<living.length;i++) {
    const a=living[i];
    for (let j=i+1;j<living.length;j++) {
      const b=living[j];
      let dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz);
      if (d>=0.73 || (inAction(a)&&inAction(b))) continue;
      if (d<0.001) {
        const ang=((a.index||0)*1.804+(b.index||0)*2.399+1.4);
        dx=Math.cos(ang);dz=Math.sin(ang);d=0;
      } else { dx/=d;dz/=d; }
      const push=0.73-d, wave=(a.index||0)%2 ? 0.34 : -0.34;
      const pushA=inAction(b)?push:push*0.5, pushB=inAction(a)?push:push*0.5;
      moveClear(a,(-dx-dz*wave)*pushA,(-dz+dx*wave)*pushA);
      moveClear(b,( dx+dz*wave)*pushB,( dz-dx*wave)*pushB);
    }
    if (player.alive && !inAction(a)) {
      let x=a.pos.x-player.pos.x,z=a.pos.z-player.pos.z,d=Math.hypot(x,z);
      if (d<0.72) {
        if (d<0.001) { x=Math.cos((a.index||0)+0.5);z=Math.sin((a.index||0)+0.5);d=1; }
        const push=(0.72-Math.min(0.7,Math.hypot(a.pos.x-player.pos.x,a.pos.z-player.pos.z)))*0.60;
        moveClear(a,x/d*push,z/d*push);
      }
    }
  }
}

function triggerCTRotation(site, reserveOnly = false, confirmCarrier = false) {
  if (G.phase !== 'live' || (G.ctRotateSite === site && G.time - G.ctRotateT < (confirmCarrier ? 0.65 : 1.8))) return;
  const spots = CT_REINFORCE[site] || CT_REINFORCE.A;
  const candidates = bots.filter(b=>b.team===CT && b.alive && b.homeSite!==site && !b.target &&
    (confirmCarrier || b.tacticalRole!=='anchor') && (!reserveOnly || b.homeSite==='MID') && !b.rotating && (b.state==='hold' || b.state==='move'));
  let chosen = null;
  for (const b of candidates) for (const tile of spots) {
    if (tileOccupiedByAlly(b, tile[0], tile[1])) continue;
    if (bots.some(a=>a!==b && a.alive && a.team===CT && a.goalTile?.[0]===tile[0] && a.goalTile?.[1]===tile[1])) continue;
    const path = botPathFrom(b,tile);
    const cost=path ? path.length-(b.homeSite==='MID' ? 4 : 0) : Infinity;
    if (path && (!chosen || cost<chosen.cost)) chosen={b,tile,path,cost};
  }
  if (!chosen) return;
  const {b,tile,path}=chosen;
  const original={tile:(b.holdTile || b.goalTile)?.slice(), yaw:b.holdYaw, call:G.time};
  setOrder(b,path,tile); b.rotationOrder=original;
  b.holdTile=tile; b.anchorTile=tile.slice(); b.holdT=rand(3.5,6.0);
  b.rotating=true; b.rotSite=site; b.holdYaw=tacticalHoldYaw(site,CT,tile,b.holdIdx||0);
  G.ctRotateSite=site; G.ctRotateT=G.time;
  announceBotTeamOrder(b,'reinforce',site,original,(o,r)=>o.rotationOrder===r&&o.rotSite===site);
}

function recoverCTRotation(aPressure,bPressure,knownSite) {
  const returns=[];
  for (const b of bots) {
    const order=b.rotationOrder;
    if (!b.alive || b.team!==CT || !b.rotating || !order?.tile || b.target ||
        G.time<(b.flashUntil || 0) || (b.state!=='hold' && b.state!=='move')) continue;
    const current=b.rotSite==='A'?aPressure:bPressure;
    const opposite=b.rotSite==='A'?bPressure:aPressure;
    const oppositeC4=knownSite && knownSite!==b.rotSite;
    if (knownSite===b.rotSite || current>=2 || (current>0 && !oppositeC4)) order.call=G.time;
    if (!oppositeC4 && (G.time-order.call<12 || current>0 || opposite>1)) continue;
    const tile=order.tile, path=botPathFrom(b,tile);
    if (path) returns.push({b,tile,path,yaw:order.yaw});
  }
  // One recovery per team decision: don't send all defenders through the same
  // connector at once. The others keep holding until the next decision tick.
  if (!returns.length) return;
  returns.sort((a,b)=>a.path.length-b.path.length || a.b.teamSlot-b.b.teamSlot);
  const {b,tile,path,yaw}=returns[0];
  setOrder(b,path,tile);
  b.holdTile=tile; b.anchorTile=tile.slice(); b.holdYaw=yaw;
  b.holdT=5;
  announceBotTeamOrder(b,'return',b.homeSite,tile,(o,t)=>o.goalTile===t);
}

function updateCTRotation() {
  if (G.phase !== 'live' || G.time < (G.nextCTPlanCheck || 0)) return;
  G.nextCTPlanCheck=G.time+0.36;
  if (G.ctRotateSite && G.time-G.ctRotateT>7) G.ctRotateSite='';
  const a=tileCenter(...PLANT_TILES.A), b=tileCenter(...PLANT_TILES.B);
  let pressureA=0, pressureB=0, confirmedA=false, confirmedB=false;
  for (const pt of Object.values(G.ctTacticalContacts || {})) {
    if (G.time-pt.seenAt>2.1) continue;
    const ad=Math.hypot(pt.x-a.x,pt.z-a.z), bd=Math.hypot(pt.x-b.x,pt.z-b.z);
    if (ad<27 && ad<bd) {pressureA++; if (pt.carries && ad<18) confirmedA=true;}
    else if (bd<27 && bd<ad) {pressureB++; if (pt.carries && bd<18) confirmedB=true;}
  }
  // Nearby reserve can shade a site from one confirmed sighting; a committed
  // site defender still needs multiple unique contacts. No reads of the T plan.
  const deepReserve=bots.some(b=>b.team===CT && b.alive && b.homeSite==='MID' && !b.rotating && !b.target);
  const knownSite=confirmedA!==confirmedB ? (confirmedA?'A':'B') : null;
  recoverCTRotation(pressureA,pressureB,knownSite);
  if (confirmedA && !confirmedB) triggerCTRotation('A',false,true);
  else if (confirmedB && !confirmedA) triggerCTRotation('B',false,true);
  else if (pressureA>pressureB && (pressureA>=2 || (pressureA>=1 && deepReserve))) triggerCTRotation('A',pressureA<2);
  else if (pressureB>pressureA && (pressureB>=2 || (pressureB>=1 && deepReserve))) triggerCTRotation('B',pressureB<2);
}

function botSeenBy(b, viewer) {
  const dx = b.pos.x - viewer.pos.x, dz = b.pos.z - viewer.pos.z;
  const dist = Math.hypot(dx, dz);
  if (viewer.isPlayer) {
    if (dist >= 46) return false;
    const fx = -Math.sin(viewer.yaw), fz = -Math.cos(viewer.yaw);
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (!(dot > 0.3 || dist < 5)) return false;
  } else {
    if (dist >= 42) return false;
    const dot = (-Math.sin(viewer.yaw) * dx - Math.cos(viewer.yaw) * dz) / (dist || 1);
    if (dist > 3.4 && dot < 0.15) return false;
  }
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
}

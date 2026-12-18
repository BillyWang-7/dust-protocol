/* ============================================================
   DUST PROTOCOL — bootstrap, renderer, main loop, debug API
   ============================================================ */
let lastFrameT = 0;
let frameCount = 0;

function initRenderer() {
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  $('stage').appendChild(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // shadow pass is the most expensive part of the frame; refresh it every other frame (visually indistinguishable)
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0x0a0c0f, 1);

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xe6c79d, 0.0047);
  camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 760);
  camera.position.set(30, 17.5, 36);

  vmScene = new THREE.Scene();
  vmCamera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.01, 20);
  vmScene.add(new THREE.HemisphereLight(0xfff4e6, 0x5a4c40, 2.4));
  const vmKey = new THREE.DirectionalLight(0xfff1dc, 3.2);
  vmKey.position.set(1.6, 2.2, 1.8);
  vmScene.add(vmKey);
  const vmRim = new THREE.DirectionalLight(0x9fd0ff, 1.7);
  vmRim.position.set(-1.8, 1.0, -0.6);
  vmScene.add(vmRim);
  const vmFront = new THREE.DirectionalLight(0xffe6c4, 1.2);
  vmFront.position.set(0.2, 0.5, 2.6);
  vmScene.add(vmFront);
  const vmAmb = new THREE.AmbientLight(0xffffff, 0.55);
  vmScene.add(vmAmb);
}

function updateMenuCamera() {
  const t = G.menuT * 0.030 + 0.95;
  const rad = 57;
  const cx = 2 + Math.cos(t) * rad;
  const cz = 2 + Math.sin(t) * rad;
  const cy = 22.5 + Math.sin(G.menuT * 0.09) * 2.0;
  camera.position.set(cx, cy, cz);
  camera.lookAt(1.5, 1.2, -2.5);
  if (Math.abs(camera.fov - 52) > 0.01) { camera.fov = 52; camera.updateProjectionMatrix(); }
}

function stepSim(dt) {
  G.time += dt;
  processTimers();
  updateRound(dt);
  if (G.state !== 'playing') return;
  if (G.phase === 'roundEnd') {
    updatePlayer(dt);
    if (player.alive) handleShooting();
    updateProjectiles(dt);
    updateSmokes(dt);
    updateFires(dt);
    updateBots(dt);
    updateSpotted();
    updateFx(dt);
    updateDust(dt, camera.position);
    G.dmgFlash = damp(G.dmgFlash, 0, 4, dt);
    updateSmokeOcclusion();
    input.firePressed = false;
    return;
  }
  if (player.alive) {
    updatePlayer(dt);
    handleShooting();
  } else {
    updatePlayer(dt);
    updateSpectate(dt);
  }
  updateProjectiles(dt);
  updateSmokes(dt);
  updateFires(dt);
  updateBots(dt);
  updateSpotted();
  updateFx(dt);
  updateDust(dt, camera.position);
  G.dmgFlash = damp(G.dmgFlash, 0, 4, dt);
  updateSmokeOcclusion();
  input.firePressed = false;
}

function renderScene() {
  if (!renderer) return;
  renderer.clear();
  renderer.render(scene, camera);
  if (G.state === 'playing' && !G.paused && !G.buyOpen && player &&
      ((player.alive && !player.scoped) || (!player.alive && G.spectateFP))) {
    renderer.clearDepth();
    renderer.render(vmScene, vmCamera);
  }
  frameCount++;
}

function mainLoop(now) {
  requestAnimationFrame(mainLoop);
  if (!lastFrameT) lastFrameT = now;
  let dt = (now - lastFrameT) / 1000;
  lastFrameT = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);
  if (G.state === 'playing' && !G.paused && !G.buyOpen) {
    stepSim(dt);
  } else if (G.state === 'menu') {
    G.menuT += dt;
    updateMenuCamera();
    updateFx(dt);
    updateDust(dt, camera.position);
  }
  if (G.state === 'playing' || G.state === 'matchEnd') updateHUD();
  if ((frameCount & 1) === 0) renderer.shadowMap.needsUpdate = true;
  renderScene();
}

function boot() {
  try {
    loadSettings();
    buildTextures();
    buildMaterials();
    initRenderer();
    buildGrid();
    buildWorld();
    initFx();
    buildViewModels();
    initPlayer();
    initBots();
    initBomb();
    initUI();
    bindEvents();
    botGroup.visible = false;
    onResize();
    G.menuT = 0;
    updateMenuCamera();
    // initial render, then reveal
    renderScene();
    $('loading').classList.add('fade');
    setTimeout(() => $('loading').classList.add('hidden'), 650);
    lastFrameT = performance.now();
    requestAnimationFrame(mainLoop);
    setupDebugApi();
  } catch (err) {
    console.error('BOOT ERROR', err);
    const lb = document.querySelector('.load-sub');
    if (lb) lb.textContent = '初始化失败：' + (err && err.message ? err.message : err);
    $('loading').classList.remove('fade');
  }
}

function setupDebugApi() {
  window.__DP = {
    G, input, keys, version: GAME_VERSION, saveSettings, loadSettings, CROSS_COLORS, CROSS_DEFAULT,
    get player() { return player; },
    get bots() { return bots; },
    get bomb() { return bomb; },
    get pickups() { return pickups; },
    get renderer() { return renderer; },
    get projectiles() { return projectiles; },
    THREE, refreshBuyMenu, updatePickups, botConsiderGrenade, clearPickups, findPath, planPath,
    dropCurrentWeapon, cyclePickupTarget, defuseDecision, abortDefuse, startOvertime, swapSides, updateTrajPreview, hideTrajPreview, penLayers, trajDots, isBlockedAt,
    groundHeightAt, launchGrenade, throwParamsFromCamera, botLobPlan, handleShooting, updatePlayer,
    spawnSmoke, updateSmokes, updateSmokeOcclusion, botThrowSetup, botStateUpdate, updateBot, updateBomb, get smokes() { return smokes; },
    botThink, botConsiderClutchWeapon, smokeCovers, defuseDecision, markWeaponKnown, renderScoreboard, showScoreboard,
    triggerCTRotation, updateSpotted,
    igniteFire, updateFires, clearFires, fireAt, get fires() { return fires; },
    C4_BLAST_LETHAL, C4_BLAST_MAX, C4_BLAST_DAMAGE, removePickupFromWorld, botFindLoot, botTakeLoot, collectAssists, detonateNade,
    rayWorld, losClear, circleBlocked, physicalBlockedAt, moveEntity, staticWorld, CRATE_PAIRS, CRATE_SINGLES, WEAPONS, PLANT_TILES, tileCenter, worldToTile, getBuySections, plantBombByPlayer,
    get camera() { return camera; },
    get frameCount() { return frameCount; },
    startGameFromMenu, startMatch, startRound, beginLivePhase, buyItem, refundItem, refundInfo, buyRecordIndex, switchSlot, setScoped, openBuyMenu, closeBuyMenu,
    pauseGame, resumeGame, quitToMenu, updateHUD, renderScene, stepSim, fireGun, endRound, startReload, throwNade, knifeAttack, applyDamage, alertBotsNear, showHitmarker, showKillPop, showToast, showBanner, tryPickupNearby, tryPickupBomb, spawnPickup, updatePickups, plantBombByPlayer, dropBotLoot,
    debug: {
      start() {
        startGameFromMenu(true);
      },
      skipBuy() { beginLivePhase(); },
      teleport(c, r, yaw = Math.PI, pitch = 0) {
        const p = tileCenter(c, r);
        player.pos.set(p.x, 0, p.z); player.vel.set(0, 0, 0);
        player.yaw = yaw; player.pitch = pitch;
      },
      look(yaw, pitch = 0) { player.yaw = yaw; player.pitch = pitch; },
      simulate(sec, step = 1 / 30) {
        let t = 0;
        while (t < sec - 1e-6) {
          const d = Math.min(step, sec - t);
          stepSim(d); t += d;
          if (G.state !== 'playing') break;
        }
        updateHUD(true);
      },
      give(id, armor = true, helmet = true, nades = [1, 1, 1]) {
        const wd = WEAPONS[id];
        if (wd) {
          if (wd.slot === 'primary') player.inv.primary = id;
          else if (wd.slot === 'secondary') player.inv.secondary = id;
          initAmmo(id);
          switchSlot(wd.slot, true);
        }
        if (armor) { player.armor = 100; player.helmet = !!helmet; }
        player.inv.nades = { he: nades[0], flash: nades[1], smoke: nades[2], molotov: nades[3] || 0 };
      },
      forcePlant(site = 'A') {
        G.tSite = site;
        // teleport a T-side bot to the site so it plants instantly (used by automated tests)
        const carrier = bots.find(b => b.team === TT && b.alive);
        if (!carrier) return false;
        const pt = tileCenter(...PLANT_TILES[site]);
        carrier.pos.set(pt.x, 0, pt.z);
        carrier.state = 'plant'; carrier.plantT = 0.05; carrier.planting = true; bomb.planter = carrier;
        bomb.carrier = carrier; bomb.state = 'carried';
        return true;
      },
      killBot(i) {
        const b = bots[i];
        if (b && b.alive) applyDamage(b, 9999, 'body', player, 'm4a4');
      },
      hurtPlayer(n) { applyDamage(player, n, 'body', null, 'p250'); },
      state() {
        return {
          state: G.state, phase: G.phase, paused: G.paused, buyOpen: G.buyOpen, round: G.round, half: G.half, roundInHalf: G.roundInHalf,
          ctSetup: G.ctSetup || null, ot: G.ot, otScore: G.otScore ? { CT: G.otScore.CT, T: G.otScore.T } : null, otHalf: G.otHalf, otRoundInHalf: G.otRoundInHalf, justSwapped: G.justSwapped,
          nearPickupCount: player.nearPickups ? player.nearPickups.length : 0, nearPickupIdx: player.nearPickupIdx,
          playerTeam: player.team, ct: G.ctScore, t: G.tScore, time: +G.time.toFixed(2), phaseTime: +(G.phaseTime || 0).toFixed(1),
          pickups: pickups.length, nearPickup: player.nearPickup ? player.nearPickup.kind + ':' + (player.nearPickup.weaponId || player.nearPickup.nadeType) : null,
          nearPlant: !!player.nearPlant, nearBombDrop: !!player.nearBombDrop, nearBomb: !!player.nearBomb, planting: !!player.planting, defusing: !!player.defusing,
          carrier: bomb.carrier ? (bomb.carrier.isPlayer ? 'player' : bomb.carrier.name) : null,
          buyTime: +(G.buyTime || 0).toFixed(1), liveTime: +(G.liveTime || 0).toFixed(1),
          bomb: bomb.state, bombSite: bomb.site, bombTimer: +bomb.timer.toFixed(1),
          defuse: +bomb.defuseProgress.toFixed(2), plant: +bomb.plantProgress.toFixed(2),
          hp: player.health, armor: player.armor, money: player.money, alive: player.alive, slot: player.slot,
          weapon: player.inv.primary || player.inv.secondary, pos: [+player.pos.x.toFixed(1), +player.pos.z.toFixed(1)],
          yaw: +player.yaw.toFixed(2), scoped: player.scoped, reloading: player.reloading,
          ctAlive: countAlive(CT), tAlive: countAlive(TT),
          stats: JSON.parse(JSON.stringify(G.stats)),
          bots: bots.map(b => ({ n: b.name, team: b.team, alive: b.alive, hp: b.health, st: b.state, weapon: b.weapon, pos: [+b.pos.x.toFixed(1), +b.pos.z.toFixed(1)], target: b.target ? (b.target.name || 'player') : null, defusing: b.defusing }))
        };
      }
    }
  };
}

window.addEventListener('load', () => setTimeout(boot, 40));

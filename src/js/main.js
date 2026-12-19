/* ============================================================
   DUST PROTOCOL — bootstrap, renderer, main loop, debug API
   ============================================================ */
let lastFrameT = 0;
let frameCount = 0;

const GRAPHICS_STORAGE = 'dust_protocol_video_v1';
const GRAPHICS_DEFAULT = 'auto';
// Each profile has a measured-cost knob rather than a different view distance
// or effect opacity: smoke, foliage and character visibility stay consistent.
const GRAPHICS_TIERS = Object.freeze({
  performance: { scale: 0.75, ratio: 1, pixels: 2304000, shadowSize: 0, shadowHz: 0, aniso: 1, skyDetail: 0 },
  balanced:    { scale: 1.00, ratio: 1.25, pixels: 3686400, shadowSize: 1024, shadowHz: 20, aniso: 4, skyDetail: 0 },
  quality:     { scale: 1.12, ratio: 1.5, pixels: 5308416, shadowSize: 2048, shadowHz: 30, aniso: 8, skyDetail: 0.48 },
  ultra:       { scale: 1.40, ratio: 2, pixels: 8294400, shadowSize: 4096, shadowHz: 60, aniso: 16, skyDetail: 0.72 }
});
const GRAPHICS_AUTO = ['quality', 'balanced', 'performance'];
const validGraphicsPreset = key => key === 'auto' || Object.prototype.hasOwnProperty.call(GRAPHICS_TIERS, key);
const reducedMenuMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const video = {
  preset: GRAPHICS_DEFAULT, lighting: 'day', tier: 0, windowMs: 0, samples: 0,
  fastWindows: 0, slowWindows: 0, dirty: true, lastMode: '', lastDraw: 0, lastShadow: -Infinity
};
let sceneLights = null;
let videoTextures = new Set();

function readVideoSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(GRAPHICS_STORAGE) || '{}') || {};
    if (typeof saved.preset === 'string' && validGraphicsPreset(saved.preset)) video.preset = saved.preset;
    if (saved.lighting === 'dusk') video.lighting = 'dusk';
  } catch (_) { /* Private/offline browser profiles may disable storage. */ }
}
function saveVideoSettings() {
  try {
    localStorage.setItem(GRAPHICS_STORAGE, JSON.stringify({ preset: video.preset, lighting: video.lighting }));
  } catch (_) { /* Presets still work without persistence. */ }
}
function graphicsTierName() { return video.preset === 'auto' ? GRAPHICS_AUTO[video.tier] : video.preset; }
function graphicsTier() { return GRAPHICS_TIERS[graphicsTierName()]; }
function requestSceneFrame() { video.dirty = true; }
function applyGraphicsTier() {
  if (!renderer) return;
  const tier = graphicsTier();
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const hardware = renderer.capabilities;
  const ratio = Math.min(
    Math.max(0.5, window.devicePixelRatio || 1) * tier.scale,
    tier.ratio, Math.sqrt(tier.pixels / (width * height)),
    hardware.maxTextureSize / Math.max(width, height)
  );
  if (Math.abs(renderer.getPixelRatio() - ratio) > 0.001) renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = tier.shadowSize > 0;
  if (sceneLights) {
    sceneLights.uniforms.skyDetail.value = tier.skyDetail;
    const shadow = sceneLights.sun.shadow;
    const size = Math.min(tier.shadowSize, hardware.maxTextureSize);
    // Three allocates the target once; changing mapSize alone keeps the old storage.
    if (!size || shadow.mapSize.x !== size) {
      if (shadow.map) { shadow.map.dispose(); shadow.map = null; }
      if (shadow.mapPass) { shadow.mapPass.dispose(); shadow.mapPass = null; }
      if (size) shadow.mapSize.set(size, size);
    }
  }
  const aniso = Math.max(1, Math.min(tier.aniso, hardware.getMaxAnisotropy()));
  for (const texture of videoTextures) {
    if (texture.anisotropy === aniso) continue;
    texture.anisotropy = aniso;
    texture.needsUpdate = true;
  }
  renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
  video.lastShadow = -Infinity;
  requestSceneFrame();
}
function setGraphicsPreset(preset) {
  if (!validGraphicsPreset(preset) || preset === video.preset) return;
  video.preset = preset;
  video.tier = 0;
  video.fastWindows = video.slowWindows = video.samples = video.windowMs = 0;
  saveVideoSettings();
  applyGraphicsTier();
  syncVideoUI();
}
function collectFrameTiming(dt) {
  if (video.preset !== 'auto' || dt <= 0) return;
  // Isolated loading/OS hitches are capped, not discarded: even a genuinely
  // slow machine must accumulate enough evidence to choose a cheaper tier.
  video.windowMs += Math.min(dt, 0.25) * 1000;
  video.samples++;
  if (video.windowMs < 1200 || video.samples < 10) return;
  const mean = video.windowMs / video.samples;
  video.windowMs = video.samples = 0;
  video.slowWindows = mean > 24 ? video.slowWindows + 1 : 0;
  video.fastWindows = mean < 18.5 ? video.fastWindows + 1 : 0;
  let next = video.tier;
  if (video.slowWindows >= 2) next = Math.min(GRAPHICS_AUTO.length - 1, next + 1);
  if (video.fastWindows >= 6) next = Math.max(0, next - 1);
  if (next === video.tier) return;
  video.tier = next;
  video.fastWindows = video.slowWindows = 0;
  applyGraphicsTier();
  syncVideoUI();
}

function captureVideoTextures() {
  // Use existing mipmapped world maps; the setting never rewrites artwork,
  // uploads smoke sprites, or changes gameplay objects and shading palettes.
  videoTextures = new Set();
  scene.traverse(obj => {
    if (!obj.material) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      if (!material.isMeshStandardMaterial) continue;
      for (const map of [material.map, material.bumpMap, material.normalMap]) {
        if (map?.isTexture && map.generateMipmaps) videoTextures.add(map);
      }
    }
  });
}

function captureSceneLighting() {
  const sky = scene.children.find(o => o.material && o.material.uniforms && o.material.uniforms.horizonColor);
  const hemi = scene.children.find(o => o.isHemisphereLight);
  const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  const fill = scene.children.find(o => o.isDirectionalLight && !o.castShadow);
  if (!sky || !hemi || !sun || !fill || !scene.fog) return;
  const uniforms = sky.material.uniforms;
  sceneLights = { uniforms, hemi, sun, fill, day: {
    sky: ['topColor', 'midColor', 'horizonColor', 'sunColor'].map(k => uniforms[k].value.getHex()),
    hemi: [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity],
    sun: [sun.color.getHex(), sun.intensity],
    fill: [fill.color.getHex(), fill.intensity],
    fog: scene.fog.color.getHex(), exposure: renderer.toneMappingExposure
  } };
}
function applySceneLighting() {
  if (!sceneLights) return;
  const palette = video.lighting === 'dusk' ? {
    sky: [0x343f69, 0xa49ab6, 0xf6ab7b, 0xffb779],
    hemi: [0xb1c7ff, 0xaa6c59, 1.28], sun: [0xffbf89, 2.15],
    fill: [0xa7baff, 0.46], fog: 0xd2a88f, exposure: 1.04
  } : sceneLights.day;
  ['topColor', 'midColor', 'horizonColor', 'sunColor'].forEach((k, i) => {
    sceneLights.uniforms[k].value.setHex(palette.sky[i]);
  });
  sceneLights.hemi.color.setHex(palette.hemi[0]);
  sceneLights.hemi.groundColor.setHex(palette.hemi[1]);
  sceneLights.hemi.intensity = palette.hemi[2];
  sceneLights.sun.color.setHex(palette.sun[0]); sceneLights.sun.intensity = palette.sun[1];
  sceneLights.fill.color.setHex(palette.fill[0]); sceneLights.fill.intensity = palette.fill[1];
  scene.fog.color.setHex(palette.fog);
  renderer.toneMappingExposure = palette.exposure;
  requestSceneFrame();
}
function setSceneLighting(lighting) {
  if (!['day', 'dusk'].includes(lighting) || video.lighting === lighting) return;
  video.lighting = lighting;
  saveVideoSettings();
  applySceneLighting();
  syncVideoUI();
}
function getRenderStats() {
  return {
    preset: video.preset, lighting: video.lighting, tier: video.tier,
    profile: graphicsTierName(), pixelRatio: renderer.getPixelRatio(),
    shadows: renderer.shadowMap.enabled, shadowHz: graphicsTier().shadowHz,
    shadowSize: renderer.shadowMap.enabled ? sceneLights?.sun.shadow.mapSize.x || 0 : 0,
    shadowTarget: sceneLights?.sun.shadow.map?.width || 0,
    anisotropy: videoTextures.values().next().value?.anisotropy || 1,
    skyDetail: sceneLights?.uniforms.skyDetail.value || 0,
    drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles
  };
}

function initRenderer() {
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  $('stage').appendChild(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.info.autoReset = false;
  applyGraphicsTier();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Scheduled in milliseconds so 120 Hz players don't pay double for the same shadows.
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

// CPU telemetry, not GPU timing: rAF interval also includes the display/browser
// scheduler. Keep the last few seconds in typed rings and allocate only on read.
function createFrameTimingSampler(size = 180) {
  const spans = new Float64Array(size);
  const sims = new Float64Array(size);
  const huds = new Float64Array(size);
  const submits = new Float64Array(size);
  const ticks = new Uint8Array(size);
  const shadows = new Uint8Array(size);
  let cursor = 0, count = 0;
  const avg = buffer => {
    let sum = 0;
    for (let i = 0; i < count; ++i) sum += buffer[i];
    return count ? sum / count : 0;
  };
  return {
    record(interval, sim, hud, submit, steps, shadow) {
      if (!(interval > 0) || !Number.isFinite(interval)) return;
      spans[cursor] = interval;
      sims[cursor] = sim;
      huds[cursor] = hud;
      submits[cursor] = submit;
      ticks[cursor] = steps;
      shadows[cursor] = Number(shadow);
      cursor = (cursor + 1) % size;
      count = Math.min(count + 1, size);
    },
    reset() { cursor = count = 0; },
    snapshot() {
      const sorted = spans.slice(0, count).sort();
      const percentile = at => count ? sorted[Math.ceil(count * at) - 1] : 0;
      const frameMs = avg(spans);
      return {
        samples: count, estimatedFps: frameMs ? 1000 / frameMs : 0,
        frameMs, medianMs: percentile(0.5), p95Ms: percentile(0.95),
        simCpuMs: avg(sims), hudCpuMs: avg(huds), renderSubmitCpuMs: avg(submits),
        simStepsPerFrame: avg(ticks), shadowFrames: Math.round(avg(shadows) * count)
      };
    }
  };
}
const frameTiming = createFrameTimingSampler();

function stepSim(dt) {
  G.time += dt;
  processTimers();
  updateRound(dt);
  if (G.state !== 'playing') { input.firePressed = false; return false; }
  updatePlayer(dt);
  if (player.alive) handleShooting();
  else updateSpectate(dt);
  updateProjectiles(dt);
  updateSmokes(dt);
  updateFires(dt);
  updateBots(dt);
  if (G.phase !== 'buy') { updateBomb(dt); updatePickups(dt); }
  TeamRadio.update(); // resolve after players/bots establish current-tick intent
  updateSpotted();
  updateFx(dt);
  updateDust(dt, camera.position);
  G.dmgFlash = damp(G.dmgFlash, 0, 4, dt);
  updateSmokeOcclusion();
  input.firePressed = false;
  return G.state === 'playing' && !G.paused && !G.buyOpen;
}

function renderScene() {
  if (!renderer) return;
  if (G.state === 'playing' && !G.paused && !G.buyOpen && player?.alive) syncPlayerCameraAim();
  renderer.info.reset(); // Aggregate world, shadow, and first-person passes for this frame.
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
  const rawDt = lastFrameT ? (now - lastFrameT) / 1000 : 0;
  lastFrameT = now;
  if (document.hidden) {
    simulationClock.reset();
    frameTiming.reset();
    video.lastMode = '';
    video.windowMs = video.samples = video.fastWindows = video.slowWindows = 0;
    return;
  }
  const playing = G.state === 'playing' && !G.paused && !G.buyOpen;
  const measureFrame = playing && video.lastMode === 'playing';
  let steps = 0, simCpuMs = 0;
  DustOnline.frame(now,rawDt);
  if (playing && !DustOnline.isGuest()) {
    if (measureFrame) collectFrameTiming(rawDt);
    const start = measureFrame ? performance.now() : 0;
    steps = simulationClock.advance(measureFrame ? rawDt : 1 / 60, stepSim);
    if (measureFrame) simCpuMs = performance.now() - start;
  } else {
    simulationClock.reset();
    if(playing&&DustOnline.isGuest())steps=1;
  }
  const menu = G.state === 'menu';
  const frozen = !playing && !menu;
  const staticMenu = menu && reducedMenuMotion.matches;
  const mode = frozen ? G.state + ':' + G.paused + ':' + G.buyOpen : menu ? (staticMenu ? 'menu-static' : 'menu') : 'playing';
  const changed = video.lastMode !== mode;
  if (frozen && !changed && !video.dirty) return;
  if (staticMenu && !changed && !video.dirty) return;
  // The menu background is decorative; serve it at 30 Hz even on high-refresh displays.
  if (menu && !staticMenu && !changed && !video.dirty && now - video.lastDraw < 31) return;
  if (menu) {
    const menuDt = staticMenu ? 0 : Math.min((now - video.lastDraw) / 1000, 0.05);
    G.menuT += menuDt;
    updateMenuCamera();
    if (!staticMenu) {
      updateFx(menuDt);
      updateDust(menuDt, camera.position);
    }
  }
  const hudStart = measureFrame ? performance.now() : 0;
  // Above 60 Hz a render-only frame normally has no new state for the HUD.
  // Overlay callbacks still update their own UI immediately.
  if ((steps || changed || video.dirty) && (G.state === 'playing' || G.state === 'matchEnd')) updateHUD(changed);
  const submitStart = measureFrame ? performance.now() : 0;
  const shadowHz = graphicsTier().shadowHz;
  // The menu camera moves but all sun casters are static; retain that shadow
  // map through the decorative orbit. Gameplay casters advance only on ticks.
  if (shadowHz && (changed || (steps && now - video.lastShadow >= 1000 / shadowHz - 1))) {
    renderer.shadowMap.needsUpdate = true;
  }
  const shadowFrame = renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate;
  if (shadowFrame) video.lastShadow = now;
  renderScene();
  if (measureFrame) frameTiming.record(rawDt * 1000, simCpuMs, submitStart - hudStart,
    performance.now() - submitStart, steps, shadowFrame);
  video.lastMode = mode;
  video.lastDraw = now;
  video.dirty = false;
}

function boot() {
  try {
    loadSettings();
    readVideoSettings();
    buildTextures();
    buildMaterials();
    initRenderer();
    buildGrid();
    buildWorld();
    captureSceneLighting();
    captureVideoTextures();
    applyGraphicsTier();
    applySceneLighting();
    initFx();
    buildViewModels();
    initPlayer();
    initBots();
    initBomb();
    initUI();
    initTeamRadioPresentation();
    bindEvents();
    MajorMode.bind();
    DustOnline.bind();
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
    groundHeightAt, launchGrenade, throwParamsFromCamera, updateProjectiles, raycastBots, lossBonus, competitiveRoundIncome, botLobPlan, handleShooting, updatePlayer,
    spawnSmoke, updateSmokes, disturbSmokeAt, smokeBlocksPoint, smokeBlocksSeg, updateSmokeOcclusion, botThrowSetup, botStateUpdate, updateBot, updateBomb, get smokes() { return smokes; },
    botThink, botConsiderClutchWeapon, smokeCovers, defuseDecision, markWeaponKnown, renderScoreboard, showScoreboard,
    triggerCTRotation, updateSpotted, dispatchBotIntel, updateAttackSupport, requestBotUtility, updateBotUtility,
    igniteFire, updateFires, clearFires, fireAt, get fires() { return fires; },
    C4_BLAST_LETHAL, C4_BLAST_MAX, C4_BLAST_DAMAGE, removePickupFromWorld, botFindLoot, botTakeLoot, collectAssists, detonateNade,
    rayWorld, losClear, circleBlocked, physicalBlockedAt, moveEntity, staticWorld, CRATE_PAIRS, CRATE_SINGLES, WEAPONS, PLANT_TILES, tileCenter, worldToTile, getBuySections, plantBombByPlayer,
    get camera() { return camera; },
    get frameCount() { return frameCount; },
    get simClock() { return simulationClock.snapshot(); },
    plantSiteAt, SITE_PLANT_RADIUS, interactPressed, issueOrders,
    get renderStats() { return getRenderStats(); },
    get frameTiming() { return frameTiming.snapshot(); },
    startGameFromMenu, startMatch, startRound, beginLivePhase, buyItem, refundItem, refundInfo, buyRecordIndex, switchSlot, setScoped, openBuyMenu, closeBuyMenu,
    pauseGame, resumeGame, quitToMenu, updateHUD, renderScene, stepSim, fireGun, endRound, startReload, throwNade, knifeAttack, applyDamage, reviewRetakeClock, alertBotsNear, showHitmarker, showKillPop, showToast, showBanner, tryPickupNearby, tryPickupBomb, spawnPickup, updatePickups, plantBombByPlayer, dropBotLoot,
    debug: {
      reloadVisual() {
        const model = view.model, rig = model?.reloadRig;
        return rig ? { id: rig.id, visible: model.outer.visible, magazine: rig.magazine.position.length(), arm: rig.arm.position.length() } : null;
      },
      majorCampaign() { return MajorMode.inspect(); },
      resetFrameTiming() { frameTiming.reset(); },
      start(startingSide, exhibition = false) {
        startGameFromMenu(true, { startingSide, exhibition });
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

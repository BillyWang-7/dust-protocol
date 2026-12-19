/* ============================================================
   DUST PROTOCOL — player movement, first-person camera and spectating
   ============================================================ */
const keys = {};
const input = { fireHeld: false, firePressed: false, jumpQueued: false, wheelAcc: 0 };
const view = { id: null, model: null, smPos: null, smRot: null, smValid: false };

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

/* ---------------- player update ---------------- */
function syncPlayerCameraAim(roll = camera.rotation.z) {
  // Raw pointer events can arrive between simulation ticks; consume the same
  // live yaw/pitch for the next render and for the authoritative shot camera.
  const sh = G.shake;
  const yaw = player.yaw + player.recoilY + sh * 0.018 * Math.sin(G.time * 71.0 + 1.3);
  const pitch = clamp(player.pitch + player.recoilP, -1.53, 1.53) + sh * 0.018 * Math.sin(G.time * 63.0);
  camera.rotation.set(pitch, yaw, roll);
}

function updatePlayer(dt) {
  if (!player) return;
  // decay flash timer even when dead
  if (G.flashTimer > 0) G.flashTimer = Math.max(0, G.flashTimer - dt);
  if (!player.alive) {
    hideTrajPreview();
    if (player.reloading) cancelPlayerReload();
    if (view.model) view.model.outer.visible = false;
    return;
  }
  // `active`: interactions such as defuse / plant / C4 pickup are disabled after the round ends
  const active = G.state === 'playing' && !G.paused && !G.buyOpen && G.phase !== 'roundEnd';
  // free movement continues through the 6s post-round looting window (live, planted and roundEnd)
  const canMove = G.state === 'playing' && !G.paused && !G.buyOpen && G.phase !== 'buy';
  // On the fallback cursor edge, turn before deriving movement and weapon aim.
  if (canMove && !G.locked && G.fallbackLock && typeof pointerLook !== 'undefined' && (pointerLook.edgeX || pointerLook.edgeY)) {
    player.yaw -= pointerLook.edgeX * 2.1 * dt;
    player.pitch = clamp(player.pitch - pointerLook.edgeY * 2.1 * 0.72 * dt, -1.5, 1.5);
    player.swayX = clamp(player.swayX + pointerLook.edgeX * 30, -22, 22);
  }
  if (!G.locked && G.fallbackLock && (player.yaw > Math.PI || player.yaw < -Math.PI)) {
    player.yaw = ((player.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }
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
  const prevX=player.pos.x,prevZ=player.pos.z;
  moveEntity(player.pos, player.vel.x * dt, player.vel.z * dt, PLAYER_RADIUS);
  const terrainY=terrainHeightAt(player.pos.x,player.pos.z);
  if(player.onGround) player.pos.y=terrainY;
  // gravity & vertical
  if (!player.onGround) {
    player.vel.y -= 15.5 * dt;
    player.pos.y += player.vel.y * dt;
    if (player.pos.y <= terrainY) {
      player.pos.y = terrainY;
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
    const shots = player.sprayCount || 0;
    // A tap settles sooner than a long burst, regardless of render FPS.
    player.bloom = damp(player.bloom, 0, shots < 3 ? 9.4 : (shots < 7 ? 6.4 : 4.1), dt);
    if (player.bloom < 0.0001) player.bloom = 0;
  }
  if (G.time - player.lastShotT > 0.45) player.sprayCount = 0;

  // camera shake
  G.shake = damp(G.shake, 0, 7.5, dt);
  const sh = G.shake;
  camera.position.set(player.pos.x, player.pos.y + eye + bobY - player.landDip * 0.055, player.pos.z);
  syncPlayerCameraAim(-ix * 0.012 * (player.onGround ? 1 : 0.3) + sh * 0.012 * Math.sin(G.time * 57));
  // FOV
  const targetFov = player.scoped ? (player.scopeFov || 22) : 75;
  const newFov = damp(camera.fov, targetFov, 18, dt);
  if (Math.abs(newFov - camera.fov) > 0.005) {
    camera.fov = newFov;
    camera.updateProjectionMatrix();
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
      const site = plantSiteAt(player.pos.x, player.pos.z);
      if (site) {
        player.nearPlant = true; player.plantSite = site;
        if (keys.KeyE && speedNow < 0.9) {
          player.planting = true;
          bomb.plantProgress = clamp(bomb.plantProgress + dt / PLANT_TIME, 0, 1);
          if (bomb.plantProgress >= 1) plantBombByPlayer(site);
        }
      }
    }
    if (!player.planting) bomb.plantProgress = 0;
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
    advancePlayerReload(dt);
  } else if (player.autoReloadAt > 0 && G.time >= player.autoReloadAt) {
    player.autoReloadAt = 0;
    startReload();
  }

  updateViewModel(dt, speedRatio, ix, walking);
  // Probe the same current-tick release pose/velocity handleShooting uses.
  updateTrajPreview();
}

function updateViewModel(dt, speedRatio, ix, walking) {
  setViewModelFaction(player.team);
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
  const reloadProgress=player.reloading&&player.reloadMode!=='pending'
    ? clamp(1-player.reloadT/Math.max(.01,player.reloadDur),0,1):null;
  if(!poseViewModelReload(m,reloadProgress,pos,rot)&&reloadProgress!==null){
    const carry=Math.sin(Math.PI*reloadProgress);
    pos.y-=carry*.091;pos.x-=carry*.044;rot.x-=carry*.24;rot.z+=carry*.28;rot.y+=carry*.17;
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

/* ---------------- spectate camera ---------------- */
// V toggles third / first person. First person shows the teammate's own weapon view (recoil, reload, throw)
// so you can see what they are doing; both views show their HP / armor / weapon / action in the spectate bar.
function updateSpectateViewModel(bot, dt) {
  setViewModelFaction(bot.team);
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
  const fullReload=WEAPONS[bot.weapon]?.reload||2.3;
  const reloadProgress=bot.reloading?clamp(1-bot.reloadT/fullReload,0,1):null;
  if(!poseViewModelReload(m,reloadProgress,pos,rot)&&reloadProgress!==null){
    const carry=Math.sin(Math.PI*reloadProgress);
    pos.y-=carry*.091;rot.x-=carry*.24;rot.z+=carry*.28;rot.y+=carry*.17;
  }
  if (bot.throwT > 0) {
    const sn = Math.sin(Math.PI * clamp(1 - bot.throwT / 0.35, 0, 1));
    pos.z -= sn * 0.2; pos.y += sn * 0.05; rot.x -= sn * 0.85;
  }
  m.outer.position.copy(pos); m.outer.rotation.copy(rot);
  if (m.flashMesh) m.flashMesh.visible = bot.flashT > 0;
  if (m.flashSide) m.flashSide.visible = bot.flashT > 0;
}

function getSpectateRoster() {
  return player ? bots.filter(b => b.alive && (G.cpuOnly || b.team === player.team)) : [];
}
function getSpectatedBot() {
  if (!player || player.alive || G.state !== 'playing') return null;
  const alive = getSpectateRoster();
  return alive.find(b => b.id === G.spectateTargetId) ||
    (alive.length ? alive[((G.spectateIdx % alive.length) + alive.length) % alive.length] : null);
}

function cycleSpectatedBot() {
  const roster = getSpectateRoster(), current = getSpectatedBot();
  if (!roster.length) return;
  G.spectateIdx = (roster.indexOf(current) + 1) % roster.length;
  G.spectateTargetId = roster[G.spectateIdx].id;
  G.specYaw = null;
}
const specDesired = new THREE.Vector3();
const specFrom = new THREE.Vector3();
const specArm = new THREE.Vector3();
let lastSpectateMode = '';
function canFreeSpectate() {
  if (!player || player.alive || G.state !== 'playing') return false;
  const alive = bots.filter(seat => seat.alive);
  return (G.cpuOnly || alive.length > 0) && alive.every(seat => seat.isBot === true && !seat.remoteHuman);
}
function isFreeSpectator() { return !!G.spectateFree && canFreeSpectate(); }
function cycleSpectatePerspective() {
  if (!player || player.alive || G.state !== 'playing') return;
  if (!canFreeSpectate()) G.spectateFree = false;
  if (isFreeSpectator()) { G.spectateFree = false; G.spectateFP = false; G.specYaw = null; }
  else if (canFreeSpectate() && (G.spectateFP || !getSpectateRoster().length)) {
    G.spectateFP = false; G.spectateFree = true;
    G.specYaw = camera.rotation.y; G.specPitch = camera.rotation.x;
  } else G.spectateFP = !G.spectateFP;
}

function updateSpectate(dt) {
  if (G.spectateFree && !canFreeSpectate()) { G.spectateFree = false; G.specYaw = null; }
  for (const b of bots) b.specHide = false;
  if (isFreeSpectator()) {
    lastSpectateMode = 'free';
    G.spectateBot = null;
    if (view.model) view.model.outer.visible = false;
    const yaw = G.specYaw ?? camera.rotation.y, pitch = G.specPitch ?? camera.rotation.x;
    const forward = Number(!!keys.KeyW) - Number(!!keys.KeyS);
    const strafe = Number(!!keys.KeyD) - Number(!!keys.KeyA);
    const rise = Number(!!keys.Space) - Number(!!(keys.ControlLeft || keys.ControlRight || keys.KeyC));
    const amount = dt * (keys.ShiftLeft ? 18 : 8) / (Math.hypot(forward, strafe, rise) || 1);
    camera.position.x = clamp(camera.position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * amount, -GW * TILE / 2, GW * TILE / 2);
    camera.position.z = clamp(camera.position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * amount, -GH * TILE / 2, GH * TILE / 2);
    camera.position.y = clamp(camera.position.y + rise * amount, 1.2, 30);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    if (camera.fov !== 75) { camera.fov = 75; camera.updateProjectionMatrix(); }
    return;
  }
  const b = getSpectatedBot();
  const mode = b ? (G.spectateFP ? 'eyes' : 'orbit') : 'overview';
  const cut = b !== G.spectateBot || lastSpectateMode !== mode;
  lastSpectateMode = mode;
  G.spectateBot = b;
  if (b) {
    G.spectateTargetId = b.id;
    const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    if (G.spectateFP) {
      // first person: sit in the teammate's eyes and show their weapon view
      b.specHide = true;
      camera.position.set(b.pos.x + fx * 0.1, b.pos.y + 1.62 - (b.crouchK || 0) * 0.44, b.pos.z + fz * 0.1);
      camera.rotation.y = b.yaw; camera.rotation.x = b.viewPitch || 0; camera.rotation.z = 0;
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
    const desired = specDesired.set(b.pos.x - cfx * orbit, b.pos.y + 1.25 + 2.6 * sp2, b.pos.z - cfz * orbit);
    // Cut to a fresh target/view instead of gliding through the intervening
    // map. When following, check the actual eased pose against the wall.
    if (!cut) desired.lerpVectors(camera.position, desired, 1 - Math.exp(-9 * dt));
    // avoid camera going into walls — pull it toward the teammate
    const from = specFrom.set(b.pos.x, b.pos.y + 1.35, b.pos.z);
    const arm = specArm.copy(desired).sub(from);
    const maxArm = arm.length();
    if (maxArm > 0.01) {
      arm.multiplyScalar(1 / maxArm);
      const reach = Math.min(4.35, maxArm);
      const wall = rayWorld(from, arm, reach, 0.06);
      desired.copy(from).addScaledVector(arm, wall ? Math.max(0, wall.t - 0.18) : reach);
    }
    camera.position.copy(desired);
    camera.lookAt(b.pos.x, b.pos.y + 1.25, b.pos.z);
  } else {
    if (view.model) view.model.outer.visible = false;
    const target = (bomb && (bomb.state === 'planted' || bomb.state === 'defused' || bomb.state === 'exploded')) ? bomb.pos : specFrom.set(0, 0, 0);
    const ang = G.time * 0.25;
    const desired = specDesired.set(target.x + Math.cos(ang) * 9, 9.5, target.z + Math.sin(ang) * 9);
    if (cut) camera.position.copy(desired);
    else camera.position.lerp(desired, 1 - Math.exp(-3 * dt));
    camera.lookAt(target.x, 0.5, target.z);
  }
  const newFov = damp(camera.fov, 68, 8, dt);
  if (Math.abs(newFov - camera.fov) > 0.01) { camera.fov = newFov; camera.updateProjectionMatrix(); }
}

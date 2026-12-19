(() => {
  const d = __DP;
  const results = [];
  const must = (condition, label) => {
    if (!condition) throw new Error('graphics: ' + label);
    results.push(label);
  };
  const preset = name => {
    const button = document.querySelector('[data-video="' + name + '"]');
    if (!button) throw new Error('Missing preset control: ' + name);
    button.click();
    d.renderScene();
    return d.renderStats;
  };
  // A known DPR makes tiers comparable on developer workstations and CI.
  const dpr = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
  Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
  const far = d.camera.far;
  const maxMap = d.renderer.capabilities.maxTextureSize;
  const maxAniso = d.renderer.capabilities.getMaxAnisotropy();
  let tiers;
  try {
    // Exercise material compilation while switching profiles with two active
    // utilities; their rendering state must not become a difficulty setting.
    d.startMatch({ startingSide: 'CT' });
    d.beginLivePhase();
    d.player.pos.set(34, 0, -26);
    d.player.yaw = -Math.PI / 2;
    d.player.pitch = 0;
    d.player.vel.set(0, 0, 0);
    d.updatePlayer(0);
    d.spawnSmoke(new d.THREE.Vector3(41, 0, -25));
    d.igniteFire(new d.THREE.Vector3(38, 0, -31), null);
    d.updateSmokes(0.5);
    d.updateFires(0.5);
    const smoke = d.smokes.at(-1)?.visual;
    const fire = d.fires.at(-1)?.visual;
    must(smoke?.material.isShaderMaterial && fire?.material.isShaderMaterial,
      'live smoke/fire shader fixtures are visible on the test lane');
    const smokeFade = smoke.material.uniforms.uFade.value;
    const fireFade = fire.material.uniforms.uFade.value;
    tiers = ['performance', 'balanced', 'quality', 'ultra'].map(preset);
    must(smoke.material.uniforms.uFade.value === smokeFade && fire.material.uniforms.uFade.value === fireFade,
      'live smoke/fire density unchanged by graphics presets');
    for (const [i, s] of tiers.entries()) {
      const size = Math.min([0, 1024, 2048, 4096][i], maxMap);
      must(s.profile === ['performance', 'balanced', 'quality', 'ultra'][i], 'actual profile: ' + s.preset);
      must(s.shadowSize === size && s.shadowTarget === size, 'real shadow map: ' + s.preset + '/' + size);
      must(s.shadowHz === [0, 20, 30, 60][i], 'shadow redraw limit: ' + s.preset);
      must(s.anisotropy === Math.max(1, Math.min([1, 4, 8, 16][i], maxAniso)),
        'real supported texture filtering: ' + s.preset);
      must(s.skyDetail === [0, 0, 0.48, 0.72][i], 'sky detail profile: ' + s.preset);
      must(i === 0 || s.pixelRatio > tiers[i-1].pixelRatio, 'raster resolution progression: ' + s.preset);
      must(d.camera.far === far, 'unchanged view distance: ' + s.preset);
    }
    const low = preset('performance');
    must(!low.shadows && low.shadowTarget === 0, 'high tier shadow target freed on switch down');
    const high = preset('quality');
    must(high.shadowTarget === Math.min(2048, maxMap), 'shadow target reallocated after switch up');
    must(JSON.parse(localStorage.getItem('dust_protocol_video_v1')).preset === 'quality',
      'existing persistence key saves the explicit preset');
    const auto = preset('auto');
    must(auto.profile === 'quality', 'auto restarts at its quality profile');
    const mouseMove = (dx, dy, x = 360, y = 300) => {
      const event = new MouseEvent('mousemove', { clientX: x, clientY: y });
      Object.defineProperties(event, { movementX: { value: dx }, movementY: { value: dy } });
      document.dispatchEvent(event);
    };
    d.G.locked = true;
    d.G.shake = d.player.recoilP = d.player.recoilY = 0;
    const tickBeforeLook = d.simClock.tick, timeBeforeLook = d.G.time;
    const oldYaw = d.player.yaw;
    mouseMove(137, 42);
    d.renderScene();
    must(oldYaw !== d.player.yaw && d.camera.rotation.y === d.player.yaw
      && d.camera.rotation.x === d.player.pitch && d.simClock.tick === tickBeforeLook && d.G.time === timeBeforeLook,
      'mouse input appears in a render-only frame without moving simulation time');
    const crosshairRay = d.camera.quaternion.clone();
    const oldClone = d.camera.quaternion.clone;
    let fireRay;
    d.camera.quaternion.clone = function () {
      const q = oldClone.call(this);
      if (!fireRay) fireRay = q;
      return q;
    };
    try { d.fireGun(); }
    finally { delete d.camera.quaternion.clone; }
    must(fireRay?.equals(crosshairRay), 'shot receives the same camera quaternion as the last visible aim');
    d.renderScene();
    must(!crosshairRay.equals(d.camera.quaternion), 'recoil appears on the next render, not the next tick');
    d.G.locked = false;
    d.G.fallbackLock = true;
    d.G.shake = d.player.recoilP = d.player.recoilY = 0;
    mouseMove(0, 0, window.innerWidth - 1);
    const preEdgeYaw = d.player.yaw;
    d.updatePlayer(1 / 60);
    must(d.player.yaw !== preEdgeYaw && d.camera.rotation.y === d.player.yaw,
      'window-edge fallback turning reaches the simulation aim in the same tick');
    d.startMatch({ exhibition: true });
    d.beginLivePhase();
    const a = d.bots[0], b = d.bots.find(other => other.team !== a.team);
    d.G.spectateFP = false;
    d.G.spectateTargetId = a.id;
    d.stepSim(1 / 60);
    const oldOrbit = d.camera.position.clone();
    d.G.spectateTargetId = b.id;
    d.stepSim(1 / 60);
    const anchor = b.pos.clone().add(new d.THREE.Vector3(0, 1.35, 0));
    must(oldOrbit.distanceTo(anchor) > 50 && d.camera.position.distanceTo(anchor) < 4.5,
      'switching distant spectators cuts to the new orbit instead of crossing rooms');
    d.camera.position.copy(oldOrbit); // adversarial starting pose for orbit easing
    d.stepSim(1 / 60);
    anchor.copy(b.pos).add(new d.THREE.Vector3(0, 1.35, 0));
    const arm = d.camera.position.clone().sub(anchor), armLength = arm.length();
    must(armLength < 4.5 && (armLength < .03 || !d.rayWorld(anchor, arm.normalize(), armLength - .02)),
      'eased third-person camera is constrained to the live unobstructed orbit');
  } finally {
    if (dpr) Object.defineProperty(window, 'devicePixelRatio', dpr);
    else delete window.devicePixelRatio;
  }
  return { passed: results.length, results, tiers, frameTiming: d.frameTiming };
})()

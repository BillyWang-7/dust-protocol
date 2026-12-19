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
  } finally {
    if (dpr) Object.defineProperty(window, 'devicePixelRatio', dpr);
    else delete window.devicePixelRatio;
  }
  return { passed: results.length, results, tiers };
})()

// Optional comparative report; not an FPS gate. Run with browser.mjs as the
// fourth CLI argument. DUST_BROWSER can select a particular Chrome/Edge.
(async () => {
  const d = __DP;
  const aim = [34, -26, -Math.PI / 2];
  const profiles = ['performance', 'balanced', 'quality', 'ultra'];
  const report = [];
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const realRandom = Math.random;
  const choose = name => document.querySelector('[data-video="' + name + '"]').click();
  try {
    for (const profile of profiles) {
      let seed = 0xf4d039c3;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
      choose(profile);
      d.startMatch({ startingSide: 'CT' });
      d.beginLivePhase();
      const p = d.player;
      d.G.fallbackLock = false;
      p.pos.set(aim[0], 0, aim[1]);
      p.yaw = aim[2];
      p.pitch = 0.04;
      d.updatePlayer(0);
      d.spawnSmoke(new d.THREE.Vector3(41, 0, -25));
      d.igniteFire(new d.THREE.Vector3(38, 0, -31), null);
      d.updateSmokes(0.5);
      d.updateFires(0.5);
      d.renderScene(); // warm new shadow target/compiled shader
      await sleep(250);
      d.debug.resetFrameTiming();
      const wallStart = performance.now();
      while (performance.now() - wallStart < 2500 && d.frameTiming.samples < 80) await sleep(90);
      const { pixelRatio, shadowSize, drawCalls, triangles } = d.renderStats;
      report.push({ profile, pixelRatio, shadowSize, drawCalls, triangles, ...d.frameTiming });
    }
  } finally {
    Math.random = realRandom;
    choose('auto');
  }
  return {
    note: 'rAF interval reflects browser/display scheduling as well as work; renderSubmitCpuMs is not GPU time. Compare runs on the same device/browser. Low sample counts mean a throttled/background runner.',
    report
  };
})()

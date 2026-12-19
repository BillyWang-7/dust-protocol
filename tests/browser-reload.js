(() => {
  const d = __DP;
  const passed = [];
  const must = (ok, message) => { if (!ok) throw new Error('Reload controls: ' + message); passed.push(message); };
  const key = (type, code, repeat = false) =>
    document.dispatchEvent(new KeyboardEvent(type, { code, key: code.slice(3).toLowerCase(), repeat, bubbles: true }));
  const tick = n => { for (let i = 0; i < n; i++) d.updatePlayer(1 / 60); };
  const fixture = () => {
    d.debug.start('CT');
    d.beginLivePhase();
    d.G.locked = true;
    d.G.fallbackLock = false;
    d.debug.give('usp', false, false, [0, 0, 0, 0]);
    d.player.drawT = 0;
    d.player.ammo.usp.mag = 6;
    d.player.ammo.usp.reserve = 24;
    return d.player;
  };
  let p = fixture();
  d.G.reloadPreference = 'hold';
  key('keydown', 'KeyR');
  must(p.reloadMode === 'pending', 'physical reload enters a quiet decision window');
  key('keyup', 'KeyR'); tick(1); d.updateHUD(true);
  must(p.reloadMode === 'fast' && document.getElementById('reloadLabel').textContent === '快速换弹',
    'tap starts normal reload and displays its actual mode');
  tick(200);
  must(p.ammo.usp.mag === 12 && p.ammo.usp.reserve === 12, 'tap transfers one full spare magazine');
  p = fixture();
  key('keydown', 'KeyR'); tick(12); d.updateHUD(true);
  must(p.reloadMode === 'silent' && document.getElementById('reloadLabel').textContent.includes('静音'),
    'Hold enters silent mode and visibly labels it');
  tick(8);
  const slowLeft = p.reloadT;
  key('keyup', 'KeyR'); tick(1);
  must(p.reloadMode === 'fast' && Math.abs(p.reloadT - (slowLeft - 1 / 60)) < 1e-9,
    'Hold releases to fast without a progress jump');
  p = fixture();
  d.G.paused = true;
  document.querySelector('[data-reload-mode="toggle"]').click();
  must(d.G.reloadPreference === 'toggle' && JSON.parse(localStorage.getItem('dust_protocol_settings_v1')).reloadPreference === 'toggle'
    && document.querySelector('[data-reload-mode="toggle"]').getAttribute('aria-pressed') === 'true',
    'real settings button persists and announces Toggle');
  d.G.paused = false;
  key('keydown', 'KeyR'); tick(12);
  key('keydown', 'KeyR', true); tick(1);
  must(p.reloadMode === 'silent', 'keyboard auto-repeat does not toggle out of silent');
  key('keyup', 'KeyR'); tick(8);
  must(p.reloadMode === 'silent', 'Toggle remains silent after release');
  const toggleLeft = p.reloadT;
  key('keydown', 'KeyR'); key('keyup', 'KeyR');
  must(p.reloadMode === 'fast' && p.reloadT === toggleLeft, 'a fresh Toggle tap selects fast without gifting progress');
  d.G.paused = true;
  document.querySelector('[data-reload-mode="hold"]').click();
  d.G.paused = false;
  return { passed: passed.length, results: passed };
})()

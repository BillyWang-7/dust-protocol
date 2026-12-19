import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = ['core','runtime-clock','input-bindings','inventory','weapons']
  .map(name => fs.readFileSync(new URL('../src/js/' + name + '.js', import.meta.url), 'utf8')).join('\n');
function fixture(mode = 'hold', weapon = 'usp', mag = 6) {
  const log = [], heard = [], storage = new Map();
  const env = vm.createContext({
    keys: {}, input: { firePressed: false, fireHeld: false }, shots: 0,
    localStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) },
    Sound: { reload: stage => log.push(stage) },
    reportBotSound: (_pos,_team,_radius,kind) => heard.push(kind)
  });
  vm.runInContext(code, env);
  const run = src => vm.runInContext(src, env);
  run(`
    G.state='playing'; G.phase='live'; G.reloadPreference=${JSON.stringify(mode)};
    player={alive:true, team:CT, pos:{}, inv:{secondary:${JSON.stringify(weapon)}},
      slot:'secondary', ammo:{}, drawT:0, reloading:false, nextFire:0};
    initAmmo(${JSON.stringify(weapon)});
    curAmmo().mag=${mag};
    fireGun=()=>{ shots++; };
    readGameBindings();
  `);
  return {
    log, heard, env, run,
    key: 'KeyR',
    press() { run(`holdGamePhysical('${this.key}',logicalGameCode('${this.key}'));pressPlayerReload();`); },
    release() { run(`releaseGamePhysical('${this.key}');`); },
    frame(count = 1) { run(`for(let i=0;i<${count};i++) advancePlayerReload(1/60);`); },
    state() { return JSON.parse(run('JSON.stringify({mode:player.reloadMode,t:player.reloadT,mag:curAmmo().mag,reserve:curAmmo().reserve})')); },
    finish() {
      let n = 0;
      while (run('player.reloading') && n < 600) { this.frame(); n++; }
      assert.ok(n < 600, 'reload completes');
      return n;
    }
  };
}

const fast = fixture();
fast.press(); fast.frame(3);
assert.equal(fast.state().mode, 'pending');
assert.equal(fast.state().t, 2.2);
assert.deepEqual(fast.log, [], 'no first sound leaks during hold-decision window');
fast.release(); fast.frame();
assert.equal(fast.state().mode, 'fast');
assert.deepEqual(fast.log, ['out']);
assert.deepEqual(fast.heard, ['reload']);
fast.run('input.firePressed=true;handleShooting()');
assert.equal(fast.env.shots, 0, 'reload blocks shots until magazine exchange');
const fastTicks = fast.finish() + 1;
fast.run('handleShooting()');
assert.equal(fast.env.shots, 1);
assert.deepEqual(fast.log, ['out', 'in', 'bolt']);
assert.deepEqual(fast.state(), { mode: null, t: 0, mag: 12, reserve: 12 });

const held = fixture();
held.press(); held.frame(12);
assert.equal(held.state().mode, 'silent');
assert.equal(held.state().t, 2.2, 'silent gets no free fast progress during the hold decision');
const silentTicks = held.finish();
assert.ok(silentTicks > fastTicks);
assert.deepEqual(held.log, [], 'full silent reload produces no cue');
assert.deepEqual(held.heard, [], 'full silent reload produces no AI alert');
assert.deepEqual(held.state(), fast.state(), 'both modes make the same full magazine exchange');

const release = fixture();
release.press(); release.frame(36);
const remaining = release.state().t;
release.release(); release.frame();
assert.equal(release.state().mode, 'fast');
assert.ok(Math.abs(release.state().t - (remaining - 1/60)) < 1e-9,
  'Hold release changes future speed, not progress already earned');
assert.deepEqual(release.heard, ['reload']);

const toggle = fixture('toggle');
toggle.press(); toggle.frame(12); toggle.release(); toggle.frame(18);
assert.equal(toggle.state().mode, 'silent');
const toggleRemaining = toggle.state().t;
toggle.press(); toggle.release();
assert.equal(toggle.state().mode, 'fast');
assert.equal(toggle.state().t, toggleRemaining, 'toggle tap does not create or reset work');
assert.equal(toggle.heard.length, 1);

const mash = fixture();
mash.press(); mash.release(); mash.frame();
mash.press(); mash.frame(16);
assert.equal(mash.state().mode, 'fast', 'tap then hold cannot exploit fast prep for a silent reload');
mash.release();
mash.run('cancelPlayerReload()');
assert.deepEqual(mash.log, ['out']);
mash.press(); mash.frame(12); mash.finish();
assert.deepEqual(mash.log, ['out'], 'old audible stages cannot leak into a new silent reload');

for (const frames of [4, 18]) {
  const interrupted = fixture();
  interrupted.press(); interrupted.frame(frames);
  interrupted.run('cancelHeldPlayerReload()');
  interrupted.release(); interrupted.frame(400);
  assert.deepEqual(interrupted.state(), {mode: null, t: 0, mag: 6, reserve: 24});
  assert.deepEqual(interrupted.log, []);
}

const rebound = fixture('toggle');
rebound.run("changeGameBinding('reload','KeyJ'); saveSettings(); G.reloadPreference='hold'; loadSettings()");
rebound.key = 'KeyJ'; rebound.press(); rebound.frame(12); rebound.release(); rebound.frame(20);
assert.equal(rebound.state().mode, 'silent', 'remapped key and persisted Toggle survive reload');
rebound.run("player.inv.secondary='glock';initAmmo('glock')");
rebound.frame();
assert.deepEqual(rebound.state(), { mode: null, t: 0, mag: 20, reserve: 60 }, 'gun replacement cancels stale transaction');

const dry = fixture('hold', 'usp', 0);
dry.run('startReload()');
assert.equal(dry.state().mode, 'fast', 'automatic reload bypasses hold decision');
assert.deepEqual(dry.heard, ['reload']);
console.log('Reload: tap, Hold, Toggle, no first/stale sound, ammo, firing, rebind, settings, cancellation and auto pass.');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../src/js/bots.js', import.meta.url), 'utf8');
class Vector {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  copy(v) { return this.set(v.x, v.y, v.z); }
}
const entity = (team, x = 0, z = 0, kit = false) => ({
  team, pos: new Vector(x, 0, z), alive: true, defusing: false, defuseKit: kit,
  index: 2, yaw: 0, lastSeenT: -10, lastSeenPos: new Vector(), heardT: -10,
  state: 'idle', holdYaw: 0, weapon: 'usp', ammoMag: 9,
});
function setup({ fuse = 40, wall = false, smoke = false } = {}) {
  const player = entity('CT', 1, 0);
  const noop = () => {};
  const web = {
    G: { phase: 'planted', state: 'playing', time: 100, difficulty: 'normal', stats: { defuses: 0 } },
    player, bots: [], CT: 'CT', TT: 'T', DEFUSE_TIME: 10, DEFUSE_KIT_TIME: 5, BOMB_TIMER: 40, MAX_MONEY: 16000,
    bomb: {
      state: 'planted', pos: new Vector(), timer: fuse, activeDefuser: null, defuseProgress: 0,
      nextDefuseTick: 0, nextDefuseAlertT: 0, nextBeep: 0, mesh: { visible: false },
      ledMat: { color: { setHex: noop }, emissive: { setHex: noop } },
    },
    wall, smoke, THREE: { Vector3: Vector }, WEAPONS: { usp: { kind: 'gun' } },
    DIFFICULTY: { normal: { ctReact: 0.2, reaction: 0.2 } }, result: null,
    clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)),
    losClear: (_ax, _az, _bx, _bz, ignoreSmoke) => !web.wall && (!web.smoke || ignoreSmoke),
    Sound: { defuseTick: noop, beep: noop }, rand: (a, b) => (a + b) / 2,
    showMoneyDelta: noop, addKillfeed: noop,
  };
  player.money = 800;
  vm.createContext(web);
  vm.runInContext(code + "\nendRound = (_winner, _reason, kind) => { result = kind; }; explodeBomb = () => { result = 'explosion'; };", web);
  return web;
}
function step(web, dt) { web.G.time += dt; web.updateBomb(dt); }

let web = setup();
web.player.defusing = true;
for (let i = 0; i < 99; i++) step(web, 0.1);
assert.equal(web.result, null);
step(web, 0.1);
assert.equal(web.result, 'defuse');
assert.equal(web.player.money, 1100);
assert.equal(web.G.stats.defuses, 1);

web = setup();
web.player.defusing = true;
web.player.defuseKit = true;
step(web, 4.99);
assert.equal(web.result, null);
step(web, 0.01);
assert.equal(web.result, 'defuse');

web = setup({ fuse: 0.05 });
web.player.defusing = true;
web.bomb.activeDefuser = web.player;
web.bomb.defuseProgress = 0.991; // 90ms left to defuse; fuse wins even in a 100ms step.
step(web, 0.1);
assert.equal(web.result, 'explosion');
web = setup({ fuse: 0.05 });
web.player.defusing = true;
web.bomb.activeDefuser = web.player;
web.bomb.defuseProgress = 0.996;
step(web, 0.1);
assert.equal(web.result, 'defuse');

web = setup();
web.player.defusing = true;
step(web, 2);
web.player.defusing = false;
step(web, 0.01);
assert.equal(web.bomb.defuseProgress, 0);
web.player.defusing = true;
const bot = entity('CT', 2, 0, true);
bot.defusing = true;
web.bomb.botDefuser = bot;
step(web, 1);
assert.equal(web.bomb.activeDefuser, web.player);
assert.equal(web.bomb.defuseProgress, 0.1);
web.player.defusing = false;
step(web, 1);
assert.equal(web.bomb.activeDefuser, bot);
assert.equal(web.bomb.defuseProgress, 0.2);

web = setup({ wall: true });
web.player.defusing = true;
step(web, 2);
assert.equal(web.bomb.defuseProgress, 0);
web.wall = false;
web.player.team = 'T';
step(web, 2);
assert.equal(web.bomb.defuseProgress, 0);
web.player.team = 'CT';
web.G.phase = 'roundEnd';
web.G.phaseTime = 4;
step(web, 2);
assert.equal(web.bomb.timer, 34);
assert.equal(web.bomb.defuseProgress, 0);
assert.equal(web.G.phaseTime, 4);

web = setup();
const t = entity('T', 0, 0);
web.bots.push(t);
web.reportBotSound(new Vector(7, 0, 0), 'CT', 12, 'step');
assert.equal(t.heardKind, 'step');
assert.equal(t.lastSeenT, -10);
assert.notEqual(t.heardPos.z, 0);
assert.equal(t.target, undefined);
web.wall = true;
web.G.time += 1;
web.reportBotSound(new Vector(7, 0, 0), 'CT', 12, 'step');
assert.equal(t.heardT, 100); // The same sound is muffled behind cover.

web = setup({ smoke: true });
web.player.pos.set(0, 0, -12);
web.player.defusing = true;
web.bomb.pos.set(0, 0, -12);
web.bomb.playerDefusing = true;
web.bomb.defuseProgress = 0.5;
const shooter = entity('T');
web.bots.push(shooter);
vm.runInContext('Math.random = () => 0;', web);
web.botThink(shooter, false);
assert.equal(shooter.target, null); // No audible cue, no x-ray defuser.
shooter.heardDefuseUntil = web.G.time + 1;
web.botThink(shooter, false);
assert.equal(shooter.target.isMemory, true);
assert.notStrictEqual(shooter.target, web.player);
assert.notStrictEqual(shooter.target.pos, web.bomb.pos);
web.player.pos.x += 1;
assert.equal(shooter.target.pos.x, 0);
console.log('Gameplay regressions: 10s / 5s, fuse order, released and transferred intent, wall/team checks, post-round fuse, sound occlusion, non-tracking smoke snapshots.');

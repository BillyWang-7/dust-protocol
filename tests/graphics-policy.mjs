import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../src/js/main.js', import.meta.url), 'utf8');
const settings = new Map();
const viewport = { devicePixelRatio: 1, innerWidth: 1920, innerHeight: 1080, matchMedia: () => ({ matches: false }) };
let ratio = 1;
const shadowMap = { enabled: false, needsUpdate: false };
const capabilities = { maxTextureSize: 4096, getMaxAnisotropy: () => 8 };
const renderer = { shadowMap, capabilities, getPixelRatio: () => ratio, setPixelRatio: v => { ratio = v; } };
const ctx = vm.createContext({
  window: viewport, renderer, syncVideoUI: () => {},
  localStorage: { getItem: key => settings.get(key), setItem: (key, value) => settings.set(key, value) }
});
const splitAt = src.indexOf('function captureVideoTextures(');
assert.ok(splitAt > src.indexOf('function collectFrameTiming('));
vm.runInContext(src.slice(0, splitAt), ctx);
const run = code => vm.runInContext(code, ctx);
const profile = () => run('graphicsTierName()');
const ticks = (count, dt) => run(`for (let i=0;i<${count};i++) collectFrameTiming(${dt});`);
const key = 'dust_protocol_video_v1';

assert.equal(profile(), 'quality');
ticks(30, 0.04); // one full slow window: stay put
assert.equal(profile(), 'quality');
ticks(30, 0.04); // second slow window: reduce once
assert.equal(profile(), 'balanced');
ticks(20, 0.5); // sustained very slow frames still count, but no single sample dominates
assert.equal(profile(), 'performance');
ticks(75 * 5, 0.016);
assert.equal(profile(), 'performance'); // don't oscillate after one good frame window
ticks(75, 0.016);
assert.equal(profile(), 'balanced');
run("setGraphicsPreset('quality')");
ticks(300, 0.04);
assert.equal(profile(), 'quality'); // explicit tier never auto-demotes
assert.equal(JSON.parse(settings.get(key)).preset, 'quality');
for (const candidate of ['constructor', 'toString', '__proto__', {}]) {
  settings.set(key, JSON.stringify({ preset: candidate }));
  run('readVideoSettings()');
  assert.equal(profile(), 'quality');
}
for (const candidate of ['performance', 'auto', 'balanced', 'ultra']) {
  settings.set(key, JSON.stringify({ preset: candidate }));
  run('readVideoSettings()');
  assert.equal(run('video.preset'), candidate);
}
viewport.devicePixelRatio = 4;
viewport.innerWidth = 3840;
viewport.innerHeight = 2160;
run('applyGraphicsTier()');
assert.equal(ratio, 1); // explicit ultra never exceeds its 4K pixel-area budget
capabilities.maxTextureSize = 2048;
run('applyGraphicsTier()');
assert.equal(ratio, 2048 / 3840); // also honor devices with narrower backing limits
run("setGraphicsPreset('performance')");
assert.equal(shadowMap.enabled, false);
assert.equal(shadowMap.needsUpdate, false);
console.log('Graphics policy: Auto hysteresis, explicit tiers, legacy settings, pixel budget and hardware caps pass.');

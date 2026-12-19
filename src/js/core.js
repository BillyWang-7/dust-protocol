/* ============================================================
   DUST PROTOCOL — core constants, weapons, utilities
   ============================================================ */
'use strict';

const TILE = 2;
const GW = 56;
const GH = 56;
const HALF_W = GW / 2;
const HALF_H = GH / 2;
const WALL_H = 5.4;
const CT = 'CT';
const TT = 'T';
const MATCH_WIN = 13;
const TARGET_SCORE = MATCH_WIN;
const HALF_ROUNDS = 12;
const OT_HALF_ROUNDS = 3;   // overtime (MR3): rounds per half
const OT_WIN = 4;           // overtime round wins needed to take the match
const OT_MONEY = 12500;     // starting money for every overtime
const BUY_DURATION = 10;
const ROUND_RESTART_DELAY = 5;
const LIVE_DURATION = 115;
const BOMB_TIMER = 40;
const C4_BLAST_LETHAL = 11;     // metres: everyone inside this radius dies when the C4 goes off
const C4_BLAST_MAX = 30;        // metres: outer limit of the falloff zone
const C4_BLAST_DAMAGE = 140;    // damage at the edge of the lethal radius (falls off toward C4_BLAST_MAX)
const DEFUSE_TIME = 10.0;       // CS-style: 10 s without a kit
const DEFUSE_KIT_TIME = 5.0;    // with a defuse kit: half the time
const PLANT_TIME = 3.2;
const MAX_MONEY = 16000;
const PLAYER_RADIUS = 0.4;
const EYE_STAND = 1.66;
const EYE_CROUCH = 1.12;

const GAME_VERSION = 'V__VERSION__';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmtMoney = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
const fmtClock = (sec) => {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + pad2(sec % 60);
};
function angDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7 + 17.13) * 43758.5453;
  return n - Math.floor(n);
}
function tileCenter(c, r) {
  return new THREE.Vector3((c + 0.5 - HALF_W) * TILE, 0, (r + 0.5 - HALF_H) * TILE);
}
function tileEdgeX(c) { return (c - HALF_W) * TILE; }
function tileEdgeZ(r) { return (r - HALF_H) * TILE; }
function worldToTile(x, z) {
  return { c: Math.floor(x / TILE + HALF_W), r: Math.floor(z / TILE + HALF_H) };
}
function yawTo(dx, dz) { return Math.atan2(-dx, -dz); }
function fmtWeaponShort(id) {
  const w = WEAPONS[id];
  if (w) return w.short || w.name;
  if (typeof NADES !== 'undefined' && NADES[id]) return NADES[id].short;
  return id;
}
// weapon id → buy-menu SVG icon key (also used by the killfeed)
const WEAPON_ICON = {
  usp: 'pistol', glock: 'pistol', p250: 'pistol', fiveseven: 'pistolFive', deagle: 'pistolBig',
  ump45: 'smg', mp9: 'smg', mp5sd: 'smgSilenced', p90: 'smgBullpup', mac10: 'smgCompact',
  famas: 'rifle', galil: 'rifle', ak47: 'rifle', m4a4: 'rifle', m4a1s: 'rifleSilenced',
  aug: 'rifleScope', sg553: 'rifleScope', ssg08: 'sniperLight', awp: 'sniper', mag7: 'shotgun',
  he: 'he', flash: 'flash', smoke: 'smoke', molotov: 'molotov'
};
function weaponIconSvg(id) {
  const key = WEAPON_ICON[id];
  return key && typeof ICONS !== 'undefined' && ICONS[key] ? ICONS[key] : '';
}
// how many crate layers a bullet can pierce (each layer costs 0.8 penetration)
function penLayers(pen) {
  if (!pen) return 0;
  return Math.max(0, Math.floor((pen + 1e-6) / 0.8));
}

/* ---------------- persistent settings ---------------- */
const SETTINGS_KEY = 'dust_protocol_settings_v1';
const CROSS_COLORS = ['#d5ffe1', '#7fe7ff', '#ff6fd8', '#ffe066', '#ffffff'];
const CROSS_DEFAULT = { mode: 'dynamic', color: '#d5ffe1', gap: 5, len: 7, dot: true, hideScoped: true };
function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (typeof s.sensitivity === 'number' && isFinite(s.sensitivity)) G.sensitivity = clamp(s.sensitivity, 0.4, 2.6);
    if (typeof s.volume === 'number' && isFinite(s.volume)) G.volume = clamp(s.volume, 0, 1);
    if (s.difficulty && typeof DIFFICULTY !== 'undefined' && Object.hasOwn(DIFFICULTY, s.difficulty)) G.difficulty = s.difficulty;
    if (typeof s.traj === 'boolean') G.traj = s.traj;
    if (s.reloadPreference === 'hold' || s.reloadPreference === 'toggle') G.reloadPreference = s.reloadPreference;
    if (s.cross && typeof s.cross === 'object') {
      const c = s.cross;
      if (['dynamic', 'static', 'dot'].includes(c.mode)) G.cross.mode = c.mode;
      if (typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color)) G.cross.color = c.color;
      if (typeof c.gap === 'number' && isFinite(c.gap)) G.cross.gap = clamp(Math.round(c.gap), 2, 14);
      if (typeof c.len === 'number' && isFinite(c.len)) G.cross.len = clamp(Math.round(c.len), 3, 12);
      if (typeof c.dot === 'boolean') G.cross.dot = c.dot;
      if (typeof c.hideScoped === 'boolean') G.cross.hideScoped = c.hideScoped;
    }
  } catch (e) { /* storage unavailable — use defaults */ }
}
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      sensitivity: G.sensitivity, volume: G.volume, difficulty: G.difficulty, traj: G.traj, cross: G.cross,
      reloadPreference: G.reloadPreference
    }));
  } catch (e) { /* ignore */ }
}

/* ---------------- Weapons ---------------- */
const WEAPONS = {
  knife: {
    id: 'knife', name: '战术匕首', short: '匕首', en: 'TACTICAL KNIFE', kind: 'melee', slot: 'knife',
    desc: '近战武器 · 背刺一击致命', damage: 55, backstab: 180, rpm: 82, range: 2.4, speed: 1.08, draw: 0.32, killReward: 1500
  },
  usp: {
    id: 'usp', name: 'USP-S', short: 'USP-S', en: 'USP-S', kind: 'gun', slot: 'secondary', price: 0,
    desc: '消音手枪 · 半自动 · 弹匣 12', damage: 26, headMult: 3.6, rpm: 352, auto: false, mag: 12, reserve: 24, reload: 2.2,
    spread: 0.004, moveSpread: 0.024, recoilP: 0.020, recoilY: 0.006, bloom: 0.0040, recover: 0.95, speed: 1.0, draw: 0.4,
    killReward: 300, falloffStart: 22, falloffEnd: 65, sound: 'usp', pen: 0.45
  },
  p250: {
    id: 'p250', name: 'P250', short: 'P250', en: 'P250', kind: 'gun', slot: 'secondary', price: 300,
    desc: '紧凑手枪 · 半自动 · 弹匣 13', damage: 31, headMult: 3.3, rpm: 400, auto: false, mag: 13, reserve: 26, reload: 2.1,
    spread: 0.0045, moveSpread: 0.026, recoilP: 0.024, recoilY: 0.007, bloom: 0.0044, recover: 0.94, speed: 1.0, draw: 0.4,
    killReward: 300, falloffStart: 20, falloffEnd: 60, sound: 'p250', pen: 0.45
  },
  fiveseven: {
    id: 'fiveseven', name: 'Five-SeveN', short: '57', en: 'FIVE-SEVEN', kind: 'gun', slot: 'secondary', price: 500,
    desc: '半自动手枪 · 弹匣 20 · 穿甲精准', damage: 32, headMult: 3.3, rpm: 400, auto: false, mag: 20, reserve: 40, reload: 2.15,
    spread: 0.0042, moveSpread: 0.025, recoilP: 0.021, recoilY: 0.006, bloom: 0.0038, recover: 0.94, speed: 1.0, draw: 0.42,
    killReward: 300, falloffStart: 24, falloffEnd: 68, sound: 'fiveseven', pen: 0.6
  },
  deagle: {
    id: 'deagle', name: '沙漠之鹰', short: '沙鹰', en: 'DESERT EAGLE', kind: 'gun', slot: 'secondary', price: 700,
    desc: '大口径手枪 · 爆头致命 · 弹匣 7', damage: 63, headMult: 3.6, rpm: 230, auto: false, mag: 7, reserve: 21, reload: 2.25,
    spread: 0.0035, moveSpread: 0.055, recoilP: 0.055, recoilY: 0.020, bloom: 0.016, recover: 0.90, speed: 0.98, draw: 0.5,
    killReward: 300, falloffStart: 28, falloffEnd: 70, sound: 'deagle', pen: 0.8
  },
  ump45: {
    id: 'ump45', name: 'UMP-45', short: 'UMP-45', en: 'UMP-45', kind: 'gun', slot: 'primary', price: 1200,
    desc: '冲锋枪 · 全自动 · 弹匣 25 · 中距离稳定', damage: 32, headMult: 2.6, rpm: 600, auto: true, mag: 25, reserve: 75, reload: 2.4,
    spread: 0.008, moveSpread: 0.015, recoilP: 0.0135, recoilY: 0.006, bloom: 0.0026, recover: 0.93, speed: 0.99, draw: 0.48,
    killReward: 300, falloffStart: 22, falloffEnd: 62, sound: 'ump45', pen: 0.8
  },
  mp9: {
    id: 'mp9', name: 'MP9', short: 'MP9', en: 'MP9', kind: 'gun', slot: 'primary', price: 1250,
    desc: '冲锋枪 · 全自动 · 弹匣 30 · 跑打稳定', damage: 24, headMult: 2.4, rpm: 850, auto: true, mag: 30, reserve: 90, reload: 1.9,
    spread: 0.010, moveSpread: 0.010, recoilP: 0.0115, recoilY: 0.0055, bloom: 0.0024, recover: 0.93, speed: 1.04, draw: 0.42,
    killReward: 300, falloffStart: 15, falloffEnd: 45, sound: 'mp9', pen: 0.5
  },
  mp5sd: {
    id: 'mp5sd', name: 'MP5-SD', short: 'MP5-SD', en: 'MP5-SD', kind: 'gun', slot: 'primary', price: 1500,
    desc: '消音冲锋枪 · 全自动 · 弹匣 30 · 精准低后坐', damage: 27, headMult: 2.6, rpm: 800, auto: true, mag: 30, reserve: 90, reload: 2.3,
    spread: 0.0068, moveSpread: 0.009, recoilP: 0.0105, recoilY: 0.0048, bloom: 0.0022, recover: 0.94, speed: 1.03, draw: 0.45,
    killReward: 300, falloffStart: 20, falloffEnd: 58, sound: 'mp5sd', pen: 0.8
  },
  p90: {
    id: 'p90', name: 'P90', short: 'P90', en: 'P90', kind: 'gun', slot: 'primary', price: 2350,
    desc: '冲锋枪 · 全自动 · 弹匣 50 · 高射速', damage: 23, headMult: 2.4, rpm: 857, auto: true, mag: 50, reserve: 100, reload: 3.0,
    spread: 0.0092, moveSpread: 0.011, recoilP: 0.0102, recoilY: 0.006, bloom: 0.0021, recover: 0.94, speed: 1.02, draw: 0.5,
    killReward: 300, falloffStart: 18, falloffEnd: 52, sound: 'p90', pen: 0.6
  },
  famas: {
    id: 'famas', name: 'FAMAS', short: 'FAMAS', en: 'FAMAS', kind: 'gun', slot: 'primary', price: 2050,
    desc: '无托步枪 · 全自动 · 弹匣 25 · 经济之选', damage: 30, headMult: 3.0, rpm: 666, auto: true, mag: 25, reserve: 75, reload: 2.7,
    spread: 0.0075, moveSpread: 0.052, recoilP: 0.0165, recoilY: 0.006, bloom: 0.0030, recover: 0.92, speed: 0.96, draw: 0.55,
    killReward: 300, falloffStart: 28, falloffEnd: 78, sound: 'famas', pen: 0.9
  },
  m4a1s: {
    id: 'm4a1s', name: 'M4A1-S', short: 'M4A1-S', en: 'M4A1-S', kind: 'gun', slot: 'primary', price: 2900,
    desc: '消音步枪 · 全自动 · 弹匣 20 · 隐蔽精准', damage: 35, headMult: 3.0, rpm: 666, auto: true, mag: 20, reserve: 80, reload: 2.8,
    spread: 0.0052, moveSpread: 0.050, recoilP: 0.0135, recoilY: 0.0048, bloom: 0.0024, recover: 0.94, speed: 0.96, draw: 0.58,
    killReward: 300, falloffStart: 32, falloffEnd: 86, sound: 'm4a1s', pen: 1.0
  },
  m4a4: {
    id: 'm4a4', name: 'M4A4', short: 'M4A4', en: 'M4A4', kind: 'gun', slot: 'primary', price: 3100,
    desc: '突击步枪 · 全自动 · 弹匣 30 · 均衡精准', damage: 34, headMult: 3.0, rpm: 666, auto: true, mag: 30, reserve: 90, reload: 2.9,
    spread: 0.0065, moveSpread: 0.058, recoilP: 0.0155, recoilY: 0.0055, bloom: 0.0027, recover: 0.93, speed: 0.95, draw: 0.58,
    killReward: 300, falloffStart: 30, falloffEnd: 82, sound: 'm4a4', pen: 1.0
  },
  aug: {
    id: 'aug', name: 'AUG', short: 'AUG', en: 'AUG', kind: 'gun', slot: 'primary', price: 3300,
    desc: '带镜步枪 · 全自动 · 弹匣 30 · 右键开镜', damage: 34, headMult: 3.0, rpm: 666, auto: true, mag: 30, reserve: 90, reload: 2.9,
    spread: 0.0065, moveSpread: 0.054, recoilP: 0.0145, recoilY: 0.0055, bloom: 0.0026, recover: 0.93, speed: 0.92, draw: 0.6,
    killReward: 300, falloffStart: 32, falloffEnd: 86, scope: true, scopeFov: 30, unscopedSpread: 0.034,
    scopedSpread: 0.0036, scopedMoveSpread: 0.065, sound: 'aug', pen: 1.0
  },
  ssg08: {
    id: 'ssg08', name: 'SSG 08', short: 'SSG 08', en: 'SSG 08', kind: 'gun', slot: 'primary', price: 1700,
    desc: '轻型狙击枪 · 右键开镜 · 灵活高射速 · 弹匣 10', damage: 88, headMult: 4.0, rpm: 48, auto: false, mag: 10, reserve: 30, reload: 2.9,
    spread: 0.0006, moveSpread: 0.085, recoilP: 0.050, recoilY: 0.010, bloom: 0, recover: 0.90, speed: 0.93, draw: 0.62,
    killReward: 300, falloffStart: 80, falloffEnd: 115, scope: true, scopeFov: 24, unscopedSpread: 0.045,
    scopedSpread: 0.0008, scopedMoveSpread: 0.075, sound: 'ssg08', bolt: true, pen: 1.7
  },
  mag7: {
    id: 'mag7', name: 'MAG-7', short: 'MAG-7', en: 'MAG-7', kind: 'gun', slot: 'primary', price: 1500,
    desc: '霰弹枪 · 泵动 · 5 发 · 近距离毁灭火力', damage: 17, headMult: 1.6, rpm: 85, auto: false, mag: 5, reserve: 20, reload: 2.9,
    spread: 0.075, moveSpread: 0.018, recoilP: 0.050, recoilY: 0.014, bloom: 0.02, recover: 0.90, speed: 0.95, draw: 0.55,
    killReward: 900, falloffStart: 6, falloffEnd: 24, falloffMin: 0.12, pellets: 8, sound: 'mag7', pen: 0.3
  },
  awp: {
    id: 'awp', name: 'AWP', short: 'AWP', en: 'AWP', kind: 'gun', slot: 'primary', price: 4750,
    desc: '重型狙击枪 · 右键开镜 · 一枪毙命 · 弹匣 5', damage: 115, headMult: 4.0, rpm: 41, auto: false, mag: 5, reserve: 25, reload: 3.4,
    spread: 0.0004, moveSpread: 0.10, recoilP: 0.068, recoilY: 0.012, bloom: 0, recover: 0.88, speed: 0.82, draw: 0.72,
    killReward: 100, rangeRetention: .99, rangeInterval: 12.7, scope: true, scopeFov: 22, unscopedSpread: 0.055,
    scopedSpread: 0.00035, scopedMoveSpread: 0.09, sound: 'awp', bolt: true, pen: 2.0
  },
  // ---- T-side default & weapons ----
  glock: {
    id: 'glock', name: 'Glock-18', short: 'Glock', en: 'GLOCK-18', kind: 'gun', slot: 'secondary', price: 0,
    desc: '默认手枪 · 半自动 · 弹匣 20 · 轻便灵活', damage: 22, headMult: 3.2, rpm: 380, auto: false,
    mag: 20, reserve: 60, reload: 2.0, spread: 0.0075, moveSpread: 0.024, recoilP: 0.016, recoilY: 0.007, bloom: 0.0045, recover: 0.94,
    speed: 1.02, draw: 0.38, killReward: 300, falloffStart: 18, falloffEnd: 55, sound: 'p250', pen: 0.4
  },
  mac10: {
    id: 'mac10', name: 'MAC-10', short: 'MAC-10', en: 'MAC-10', kind: 'gun', slot: 'primary', price: 1050,
    desc: '冲锋枪 · 全自动 · 弹匣 30 · 近距离高射速', damage: 25, headMult: 2.6, rpm: 800, auto: true,
    mag: 30, reserve: 90, reload: 2.1, spread: 0.0115, moveSpread: 0.012, recoilP: 0.0135, recoilY: 0.0075, bloom: 0.0025, recover: 0.93,
    speed: 1.03, draw: 0.42, killReward: 300, falloffStart: 15, falloffEnd: 42, sound: 'mac10', pen: 0.5
  },
  galil: {
    id: 'galil', name: 'Galil AR', short: 'Galil', en: 'GALIL AR', kind: 'gun', slot: 'primary', price: 1800,
    desc: '突击步枪 · 全自动 · 弹匣 35 · 经济实惠', damage: 32, headMult: 3.0, rpm: 666, auto: true,
    mag: 35, reserve: 105, reload: 2.7, spread: 0.0082, moveSpread: 0.055, recoilP: 0.016, recoilY: 0.0065, bloom: 0.0029, recover: 0.92,
    speed: 0.95, draw: 0.55, killReward: 300, falloffStart: 28, falloffEnd: 78, sound: 'galil', pen: 0.95
  },
  ak47: {
    id: 'ak47', name: 'AK-47', short: 'AK-47', en: 'AK-47', kind: 'gun', slot: 'primary', price: 2700,
    desc: '突击步枪 · 全自动 · 弹匣 30 · 高伤害高后坐', damage: 36, headMult: 3.2, rpm: 600, auto: true,
    mag: 30, reserve: 90, reload: 2.6, spread: 0.0088, moveSpread: 0.062, recoilP: 0.019, recoilY: 0.0078, bloom: 0.0032, recover: 0.91,
    speed: 0.94, draw: 0.56, killReward: 300, falloffStart: 32, falloffEnd: 85, sound: 'ak47', pen: 1.1
  },
  sg553: {
    id: 'sg553', name: 'SG 553', short: 'SG 553', en: 'SG 553', kind: 'gun', slot: 'primary', price: 3000,
    desc: '带镜步枪 · 全自动 · 弹匣 30 · 右键开镜', damage: 35, headMult: 3.0, rpm: 545, auto: true,
    mag: 30, reserve: 90, reload: 2.9, spread: 0.0068, moveSpread: 0.055, recoilP: 0.015, recoilY: 0.006, bloom: 0.0027, recover: 0.92,
    speed: 0.9, draw: 0.6, killReward: 300, falloffStart: 32, falloffEnd: 86, scope: true, scopeFov: 30, unscopedSpread: 0.035,
    scopedSpread: 0.0034, scopedMoveSpread: 0.068, sound: 'aug', pen: 1.0
  }
};

function weaponRangeDamage(def, distance, defaultMin = .62) {
  // The AWP uses shallow multiplicative falloff. This is the fictional map's distance scale.
  if (def.rangeRetention) return Math.pow(def.rangeRetention, Math.max(0, distance) / def.rangeInterval);
  const floor = def.falloffMin ?? defaultMin;
  const begin = def.falloffStart ?? 0, end = def.falloffEnd ?? 95;
  const blend = Math.max(0, Math.min(1, (distance - begin) / Math.max(1, end - begin)));
  return 1 - blend * (1 - floor);
}

// Reserve is stored in rounds for inventory compatibility, but reloads exchange a full magazine.
function computeReloadAmmo(def, mag, reserve) {
  if (!def?.mag || mag >= def.mag || reserve < def.mag) return {mag,reserve};
  return {mag:def.mag, reserve:reserve-def.mag};
}
function shouldSwapSameGun(def, oldMag, oldReserve, mag, reserve) {
  // Keep the better whole weapon, never combine the partial contents of two loaded magazines.
  return Math.floor(reserve/def.mag)*def.mag + mag > Math.floor(oldReserve/def.mag)*def.mag + oldMag;
}
const AMMO_WEAPONS = ['usp', 'glock', 'p250', 'fiveseven', 'deagle', 'mac10', 'ump45', 'mp9', 'mp5sd', 'p90', 'galil', 'famas', 'ak47', 'm4a1s', 'm4a4', 'aug', 'sg553', 'ssg08', 'mag7', 'awp'];

const BUY_SECTIONS_CT = [
  {
    title: '护甲', items: [
      { id: 'kevlar', name: '防弹衣', en: 'KEVLAR VEST', price: 650, type: 'kevlar', icon: 'armor', desc: '躯干伤害减半 · 护甲值 100' },
      { id: 'kevlarhelmet', name: '防弹衣 + 头盔', en: 'KEVLAR + HELMET', price: 1000, type: 'helmet', icon: 'helmet', desc: '躯干防护 + 降低爆头伤害 · 护甲值 100' },
      { id: 'defusekit', name: '拆弹钳', en: 'DEFUSE KIT', price: 400, type: 'kit', icon: 'kit', desc: '拆弹时间 10 秒 → 5 秒 · 阵亡后丢失' }
    ]
  },
  {
    title: '手枪', items: [
      { id: 'p250', type: 'weapon', icon: 'pistol', price: 300 },
      { id: 'fiveseven', type: 'weapon', icon: 'pistolFive', price: 500 },
      { id: 'deagle', type: 'weapon', icon: 'pistolBig', price: 700 }
    ]
  },
  {
    title: '冲锋枪', items: [
      { id: 'ump45', type: 'weapon', icon: 'smgCompact', price: 1200 },
      { id: 'mp9', type: 'weapon', icon: 'smg', price: 1250 },
      { id: 'mp5sd', type: 'weapon', icon: 'smgSilenced', price: 1500 },
      { id: 'p90', type: 'weapon', icon: 'smgBullpup', price: 2350 }
    ]
  },
  {
    title: '步枪', items: [
      { id: 'famas', type: 'weapon', icon: 'rifle', price: 2050 },
      { id: 'm4a1s', type: 'weapon', icon: 'rifleSilenced', price: 2900 },
      { id: 'm4a4', type: 'weapon', icon: 'rifle', price: 3100 },
      { id: 'aug', type: 'weapon', icon: 'rifleScope', price: 3300 }
    ]
  },
  {
    title: '狙击步枪', items: [
      { id: 'ssg08', type: 'weapon', icon: 'sniperLight', price: 1700 },
      { id: 'awp', type: 'weapon', icon: 'sniper', price: 4750 }
    ]
  },
  {
    title: '霰弹枪', items: [
      { id: 'mag7', type: 'weapon', icon: 'shotgun', price: 1500 }
    ]
  },
  {
    title: '投掷物', items: [
      { id: 'he', name: '高爆手雷', en: 'HE GRENADE', price: 300, type: 'nade', icon: 'he', desc: '大范围爆炸 · 4 米内致命 · 10 米衰减' },
      { id: 'flash', name: '闪光弹', en: 'FLASHBANG', price: 200, type: 'nade', icon: 'flash', desc: '致盲视野内的敌人 · 持续数秒' },
      { id: 'smoke', name: '烟雾弹', en: 'SMOKE GRENADE', price: 300, type: 'nade', icon: 'smoke', desc: '制造 12 秒浓烟 · 完全阻挡玩家与 AI 视线' },
      { id: 'molotov', name: '燃烧瓶', en: 'MOLOTOV', price: 400, type: 'nade', icon: 'molotov', desc: '落地碎裂燃起 7 秒火焰 · 封锁区域 / 逼拆' }
    ]
  }
];

const BUY_SECTIONS_T = [
  {
    title: '护甲', items: [
      { id: 'kevlar', name: '防弹衣', en: 'KEVLAR VEST', price: 650, type: 'kevlar', icon: 'armor', desc: '躯干伤害减半 · 护甲值 100' },
      { id: 'kevlarhelmet', name: '防弹衣 + 头盔', en: 'KEVLAR + HELMET', price: 1000, type: 'helmet', icon: 'helmet', desc: '躯干防护 + 降低爆头伤害 · 护甲值 100' }
    ]
  },
  {
    title: '手枪', items: [
      { id: 'p250', type: 'weapon', icon: 'pistol', price: 300 },
      { id: 'fiveseven', type: 'weapon', icon: 'pistolFive', price: 500 },
      { id: 'deagle', type: 'weapon', icon: 'pistolBig', price: 700 }
    ]
  },
  {
    title: '冲锋枪', items: [
      { id: 'mac10', type: 'weapon', icon: 'smgCompact', price: 1050 },
      { id: 'ump45', type: 'weapon', icon: 'smgCompact', price: 1200 },
      { id: 'mp5sd', type: 'weapon', icon: 'smgSilenced', price: 1500 },
      { id: 'p90', type: 'weapon', icon: 'smgBullpup', price: 2350 }
    ]
  },
  {
    title: '步枪', items: [
      { id: 'galil', type: 'weapon', icon: 'rifle', price: 1800 },
      { id: 'ak47', type: 'weapon', icon: 'rifle', price: 2700 },
      { id: 'sg553', type: 'weapon', icon: 'rifleScope', price: 3000 }
    ]
  },
  {
    title: '狙击步枪', items: [
      { id: 'ssg08', type: 'weapon', icon: 'sniperLight', price: 1700 },
      { id: 'awp', type: 'weapon', icon: 'sniper', price: 4750 }
    ]
  },
  {
    title: '霰弹枪', items: [
      { id: 'mag7', type: 'weapon', icon: 'shotgun', price: 1500 }
    ]
  },
  {
    title: '投掷物', items: [
      { id: 'he', name: '高爆手雷', en: 'HE GRENADE', price: 300, type: 'nade', icon: 'he', desc: '大范围爆炸 · 4 米内致命 · 10 米衰减' },
      { id: 'flash', name: '闪光弹', en: 'FLASHBANG', price: 200, type: 'nade', icon: 'flash', desc: '致盲视野内的敌人 · 持续数秒' },
      { id: 'smoke', name: '烟雾弹', en: 'SMOKE GRENADE', price: 300, type: 'nade', icon: 'smoke', desc: '制造 12 秒浓烟 · 完全阻挡玩家与 AI 视线' },
      { id: 'molotov', name: '燃烧瓶', en: 'MOLOTOV', price: 400, type: 'nade', icon: 'molotov', desc: '落地碎裂燃起 7 秒火焰 · 封锁区域 / 逼拆' }
    ]
  }
];

const SIDE_BUY_SECTIONS = { CT: BUY_SECTIONS_CT, T: BUY_SECTIONS_T };
const BUY_SECTIONS = BUY_SECTIONS_CT;
function getBuySections(team) { return SIDE_BUY_SECTIONS[team] || BUY_SECTIONS_CT; }

const NADE_TOTAL_CAP = 4;
const countGrenades = bag => Object.values(bag || {}).reduce((n,v)=>n+(v|0),0);
const NADE_CAPS = { he: 1, flash: 2, smoke: 1, molotov: 1 };   // max carried per type (buy / pickup / AI looting)
const NADES = {
  he: { id: 'he', name: '高爆手雷', short: '高爆', key: '4', slot: 'he', kind: 'grenade', speed: 1.04, desc: '投掷物 · 左键投掷 · 4 米内致命 · 10 米范围衰减' },
  molotov: { id: 'molotov', name: '燃烧瓶', short: '燃烧', key: '7', slot: 'molotov', kind: 'grenade', speed: 1.03, desc: '投掷物 · 左键投掷 · 落地燃起 7 秒火墙封锁区域' },
  flash: { id: 'flash', name: '闪光弹', short: '闪光', key: '5', slot: 'flash', kind: 'grenade', speed: 1.06, desc: '投掷物 · 左键投掷 · 致盲敌人' },
  smoke: { id: 'smoke', name: '烟雾弹', short: '烟雾', key: '6', slot: 'smoke', kind: 'grenade', speed: 1.04, desc: '投掷物 · 左键投掷 · 遮蔽视线' }
};

// Symmetric profiles: a tier changes the same abilities for every simulated bot, never team privileges.
const DIFFICULTY = {
  easy:    { key:'easy',    label:'新兵', aim:0.28, reaction:0.78, dmg:0.64, skill:0.50, thinkMin:0.126, thinkJitter:0.054, burstMin:2, burstMax:3, pauseMin:0.66, pauseMax:1.08 },
  trained: { key:'trained', label:'熟练', aim:0.35, reaction:0.65, dmg:0.72, skill:0.65, thinkMin:0.109, thinkJitter:0.054, burstMin:2, burstMax:4, pauseMin:0.55, pauseMax:0.94 },
  normal:  { key:'normal',  label:'老兵', aim:0.43, reaction:0.50, dmg:0.82, skill:0.80, thinkMin:0.091, thinkJitter:0.050, burstMin:3, burstMax:4, pauseMin:0.45, pauseMax:0.83 },
  hard:    { key:'hard',    label:'王牌', aim:0.54, reaction:0.35, dmg:0.94, skill:0.93, thinkMin:0.082, thinkJitter:0.040, burstMin:3, burstMax:5, pauseMin:0.33, pauseMax:0.67 },
  elite:   { key:'elite',   label:'精英', aim:0.62, reaction:0.26, dmg:1.00, skill:1.00, thinkMin:0.073, thinkJitter:0.034, burstMin:3, burstMax:5, pauseMin:0.25, pauseMax:0.54 }
};

const BOT_NAMES = {
  CT: ['猎隼', '夜枭', '铁壁', '冷锋'],
  T: ['沙狐', '毒蝎', '赤焰', '幽灵', '荒狼']
};

const BOT_COLORS = {
  CT: { primary: 0x27384c, secondary: 0x1a222c, accent: 0x4fb6e8, skin: 0xc79a78, gear: 0x3d4a3f },
  T: { primary: 0x7a4a2a, secondary: 0x2c2621, accent: 0xe8833a, skin: 0xbe8d68, gear: 0x9a7446 }
};

const BOT_PALETTES = {
  CT: [
    { primary: 0x27384c, secondary: 0x1a222c, accent: 0x4fb6e8, skin: 0xc79a78, gear: 0x3d4a3f },
    { primary: 0x2b3540, secondary: 0x20252c, accent: 0x58c7d8, skin: 0xb8896a, gear: 0x343c36 },
    { primary: 0x313d4d, secondary: 0x1b2028, accent: 0x6cc4ff, skin: 0xd2a784, gear: 0x424b3d },
    { primary: 0x243444, secondary: 0x191d24, accent: 0x49a8d8, skin: 0xbf9473, gear: 0x2f3a3c }
  ],
  T: [
    { primary: 0x7a4a2a, secondary: 0x2c2621, accent: 0xe8833a, skin: 0xbe8d68, gear: 0x9a7446 },
    { primary: 0x6b3d23, secondary: 0x2a2420, accent: 0xd96f2e, skin: 0xb98762, gear: 0x8b6a42 },
    { primary: 0x855230, secondary: 0x30271f, accent: 0xf09a45, skin: 0xc6966f, gear: 0xa17a4b },
    { primary: 0x59402c, secondary: 0x27221e, accent: 0xd5b46a, skin: 0xb58560, gear: 0x74684a },
    { primary: 0x74452c, secondary: 0x2d2522, accent: 0xcf5e3a, skin: 0xc2926c, gear: 0x93723f }
  ]
};

/* ---------------- SVG icons for buy menu ---------------- */
const ICONS = {
  armor: '<svg viewBox="0 0 120 40"><path d="M52 4l16 6v12c0 9-6.4 16-16 18-9.6-2-16-9-16-18V10l16-6zm0 4.5L40 13v9c0 6.6 4.5 12 12 14 7.5-2 12-7.4 12-14v-9l-12-4.5z"/><path d="M44 18h16v4H44z" opacity=".6"/></svg>',
  helmet: '<svg viewBox="0 0 120 40"><path d="M42 30v-8c0-9 6-16 18-16s18 7 18 16v8h-5v-7c-4 2-8 3-13 3s-9-1-13-3v7h-5z"/><path d="M46 24h28v5H46z" opacity=".55"/><path d="M36 32h48v3H36z" opacity=".35"/></svg>',
  pistol: '<svg viewBox="0 0 120 40"><rect x="24" y="9" width="52" height="9" rx="1"/><rect x="76" y="10" width="30" height="7" rx="1"/><path d="M32 18h17l-5 16H31z"/><path d="M49 19h12v3h-7l-2 5h-3z" opacity=".8"/><rect x="28" y="7" width="4" height="3"/><rect x="68" y="7" width="3" height="3"/></svg>',
  pistolFive: '<svg viewBox="0 0 120 40"><rect x="28" y="8" width="48" height="10" rx="1"/><rect x="76" y="11" width="22" height="6" rx="1"/><path d="M34 18h19l-5 16H33z"/><path d="M53 19h13v3h-8l-2 6h-4z" opacity=".8"/><rect x="34" y="6" width="38" height="3" opacity=".6"/><path d="M60 24h7v2h-7zm0 4h7v2h-7zm0 4h7v2h-7z" opacity=".5"/><rect x="72" y="6" width="3" height="3"/></svg>',
  pistolBig: '<svg viewBox="0 0 120 40"><rect x="20" y="7" width="52" height="13" rx="1"/><rect x="72" y="9" width="20" height="9" rx="1"/><path d="M30 20h19l-6 17H29z"/><path d="M49 21h13v3h-8l-2 6h-4z" opacity=".8"/><rect x="26" y="4" width="46" height="3" opacity=".6"/></svg>',
  smg: '<svg viewBox="0 0 120 40"><rect x="30" y="9" width="46" height="14" rx="1"/><rect x="76" y="13" width="18" height="5"/><rect x="19" y="11" width="12" height="4"/><rect x="23" y="15" width="7" height="10"/><rect x="55" y="23" width="10" height="14" rx="1"/><rect x="38" y="23" width="11" height="13" rx="1"/><rect x="40" y="5" width="16" height="4"/></svg>',
  smgCompact: '<svg viewBox="0 0 120 40"><rect x="34" y="9" width="44" height="15" rx="2"/><rect x="78" y="13" width="13" height="6"/><rect x="24" y="10" width="12" height="4"/><rect x="26" y="14" width="6" height="12"/><rect x="56" y="24" width="12" height="14" rx="1"/><rect x="41" y="24" width="11" height="13" rx="1"/><rect x="44" y="5" width="22" height="4"/><rect x="67" y="4" width="4" height="6"/></svg>',
  smgSilenced: '<svg viewBox="0 0 120 40"><rect x="36" y="9" width="40" height="13" rx="2"/><rect x="74" y="11" width="36" height="8" rx="3"/><path d="M58 22h11l-3 9h-8l-3 8h-9l3-8h-5z"/><rect x="24" y="11" width="14" height="8" rx="1"/><rect x="28" y="18" width="6" height="9"/><rect x="44" y="5" width="18" height="4"/></svg>',
  smgBullpup: '<svg viewBox="0 0 120 40"><path d="M18 12c0-4 3-6 7-6h52c8 0 14 5 20 8v8c-6 3-12 6-20 6H25c-4 0-7-2-7-6z"/><rect x="42" y="7" width="42" height="6" rx="2" opacity=".55"/><rect x="90" y="14" width="14" height="5"/><rect x="30" y="22" width="15" height="5" opacity=".5"/><circle cx="78" cy="6" r="5" opacity=".8"/><circle cx="78" cy="6" r="2" fill="#0b0e12"/><rect x="20" y="21" width="12" height="13" rx="2"/></svg>',
  rifle: '<svg viewBox="0 0 120 40"><rect x="30" y="12" width="42" height="11" rx="1"/><rect x="72" y="12" width="22" height="9" rx="1"/><rect x="94" y="15" width="20" height="3"/><rect x="8" y="11" width="23" height="12" rx="1"/><rect x="53" y="23" width="10" height="14" rx="1"/><rect x="39" y="23" width="10" height="13" rx="1"/><rect x="48" y="6" width="20" height="5"/><rect x="58" y="11" width="3" height="3" opacity=".6"/></svg>',
  rifleSilenced: '<svg viewBox="0 0 120 40"><rect x="32" y="12" width="38" height="11" rx="1"/><rect x="70" y="13" width="17" height="9" rx="1"/><rect x="87" y="14" width="27" height="6" rx="2"/><rect x="10" y="11" width="22" height="12" rx="1"/><rect x="52" y="23" width="9" height="12" rx="1"/><rect x="39" y="23" width="10" height="13" rx="1"/><rect x="48" y="6" width="20" height="5"/><rect x="58" y="11" width="3" height="3" opacity=".6"/></svg>',
  rifleScope: '<svg viewBox="0 0 120 40"><path d="M16 12h62l8-3h17v20h-17l-8-3H16c-3 0-5-2-5-5v-4c0-3 2-5 5-5z"/><rect x="88" y="15" width="22" height="3"/><rect x="58" y="23" width="10" height="13" rx="1"/><rect x="42" y="23" width="10" height="13" rx="1"/><rect x="38" y="4" width="30" height="8" rx="4"/><rect x="44" y="11" width="4" height="4"/><rect x="59" y="11" width="4" height="4"/><circle cx="47" cy="8" r="2" fill="#0b0e12" opacity=".7"/></svg>',
  sniper: '<svg viewBox="0 0 120 40"><rect x="18" y="14" width="62" height="9" rx="1"/><rect x="80" y="16" width="34" height="3"/><rect x="112" y="14" width="6" height="7"/><path d="M5 12h18v14H5z"/><path d="M9 20h8v3H9z" opacity=".4"/><rect x="41" y="4" width="34" height="7" rx="3"/><rect x="46" y="11" width="4" height="4"/><rect x="66" y="11" width="4" height="4"/><rect x="57" y="23" width="10" height="9"/><rect x="48" y="21" width="7" height="5" rx="2" opacity=".8"/></svg>',
  sniperLight: '<svg viewBox="0 0 120 40"><rect x="24" y="15" width="60" height="8" rx="1"/><rect x="84" y="17" width="32" height="2.5"/><rect x="113" y="15" width="5" height="6"/><path d="M8 13l16-2v16L8 25z"/><rect x="38" y="8" width="36" height="6" rx="3"/><rect x="43" y="14" width="3" height="3"/><rect x="66" y="14" width="3" height="3"/><rect x="56" y="23" width="8" height="8" rx="1"/><path d="M76 16l6-6 2 1-5 6z"/><rect x="70" y="18" width="5" height="3" rx="1.5"/></svg>',
  shotgun: '<svg viewBox="0 0 120 40"><rect x="28" y="12" width="42" height="10" rx="1"/><rect x="70" y="13" width="42" height="5" rx="2"/><rect x="78" y="19" width="34" height="4" rx="2"/><rect x="78" y="23" width="22" height="5" rx="2"/><rect x="8" y="12" width="22" height="12" rx="2"/><path d="M36 22h9l7 14H41z"/><rect x="52" y="15" width="10" height="3" opacity=".5"/><rect x="37" y="9" width="3" height="3"/></svg>',
  he: '<svg viewBox="0 0 120 40"><rect x="44" y="11" width="32" height="25" rx="11"/><rect x="52" y="5" width="16" height="8" rx="1"/><rect x="56" y="2" width="8" height="4" rx="1"/><path d="M67 6c7 0 10 4 12 9l-3 1c-2-4-4-6-9-6z" opacity=".75"/><rect x="46" y="19" width="28" height="3" opacity=".35"/></svg>',
  flash: '<svg viewBox="0 0 120 40"><rect x="45" y="9" width="30" height="27" rx="3"/><rect x="52" y="4" width="16" height="6" rx="1"/><rect x="48" y="14" width="24" height="4" opacity=".4"/><rect x="48" y="26" width="24" height="4" opacity=".4"/><circle cx="60" cy="22" r="3" opacity=".5"/></svg>',
  smoke: '<svg viewBox="0 0 120 40"><rect x="43" y="10" width="34" height="26" rx="3"/><rect x="51" y="5" width="18" height="6" rx="1"/><rect x="47" y="15" width="26" height="5" opacity=".45"/><rect x="47" y="25" width="26" height="3" opacity=".3"/><path d="M80 12c5 0 8 3 8 7s-3 7-8 7v-3c3 0 5-1.5 5-4s-2-4-5-4z" opacity=".5"/></svg>',
  kit: '<svg viewBox="0 0 120 40"><path d="M34 10l14 9-4 6-14-9z"/><path d="M86 10L72 19l4 6 14-9z"/><circle cx="60" cy="24" r="5"/><rect x="57" y="28" width="6" height="8" rx="1"/><path d="M46 16l10 6m18 0l10-6" stroke="currentColor" stroke-width="3" fill="none"/></svg>',
  molotov: '<svg viewBox="0 0 120 40"><path d="M58 16h22c2 0 3 2 3 4v15c0 4-3 6-7 6H62c-4 0-7-2-7-6V20c0-2 1-4 3-4z"/><rect x="62" y="10" width="14" height="6" rx="1"/><path d="M65 11c0-4 3-7 8-8 3 0 4 2 5 4-3 0-5 1-6 4z" opacity=".85"/><rect x="58" y="23" width="22" height="3" opacity=".35"/><path d="M83 22c3 2 4 5 3 9-3-1-5-3-5-6 0 0 1-2 2-3z" opacity=".6"/></svg>'
};

/* ---------------- Game global state ---------------- */
const G = {
  state: 'menu',           // menu | playing | matchEnd
  phase: 'buy',            // buy | live | planted | roundEnd
  paused: false,
  pausedAt: 0,
  buyOpen: false,
  scoreOpen: false,
  softUnlock: false,
  fallbackLock: false,
  locked: false,
  difficulty: 'normal',
  sensitivity: 1.2,
  volume: 0.7,
  round: 0,
  ctScore: 0,
  tScore: 0,
  targetScore: TARGET_SCORE,
  phaseTime: 0,
  buyTime: BUY_DURATION,
  liveTime: LIVE_DURATION,
  roundEndT: 0,
  roundEndWinner: null,
  roundEndReason: '',
  roundEndType: '',
  lossStreak: { CT: 1, T: 1 },
  time: 0,
  roundStartT: 0,
  shake: 0,
  flash: 0,
  dmgFlash: 0,
  playerDefused: false,
  menuT: 0,
  roundIntroT: 0,
  hint: '',
  spectateIdx: 0,
  spectateFP: false,       // spectate teammates in first person (V toggles)
  specYaw: null,           // free-look orbit camera while spectating in third person
  specPitch: 0.22,
  exploding: false,        // set while the C4 blast is dealing damage (round-end checks are suppressed)
  debugFast: false,
  ctRotateSite: null,
  ctRotateT: 0,
  half: 1, roundInHalf: 0, justSwapped: false,
  ot: 0, otScore: { CT: 0, T: 0 }, otHalf: 1, otRoundInHalf: 0,
  cross: { mode: CROSS_DEFAULT.mode, color: CROSS_DEFAULT.color, gap: CROSS_DEFAULT.gap, len: CROSS_DEFAULT.len, dot: CROSS_DEFAULT.dot, hideScoped: CROSS_DEFAULT.hideScoped },
  traj: true,
  reloadPreference: 'hold',
  stats: { shots: 0, hits: 0, headHits: 0, headshots: 0, kills: 0, deaths: 0, assists: 0, defuses: 0, plants: 0, damage: 0 },
  bestStreak: 0,
  currentStreak: 0
};

let scene, camera, renderer, vmScene, vmCamera;
let worldGroup, botGroup, fxGroup;
let player, bots = [], bomb, smokes = [], projectiles = [], tracers = [], decals = [], particles = [];
let staticWorld = { grid: null, solids: [], floorTiles: [], crateDefs: [] };

function $(id) { return document.getElementById(id); }

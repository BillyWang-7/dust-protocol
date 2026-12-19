/* DUST PROTOCOL — map physical KeyboardEvent.code to stable gameplay indices. */
const KEYBIND_STORAGE = 'dust_protocol_keys_v1';
const GAME_KEY_ACTIONS = [
  { id: 'forward', label: '前进', group: '移动', logical: 'KeyW', defaults: ['KeyW'] },
  { id: 'left', label: '左移', group: '移动', logical: 'KeyA', defaults: ['KeyA'] },
  { id: 'back', label: '后退', group: '移动', logical: 'KeyS', defaults: ['KeyS'] },
  { id: 'right', label: '右移', group: '移动', logical: 'KeyD', defaults: ['KeyD'] },
  { id: 'walk', label: '静步', group: '移动', logical: 'ShiftLeft', defaults: ['ShiftLeft', 'ShiftRight'] },
  { id: 'crouch', label: '下蹲', group: '移动', logical: 'ControlLeft', defaults: ['ControlLeft', 'ControlRight', 'KeyC'] },
  { id: 'jump', label: '跳跃 / 切换观战队友', group: '移动', logical: 'Space', defaults: ['Space'] },
  { id: 'interact', label: '互动 / 安放 / 拆除', group: '动作', logical: 'KeyE', defaults: ['KeyE'] },
  { id: 'reload', label: '装填', group: '动作', logical: 'KeyR', defaults: ['KeyR'] },
  { id: 'buy', label: '军火库', group: '动作', logical: 'KeyB', defaults: ['KeyB'] },
  { id: 'drop', label: '丢下装备', group: '动作', logical: 'KeyG', defaults: ['KeyG'] },
  { id: 'cycle', label: '切换拾取物', group: '动作', logical: 'KeyX', defaults: ['KeyX'] },
  { id: 'spot', label: '报告目击敌情', group: '动作', logical: 'KeyZ', defaults: ['KeyZ'] },
  { id: 'spectate', label: '切换观战视角', group: '动作', logical: 'KeyV', defaults: ['KeyV'] }
];
const keyActionsById = new Map(GAME_KEY_ACTIONS.map(a => [a.id, a]));
const fixedGameKeys = new Set(['Escape', 'Tab', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);
const allowedBindingCode = /^(?:Key[A-Z]|Arrow(?:Up|Down|Left|Right)|Space|Shift(?:Left|Right)|Control(?:Left|Right))$/;
const heldGamePhysical = new Map();
let customGameBindings = Object.create(null);
let gameBindingsByPhysical = new Map();

function makeBindingIndex(overrides) {
  const result = new Map();
  for (const action of GAME_KEY_ACTIONS) {
    for (const code of overrides[action.id] ? [overrides[action.id]] : action.defaults) {
      if (result.has(code)) return null;
      result.set(code, action);
    }
  }
  return result;
}
function readGameBindings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEYBIND_STORAGE) || '{}') || {}; } catch (_) {}
  const safe = Object.create(null);
  for (const action of GAME_KEY_ACTIONS) {
    const code = saved[action.id];
    if (typeof code === 'string' && allowedBindingCode.test(code)) safe[action.id] = code;
  }
  // New default must not reset any older custom keyboard layout.
  if(!safe.spot&&Object.values(safe).includes('KeyZ')){
    const used=new Set(GAME_KEY_ACTIONS.filter(a=>a.id!=='spot').flatMap(a=>safe[a.id]?[safe[a.id]]:a.defaults));
    safe.spot=['KeyH','KeyJ','KeyN',...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>'Key'+c)].find(code=>!used.has(code));
  }
  const index = makeBindingIndex(safe);
  customGameBindings = index ? safe : Object.create(null);
  gameBindingsByPhysical = index || makeBindingIndex(customGameBindings);
}
function saveGameBindings() {
  try {
    localStorage.setItem(KEYBIND_STORAGE, JSON.stringify(customGameBindings));
    return true;
  } catch (_) { return false; }
}
function bindingCodes(id) {
  const action = keyActionsById.get(id);
  return action ? (customGameBindings[id] ? [customGameBindings[id]] : action.defaults) : [];
}
function changeGameBinding(id, code) {
  const action = keyActionsById.get(id);
  if (!action || !allowedBindingCode.test(code)) return { error: '此键不可绑定。请按字母、方向键、空格、Shift 或 Ctrl。' };
  const owner = gameBindingsByPhysical.get(code);
  if (owner && owner.id !== id) return { error: '这个键已用于「' + owner.label + '」。请换一个。' };
  const next = Object.assign(Object.create(null), customGameBindings);
  if (action.defaults.length === 1 && code === action.defaults[0]) delete next[id];
  else next[id] = code;
  const index = makeBindingIndex(next);
  if (!index) return { error: '这个键与另一项绑定冲突。' };
  customGameBindings = next;
  gameBindingsByPhysical = index;
  return { persisted: saveGameBindings() };
}
function resetGameBindings() {
  customGameBindings = Object.create(null);
  gameBindingsByPhysical = makeBindingIndex(customGameBindings);
  return saveGameBindings();
}
function nicePhysicalKey(code, compact = false) {
  if (code.startsWith('Key')) return code.slice(3);
  if (code === 'Space') return compact ? 'Space' : '空格';
  if (code.startsWith('Shift')) return 'Shift' + (compact ? '' : (code.endsWith('Left') ? '（左）' : '（右）'));
  if (code.startsWith('Control')) return 'Ctrl' + (compact ? '' : (code.endsWith('Left') ? '（左）' : '（右）'));
  return ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[code] || '—';
}
function shortBindingLabel(id) {
  const code = bindingCodes(id)[0] || '';
  return nicePhysicalKey(code, true);
}
function fullBindingLabel(id) {
  const defaults = !customGameBindings[id];
  if (defaults && id === 'walk') return '左 / 右 Shift';
  if (defaults && id === 'crouch') return '左 / 右 Ctrl，C';
  return nicePhysicalKey(bindingCodes(id)[0] || '');
}
function logicalGameCode(physical) {
  return gameBindingsByPhysical.get(physical)?.logical || (fixedGameKeys.has(physical) ? physical : null);
}
function holdGamePhysical(physical, logical) {
  heldGamePhysical.set(physical, logical);
  keys[logical] = true;
}
function releaseGamePhysical(physical) {
  const logical = heldGamePhysical.get(physical) || logicalGameCode(physical);
  heldGamePhysical.delete(physical);
  if (!logical) return;
  for (const other of heldGamePhysical.values()) if (other === logical) return;
  keys[logical] = false;
}

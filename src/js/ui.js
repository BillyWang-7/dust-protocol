/* ============================================================
   DUST PROTOCOL — HUD, radar, menus, input & pointer lock
   ============================================================ */
const UI = {};
const hudCache = {};
const killfeedItems = [];
const damageDirs = [];
let toastTimer = null, bannerTimer = null, moneyDeltaTimer = null, killPopTimer = null, hitmarkerTimer = null;
let lockTimer = null;
let lockGeneration = 0;
let buyCards = {};
let scoreboardBuilt = false;
const pointerLook = { edgeX: 0, edgeY: 0, relockAt: 0, expectedDrop: false };
let radarLastT = -10;
let buyMenuTeam = null;
let activeBuyFilter = 'all';
let captureBindingId = null;
function bindingBadge(id) { return '<kbd>' + shortBindingLabel(id) + '</kbd>'; }
function bindingStatus(message = '', error = false) {
  UI.bindingStatus.textContent = message;
  UI.bindingStatus.classList.toggle('warning', error);
}
function syncBindingUI() {
  for (const el of document.querySelectorAll('[data-key-label]')) {
    const id = el.dataset.keyLabel;
    el.textContent = id === 'move'
      ? ['forward', 'left', 'back', 'right'].map(shortBindingLabel).join(
        ['forward', 'left', 'back', 'right'].some(a => shortBindingLabel(a).length > 1) ? ' / ' : '')
      : shortBindingLabel(id);
  }
  for (const button of UI.bindingGrid.querySelectorAll('[data-rebind]')) {
    const id = button.dataset.rebind;
    const active = captureBindingId === id;
    const action = keyActionsById.get(id);
    button.classList.toggle('listening', active);
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', action.label + '：' + fullBindingLabel(id) + '。点击修改');
    button.querySelector('kbd').textContent = active ? '按下新键…' : fullBindingLabel(id);
  }
}
function initBindingUI() {
  readGameBindings();
  UI.bindingGrid.innerHTML = ['移动', '动作'].map(group =>
    '<div class="binding-column"><div class="binding-group-label">' + group + '</div>' +
    GAME_KEY_ACTIONS.filter(a => a.group === group).map(a =>
      '<button class="binding-row" type="button" data-rebind="' + a.id +
      '" aria-pressed="false"><span>' + a.label + '</span><kbd></kbd></button>').join('') + '</div>').join('');
  syncBindingUI();
}
function stopBindingCapture(message = '') {
  if (!captureBindingId) return;
  captureBindingId = null;
  bindingStatus(message);
  syncBindingUI();
}
function takeBindingKey(event) {
  if (!captureBindingId) return false;
  if (event.code === 'Tab') {
    stopBindingCapture('已取消本次修改。');
    return true; // Keep the browser's keyboard focus navigation.
  }
  event.preventDefault();
  if (event.repeat || event.isComposing) return true;
  if (event.code === 'Escape') {
    stopBindingCapture('已取消本次修改。');
    return true;
  }
  const bareModifier = /^(?:Shift|Control)(?:Left|Right)$/.test(event.code);
  if (event.altKey || event.metaKey || ((event.ctrlKey || event.shiftKey) && !bareModifier) ||
      (event.ctrlKey && event.shiftKey)) {
    bindingStatus('请按一个键，不支持组合快捷键。', true);
    return true;
  }
  const id = captureBindingId;
  const result = changeGameBinding(id, event.code);
  if (result.error) { bindingStatus(result.error, true); return true; }
  clearHeldInput();
  const label = keyActionsById.get(id).label + ' → ' + fullBindingLabel(id);
  stopBindingCapture(result.persisted ? '已保存：' + label : '本次生效，浏览器禁用了保存：' + label);
  if (G.state === 'playing') updateHUD(true);
  return true;
}


const TEAM_LABEL = { CT: '反恐精英', T: '恐怖分子' };
const SIDE_PREFERENCE_STORAGE = 'dust_protocol_side_v1';
const SIDE_COPY = {
  random: '开局抽签：可能先防守，也可能先进攻。',
  CT: '先守 A / B 爆破点，阻止安放或拆除 C4。',
  T: '先攻 A / B 爆破点，争取安放并守住 C4。'
};
function syncStartingSideUI() {
  for (const button of UI.startSideGroup.querySelectorAll('[data-start-side]')) {
    const active = button.dataset.startSide === G.startSidePreference;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  UI.startSideNote.textContent = SIDE_COPY[G.startSidePreference];
}
function loadStartingSidePreference() {
  G.startSidePreference = 'random';
  try {
    const saved = localStorage.getItem(SIDE_PREFERENCE_STORAGE);
    if (Object.hasOwn(SIDE_COPY, saved)) G.startSidePreference = saved;
  } catch (_) { /* Start randomly when storage is unavailable. */ }
  syncStartingSideUI();
}
function setStartingSidePreference(side) {
  if (!Object.hasOwn(SIDE_COPY, side)) return;
  G.startSidePreference = side;
  try { localStorage.setItem(SIDE_PREFERENCE_STORAGE, side); } catch (_) {}
  syncStartingSideUI();
}
function pTeamClass() { return player && player.team === TT ? 't' : 'ct'; }
function teamObjective() {
  if (G.cpuOnly) return 'AI 对局 · 观摩两队战术与站位，不控制角色';
  return player && player.team === TT
    ? '跟随队伍向 A / B 点推进，安放 C4 并守住 40 秒'
    : '守住 A / B 爆破点，阻止炸弹安放';
}

function initUI() {
  const ids = ['app', 'stage', 'hud', 'fxCanvas', 'dmgVignette', 'flashOverlay', 'scopeOverlay', 'radar', 'locLabel', 'roundBadge',
    'ctScore', 'tScore', 'ctPips', 'tPips', 'roundTimer', 'phaseLabel', 'bombStrip', 'bombStripText', 'bombStripTime', 'bombStripBar',
    'killfeed', 'squadUtility', 'squadEntry', 'banner', 'bannerEyebrow', 'bannerTitle', 'bannerSub', 'phaseHint', 'crosshair', 'hitmarker', 'reloadWrap', 'reloadBarFill',
    'killPop', 'actionHint', 'worldProgress', 'worldProgressLabel', 'worldProgressFill', 'spectateBar', 'moneyVal', 'moneyDelta',
    'hpVal', 'hpFill', 'hpGhost', 'hpDelta', 'armorVal', 'armorFill', 'weaponName', 'weaponSub', 'ammoMag', 'ammoReserve', 'ammoReserveUnit', 'ammoMeter', 'nadeRow', 'slotRow', 'vitals',
    'ammoBox', 'timerPanel', 'buyMenu', 'buyMoney', 'buyLossBonus', 'buyTimer', 'buyGrid', 'buyFilters', 'btnCloseBuy', 'scoreboard', 'sbCt', 'sbT', 'sbPhase', 'scoreBody', 'roundLedger', 'roundLedgerCount',
    'menu', 'menuRadar', 'btnStart', 'btnWatch', 'diffGroup', 'startSideGroup', 'startSideNote', 'ctSide', 'tSide', 'sensRange', 'sensVal', 'volRange', 'volVal', 'pause', 'btnResume', 'btnRestart',
    'btnQuit', 'pauseTabs', 'bindingGrid', 'bindingStatus', 'bindingReset', 'pauseSens', 'pauseSensVal', 'pauseVol', 'pauseVolVal', 'matchEnd', 'endEyebrow', 'endTitle', 'endSub', 'endCt', 'endT',
    'endStats', 'btnAgain', 'btnMenu', 'toast', 'loading', 'keyHint', 'penTag',
    'videoMenu', 'videoPause', 'chSwatches', 'chMode', 'chModeNote', 'chPreview', 'chGap', 'chGapVal', 'chLen', 'chLenVal', 'chDot', 'chHideScoped', 'chTraj'];
  for (const id of ids) UI[id] = $(id);
  UI.timerPanel = UI.roundTimer.parentElement;
  UI.ammoNums = UI.ammoMag.parentElement;
  UI.ammoSlash = UI.ammoNums.querySelector('.slash');
  // pips
  UI.ctPips.innerHTML = '<span class="pip"></span>'.repeat(5);
  UI.tPips.innerHTML = '<span class="pip"></span>'.repeat(5);
  UI.ctPipEls = Array.from(UI.ctPips.children);
  UI.tPipEls = Array.from(UI.tPips.children);
  // crosshair colour swatches
  if (UI.chSwatches) UI.chSwatches.innerHTML = CROSS_COLORS.map(c => `<button class="swatch" type="button" data-color="${c}" style="--sw:${c}" title="准星颜色 ${c}" aria-label="准星颜色 ${c}"></button>`).join('');
  // fx canvas sizing
  resizeFxCanvas();
  buildBuyMenu(CT);
  buildScoreboard();
  for (const el of document.querySelectorAll('[data-match-target]')) el.textContent = '先胜 ' + MATCH_WIN + ' 回合';
  for (const el of document.querySelectorAll('[data-match-format]')) {
    el.textContent = `MR${HALF_ROUNDS} · ${HALF_ROUNDS} 回合换边 · ${HALF_ROUNDS}:${HALF_ROUNDS} 进入 MR${OT_HALF_ROUNDS} 加时`;
  }
  for (const el of document.querySelectorAll('[data-match-summary]')) {
    el.textContent = `常规赛每 ${HALF_ROUNDS} 回合换边，先拿 ${MATCH_WIN} 胜；${HALF_ROUNDS}:${HALF_ROUNDS} 进入 MR${OT_HALF_ROUNDS} 加时（每半场 ${OT_HALF_ROUNDS} 回合，先拿 ${OT_WIN} 胜）。`;
  }
  initReleaseNotes();
  initBindingUI();
  loadStartingSidePreference();
  syncSettingsUI();
  drawMenuRadar();
}

/* ---------------- settings panel (crosshair / trajectory / persistence) ---------------- */
function syncVideoUI() {
  for (const el of [UI.videoMenu, UI.videoPause]) {
    if (!el) continue;
    for (const button of el.querySelectorAll('button')) {
      const active = button.dataset.video ? button.dataset.video === video.preset
        : button.dataset.lighting === video.lighting;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    const note = el.querySelector('.video-meter');
    if (note) {
      const {shadowSize} = getRenderStats();
      const ratio = Math.round(renderer.getPixelRatio() * 100);
      const name = {performance:'流畅', balanced:'均衡', quality:'高画质', ultra:'极致'}[graphicsTierName()];
      note.textContent = (video.preset === 'auto' ? name + ' · ' : '') + ratio + '% · ' +
        (shadowSize ? '阴影 ' + shadowSize : '无阴影');
    }
  }
}
function syncSettingsUI() {
  syncVideoUI();
  const reloadControl = $('reloadPreference');
  if (reloadControl) {
    for (const button of reloadControl.querySelectorAll('[data-reload-mode]')) {
      const active = button.dataset.reloadMode === G.reloadPreference;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    $('reloadPreferenceHint').textContent = G.reloadPreference === 'toggle'
      ? '长按进入静音后可松键；再轻按恢复快速换弹。'
      : '轻按快速换弹；长按静音慢换，松键恢复快速换弹。';
  }
  if (UI.pauseSens) { UI.pauseSens.value = G.sensitivity; UI.pauseSensVal.textContent = Number(G.sensitivity).toFixed(2); }
  if (UI.pauseVol) { UI.pauseVol.value = Math.round(G.volume * 100); UI.pauseVolVal.textContent = Math.round(G.volume * 100); }
  if (UI.sensRange) { UI.sensRange.value = G.sensitivity; UI.sensVal.textContent = Number(G.sensitivity).toFixed(2); }
  if (UI.volRange) { UI.volRange.value = Math.round(G.volume * 100); UI.volVal.textContent = Math.round(G.volume * 100); }
  if (UI.diffGroup) UI.diffGroup.querySelectorAll('button').forEach(b => {
    const active = b.dataset.diff === G.difficulty;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  const crossMode = G.cross.mode || 'dynamic';
  if (UI.chMode) UI.chMode.querySelectorAll('button').forEach(b => {
    const active = b.dataset.crossMode === crossMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  if (UI.chModeNote) UI.chModeNote.textContent = crossMode === 'dynamic' ? '随持枪散布变化；第一人称观战使用固定准星。'
    : crossMode === 'dot' ? '只显示中心圆点。' : '固定准星，不随散布变化。';
  if (UI.chSwatches) UI.chSwatches.querySelectorAll('.swatch').forEach(el => {
    const active = el.dataset.color.toLowerCase() === G.cross.color.toLowerCase();
    el.classList.toggle('active', active);
    el.setAttribute('aria-pressed', String(active));
  });
  if (UI.chPreview) paintCrosshair(UI.chPreview, 'crosshairPreview', G.cross, crossMode, G.cross.gap);
  if (UI.chGap) { UI.chGap.value = G.cross.gap; UI.chGapVal.textContent = String(G.cross.gap); }
  if (UI.chLen) { UI.chLen.value = G.cross.len; UI.chLenVal.textContent = String(G.cross.len); }
  if (UI.chGap) UI.chGap.disabled = crossMode === 'dot';
  if (UI.chLen) UI.chLen.disabled = crossMode === 'dot';
  if (UI.chDot) UI.chDot.disabled = crossMode === 'dot';
  for (const [el, on] of [[UI.chDot, crossMode === 'dot' || G.cross.dot], [UI.chHideScoped, G.cross.hideScoped], [UI.chTraj, G.traj]]) {
    if (!el) continue;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-pressed', String(!!on));
  }
}
function applySettingsUI() {
  saveSettings();
  syncSettingsUI();
  if (G.state === 'playing') updateHUD(true);
}

function paintCrosshair(el, cache, cr, mode, gap) {
  setStyle(el, cache, '--gap', gap + 'px');
  setStyle(el, cache, '--len', cr.len + 'px');
  setStyle(el, cache, '--ch-color', cr.color);
  setClass(el, cache, 'no-dot', mode !== 'dot' && !cr.dot);
  setClass(el, cache, 'dot-only', mode === 'dot');
}
function updateCrosshair(def, spectatedBot) {
  const cr = G.cross || CROSS_DEFAULT;
  const mode = cr.mode || 'dynamic';
  const own = player.alive && !G.cpuOnly;
  const firstPerson = !own && !!spectatedBot && G.spectateFP;
  let gap = cr.gap;
  if (mode === 'dynamic' && own && def && def.kind === 'gun') {
    const sp = effectivePlayerGunSpread(def);
    // Convert radians to CSS pixels using the current camera projection, retaining a readable center.
    const fov = (camera.fov || 75) * Math.PI / 180;
    const focalPx = window.innerHeight / (2 * Math.tan(fov * .5));
    gap = Math.round(clamp(gap + Math.tan(sp) * focalPx, gap, gap + 28));
  }
  const scoped = own && !!player.scoped;
  paintCrosshair(UI.crosshair, 'crosshair', cr, mode, gap);
  setClass(UI.crosshair, 'crosshair', 'dead', !own && !firstPerson);
  setClass(UI.crosshair, 'crosshair', 'scoped', scoped);
  setClass(UI.crosshair, 'crosshair', 'keep', scoped && !cr.hideScoped);
  setClass(UI.crosshair, 'crosshair', 'flashed', own && G.flashTimer > 0.35);
}

function resizeFxCanvas() {
  if (!UI.fxCanvas) return;
  UI.fxCanvas.width = window.innerWidth;
  UI.fxCanvas.height = window.innerHeight;
}


function clearHeldInput() {
  cancelHeldPlayerReload();
  heldGamePhysical.clear();
  for (const code in keys) keys[code] = false;
  input.fireHeld = input.firePressed = input.jumpQueued = false;
  pointerLook.edgeX = pointerLook.edgeY = 0;
}
function focusControl(el) {
  if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
}
function blurActive() {
  const el = document.activeElement;
  if (el && el !== document.body && typeof el.blur === 'function') el.blur();
}

/* ---------------- toast / banner / popups ---------------- */
function showToast(text, dur = 2.0) {
  const el = UI.toast;
  el.textContent = text;
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), dur * 1000);
}

function showBanner(eyebrow, title, sub, teamClass, dur = 2.6) {
  UI.bannerEyebrow.textContent = eyebrow || '';
  UI.bannerTitle.textContent = title || '';
  UI.bannerSub.textContent = sub || '';
  UI.banner.classList.remove('hidden', 'ct', 't', 'show');
  if (teamClass) UI.banner.classList.add(teamClass);
  void UI.banner.offsetWidth;
  UI.banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => UI.banner.classList.add('hidden'), dur * 1000);
}

function showMoneyDelta(amount) {
  const el = UI.moneyDelta;
  el.textContent = (amount >= 0 ? '+$' : '-$') + Math.abs(Math.round(amount)).toLocaleString('en-US');
  el.classList.remove('plus', 'minus', 'show');
  el.classList.add(amount >= 0 ? 'plus' : 'minus');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(moneyDeltaTimer);
  moneyDeltaTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function showKillPop(text) {
  UI.killPop.textContent = text;
  UI.killPop.classList.add('show');
  clearTimeout(killPopTimer);
  killPopTimer = setTimeout(() => UI.killPop.classList.remove('show'), 1500);
}

function showHitmarker(kill, head) {
  const el = UI.hitmarker;
  el.classList.remove('show', 'kill', 'head');
  if (kill) el.classList.add('kill');
  else if (head) el.classList.add('head');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(hitmarkerTimer);
  hitmarkerTimer = setTimeout(() => el.classList.remove('show'), 230);
}

/* ---------------- killfeed ---------------- */
function addKillfeed(entry) {
  const el = document.createElement('div');
  const part = (parent,cls,text)=>{const n=document.createElement('span');n.className=cls;n.textContent=text;parent.append(n);return n;};
  if (entry.sys) {
    const kind=entry.kind==='objective'?'目标':entry.assist?'助攻':'提示';
    el.className='kf kf-note'+(entry.assist?' assist':'')+(entry.kind==='objective'?' objective':'');
    part(el,'kf-label',kind);part(el,'sys',entry.text);
  } else {
    const c4=entry.cause==='objective', self=entry.cause==='self', friendly=entry.cause==='friendly';
    el.className='kf '+(c4||self?'neutral':entry.killerTeam===CT?'ct':'t')+(entry.me?' me':'');
    const killer=part(el,'k',entry.killerName);
    if(entry.assists?.length){
      part(killer,'asst',' + '+entry.assists.join(' + '));
    }
    const w=part(el,'w','');
    const icon=entry.weaponId&&typeof weaponIconSvg==='function'?weaponIconSvg(entry.weaponId):'';
    if(icon&&!c4){const i=document.createElement('i');i.className='w-ico';i.setAttribute('aria-hidden','true');i.innerHTML=icon;w.append(i);}
    part(w,'kf-weapon-name',c4?'引爆':entry.weapon);
    const tags=[[friendly,'kb','误伤'],[self,'kb','自伤'],[entry.wallbang,'kb','穿透'],[entry.smokeKill,'sm','穿烟'],
      [entry.blindShooter,'fl','致盲中'],[entry.headshot,'hs','爆头']];
    const shown=tags.filter(([on])=>on);
    if(shown.length){const group=part(el,'kf-tags','');for(const [,cls,label] of shown)part(group,cls,label);}
    part(el,'v',entry.victimName);
    el.setAttribute('aria-label',[entry.killerName,...(entry.assists?.length?['协助 '+entry.assists.join('、')]:[]),c4?'炸弹引爆':entry.weapon,...shown.map(t=>t[2]),entry.victimName].filter(Boolean).join('，'));
  }
  UI.killfeed.appendChild(el);
  killfeedItems.push({ el, expire: G.time + 6.2 });
  while (killfeedItems.length > 6) {
    const old = killfeedItems.shift();
    if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
  }
}
function updateKillfeed() {
  for (let i = killfeedItems.length - 1; i >= 0; i--) {
    if (G.time > killfeedItems[i].expire) {
      const it = killfeedItems[i];
      if (it.el.parentNode) it.el.parentNode.removeChild(it.el);
      killfeedItems.splice(i, 1);
    }
  }
}
function clearKillfeed() {
  for (const it of killfeedItems) if (it.el.parentNode) it.el.parentNode.removeChild(it.el);
  killfeedItems.length = 0;
}

/* ---------------- buy menu ---------------- */
const BUY_KIND_TAGS = { kevlar: 'GEAR', helmet: 'GEAR', nade: 'NADE' };
function buildBuyMenu(team) {
  const t = team || (player ? player.team : CT);
  buyMenuTeam = t;
  if (UI.buyMenu) {
    const eyebrow = UI.buyMenu.querySelector('.buy-head .eyebrow');
    const h2 = UI.buyMenu.querySelector('.buy-head h2');
    if (eyebrow) eyebrow.textContent = `ARMORY / 军火库 · ${t === TT ? '恐怖分子 T' : '反恐精英 CT'}`;
    if (h2) h2.textContent = t === TT ? '恐怖分子装备' : '反恐精英装备';
  }
  const sections = getBuySections(t);
  let html = '';
  for (const [i, sec] of sections.entries()) {
    html += `<div class="buy-section" data-buy-section="${i}"><div class="buy-sec-title">${sec.title}</div><div class="buy-cards">`;
    for (const item of sec.items) {
      let name, en, desc, price, icon;
      if (item.type === 'weapon') {
        const w = WEAPONS[item.id];
        name = w.name; en = w.en; desc = w.desc; price = w.price; icon = item.icon;
      } else {
        name = item.name; en = item.en; desc = item.desc; price = item.price; icon = item.icon;
      }
      html += `<button class="buy-card" data-id="${item.id}" title="${name} · ${desc}">
        <div class="bc-icon">${ICONS[icon] || ''}</div>
        <div class="bc-body">
          <div class="bc-name">${name}</div>
          <div class="bc-en">${en}</div>
          <div class="bc-desc">${desc}</div>
        </div>
        <div class="bc-side"><span class="bc-price">$${price}</span><span class="bc-tag">购买</span></div>
      </button>`;
    }
    html += '</div></div>';
  }
  UI.buyGrid.innerHTML = html;
  UI.buyFilters.innerHTML = ['全部', ...sections.map(sec => sec.title)].map((label, i) =>
    `<button type="button" data-buy-filter="${i ? i - 1 : 'all'}" aria-pressed="false">${label}</button>`).join('');
  setBuyFilter('all');
  buyCards = {};
  UI.buyGrid.querySelectorAll('.buy-card').forEach(el => {
    const id = el.dataset.id;
    buyCards[id] = { el, tag: el.querySelector('.bc-tag'), price: el.querySelector('.bc-price'), baseTitle: el.title };
    const useCard = (event, refundOnly) => {
      if (!G.buyOpen) return;
      const item = findBuyItem(id);
      if (!item) return;
      if (refundOnly || (itemState(item) === 'owned' && refundInfo(id))) refundItem(id);
      else buyItem(id);
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    };
    el.addEventListener('click', (event) => useCard(event, event.shiftKey));
    el.addEventListener('contextmenu', (event) => {
      if (!G.buyOpen) return;
      event.preventDefault();
      useCard(event, true);
    });
  });
}

function setBuyFilter(filter) {
  const buttons = Array.from(UI.buyFilters.querySelectorAll('button'));
  if (!buttons.some(button => button.dataset.buyFilter === filter)) return;
  activeBuyFilter = filter;
  for (const button of buttons) {
    const active = button.dataset.buyFilter === activeBuyFilter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  UI.buyGrid.classList.toggle('filtered', filter !== 'all');
  for (const section of UI.buyGrid.querySelectorAll('[data-buy-section]')) {
    section.classList.toggle('hidden', filter !== 'all' && section.dataset.buySection !== filter);
  }
  UI.buyGrid.scrollTop = 0;
}
function setPauseTab(tab) {
  if (tab !== 'keys') stopBindingCapture();
  for (const button of UI.pauseTabs.querySelectorAll('button')) {
    const active = button.dataset.pauseTab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  for (const section of UI.pause.querySelectorAll('[data-pause-panel]')) {
    section.classList.toggle('hidden', section.dataset.pausePanel !== tab);
  }
}
function refreshBuyMenu() {
  if (!player) return;
  if (buyMenuTeam !== player.team || !UI.buyGrid.children.length) buildBuyMenu(player.team);
  UI.buyMoney.textContent = fmtMoney(player.money);
  if (UI.buyLossBonus) UI.buyLossBonus.textContent = '本回合落败补助：' + fmtMoney(lossBonus(player.team));
  UI.buyTimer.textContent = fmtClock(G.buyTime);
  for (const sec of getBuySections(player.team)) for (const item of sec.items) {
    const c = buyCards[item.id];
    if (!c) continue;
    const st = itemState(item);
    const ri = refundInfo(item.id);
    const cost = purchasePrice(item);
    const trade = buyCredit(item);
    c.el.classList.toggle('owned', st === 'owned');
    c.el.classList.toggle('cant', st === 'cant' && !ri);
    c.el.classList.toggle('refundable', !!ri);
    const refundHint = ri ? ' · Shift+点击或右键退款 +$' + ri.price : '';
    c.el.title = c.baseTitle + (trade ? ' · 换购抵扣 $' + trade : '') + refundHint;
    if (st === 'owned') {
      c.tag.textContent = ri ? '退款' : '已拥有';
      c.price.textContent = ri ? '+$' + ri.price : '$' + cost;
    } else {
      c.price.textContent = '$' + cost;
      if (st === 'cant') c.tag.textContent = G.phase !== 'buy' ? '已结束' : (ri ? '可退款' : '资金不足');
      else if (trade) c.tag.textContent = cost >= trade ? '实付 $' + (cost - trade) : '退差额 $' + (trade - cost);
      else c.tag.textContent = ri ? '购买 · 可退款' : '购买';
    }
  }
}

function openBuyMenu() {
  if (G.state !== 'playing' || G.phase !== 'buy' || !player.alive || G.paused || G.buyOpen) return;
  blurActive();
  hideScoreboard();
  G.buyOpen = true;
  G.softUnlock = true;
  clearHeldInput();
  releaseGamePointer();
  refreshBuyMenu();
  UI.buyMenu.classList.remove('hidden');
  UI.app.classList.add('ui-cursor');
  focusControl(UI.btnCloseBuy);
}
function closeBuyMenu(skipLock = false) {
  if (!G.buyOpen) return;
  blurActive();
  G.buyOpen = false;
  G.softUnlock = false;
  UI.buyMenu.classList.add('hidden');
  UI.app.classList.remove('ui-cursor');
  if (!skipLock) requestLock();
}

/* ---------------- scoreboard ---------------- */
function buildScoreboard() {
  scoreboardBuilt = true;
}
function renderRoundLedger() {
  if (!UI.roundLedger || !UI.roundLedgerCount) return;
  const history = Array.isArray(G.roundHistory) ? G.roundHistory : [];
  const draft = history.slice(-8).reverse();
  const key = JSON.stringify([history.length, draft]);
  if (renderRoundLedger.lastKey === key) return;
  renderRoundLedger.lastKey = key;
  UI.roundLedgerCount.textContent = history.length > draft.length ? `最近 ${draft.length} / ${history.length} 回合` : `${history.length} 个已完成回合`;
  if (!draft.length) {
    UI.roundLedger.innerHTML = '<li class="round-ledger-empty">第一回合结束后显示结果</li>';
    return;
  }
  const outcomes = {elim:'淘汰', time:'时间耗尽', defuse:'拆弹', explosion:'引爆'};
  UI.roundLedger.innerHTML = draft.map(item => {
    const round = Math.max(1, item.round | 0);
    const ot = Math.max(0, item.ot | 0);
    const half = (ot ? item.otHalf : item.half) === 2 ? '下半场' : '上半场';
    const side = item.winner === CT ? CT : item.winner === TT ? TT : '';
    const site = /^[AB]$/.test(item.site) && ['defuse','explosion'].includes(item.type) ? item.site + ' 点 · ' : '';
    const reason = Object.hasOwn(outcomes, item.type) ? outcomes[item.type] : '回合结束';
    return `<li data-round="${round}"><span class="ledger-round">R${round} <small>${ot ? 'OT' + ot + ' · ' : ''}${half}</small></span><strong class="ledger-winner ${side.toLowerCase()}">${side || '—'} 胜</strong><span class="ledger-outcome">${site}${reason}</span></li>`;
  }).join('');
}
function matchRosterLabel(side) {
  return typeof MajorMode === 'undefined' ? null : MajorMode.labelForSide(side);
}
function escDisplay(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function renderScoreboard() {
  renderRoundLedger();
  UI.sbCt.textContent = G.ctScore;
  UI.sbT.textContent = G.tScore;
  const phase = {buy:'准备', live:'交战', planted:'已下包', roundEnd:'回合结束'}[G.phase] || '';
  if (UI.sbPhase) UI.sbPhase.textContent = `第 ${G.round} 回合 · ${G.ot ? '加时 OT' + G.ot : '常规 MR' + HALF_ROUNDS} · ${(G.ot ? G.otHalf : G.half) === 2 ? '下半场' : '上半场'} · ${phase}`;
  const make = (team) => {
    const list = [];
    if (!G.cpuOnly && player.team === team) list.push(player);
    for (const b of bots) if (b.team === team) list.push(b);
    let h = `<div class="sb-team${!G.cpuOnly && team === player.team ? ' is-local-side' : ''}" data-team="${team}"><div class="sb-head ${team === CT ? 'ct' : 't'}"><span>${matchRosterLabel(team) ? escDisplay(matchRosterLabel(team)) + ' · ' + team : (team === CT ? '反恐精英 · CT' : '恐怖分子 · T')}</span><span>${list.filter(x => x.alive).length} 存活</span></div>
      <div class="sb-cols"><span>队员</span><span>击杀</span><span>助攻</span><span>死亡</span><span>伤害</span><span>武器</span><span>资金</span></div>`;
    for (const m of list) {
      const dotCls = m.alive ? (team === CT ? 'ct' : 't') : '';
      const enemy = !G.cpuOnly && !m.isPlayer && team !== player.team;
      const sd = slotDef();
      const weapon = m.isPlayer ? fmtWeaponShort(sd ? sd.id : (player.inv.primary || player.inv.secondary))
        : (enemy ? (m.knownWeaponId ? fmtWeaponShort(m.knownWeaponId) : '未知') : fmtWeaponShort(m.weapon));
      const right = enemy ? '—' : fmtMoney(m.isPlayer ? player.money : (m.money || 0));
      const dmg = Math.round(m.isPlayer ? (G.stats.damage || 0) : (m.damage || 0));
      h += `<div class="sb-row ${m.alive ? '' : 'dead'} ${m.isPlayer ? 'me' : ''}">
        <span class="sb-name"><i class="sb-dot ${dotCls}"></i>${escDisplay(m.isPlayer ? (m.displayName || '你') : m.name)}${m.isPlayer ? ' <em class="sb-tag">' + (team === CT ? 'CT' : 'T') + '</em>' : ''}${m.alive ? '' : ' ☠'}</span>
        <span class="sb-num">${m.kills}</span><span class="sb-num">${m.assists || 0}</span><span class="sb-num">${m.deaths}</span><span class="sb-num sb-dmg">${dmg}</span><span class="sb-weapon ${enemy && !m.knownWeaponId ? 'unknown' : ''}">${weapon}</span><span class="sb-money">${right}</span></div>`;
    }
    h += '</div>';
    return h;
  };
  UI.scoreBody.innerHTML = make(CT) + make(TT);
}
function showScoreboard() {
  if (G.scoreOpen) return;
  G.scoreOpen = true;
  renderScoreboard();
  UI.scoreboard.classList.remove('hidden');
}
function hideScoreboard() {
  if (!G.scoreOpen) return;
  G.scoreOpen = false;
  UI.scoreboard.classList.add('hidden');
}

/* ---------------- menu radar ---------------- */
function drawMenuRadar() {
  const cvs = UI.menuRadar;
  if (!cvs || !minimapBase) return;
  const ctx = cvs.getContext('2d');
  const S = cvs.width;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#070b10'; ctx.fillRect(0, 0, S, S);
  ctx.globalAlpha = 0.95;
  ctx.drawImage(minimapBase, 0, 0, S, S);
  ctx.globalAlpha = 1;
  // scan gradient
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(110,210,255,.10)'); g.addColorStop(0.5, 'rgba(110,210,255,0)'); g.addColorStop(1, 'rgba(255,180,84,.08)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // routes (decorative)
  const cell = S / GW;
  const path = (pts, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.setLineDash([10, 9]); ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([c, r], i) => { const x = (c + 0.5) * cell, y = (r + 0.5) * cell; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke(); ctx.setLineDash([]);
  };
  // T attack routes straight from the AI route table (always in sync with the map)
  if (typeof T_ROUTES !== 'undefined') {
    const tCol = ['rgba(255,154,92,.44)', 'rgba(255,154,92,.3)', 'rgba(255,160,110,.3)'];
    for (const site of ['A', 'B']) T_ROUTES[site].forEach((rt, i) => path(rt, tCol[i % tCol.length]));
  }
  // Compute briefing routes from the current grid, not from superseded hand-drawn waypoints.
  for (const site of ['A', 'B']) {
    const start = SPAWN_TILES.CT[0], goal = PLANT_TILES[site];
    const route = findPath(...start, ...goal);
    if (route) path([start, ...route.map(p => [p.c, p.r])], 'rgba(110,210,255,.4)');
  }
  ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, S - 2, S - 2);
}

/* ---------------- damage indicators ---------------- */
function addDamageIndicator(worldPos) {
  const dx = worldPos.x - player.pos.x, dz = worldPos.z - player.pos.z;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const rel = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
  damageDirs.push({ rel, t: G.time });
  if (damageDirs.length > 8) damageDirs.shift();
}

function drawFxCanvas() {
  const cvs = UI.fxCanvas;
  if (!cvs) return;
  const ctx = cvs.getContext('2d');
  const w = cvs.width, h = cvs.height;
  ctx.clearRect(0, 0, w, h);
  if (G.state !== 'playing' || !player.alive) return;
  const cx = w / 2, cy = h / 2;
  const rad = Math.min(w, h) * 0.16;
  for (let i = damageDirs.length - 1; i >= 0; i--) {
    const d = damageDirs[i];
    const age = G.time - d.t;
    if (age > 1.3) { damageDirs.splice(i, 1); continue; }
    const alpha = (1 - age / 1.3);
    const ang = d.rel - Math.PI / 2;
    ctx.save();
    ctx.strokeStyle = `rgba(255,72,56,${alpha * 0.85})`;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,60,40,.8)'; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, ang - 0.3, ang + 0.3);
    ctx.stroke();
    ctx.restore();
  }
}

/* ---------------- radar ---------------- */
function drawRadar() {
  const cvs = UI.radar;
  if (!cvs || !minimapBase) return;
  // the radar only needs ~22 updates per second — skip redundant 2D canvas redraws
  if (G.time >= radarLastT && G.time - radarLastT < 0.045) return;
  radarLastT = G.time;
  const ctx = cvs.getContext('2d');
  const S = 440;
  ctx.clearRect(0, 0, S, S);
  ctx.drawImage(minimapBase, 0, 0, S, S);
  const toPx = (x, z) => [((x / TILE + HALF_W) / GW) * S, ((z / TILE + HALF_H) / GH) * S];
  const free=!player.alive&&isFreeSpectator();
  const watched=!player.alive&&!free?getSpectatedBot():null;
  const pov=free?camera.position:(watched?.pos||player.pos);
  const [px, py] = toPx(pov.x,pov.z);
  const yaw=free?(G.specYaw??camera.rotation.y):(watched?.yaw??player.yaw);
  const myTeam = player.team;
  const allyColor = myTeam === CT ? '#6ed2ff' : '#ffb454';
  const allyShadow = myTeam === CT ? '#3fb8ff' : '#ff8d32';
  // view cone
  if (player.alive) {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const a = Math.atan2(fz, fx);
    const grd = ctx.createRadialGradient(px, py, 2, px, py, 52);
    if (myTeam === CT) { grd.addColorStop(0, 'rgba(140,225,255,.32)'); grd.addColorStop(1, 'rgba(140,225,255,0)'); }
    else { grd.addColorStop(0, 'rgba(255,196,128,.32)'); grd.addColorStop(1, 'rgba(255,196,128,0)'); }
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 52, a - 0.55, a + 0.55); ctx.closePath(); ctx.fill();
  }
  // incendiary fire zones (molotov): show the real burn radius so players can judge where it is safe to stand
  if (typeof fires !== 'undefined' && fires.length) {
    const mPx = S / (GW * TILE);
    for (const f of fires) {
      const [fx, fy] = toPx(f.pos.x, f.pos.z);
      const a = clamp(Math.min(1, f.t / 0.45) * Math.min(1, (f.dur - f.t) / 0.9), 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.8 * a;
      ctx.fillStyle = 'rgba(255,122,44,.20)';
      ctx.strokeStyle = 'rgba(255,138,60,.9)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(fx, fy, f.radius * mPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  // bomb
  const marker=ObjectiveHUD.marker();
  if (marker) {
    const [bx, by] = toPx(marker.x, marker.z);
    if (bomb.state === 'planted') {
      // blast radius: red circle = lethal zone, faint outer circle = falloff zone
      const mPx = S / (GW * TILE);
      ctx.save();
      ctx.fillStyle = 'rgba(255,75,59,.09)';
      ctx.strokeStyle = 'rgba(255,75,59,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(bx, by, C4_BLAST_LETHAL * mPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,154,106,.3)'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.arc(bx, by, C4_BLAST_MAX * mPx, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const pulse = 1 + 0.25 * Math.sin(G.time * (bomb.state === 'planted' ? 9 : 4));
    ctx.save();
    ctx.fillStyle = bomb.state === 'planted' ? '#ff4b3b' : '#ffb454';
    ctx.shadowColor = bomb.state === 'planted' ? '#ff4b3b' : '#ffb454'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(bx, by, 6.5 * pulse, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(bx, by, 11 * pulse, 0, 7); ctx.stroke();
    ctx.restore();
  }
  // teammates (same side as the player)
  for (const b of bots) {
    if ((!G.cpuOnly&&b.team !== myTeam) || !b.alive) continue;
    const [bx, by] = toPx(b.pos.x, b.pos.z);
    ctx.fillStyle = G.cpuOnly ? (b.team===CT?'#6ed2ff':'#ffb454') : allyColor;
    ctx.shadowColor = G.cpuOnly ? ctx.fillStyle : allyShadow; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(8,12,18,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // spotted enemies (the other side)
  for (const b of bots) {
    if (G.cpuOnly || b.team === myTeam || !b.alive) continue;
    if (G.time > b.spottedUntil) continue;
    const [bx, by] = toPx(b.pos.x, b.pos.z);
    const alpha = clamp((b.spottedUntil - G.time) / 0.5, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ff5d45';
    ctx.shadowColor = '#ff3b22'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(bx, by, 5, 0, 7); ctx.fill();
    ctx.restore();
  }
  // player arrow
  ctx.save();
  ctx.translate(px, py);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  ctx.rotate(Math.atan2(fx, -fz));
  ctx.fillStyle = player.alive||watched||free ? '#ffffff' : 'rgba(255,255,255,.42)';
  ctx.strokeStyle = 'rgba(8,12,18,.9)'; ctx.lineWidth = 2;
  ctx.shadowColor = allyColor; ctx.shadowBlur = player.alive ? 10 : 0;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.6); ctx.lineTo(-6.5, 7); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

/* ---------------- HUD update ---------------- */
function setText(el, key, val) {
  if (hudCache[key] === val) return;
  hudCache[key] = val;
  el.textContent = val;
}
function setClass(el, key, cls, on) {
  const k = key + ':' + cls;
  if (hudCache[k] === on) return;
  hudCache[k] = on;
  el.classList.toggle(cls, on);
}
function setStyle(el, key, prop, val) {
  const k = key + ':' + prop;
  if (hudCache[k] === val) return;
  hudCache[k] = val;
  // CSS custom properties (--gap, --len, --ch-color …) must go through setProperty
  if (prop.charCodeAt(0) === 45) el.style.setProperty(prop, val);
  else el.style[prop] = val;
}

const squadUtilityNames=Object.freeze({"smoke":"烟雾弹","flash":"闪光弹","he":"手雷","molotov":"燃烧瓶"});
function updateHUD(force) {
  if (!player) return;
  if (G.state === 'menu') return;
  updateKillfeed();
  const phase = G.phase;
  // side accent on the HUD (blue when CT, orange when T)
  setClass(UI.hud, 'hud', 'team-t', player.team === TT);
  setClass(UI.hud, 'hudObserver', 'observer', !!G.cpuOnly);
  setClass(UI.ctSide, 'localCT', 'is-local-side', !G.cpuOnly && player.team === CT);
  setClass(UI.tSide, 'localT', 'is-local-side', !G.cpuOnly && player.team === TT);
  // top bar (score digits bump when a round is won)
  const ctStr = String(G.ctScore), tStr = String(G.tScore);
  if (hudCache.ctScore !== undefined && hudCache.ctScore !== ctStr) { UI.ctScore.classList.remove('bump'); void UI.ctScore.offsetWidth; UI.ctScore.classList.add('bump'); }
  if (hudCache.tScore !== undefined && hudCache.tScore !== tStr) { UI.tScore.classList.remove('bump'); void UI.tScore.offsetWidth; UI.tScore.classList.add('bump'); }
  setText(UI.ctScore, 'ctScore', ctStr);
  setText(UI.tScore, 'tScore', tStr);
  setText(UI.roundBadge, 'roundBadge', (G.ot > 0 ? 'OT' + G.ot + ' · ' : '') + 'R' + Math.max(1, G.round));
  let tTxt, pTxt;
  if (G.state === 'matchEnd') { tTxt = '—'; pTxt = '行动结束'; }
  else if (phase === 'buy') { tTxt = fmtClock(G.buyTime); pTxt = '购买阶段'; }
  else if (phase === 'live') { tTxt = fmtClock(G.liveTime); pTxt = '行动中'; }
  else if (phase === 'planted') { tTxt = fmtClock(bomb.timer); pTxt = '炸弹倒计时'; }
  else { tTxt = '0:00'; pTxt = '回合结束'; }
  setText(UI.roundTimer, 'timer', tTxt);
  setText(UI.phaseLabel, 'phaseLabel', pTxt);
  setClass(UI.timerPanel, 'timerPanel', 'live', phase === 'live');
  setClass(UI.timerPanel, 'timerPanel', 'alert', phase === 'planted');
  const utilityBoard=G.state==='playing'&&player.alive&&!G.cpuOnly&&(phase==='live'||phase==='planted')?G.botUtility?.[player.team]:null;
  const preparation=utilityBoard?.reservation;
  const recent=utilityBoard?.committed.at(-1);
  const announced=preparation ? preparation : recent&&G.time-recent.at<=1.25 ? recent : null;
  setClass(UI.squadUtility,'squadUtility','hidden',!announced);
  setClass(UI.squadUtility,'squadUtility','preparing',!!preparation);
  if(announced)setText(UI.squadUtility,'squadUtilityText',
    (preparation?"准备投掷":"已投出")+' · '+(announced.bot?.name||announced.speaker||'AI')+' · '+(squadUtilityNames[announced.type]||''));
  const entryCue=squadEntryNotice({playing:G.state==='playing'&&!G.paused,phase,cpuOnly:G.cpuOnly,
    guest:typeof DustOnline!=='undefined'&&DustOnline.isGuest(),player,bots,orders:G.attackOrders,time:G.time});
  setClass(UI.squadEntry,'squadEntry','hidden',!entryCue);
  setClass(UI.squadEntry,'squadEntry','preparing',entryCue?.phase==='waiting');
  if(entryCue)setText(UI.squadEntry,'squadEntryText',entryCue.text);
  const showSpec = G.state === 'playing' && !player.alive;
  const freeSpec = showSpec && isFreeSpectator();
  const watching = showSpec && !freeSpec ? getSpectatedBot() : null;
  for (const [team, holder, pips] of [[CT, UI.ctPips, UI.ctPipEls], [TT, UI.tPips, UI.tPipEls]]) {
    const roster = !G.cpuOnly && player.team === team ? [player] : [];
    for (const b of bots) if (b.team === team) roster.push(b);
    const alive = roster.filter(m => m.alive).length;
    const label = `${team}：${alive}/${roster.length} 存活`;
    if (holder.getAttribute('aria-label') !== label) holder.setAttribute('aria-label', label);
    for (let i = 0; i < pips.length; i++) {
      const m = roster[i];
      setClass(pips[i], team + 'pip' + i, 'dead', !m?.alive);
      setClass(pips[i], team + 'pip' + i, 'watched', !!m && m === watching);
    }
  }
  // bomb strip
  const showBomb = phase === 'planted' && bomb.state === 'planted';
  setClass(UI.bombStrip, 'bombStrip', 'hidden', !showBomb);
  if (showBomb) {
    setText(UI.bombStripText, 'bombStripText', ObjectiveHUD.plantNotice());
    setText(UI.bombStripTime, 'bombStripTime', fmtClock(bomb.timer));
    setStyle(UI.bombStripBar, 'bombStripBar', 'width', clamp(bomb.timer / BOMB_TIMER * 100, 0, 100).toFixed(1) + '%');
  }
  // location
  const pt = freeSpec ? camera.position : (watching?.pos || player.pos);
  const wt = worldToTile(pt.x, pt.z);
  setText(UI.locLabel, 'locLabel', getZoneName(wt.c, wt.r));
  // vitals — while spectating, the panel follows the teammate currently being watched
  setText(UI.moneyVal, 'money', player.money.toLocaleString('en-US'));
  const hp = Math.max(0, Math.ceil(watching ? watching.health : player.health));
  setText(UI.hpVal, 'hpVal', String(hp));
  setStyle(UI.hpFill, 'hpFill', 'width', clamp(hp, 0, 100) + '%');
  // CS2-style damage read-out: the bar snaps to the new value while a pale "ghost" segment lingers where the HP was,
  // and the lost amount is shown next to the number for a couple of seconds
  const hudDt = clamp(G.time - (hudCache.hudT === undefined ? G.time : hudCache.hudT), 0, 0.1);
  hudCache.hudT = G.time;
  if (!watching) {
    if (hudCache.hpGhost === undefined || hudCache.hpGhost < hp) hudCache.hpGhost = hp;
    hudCache.hpGhost = damp(hudCache.hpGhost, hp, 3.0, hudDt);
  } else if (UI.hpGhost) hudCache.hpGhost = hp;
  if (UI.hpGhost) setStyle(UI.hpGhost, 'hpGhost', 'width', clamp(hudCache.hpGhost, 0, 100).toFixed(1) + '%');
  const sinceHit = G.time - (player.lastDamageT === undefined ? -10 : player.lastDamageT);
  if (UI.hpDelta) {
    setClass(UI.hpDelta, 'hpDelta', 'show', !watching && sinceHit < 2.8 && (player.lastDamage || 0) > 0);
    if (!watching && sinceHit < 2.8 && (player.lastDamage || 0) > 0) setText(UI.hpDelta, 'hpDelta', '−' + player.lastDamage);
  }
  setClass(UI.vitals, 'vitals', 'hurt', !watching && sinceHit < 0.32);
  setClass(UI.hpFill.parentElement, 'hpBar', 'hp-low', hp <= 30);
  const ar = Math.max(0, Math.ceil(watching ? (watching.armor || 0) : player.armor));
  setText(UI.armorVal, 'armorVal', String(ar));
  setStyle(UI.armorFill, 'armorFill', 'width', clamp(ar, 0, 100) + '%');
  setClass(UI.vitals, 'vitals', 'dead', !player.alive && !watching);
  // weapon & ammo — the watched teammate's gun while spectating
  const def = watching ? WEAPONS[watching.weapon] : slotDef();
  const watchedThrow = !!watching && watching.throwT > 0;
  const showGunNumbers = def?.kind === 'gun' && !watchedThrow;
  const hideAmmoNumbers = !def || (!!watching && !showGunNumbers);
  setClass(UI.ammoNums, 'ammoNums', 'hidden', hideAmmoNumbers);
  if (UI.ammoMeter) setClass(UI.ammoMeter, 'ammoMeter', 'hidden', !showGunNumbers);
  if (UI.ammoReserveUnit) setClass(UI.ammoReserveUnit, 'ammoReserveUnit', 'hidden', !showGunNumbers);
  if (def) {
    setText(UI.weaponName, 'weaponName', watchedThrow ? '投掷道具' : (def.name || ''));
    let sub = watchedThrow ? '投掷中' : (def.desc || '');
    if (def.kind === 'melee') sub = '近战武器 · 背刺一击致命';
    else if (def.kind === 'grenade') sub = '投掷物 · 左键投掷';
    setText(UI.weaponSub, 'weaponSub', sub);
    if (UI.penTag) {
      if (showGunNumbers) {
        const layers = penLayers(def.pen);
        setClass(UI.penTag, 'penTag', 'hidden', false);
        const hit=G.lastCollateralFeedback;
        const fresh=hit?.id===def.id&&hit.round===G.round&&G.time<hit.until;
        setText(UI.penTag,'penTag',fresh?'单发贯穿：命中 '+hit.count+' 人':
          '掩体穿透力：'+(layers>=3?'高':layers>=2?'中':layers===1?'低':'极低'));
        UI.penTag.title=fresh?'同一发子弹实际击中的目标数':'能否穿过掩体取决于材质和剩余穿透力';
        setClass(UI.penTag, 'penTag', 'none', !fresh&&layers === 0);
      } else {
        setClass(UI.penTag, 'penTag', 'hidden', true);
      }
    }
    if (showGunNumbers) {
      const ammo = curAmmo();
      const mag = watching ? (watching.ammoMag | 0) : (ammo ? ammo.mag : 0);
      const res = watching ? watching.ammoReserve : (ammo?.reserve || 0);
      setText(UI.ammoMag, 'ammoMag', String(mag));
      const spareMags = Math.ceil(Math.max(0, res || 0) / def.mag);
      setText(UI.ammoReserve, 'ammoReserve', String(spareMags));
      if (UI.ammoMeter && UI.ammoMeter.max !== def.mag) {
        UI.ammoMeter.max = UI.ammoMeter.optimum = def.mag;
        UI.ammoMeter.low = Math.floor(def.mag * .25);
      }
      if (UI.ammoMeter && UI.ammoMeter.value !== mag) UI.ammoMeter.value = mag;
      setStyle(UI.ammoSlash, 'ammoSlash', 'display', 'inline');
      setClass(UI.ammoNums, 'ammoNums', 'low', mag <= Math.max(1, Math.floor(def.mag * 0.18)));
      setClass(UI.ammoNums, 'ammoNums', 'critical', mag > 0 && mag <= Math.max(1, Math.floor(def.mag * 0.25)));
    } else {
      setClass(UI.ammoNums, 'ammoNums', 'critical', false);
      const n = def.kind === 'grenade' ? ((watching ? watching.nades : player.inv.nades)?.[def.id] || 0) : 1;
      setText(UI.ammoMag, 'ammoMag', def.kind === 'melee' ? '∞' : String(n));
      setText(UI.ammoReserve, 'ammoReserve', '');
      setStyle(UI.ammoSlash, 'ammoSlash', 'display', 'none');
      setClass(UI.ammoNums, 'ammoNums', 'low', false);
    }
  }
  // nade row
  const nd = watching ? (watching.nades || {}) : player.inv.nades;
  let nadeHtml = '';
  if (nd.he > 0) nadeHtml += `<span class="nade-chip">高爆<b>${nd.he}</b></span>`;
  if (nd.flash > 0) nadeHtml += `<span class="nade-chip">闪光<b>${nd.flash}</b></span>`;
  if (nd.smoke > 0) nadeHtml += `<span class="nade-chip">烟雾<b>${nd.smoke}</b></span>`;
  if (nd.molotov > 0) nadeHtml += `<span class="nade-chip">燃烧<b>${nd.molotov}</b></span>`;
  if (hudCache.nadeHtml !== nadeHtml) { hudCache.nadeHtml = nadeHtml; UI.nadeRow.innerHTML = nadeHtml; }
  // slot row
  const slotData = watching ? [
    ['watch', '▸', def ? def.short : '武器', true]
  ] : [
    ['primary', '1', player.inv.primary ? WEAPONS[player.inv.primary].short : '主武器', !!player.inv.primary],
    ['secondary', '2', player.inv.secondary ? WEAPONS[player.inv.secondary].short : '手枪', !!player.inv.secondary],
    ['knife', '3', '匕首', true],
    ['he', '4', '高爆', player.inv.nades.he > 0],
    ['flash', '5', '闪光', player.inv.nades.flash > 0],
    ['smoke', '6', '烟雾', player.inv.nades.smoke > 0],
    ['molotov', '7', '燃烧', player.inv.nades.molotov > 0]
  ];
  let slotHtml = '';
  for (const [s, k, label, owned] of slotData) {
    slotHtml += `<span class="slot-chip ${(watching ? (!watchedThrow && s === 'watch') : player.slot === s) ? 'active' : ''} ${owned ? '' : 'empty'}"><b>${k}</b>${label}</span>`;
  }
  if (!freeSpec && bomb && bomb.state === 'carried' && bomb.carrier === (watching || player)) slotHtml += `<span class="slot-chip c4 active"><b>C4</b>携带中</span>`;
  if (hudCache.slotHtml !== slotHtml) { hudCache.slotHtml = slotHtml; UI.slotRow.innerHTML = slotHtml; }
  // reload
  const showReload = player.reloading && player.alive && def && def.kind === 'gun';
  setClass(UI.reloadWrap, 'reloadWrap', 'hidden', !showReload);
  if (showReload) {
    const pct = clamp(1 - player.reloadT / player.reloadDur, 0, 1) * 100;
    setStyle(UI.reloadBarFill, 'reloadFill', 'width', pct.toFixed(0) + '%');
    setText($('reloadLabel'), 'reloadMode', player.reloadMode === 'silent' ? '静音换弹 · 较慢'
      : player.reloadMode === 'pending' ? '长按切换静音换弹' : '快速换弹');
  }
  // phase hint (buy phase instructions / post-round looting countdown)
  const showPhaseHint = (phase === 'buy' || phase === 'roundEnd') && G.state === 'playing';
  setClass(UI.phaseHint, 'phaseHint', 'hidden', !showPhaseHint);
  if (showPhaseHint) {
    const html = phase === 'buy'
      ? (G.cpuOnly ? 'AI 对局 · 准备阶段 · 按 <kbd>Enter</kbd> 跳过准备' : `购买阶段 · 按 ${bindingBadge('buy')} 打开军火库 · 按 <kbd>Enter</kbd> 立即开始`)
      : `回合结束 · 可自由移动、开火与拾取装备（不造成伤害） · <b class="roundend-sec">${Math.max(0, Math.ceil((G.roundEndDur || 6) - (G.roundEndT || 0)))}</b> 秒后进入下一回合`;
    if (hudCache.phaseHintHtml !== html) { hudCache.phaseHintHtml = html; UI.phaseHint.innerHTML = html; }
  }
  // action hint / world progress / spectate
  let action = '';
  if (G.state === 'playing' && player.alive) {
    if (phase === 'planted' && player.nearBomb && !player.defusing) action = bindingBadge('interact') + ' 按住拆除炸弹' + (player.defuseKit ? '（拆弹钳 5 秒）' : '（10 秒）');
    else if ((phase === 'live' || phase === 'roundEnd') && player.nearPlant && !player.planting) action = bindingBadge('interact') + ' 按住安放 C4' + (phase === 'roundEnd' ? '（回合已结束 · 仍可拿安放奖励）' : '');
    else if (phase !== 'buy' && player.nearBombDrop) action = bindingBadge('interact') + ' 拾取 C4';
    else if (phase !== 'buy' && phase !== 'matchEnd' && player.nearPickup) {
      const n = player.nearPickups ? player.nearPickups.length : 1;
      const idx = n > 1 ? ` <em class="pick-idx">${player.nearPickupIdx + 1}/${n}</em>` : '';
      action = `${bindingBadge('interact')} 拾取${idx} ${pickupDisplayName(player.nearPickup)}` + (n > 1 ? ' · ' + bindingBadge('cycle') + ' 切换' : '');
    }
  }
  setClass(UI.actionHint, 'actionHint', 'hidden', !action);
  if (action && hudCache.actionHtml !== action) { hudCache.actionHtml = action; UI.actionHint.innerHTML = action; }
  let wpLabel = '', wpPct = 0, showWp = false;
  if (G.state === 'playing' && bomb.state === 'planted' && phase === 'planted') {
    const botDef = bomb.botDefuser && bomb.botDefuser.alive && bomb.botDefuser.defusing;
    if (bomb.defuseProgress > 0 && (player.defusing || (botDef && (G.cpuOnly || (player.team===CT&&ObjectiveHUD.marker()))))) {
      showWp = true; wpLabel = '拆除炸弹'; wpPct = bomb.defuseProgress;
    }
  }
  if (G.state === 'playing' && (G.cpuOnly||player.team===TT) && bomb.state === 'carried' && bomb.plantProgress > 0 && (phase === 'live' || phase === 'roundEnd')) {
    showWp = true; wpLabel = '安放炸弹'; wpPct = bomb.plantProgress;
  }
  setClass(UI.worldProgress, 'worldProgress', 'hidden', !showWp);
  if (showWp) {
    setText(UI.worldProgressLabel, 'wpLabel', `${wpLabel} ${Math.round(clamp(wpPct, 0, 1) * 100)}%`);
    setStyle(UI.worldProgressFill, 'wpFill', 'width', (clamp(wpPct, 0, 1) * 100).toFixed(0) + '%');
  }
  // spectate bar
  setClass(UI.spectateBar, 'spectateBar', 'hidden', !showSpec);
  setClass(UI.hud, 'hud', 'free-observer', freeSpec);
  setClass(UI.hud, 'hud', 'is-spectating', showSpec);
  if (showSpec) {
    let txt;
    if (watching) {
      const b = watching;
      const hp = Math.max(0, Math.round(b.health));
      const wd = WEAPONS[b.weapon];
      const hand = b.defusing ? (b.defuseKit?'拆弹钳':'拆弹') :
        b.planting ? 'C4' : watchedThrow ? (NADES[b.throwKind]?.name || '投掷物') : null;
      let act = '持枪守点';
      if (b.defusing) act = '正在拆弹';
      else if (b.planting) act = '正在下包';
      else if (watchedThrow) act = '正在投掷';
      else if (b.reloading) act = '正在换弹';
      else if (b.state === 'defuse') act = '前往拆弹';
      else if (b.state === 'plant') act = '前往下包';
      else if (b.target) act = '交战中';
      else if (b.state === 'loot') act = '拾取装备';
      else if (b.moving) act = '移动中';
      const visibleAmmo = !hand && showGunNumbers
        ? '<span class="spec-ammo" aria-label="弹匣 '+(b.ammoMag|0)+'，备用 '+(b.ammoReserve|0)+'">'+(b.ammoMag|0)+' / '+(b.ammoReserve|0)+'</span>'
        : '';
      const perspective = G.spectateFP ? '第一人称' : '跟随环绕';
      const nextMode = G.spectateFP ? (canFreeSpectate() ? '自由飞行' : '跟随环绕') : '第一人称';
      const controls = `${G.spectateFP ? '' : '鼠标旋转 · '}${bindingBadge('jump')} 切换目标 · ${bindingBadge('spectate')} ${nextMode}`;
      txt = `<div class="spec-top">${G.cpuOnly ? 'AI 观摩' : '已阵亡 · 队友观战'} <strong class="spec-team ${b.team.toLowerCase()}">${b.team}</strong> <b>${escDisplay(b.name)}</b> <span class="spec-mode">${perspective}</span></div>` +
        `<div class="spec-controls">${controls}</div>` +
        `<div class="spec-hp"><span class="spec-label">生命</span><div class="spec-bar"><i style="width:${clamp(hp, 0, 100)}%"></i></div><b class="spec-num">${hp}</b>` +
        `<span class="spec-armor">护甲 ${Math.max(0, Math.round(b.armor || 0))}</span><span class="spec-weapon">${escDisplay(hand || wd?.name || b.weapon || '')}${visibleAmmo}</span><span class="spec-state">${act}</span></div>`;
    } else if (freeSpec) {
      txt = `<div class="spec-top">${G.cpuOnly ? 'AI 观摩' : '已阵亡 · 场上只剩 AI'} <span class="spec-mode">自由飞行</span></div><div class="spec-controls">鼠标转向 · ${bindingBadge('forward')}${bindingBadge('left')}${bindingBadge('back')}${bindingBadge('right')} 平移 · ${bindingBadge('jump')} 上升 · ${bindingBadge('crouch')} 下降 · ${bindingBadge('walk')} 加速 · ${bindingBadge('spectate')} 返回跟随</div>`;
    } else if (canFreeSpectate()) txt = `已阵亡 · 场上只剩 AI · ${bindingBadge('spectate')} 自由飞行`;
    else txt = G.cpuOnly ? 'AI 观摩 · 等待下一回合' : '已阵亡 · 观战中 · 等待回合结束';
    if (hudCache.specHtml !== txt) { hudCache.specHtml = txt; UI.spectateBar.innerHTML = txt; }
  }
  updateCrosshair(def, watching);
  // overlays
  setStyle(UI.flashOverlay, 'flash', 'opacity', clamp(G.flashTimer / 1.35, 0, 1).toFixed(2));
  setStyle(UI.dmgVignette, 'dmg', 'opacity', clamp(G.dmgFlash * 0.9, 0, 1).toFixed(2));
  drawFxCanvas();
  if (G.state === 'playing') drawRadar();
  // buy timer live update while open (frozen anyway)
  if (G.buyOpen) {
    setText(UI.buyMoney, 'buyMoney', fmtMoney(player.money));
    setText(UI.buyTimer, 'buyTimer', fmtClock(G.buyTime));
  }
  if (G.scoreOpen && (G.time - (hudCache.sbT || -1) > 0.35)) {
    hudCache.sbT = G.time;
    renderScoreboard();
  }
}

/* ---------------- round UI hooks ---------------- */
function onRoundStartUI(first) {
  ObjectiveHUD.reset();
  blurActive();
  hideOverlaysForRound();
  UI.hud.classList.remove('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor');
  botGroup.visible = true;
  clearKillfeed();
  damageDirs.length = 0;
  UI.spectateBar.classList.add('hidden');
  UI.bombStrip.classList.add('hidden');
  UI.actionHint.classList.add('hidden');
  UI.worldProgress.classList.add('hidden');
  UI.reloadWrap.classList.add('hidden');
  UI.scoreboard.classList.add('hidden');
  UI.pause.classList.add('hidden');
  UI.matchEnd.classList.add('hidden');
  UI.buyMenu.classList.add('hidden');
  G.buyOpen = false; G.scoreOpen = false; G.paused = false; G.softUnlock = false;
  G.flashTimer = 0; G.dmgFlash = 0;
  const tcls = pTeamClass();
  if (G.cpuOnly && G.justSwapped) {
    G.justSwapped = false;
    showBanner(`第 ${G.round} 回合 · 换边`, '双方换边', teamObjective(), '', 3.2);
  } else if (G.ot > 0) {
    if (G.justSwapped) {
      G.justSwapped = false;
      const isT = player.team === TT;
      showBanner(`第 ${G.round} 回合 · 加时 ${G.ot} · 换边`, '加时赛换边',
        `你已换到${isT ? '恐怖分子' : '反恐精英'} · 每半场 ${OT_HALF_ROUNDS} 回合 · 先取 ${OT_WIN} 胜 · 起手 $${OT_MONEY}`, tcls, 3.6);
    } else {
      showBanner(`第 ${G.round} 回合 · 加时 ${G.ot}`, `加时赛 · 第 ${G.round} 回合`,
        `每半场 ${OT_HALF_ROUNDS} 回合 · 先取 ${OT_WIN} 胜 · 起手 $${OT_MONEY} · 双方已换边`, tcls, 2.8);
    }
  } else if (G.justSwapped) {
    G.justSwapped = false;
    const isT = player.team === TT;
    showBanner(`第 ${G.round} 回合 · 下半场`, isT ? '换边：恐怖分子' : '换边：反恐精英',
      isT ? '你已加入恐怖分子 · 携带 C4 前往 A / B 点安放，守住 40 秒' : '你已加入反恐精英 · 守住 A / B 爆破点，拆除 C4',
      tcls, 3.6);
  } else {
    const halfTxt = G.half === 2 ? '下半场' : '上半场';
    showBanner(`${halfTxt} · 购买阶段`, `第 ${G.round} 回合`, `${teamObjective()}`, tcls, 2.6);
  }
  refreshBuyMenu();
  updateHUD(true);
}

function hideOverlaysForRound() {
  UI.buyMenu.classList.add('hidden');
  UI.scoreboard.classList.add('hidden');
  UI.pause.classList.add('hidden');
  UI.matchEnd.classList.add('hidden');
}

function onLiveStartUI() {
  UI.phaseHint.classList.add('hidden');
  UI.banner.classList.add('hidden'); // The top timer says live; keep the aim area clear.
  updateHUD(true);
}

function onBombPlantedUI() {
  UI.phaseHint.classList.add('hidden');
  // The objective strip owns this persistent status; no duplicate center banner.
  UI.banner.classList.add('hidden');
  updateHUD(true);
}

function onRoundEndUI(winner, reason, reward, type) {
  G.buyOpen = false; G.scoreOpen = false;
  UI.buyMenu.classList.add('hidden');
  UI.scoreboard.classList.add('hidden');
  UI.phaseHint.classList.add('hidden');
  UI.actionHint.classList.add('hidden');
  UI.worldProgress.classList.add('hidden');
  UI.reloadWrap.classList.add('hidden');
  UI.bombStrip.classList.add('hidden');
  UI.app.classList.remove('ui-cursor');
  const isCT = winner === CT;
  const result = type==='defuse'?'炸弹已拆除':type==='explosion'?'炸弹已引爆':type==='time'?'时间到 · 未安放炸弹':reason;
  const side = isCT?'反恐精英':'恐怖分子';
  const score=G.ctScore+':'+G.tScore;
  showBanner(
    '第 '+G.round+' 回合结束 · '+score,
    side+'获胜',
    G.cpuOnly ? result : result+' · '+(winner===player.team?'我方胜':'我方负')+' · 本回合 +$'+reward,
    isCT ? 'ct' : 't',
    4.4
  );
  updateHUD(true);
}

function onMatchEndUI() {
  blurActive();
  hideScoreboard();
  clearTimeout(bannerTimer);
  UI.banner.classList.add('hidden');
  UI.actionHint.classList.add('hidden');
  UI.worldProgress.classList.add('hidden');
  UI.reloadWrap.classList.add('hidden');
  UI.spectateBar.classList.add('hidden');
  UI.bombStrip.classList.add('hidden');
  UI.flashOverlay.style.opacity = '0';
  UI.dmgVignette.style.opacity = '0';
  const win = player.team === CT ? G.ctScore > G.tScore : G.tScore > G.ctScore;
  const observing = !!G.cpuOnly;
  UI.matchEnd.querySelector('.end-panel').classList.toggle('defeat', !observing && !win);
  UI.endEyebrow.textContent = observing ? 'AI EXHIBITION COMPLETE' : win ? 'MISSION COMPLETE' : 'MISSION FAILED';
  UI.endTitle.textContent = observing ? '观摩结束' : win ? '行动成功' : '行动失败';
  const winLine = G.ctScore > G.tScore ? `反恐精英以 ${G.ctScore} : ${G.tScore} 赢得本场爆破行动` : `恐怖分子以 ${G.tScore} : ${G.ctScore} 赢下本场爆破行动`;
  UI.endSub.textContent = `${observing ? 'AI 对局' : '你所在的' + TEAM_LABEL[player.team] + (win ? '获胜' : '落败')} · ${winLine}${G.ot > 0 ? ' · 经过 ' + G.ot + ' 次加时' : ''}`;
  // Keep the map result screen separate from campaign advancement.
  const major = typeof MajorMode !== 'undefined' && MajorMode.activeMatch;
  $('btnMajorReview').classList.toggle('hidden', !major);
  (UI.btnAgain.querySelector("span") || UI.btnAgain).textContent = major ? '查看 Major 赛程' : '再来一局';
  if (major) {
    const own = matchRosterLabel(player.team), opponent = matchRosterLabel(player.team === CT ? TT : CT);
    const homeScore = player.team === CT ? G.ctScore : G.tScore, awayScore = player.team === CT ? G.tScore : G.ctScore;
    UI.endEyebrow.textContent = 'MAJOR / MAP ' + (major.mapIndex + 1);
    UI.endTitle.textContent = win ? '赢下这一局' : '本局落败';
    UI.endSub.textContent = own + ' ' + homeScore + ':' + awayScore + ' ' + opponent + ' · BO' + major.bestOf;
  }
  UI.endCt.textContent = G.ctScore; UI.endT.textContent = G.tScore;
  const acc = G.stats.shots > 0 ? Math.round(G.stats.hits / G.stats.shots * 100) : 0;
  const cells = observing ? [] : [
    ['击杀', G.stats.kills], ['助攻', G.stats.assists || 0], ['死亡', G.stats.deaths], ['爆头击杀', G.stats.headshots],
    ['命中率', acc + '%'], ['造成伤害', Math.round(G.stats.damage || 0)], ['最高连杀', G.bestStreak], ['拆除炸弹', G.stats.defuses],
    ['安放炸弹', G.stats.plants || 0], ['剩余资金', fmtMoney(player.money)]
  ];
  UI.endStats.innerHTML = cells.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  UI.matchEnd.classList.remove('hidden');
  G.softUnlock = true;
  releaseGamePointer();
  UI.app.classList.remove('ui-cursor');
}

/* ---------------- game state transitions (UI side) ---------------- */
function startGameFromMenu(noLock = false, options = {}) {
  G.spectateFree = false;
  stopBindingCapture();
  blurActive();
  Sound.init(); Sound.resume();
  UI.menu.classList.add('hidden');
  UI.hud.classList.remove('hidden');
  UI.pause.classList.add('hidden');
  UI.matchEnd.classList.add('hidden');
  UI.loading.classList.add('hidden');
  UI.app.classList.remove('ui-cursor', 'paused-mode');
  G.softUnlock = false;
  G.fallbackLock = !!noLock;
  pointerLook.edgeX = pointerLook.edgeY = 0; pointerLook.relockAt = 0;
  UI.app.classList.toggle('fallback-lock', !!noLock);
  camera.fov = 75; camera.updateProjectionMatrix();
  startMatch(options);
  if (!noLock) requestLock();
}

function pauseGame() {
  if(typeof DustOnline!=='undefined'&&DustOnline.isLive()){clearHeldInput();return;}
  if (G.state !== 'playing' || G.paused) return;
  blurActive();
  if (G.buyOpen) { closeBuyMenu(true); }
  G.paused = true;
  clearTeamRadio();
  G.pausedAt = performance.now();
  clearHeldInput();
  hideScoreboard();
  syncSettingsUI();
  UI.pause.classList.remove('hidden');
  UI.app.classList.add('paused-mode', 'ui-cursor');
  focusControl(UI.btnResume);
  G.softUnlock = true;
  releaseGamePointer();
}

function resumeGame() {
  if (!G.paused) return;
  stopBindingCapture();
  blurActive();
  G.paused = false;
  G.softUnlock = false;
  UI.pause.classList.add('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor');
  requestLock();
}

function restartFromPause() {
  if (typeof MajorMode !== 'undefined' && MajorMode.rematchPaused()) return;
  stopBindingCapture();
  blurActive();
  G.paused = false; G.softUnlock = false;
  UI.pause.classList.add('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor');
  camera.fov = 75; camera.updateProjectionMatrix();
  startMatch({ exhibition: !!G.cpuOnly });
  requestLock();
}

function quitToMenu() {
  clearTeamRadio();
  if (typeof MajorMode !== 'undefined') MajorMode.applyRoster(null);
  stopBindingCapture();
  blurActive();
  G.state = 'menu'; G.paused = false; G.buyOpen = false; G.softUnlock = false; G.fallbackLock = false;
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  clearTimeout(bannerTimer); clearTimeout(toastTimer);
  UI.toast.classList.add('hidden');
  hideScoreboard();
  UI.hud.classList.add('hidden');
  UI.pause.classList.add('hidden');
  UI.buyMenu.classList.add('hidden');
  UI.matchEnd.classList.add('hidden');
  UI.menu.classList.remove('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor', 'fallback-lock');
  UI.flashOverlay.style.opacity = '0';
  UI.dmgVignette.style.opacity = '0';
  botGroup.visible = false;
  if (typeof hideTrajPreview === 'function') hideTrajPreview();
  if (bomb) bomb.mesh.visible = false;
  if (view.model) view.model.outer.visible = false;
  clearHeldInput();
  releaseGamePointer();
  camera.fov = 52; camera.updateProjectionMatrix();
  G.menuT = 0;
  drawMenuRadar();
  focusControl(UI.btnStart);
}

/* ---------------- pointer lock ---------------- */
function pointerInputActive() {
  return G.state === 'playing' && !G.paused && !G.buyOpen && !G.softUnlock;
}
function releaseGamePointer() {
  lockGeneration++;
  clearTimeout(lockTimer);
  if (document.pointerLockElement === renderer.domElement) {
    pointerLook.expectedDrop = true;
    document.exitPointerLock();
  }
}
function tryRelock() {
  if (G.locked || G.softUnlock || G.paused || G.buyOpen || G.state !== 'playing') return;
  const now = performance.now();
  if (now - pointerLook.relockAt < 1100) return;
  pointerLook.relockAt = now;
  const cvs = renderer.domElement;
  if (!cvs || !cvs.requestPointerLock) return;
  try {
    const p = cvs.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

function requestLock() {
  if (!pointerInputActive() || G.fallbackLock) return;
  const generation = ++lockGeneration;
  clearTimeout(lockTimer);
  const fallback = () => {
    if (generation === lockGeneration && pointerInputActive() && !G.locked) enableFallbackLock();
  };
  const cvs = renderer.domElement;
  if (!cvs.requestPointerLock) { fallback(); return; }
  try {
    const p = cvs.requestPointerLock();
    if (p && p.catch) p.catch(fallback);
  } catch (e) { fallback(); return; }
  lockTimer = setTimeout(fallback, 650);
}
function enableFallbackLock() {
  if (G.fallbackLock) return;
  G.fallbackLock = true; G.locked = false; G.softUnlock = false;
  UI.app.classList.add('fallback-lock');
  showToast('未获取鼠标锁定：直接移动鼠标转向，左键射击 · 建议在独立浏览器窗口中打开', 4.2);
}

/* ---------------- input events ---------------- */
function isTypingTarget(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON');
}

function bindEvents() {
  window.addEventListener('resize', onResize);
  const onFocusLost = () => {
    stopBindingCapture('已取消本次修改。');
    clearHeldInput();
    hideScoreboard();
    if (pointerInputActive()) pauseGame();
  };
  window.addEventListener('blur', onFocusLost);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onFocusLost();
  });
  document.addEventListener('mouseout', (e) => {
    if (!G.locked && !e.relatedTarget) {
      pointerLook.edgeX = pointerLook.edgeY = 0;
    }
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    G.locked = locked;
    pointerLook.edgeX = pointerLook.edgeY = 0;
    if (locked) {
      if (!pointerInputActive()) { releaseGamePointer(); return; }
      pointerLook.expectedDrop = false;
      clearTimeout(lockTimer);
      G.fallbackLock = false;
      UI.app.classList.remove('fallback-lock');
      if (UI.toast && !UI.toast.classList.contains('hidden') && UI.toast.textContent.includes('鼠标锁定')) UI.toast.classList.add('hidden');
    } else if (pointerLook.expectedDrop) {
      pointerLook.expectedDrop = false;
    } else if (pointerInputActive() && !G.fallbackLock) {
      pauseGame();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    if (pointerInputActive() && !G.locked) enableFallbackLock();
  });

  document.addEventListener('mousemove', (e) => {
    if (G.state !== 'playing' || G.paused || G.buyOpen || !player) return;
    if (!G.locked && !G.fallbackLock) return;
    let dx = e.movementX || 0, dy = e.movementY || 0;
    if (!isFinite(dx)) dx = 0;
    if (!isFinite(dy)) dy = 0;
    // Chromium can report one absurd delta right after pointer lock engages — drop those spikes
    if (Math.abs(dx) > 1500 || Math.abs(dy) > 1500) { dx = 0; dy = 0; }
    dx = clamp(dx, -700, 700); dy = clamp(dy, -700, 700);
    const zoomScale = player.alive && player.scoped ? clamp(camera.fov / 75, 0.28, 1) : 1;
    const sens = 0.00215 * G.sensitivity * zoomScale;
    if (!player.alive) {
      // spectating third person: free-look orbit camera (first person shows the teammate's own view)
      if (!G.spectateFP) {
        let sy = (G.specYaw === null || G.specYaw === undefined) ? (getSpectatedBot()?.yaw ?? player.yaw) : G.specYaw;
        sy -= dx * sens;
        if (sy > Math.PI) sy -= Math.PI * 2; else if (sy < -Math.PI) sy += Math.PI * 2;
        G.specYaw = sy;
        G.specPitch = clamp(((G.specPitch === null || G.specPitch === undefined) ? 0.22 : G.specPitch) - dy * sens, isFreeSpectator() ? -1.5 : -0.5, isFreeSpectator() ? 1.5 : 1.2);
      }
      return;
    }
    let yaw = player.yaw - dx * sens;
    // keep yaw wrapped to [-π, π] so long sessions never build up floating point error
    if (yaw > Math.PI) yaw -= Math.PI * 2; else if (yaw < -Math.PI) yaw += Math.PI * 2;
    if (yaw > Math.PI) yaw -= Math.PI * 2; else if (yaw < -Math.PI) yaw += Math.PI * 2;
    player.yaw = yaw;
    player.pitch = clamp(player.pitch - dy * sens, -1.5, 1.5);
    player.swayX = clamp(player.swayX + dx, -22, 22);
    player.swayY = clamp(player.swayY + dy, -22, 22);
    if (G.locked) {
      pointerLook.edgeX = 0; pointerLook.edgeY = 0;
    } else {
      // fallback (no pointer lock): if the cursor is parked against a window edge the view keeps turning,
      // so it never feels "stuck" when the mouse runs out of screen.
      const m = 4, w = window.innerWidth, h = window.innerHeight;
      pointerLook.edgeX = e.clientX <= m ? -1 : (e.clientX >= w - 1 - m ? 1 : 0);
      pointerLook.edgeY = e.clientY <= m ? -1 : (e.clientY >= h - 1 - m ? 1 : 0);
    }
  });

  document.addEventListener('mousedown', (e) => {
    if(DustOnline.panelOpen())return;
    if (G.state !== 'playing' || G.paused || G.buyOpen) return;
    const t = e.target;
    if (t && t.closest && t.closest('button, input, .overlay, .screen')) return;
    if (!G.locked && !G.fallbackLock) return;
    if (!G.locked) tryRelock();
    if (!player || !player.alive) {
      if (e.button === 0 && !isFreeSpectator()) cycleSpectatedBot();
      return;
    }
    if (e.button === 0) {
      input.fireHeld = true;
      input.firePressed = true;
    } else if (e.button === 2) {
      const d = curGunDef();
      if (d && d.scope && (G.phase === 'live' || G.phase === 'planted' || G.phase === 'roundEnd')) setScoped(!player.scoped);
    }
  });
  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.fireHeld = false;
  });
  document.addEventListener('contextmenu', (e) => { e.preventDefault(); });
  document.addEventListener('wheel', (e) => {
    if(DustOnline.isGuest()||DustOnline.panelOpen())return;
    if (G.state !== 'playing' || G.paused || G.buyOpen || !player || !player.alive) return;
    if ((!G.locked && !G.fallbackLock) || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    cycleSlot(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    if(DustOnline.panelOpen())return;
    if (takeBindingKey(e)) return;
    if (e.isComposing || e.altKey || e.metaKey) return;
    const code = logicalGameCode(e.code);
    if (!code) return;
    if (code === 'Escape') {
      if (e.repeat) return;
      if (G.buyOpen) { closeBuyMenu(); return; }
      if (G.scoreOpen) { hideScoreboard(); return; }
      if(DustOnline.isLive()){DustOnline.showPanel();return;}
      if (G.state === 'playing' && G.paused) {
        if (performance.now() - (G.pausedAt || 0) > 260) resumeGame();
        return;
      }
      if (G.state === 'playing' && !G.paused) { pauseGame(); return; }
      return;
    }
    if (G.state === 'playing' && G.paused) return;
    if (code === 'Tab') {
      if(DustOnline.isGuest()){e.preventDefault();return;}
      if (pointerInputActive()) {
        e.preventDefault();
        if (!e.repeat) showScoreboard();
      }
      return;
    }
    if (code === 'KeyB' && !e.repeat) {
      if(DustOnline.isLive()){e.preventDefault();showToast("联机体验不开放购买。",1.3);return;}
      if (G.state !== 'playing' || G.cpuOnly) return;
      e.preventDefault();
      if (G.buyOpen) { closeBuyMenu(); return; }
      if (G.phase === 'buy') { openBuyMenu(); return; }
      if (!G.paused) showToast('购买阶段已结束', 1.5);
      return;
    }
    if (G.buyOpen) {
      if (code === 'Enter') {
        const button = e.target && e.target.closest ? e.target.closest('button') : null;
        if (button && UI.buyMenu.contains(button)) {
          e.preventDefault();
          if (!e.repeat && !button.disabled) {
            if (e.shiftKey && button.matches('.buy-card')) {
              button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }));
            } else button.click();
          }
        } else if (!e.repeat && !isTypingTarget(e)) {
          e.preventDefault();
          closeBuyMenu();
        }
      }
      return;
    }
    if (!pointerInputActive() || isTypingTarget(e)) return;
    if (!G.locked && G.fallbackLock) tryRelock();
    if (code === 'Enter' && G.phase === 'buy' && !e.repeat) { e.preventDefault(); if(!DustOnline.isLive())beginLivePhase(); return; }
    // A bound game key belongs to play, including Ctrl+R while crouching.
    // Auto-repeat must never re-arm a hold that an overlay or focus loss cleared.
    e.preventDefault();
    if (e.repeat) return;
    holdGamePhysical(e.code, code);
    if(DustOnline.isGuest())return;
    if (!player.alive) {
      if (code === 'Space' && !isFreeSpectator()) cycleSpectatedBot();
      else if (code === 'KeyV') cycleSpectatePerspective();
      return;
    }
    if (code === 'KeyE') interactPressed();
    else if (code === 'KeyR') { if (G.phase === 'live' || G.phase === 'planted' || G.phase === 'roundEnd') pressPlayerReload(); }
    else if (code === 'Space') input.jumpQueued = true;
    else if (code === 'Digit1') switchSlot('primary');
    else if (code === 'Digit2') switchSlot('secondary');
    else if (code === 'Digit3') switchSlot('knife');
    else if (code === 'Digit4') switchSlot('he');
    else if (code === 'Digit5') switchSlot('flash');
    else if (code === 'Digit6') switchSlot('smoke');
    else if (code === 'Digit7') switchSlot('molotov');
    else if (code === 'KeyG') dropCurrentWeapon();
    else if (code === 'KeyX') cyclePickupTarget();
    else if (code === 'KeyZ' && !e.repeat && (G.phase==='live'||G.phase==='planted')) {
      const onCooldown=G.time<(G.nextHumanBotContact||0);
      const sight=reportHumanBotContact();
      if(sight){
        const tile=worldToTile(sight.x,sight.z);
        TeamRadio.event('playerContact',{sight});
        showToast("已向队友报点"+' · '+getZoneName(tile.c,tile.r),1.15);
      }else if((G.lastSpotHint??-10)+1.5<=G.time||G.time<(G.lastSpotHint??-10)){
        G.lastSpotHint=G.time;
        showToast(onCooldown?"报点稍等":"没确认目标，未报点",.9);
      }
    }
  });
  document.addEventListener('keyup', (e) => {
    releaseGamePhysical(e.code);
    if (e.code === 'Tab') hideScoreboard();
  });

  UI.bindingGrid.addEventListener('click', e => {
    const button = e.target.closest('[data-rebind]');
    if (!button || !G.paused) return;
    const id = button.dataset.rebind;
    if (captureBindingId === id) { stopBindingCapture('已取消本次修改。'); return; }
    focusControl(button);
    captureBindingId = id;
    clearHeldInput();
    bindingStatus('设置「' + keyActionsById.get(id).label + '」：按下新键，Esc 取消。');
    syncBindingUI();
  });
  UI.bindingGrid.addEventListener('focusout', e => {
    const row = e.target.closest('[data-rebind]');
    if (row && row.dataset.rebind === captureBindingId && !row.contains(e.relatedTarget)) {
      stopBindingCapture('已取消本次修改。');
    }
  });
  UI.bindingReset.addEventListener('click', () => {
    stopBindingCapture();
    clearHeldInput();
    bindingStatus(resetGameBindings() ? '所有键位已恢复默认。' : '本次已恢复默认，浏览器禁用了保存。');
    syncBindingUI();
    if (G.state === 'playing') updateHUD(true);
  });
  UI.buyFilters.addEventListener('click', e => {
    const button = e.target.closest('[data-buy-filter]');
    if (button) setBuyFilter(button.dataset.buyFilter);
  });
  UI.pauseTabs.addEventListener('click', e => {
    const button = e.target.closest('[data-pause-tab]');
    if (button) setPauseTab(button.dataset.pauseTab);
  });
  $('reloadPreference').addEventListener('click', e => {
    const mode = e.target.closest('[data-reload-mode]')?.dataset.reloadMode;
    if (!G.paused || (mode !== 'hold' && mode !== 'toggle')) return;
    G.reloadPreference = mode;
    saveSettings();
    syncSettingsUI();
  });
  // Shared controls work both before a match and while paused.
  for (const el of [UI.videoMenu, UI.videoPause]) {
    if (!el) continue;
    el.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.dataset.video) setGraphicsPreset(button.dataset.video);
      if (button.dataset.lighting) setSceneLighting(button.dataset.lighting);
    });
  }
  // menu controls
  UI.btnStart.addEventListener('click', () => startGameFromMenu());
  UI.btnWatch.addEventListener('click', () => startGameFromMenu(false, { exhibition: true }));
  UI.startSideGroup.addEventListener('click', e => {
    const button = e.target.closest('[data-start-side]');
    if (button) setStartingSidePreference(button.dataset.startSide);
  });
  UI.diffGroup.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      G.difficulty = btn.dataset.diff;
      applySettingsUI();
    });
  });
  UI.sensRange.addEventListener('input', () => {
    G.sensitivity = parseFloat(UI.sensRange.value);
    UI.sensVal.textContent = G.sensitivity.toFixed(2);
    saveSettings();
  });
  UI.volRange.addEventListener('input', () => {
    const v = parseInt(UI.volRange.value, 10) / 100;
    UI.volVal.textContent = UI.volRange.value;
    Sound.setVolume(v);
    saveSettings();
  });
  // pause
  UI.btnResume.addEventListener('click', () => resumeGame());
  UI.btnRestart.addEventListener('click', () => restartFromPause());
  UI.btnQuit.addEventListener('click', () => quitToMenu());
  UI.pauseSens.addEventListener('input', () => {
    G.sensitivity = parseFloat(UI.pauseSens.value);
    UI.pauseSensVal.textContent = G.sensitivity.toFixed(2);
    UI.sensRange.value = G.sensitivity; UI.sensVal.textContent = G.sensitivity.toFixed(2);
    saveSettings();
  });
  UI.pauseVol.addEventListener('input', () => {
    const v = parseInt(UI.pauseVol.value, 10) / 100;
    UI.pauseVolVal.textContent = UI.pauseVol.value;
    UI.volRange.value = UI.pauseVol.value; UI.volVal.textContent = UI.pauseVol.value;
    Sound.setVolume(v);
    saveSettings();
  });
  // Crosshair and interface settings (saved to localStorage).
  if (UI.chMode) UI.chMode.addEventListener('click', e => {
    const b = e.target.closest('button[data-cross-mode]');
    if (!b) return;
    G.cross.mode = b.dataset.crossMode;
    applySettingsUI();
  });
  if (UI.chSwatches) UI.chSwatches.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.swatch');
    if (!b) return;
    G.cross.color = b.dataset.color;
    applySettingsUI();
    Sound._click(1700, 0.03, 0.05);
  });
  if (UI.chGap) UI.chGap.addEventListener('input', () => {
    G.cross.gap = clamp(parseInt(UI.chGap.value, 10) || 5, 2, 14);
    applySettingsUI();
  });
  if (UI.chLen) UI.chLen.addEventListener('input', () => {
    G.cross.len = clamp(parseInt(UI.chLen.value, 10) || 7, 3, 12);
    applySettingsUI();
  });
  if (UI.chDot) UI.chDot.addEventListener('click', () => { G.cross.dot = !G.cross.dot; applySettingsUI(); });
  if (UI.chHideScoped) UI.chHideScoped.addEventListener('click', () => { G.cross.hideScoped = !G.cross.hideScoped; applySettingsUI(); });
  if (UI.chTraj) UI.chTraj.addEventListener('click', () => {
    G.traj = !G.traj;
    if (!G.traj && typeof hideTrajPreview === 'function') hideTrajPreview();
    applySettingsUI();
  });
  // match end
  UI.btnAgain.addEventListener('click', () => {
    if (typeof MajorMode !== 'undefined' && MajorMode.goHub()) return;
    Sound.init(); Sound.resume();
    UI.matchEnd.classList.add('hidden');
    G.state = 'playing'; G.softUnlock = false;
    camera.fov = 75; camera.updateProjectionMatrix();
    startMatch({ exhibition: !!G.cpuOnly });
    requestLock();
  });
  UI.btnMenu.addEventListener('click', () => quitToMenu());
  // buy close
  UI.btnCloseBuy.addEventListener('click', () => closeBuyMenu());
}

function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  applyGraphicsTier();
  renderer.setSize(w, h);
  syncVideoUI();
  requestSceneFrame();
  camera.aspect = w / h; camera.updateProjectionMatrix();
  vmCamera.aspect = w / h; vmCamera.updateProjectionMatrix();
  resizeFxCanvas();
}

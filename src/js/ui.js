/* ============================================================
   DUST PROTOCOL — HUD, radar, menus, input & pointer lock
   ============================================================ */
const UI = {};
const hudCache = {};
const killfeedItems = [];
const damageDirs = [];
let toastTimer = null, bannerTimer = null, moneyDeltaTimer = null, killPopTimer = null, hitmarkerTimer = null;
let lockTimer = null;
let buyCards = {};
let scoreboardBuilt = false;
const pointerLook = { edgeX: 0, edgeY: 0, relockAt: 0 };
let radarLastT = -10;
let buyMenuTeam = null;
const TEAM_LABEL = { CT: '反恐精英', T: '恐怖分子' };
function pTeamClass() { return player && player.team === TT ? 't' : 'ct'; }
function teamObjective() {
  return player && player.team === TT
    ? '跟随队伍向 A / B 点推进，安放 C4 并守住 40 秒'
    : '守住 A / B 爆破点，阻止炸弹安放';
}

function initUI() {
  const ids = ['app', 'stage', 'hud', 'fxCanvas', 'dmgVignette', 'flashOverlay', 'scopeOverlay', 'radar', 'locLabel', 'roundBadge',
    'ctScore', 'tScore', 'ctPips', 'tPips', 'roundTimer', 'phaseLabel', 'bombStrip', 'bombStripText', 'bombStripTime', 'bombStripBar',
    'killfeed', 'banner', 'bannerEyebrow', 'bannerTitle', 'bannerSub', 'phaseHint', 'crosshair', 'hitmarker', 'reloadWrap', 'reloadBarFill',
    'killPop', 'actionHint', 'worldProgress', 'worldProgressLabel', 'worldProgressFill', 'spectateBar', 'moneyVal', 'moneyDelta',
    'hpVal', 'hpFill', 'hpGhost', 'hpDelta', 'armorVal', 'armorFill', 'weaponName', 'weaponSub', 'ammoMag', 'ammoReserve', 'nadeRow', 'slotRow', 'vitals',
    'ammoBox', 'timerPanel', 'buyMenu', 'buyMoney', 'buyTimer', 'buyGrid', 'btnCloseBuy', 'scoreboard', 'sbCt', 'sbT', 'scoreBody',
    'menu', 'menuRadar', 'btnStart', 'diffGroup', 'sensRange', 'sensVal', 'volRange', 'volVal', 'pause', 'btnResume', 'btnRestart',
    'btnQuit', 'pauseSens', 'pauseSensVal', 'pauseVol', 'pauseVolVal', 'matchEnd', 'endEyebrow', 'endTitle', 'endSub', 'endCt', 'endT',
    'endStats', 'btnAgain', 'btnMenu', 'toast', 'loading', 'keyHint', 'penTag',
    'videoMenu', 'videoPause', 'chSwatches', 'chGap', 'chGapVal', 'chLen', 'chLenVal', 'chDot', 'chHideScoped', 'chTraj'];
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
  if (UI.chSwatches) UI.chSwatches.innerHTML = CROSS_COLORS.map(c => `<button class="swatch" type="button" data-color="${c}" style="--sw:${c}" title="准星颜色 ${c}"></button>`).join('');
  // fx canvas sizing
  resizeFxCanvas();
  buildBuyMenu(CT);
  buildScoreboard();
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
      const tier = graphicsTier();
      const ratio = Math.round(renderer.getPixelRatio() * 100);
      const description = tier.shadowEvery ? '动态阴影' : '关闭动态阴影';
      note.textContent = ratio + '% 渲染比例 · ' + description;
    }
  }
}
function syncSettingsUI() {
  syncVideoUI();
  if (UI.pauseSens) { UI.pauseSens.value = G.sensitivity; UI.pauseSensVal.textContent = Number(G.sensitivity).toFixed(2); }
  if (UI.pauseVol) { UI.pauseVol.value = Math.round(G.volume * 100); UI.pauseVolVal.textContent = Math.round(G.volume * 100); }
  if (UI.sensRange) { UI.sensRange.value = G.sensitivity; UI.sensVal.textContent = Number(G.sensitivity).toFixed(2); }
  if (UI.volRange) { UI.volRange.value = Math.round(G.volume * 100); UI.volVal.textContent = Math.round(G.volume * 100); }
  if (UI.diffGroup) UI.diffGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.diff === G.difficulty));
  if (UI.chSwatches) UI.chSwatches.querySelectorAll('.swatch').forEach(el => el.classList.toggle('active', String(el.dataset.color).toLowerCase() === String(G.cross.color).toLowerCase()));
  if (UI.chGap) { UI.chGap.value = G.cross.gap; UI.chGapVal.textContent = String(G.cross.gap); }
  if (UI.chLen) { UI.chLen.value = G.cross.len; UI.chLenVal.textContent = String(G.cross.len); }
  if (UI.chDot) UI.chDot.classList.toggle('on', !!G.cross.dot);
  if (UI.chHideScoped) UI.chHideScoped.classList.toggle('on', !!G.cross.hideScoped);
  if (UI.chTraj) UI.chTraj.classList.toggle('on', !!G.traj);
}
function applySettingsUI() {
  saveSettings();
  syncSettingsUI();
  if (G.state === 'playing') updateHUD(true);
}

function resizeFxCanvas() {
  if (!UI.fxCanvas) return;
  UI.fxCanvas.width = window.innerWidth;
  UI.fxCanvas.height = window.innerHeight;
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
  if (entry.sys) {
    el.className = 'kf ' + (entry.team === CT ? 'ct' : 't');
    el.innerHTML = `<span class="sys">${entry.text}</span>`;
  } else {
    el.className = 'kf ' + (entry.killerTeam === CT ? 'ct' : 't') + (entry.me || entry.assist ? ' me' : '');
    const wIco = (entry.weaponId && typeof weaponIconSvg === 'function') ? weaponIconSvg(entry.weaponId) : '';
    let html = `<span class="k">${entry.killerName}</span>`;
    if (entry.assists && entry.assists.length) html += `<span class="asst">+ ${entry.assists.join(' + ')}</span>`;
    html += `<span class="w">${wIco ? '<i class="w-ico">' + wIco + '</i>' : ''}${entry.weapon}</span>`;
    if (entry.wallbang) html += '<span class="kb">穿墙</span>';
    if (entry.smokeKill) html += '<span class="sm">穿烟</span>';
    if (entry.blindShooter) html += '<span class="fl">盲杀</span>';
    if (entry.headshot) html += '<span class="hs">爆头</span>';
    html += `<span class="v">${entry.victimName}</span>`;
    if (entry.reward) html += `<span class="r">+$${entry.reward}</span>`;
    el.innerHTML = html;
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
  let html = '';
  for (const sec of getBuySections(t)) {
    html += `<div class="buy-section"><div class="buy-sec-title">${sec.title}</div><div class="buy-cards">`;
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

function refreshBuyMenu() {
  if (!player) return;
  if (buyMenuTeam !== player.team || !UI.buyGrid.children.length) buildBuyMenu(player.team);
  UI.buyMoney.textContent = fmtMoney(player.money);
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
  G.buyOpen = true;
  G.softUnlock = true;
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = keys.ControlLeft = keys.Space = keys.KeyE = false;
  input.fireHeld = false; input.firePressed = false;
  if (document.pointerLockElement) document.exitPointerLock();
  refreshBuyMenu();
  UI.buyMenu.classList.remove('hidden');
  UI.app.classList.add('ui-cursor');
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
function renderScoreboard() {
  UI.sbCt.textContent = G.ctScore;
  UI.sbT.textContent = G.tScore;
  const make = (team) => {
    const list = [];
    if (team === CT) list.push(player);
    for (const b of bots) if (b.team === team) list.push(b);
    let h = `<div class="sb-team"><div class="sb-head ${team === CT ? 'ct' : 't'}"><span>${team === CT ? '反恐精英 · CT' : '恐怖分子 · T'}</span><span>${list.filter(x => x.alive).length} 存活</span></div>
      <div class="sb-cols"><span>队员</span><span>击杀</span><span>助攻</span><span>死亡</span><span>伤害</span><span>武器</span><span>资金</span></div>`;
    for (const m of list) {
      const dotCls = m.alive ? (team === CT ? 'ct' : 't') : '';
      const enemy = !m.isPlayer && team !== player.team;
      const sd = slotDef();
      const weapon = m.isPlayer ? fmtWeaponShort(sd ? sd.id : (player.inv.primary || player.inv.secondary))
        : (enemy ? (m.knownWeaponId ? fmtWeaponShort(m.knownWeaponId) : '未知') : fmtWeaponShort(m.weapon));
      const right = fmtMoney(m.isPlayer ? player.money : (m.money || 0));
      const dmg = Math.round(m.isPlayer ? (G.stats.damage || 0) : (m.damage || 0));
      h += `<div class="sb-row ${m.alive ? '' : 'dead'} ${m.isPlayer ? 'me' : ''}">
        <span class="sb-name"><i class="sb-dot ${dotCls}"></i>${m.isPlayer ? '你' : m.name}${m.isPlayer ? ' <em class="sb-tag">' + (team === CT ? 'CT' : 'T') + '</em>' : ''}${m.alive ? '' : ' ☠'}</span>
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
  // CT rotation lanes: through spawn, the northern courtyard and the two new flank yards
  path([[27, 10], [27, 4], [37, 4], [39, 13], [44, 13]], 'rgba(110,210,255,.4)');
  path([[27, 10], [21, 4], [17, 10], [12, 14]], 'rgba(110,210,255,.4)');
  path([[44, 13], [44, 24], [53, 30], [53, 42], [46, 42]], 'rgba(110,210,255,.26)');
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
  const [px, py] = toPx(player.pos.x, player.pos.z);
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
  if (bomb && (bomb.state === 'planted' || bomb.state === 'dropped')) {
    const [bx, by] = toPx(bomb.pos.x, bomb.pos.z);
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
    if (b.team !== myTeam || !b.alive) continue;
    const [bx, by] = toPx(b.pos.x, b.pos.z);
    ctx.fillStyle = allyColor;
    ctx.shadowColor = allyShadow; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(bx, by, 4.2, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(8,12,18,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // spotted enemies (the other side)
  for (const b of bots) {
    if (b.team === myTeam || !b.alive) continue;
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
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  ctx.rotate(Math.atan2(fx, -fz));
  ctx.fillStyle = player.alive ? '#ffffff' : 'rgba(255,255,255,.35)';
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

function updateHUD(force) {
  if (!player) return;
  if (G.state === 'menu') return;
  updateKillfeed();
  const phase = G.phase;
  // side accent on the HUD (blue when CT, orange when T)
  setClass(UI.hud, 'hud', 'team-t', player.team === TT);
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
  // pips
  const ctAlive = player.team === CT ? [player.alive] : [];
  for (const b of bots) if (b.team === CT) ctAlive.push(b.alive);
  const tAlive = player.team === TT ? [player.alive] : [];
  for (const b of bots) if (b.team === TT) tAlive.push(b.alive);
  for (let i = 0; i < 5; i++) {
    setClass(UI.ctPipEls[i], 'ctpip' + i, 'dead', !ctAlive[i]);
    setClass(UI.tPipEls[i], 'tpip' + i, 'dead', !tAlive[i]);
  }
  // bomb strip
  const showBomb = phase === 'planted' && bomb.state === 'planted';
  setClass(UI.bombStrip, 'bombStrip', 'hidden', !showBomb);
  if (showBomb) {
    setText(UI.bombStripText, 'bombStripText', `C4 已安放 · ${bomb.site} 点`);
    setText(UI.bombStripTime, 'bombStripTime', fmtClock(bomb.timer));
    setStyle(UI.bombStripBar, 'bombStripBar', 'width', clamp(bomb.timer / BOMB_TIMER * 100, 0, 100).toFixed(1) + '%');
  }
  // location
  const pt = player.alive ? player.pos : (bomb && bomb.state === 'planted' ? bomb.pos : player.pos);
  const wt = worldToTile(pt.x, pt.z);
  setText(UI.locLabel, 'locLabel', getZoneName(wt.c, wt.r));
  // vitals — while spectating, the panel follows the teammate currently being watched
  setText(UI.moneyVal, 'money', player.money.toLocaleString('en-US'));
  const mates = bots.filter(b => b.alive && b.team === player.team);
  const watching = (!player.alive && G.state === 'playing' && phase !== 'roundEnd')
    ? ((G.spectateBot && G.spectateBot.alive && G.spectateBot.team === player.team) ? G.spectateBot : mates[((G.spectateIdx % mates.length) + mates.length) % mates.length] || null)
    : null;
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
  if (def) {
    setText(UI.weaponName, 'weaponName', def.name || '');
    let sub = def.desc || '';
    if (def.kind === 'melee') sub = '近战武器 · 背刺一击致命';
    else if (def.kind === 'grenade') sub = '投掷物 · 左键投掷';
    setText(UI.weaponSub, 'weaponSub', sub);
    if (UI.penTag) {
      if (def.kind === 'gun') {
        const layers = penLayers(def.pen);
        setClass(UI.penTag, 'penTag', 'hidden', false);
        setText(UI.penTag, 'penTag', layers > 0 ? '可穿透 ' + layers + ' 层' : '不可穿箱');
        setClass(UI.penTag, 'penTag', 'none', layers === 0);
      } else {
        setClass(UI.penTag, 'penTag', 'hidden', true);
      }
    }
    if (def.kind === 'gun') {
      const ammo = curAmmo();
      const mag = watching ? (watching.ammoMag | 0) : (ammo ? ammo.mag : 0);
      const res = ammo && !watching ? ammo.reserve : 0;
      setText(UI.ammoMag, 'ammoMag', String(mag));
      setText(UI.ammoReserve, 'ammoReserve', watching ? '—' : String(res));
      setStyle(UI.ammoSlash, 'ammoSlash', 'display', 'inline');
      setClass(UI.ammoNums, 'ammoNums', 'low', mag <= Math.max(1, Math.floor(def.mag * 0.18)));
      setClass(UI.ammoNums, 'ammoNums', 'critical', mag > 0 && mag <= Math.max(1, Math.floor(def.mag * 0.25)));
    } else {
      setClass(UI.ammoNums, 'ammoNums', 'critical', false);
      const n = def.kind === 'grenade' ? player.inv.nades[def.id] : 1;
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
    slotHtml += `<span class="slot-chip ${player.slot === s ? 'active' : ''} ${owned ? '' : 'empty'}"><b>${k}</b>${label}</span>`;
  }
  if (!watching && bomb && bomb.state === 'carried' && bomb.carrier === player) slotHtml += `<span class="slot-chip c4 active"><b>C4</b>携带中</span>`;
  if (hudCache.slotHtml !== slotHtml) { hudCache.slotHtml = slotHtml; UI.slotRow.innerHTML = slotHtml; }
  // crosshair (style comes from the player's saved settings)
  const cr = G.cross || CROSS_DEFAULT;
  let gap = cr.gap;
  if (def && def.kind === 'gun') {
    const sp = computeSpread(def);
    gap = clamp(cr.gap + sp * 400 + player.vmKick * 1.2, 3, 46);
  } else if (def && def.kind === 'melee') gap = cr.gap + 1;
  setStyle(UI.crosshair, 'crosshair', '--gap', gap.toFixed(1) + 'px');
  setStyle(UI.crosshair, 'crosshair', '--len', cr.len + 'px');
  setStyle(UI.crosshair, 'crosshair', '--ch-color', cr.color);
  setClass(UI.crosshair, 'crosshair', 'no-dot', !cr.dot);
  setClass(UI.crosshair, 'crosshair', 'dead', !player.alive);
  setClass(UI.crosshair, 'crosshair', 'scoped', !!player.scoped);
  setClass(UI.crosshair, 'crosshair', 'keep', !!player.scoped && !cr.hideScoped);
  setClass(UI.crosshair, 'crosshair', 'flashed', G.flashTimer > 0.35);
  // reload
  const showReload = player.reloading && player.alive && def && def.kind === 'gun';
  setClass(UI.reloadWrap, 'reloadWrap', 'hidden', !showReload);
  if (showReload) {
    const pct = clamp(1 - player.reloadT / player.reloadDur, 0, 1) * 100;
    setStyle(UI.reloadBarFill, 'reloadFill', 'width', pct.toFixed(0) + '%');
  }
  // phase hint (buy phase instructions / post-round looting countdown)
  const showPhaseHint = (phase === 'buy' || phase === 'roundEnd') && G.state === 'playing';
  setClass(UI.phaseHint, 'phaseHint', 'hidden', !showPhaseHint);
  if (showPhaseHint) {
    const html = phase === 'buy'
      ? `购买阶段 · 按 <kbd>B</kbd> 打开军火库 · 按 <kbd>Enter</kbd> 立即开始`
      : `回合结束 · 可自由移动、开火与拾取装备（不造成伤害） · <b class="roundend-sec">${Math.max(0, Math.ceil((G.roundEndDur || 6) - (G.roundEndT || 0)))}</b> 秒后进入下一回合`;
    if (hudCache.phaseHintHtml !== html) { hudCache.phaseHintHtml = html; UI.phaseHint.innerHTML = html; }
  }
  // action hint / world progress / spectate
  let action = '';
  if (G.state === 'playing' && player.alive) {
    if (phase === 'planted' && player.nearBomb && !player.defusing) action = '<kbd>E</kbd> 按住拆除炸弹' + (player.defuseKit ? '（拆弹钳 5 秒）' : '（10 秒）');
    else if ((phase === 'live' || phase === 'roundEnd') && player.nearPlant && !player.planting) action = '<kbd>E</kbd> 按住安放 C4' + (phase === 'roundEnd' ? '（回合已结束 · 仍可拿安放奖励）' : '');
    else if (phase !== 'roundEnd' && phase !== 'buy' && player.nearBombDrop) action = '<kbd>E</kbd> 拾取 C4';
    else if (phase !== 'buy' && phase !== 'matchEnd' && player.nearPickup) {
      const n = player.nearPickups ? player.nearPickups.length : 1;
      const idx = n > 1 ? ` <em class="pick-idx">${player.nearPickupIdx + 1}/${n}</em>` : '';
      action = `<kbd>E</kbd> 拾取${idx} ${pickupDisplayName(player.nearPickup)}` + (n > 1 ? ' · <kbd>X</kbd> 切换' : '');
    }
  }
  setClass(UI.actionHint, 'actionHint', 'hidden', !action);
  if (action && hudCache.actionHtml !== action) { hudCache.actionHtml = action; UI.actionHint.innerHTML = action; }
  let wpLabel = '', wpPct = 0, showWp = false;
  if (G.state === 'playing' && bomb.state === 'planted' && phase === 'planted') {
    const botDef = bomb.botDefuser && bomb.botDefuser.alive && bomb.botDefuser.defusing;
    if (bomb.defuseProgress > 0 && (player.defusing || botDef)) {
      showWp = true; wpLabel = '拆除炸弹'; wpPct = bomb.defuseProgress;
    }
  }
  if (G.state === 'playing' && bomb.state === 'carried' && bomb.plantProgress > 0 && (phase === 'live' || phase === 'roundEnd')) {
    showWp = true; wpLabel = '安放炸弹'; wpPct = bomb.plantProgress;
  }
  setClass(UI.worldProgress, 'worldProgress', 'hidden', !showWp);
  if (showWp) {
    setText(UI.worldProgressLabel, 'wpLabel', `${wpLabel} ${Math.round(clamp(wpPct, 0, 1) * 100)}%`);
    setStyle(UI.worldProgressFill, 'wpFill', 'width', (clamp(wpPct, 0, 1) * 100).toFixed(0) + '%');
  }
  // spectate bar
  const showSpec = G.state === 'playing' && !player.alive && phase !== 'roundEnd';
  setClass(UI.spectateBar, 'spectateBar', 'hidden', !showSpec);
  if (showSpec) {
    const mates = bots.filter(b => b.team === player.team && b.alive);
    let txt;
    if (mates.length) {
      const b = mates[((G.spectateIdx % mates.length) + mates.length) % mates.length];
      const hp = Math.max(0, Math.round(b.health));
      const wd = WEAPONS[b.weapon];
      let act = '架枪守点';
      if (b.defusing || b.state === 'defuse') act = '拆除炸弹';
      else if (b.planting || b.state === 'plant') act = '安放 C4';
      else if (b.throwT > 0) act = '投掷投掷物';
      else if (b.reloading) act = '换弹中';
      else if (b.target) act = '交火中';
      else if (b.state === 'loot') act = '拾取装备';
      else if (b.moving) act = '移动中';
      txt = `<div class="spec-top">已阵亡 · 观战 <b>${b.name}</b> <span class="spec-mode">${G.spectateFP ? '第一人称' : '第三人称'}</span> · <kbd>空格</kbd> 切换队友 · <kbd>V</kbd> 切换视角 · 鼠标自由观察</div>` +
        `<div class="spec-hp"><span class="spec-label">生命</span><div class="spec-bar"><i style="width:${clamp(hp, 0, 100)}%"></i></div><b class="spec-num">${hp}</b>` +
        `<span class="spec-armor">护甲 ${Math.max(0, Math.round(b.armor || 0))}</span><span class="spec-weapon">${wd ? wd.name : (b.weapon || '')} · ${b.ammoMag | 0}</span><span class="spec-state">${act}</span></div>`;
    } else txt = '已阵亡 · 观战中 · 等待回合结束';
    if (hudCache.specHtml !== txt) { hudCache.specHtml = txt; UI.spectateBar.innerHTML = txt; }
  }
  // spectating in first person shows the teammate's own crosshair
  setClass(UI.crosshair, 'crosshair', 'dead', !player.alive && !(showSpec && G.spectateFP));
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
  if (G.ot > 0) {
    if (G.justSwapped) {
      G.justSwapped = false;
      const isT = player.team === TT;
      showBanner(`ROUND ${G.round} · OVERTIME ${G.ot} · SIDE SWAP`, '加时赛换边',
        `你已换到${isT ? '恐怖分子' : '反恐精英'} · 每半场 ${OT_HALF_ROUNDS} 回合 · 先取 ${OT_WIN} 胜 · 起手 $${OT_MONEY}`, tcls, 3.6);
    } else {
      showBanner(`ROUND ${G.round} · OVERTIME ${G.ot}`, `加时赛 · 第 ${G.round} 回合`,
        `每半场 ${OT_HALF_ROUNDS} 回合 · 先取 ${OT_WIN} 胜 · 起手 $${OT_MONEY} · 双方已换边`, tcls, 2.8);
    }
  } else if (G.justSwapped) {
    G.justSwapped = false;
    const isT = player.team === TT;
    showBanner(`ROUND ${G.round} · SIDE SWAP · 下半场`, isT ? '换边：恐怖分子' : '换边：反恐精英',
      isT ? '你已加入恐怖分子 · 携带 C4 前往 A / B 点安放，守住 40 秒' : '你已加入反恐精英 · 守住 A / B 爆破点，拆除 C4',
      tcls, 3.6);
  } else {
    const halfTxt = G.half === 2 ? '下半场' : '上半场';
    showBanner(`ROUND ${G.round} · ${halfTxt}`, `第 ${G.round} 回合`, `${teamObjective()}`, tcls, 2.6);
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
  showBanner(`ROUND ${G.round}`, '行动开始', teamObjective(), pTeamClass(), 1.7);
  updateHUD(true);
}

function onBombPlantedUI(site) {
  UI.bombStrip.classList.remove('hidden');
  UI.phaseHint.classList.add('hidden');
  showBanner('C4 PLANTED', '炸弹已安放', `${site} 点 · 40 秒内完成拆除`, 't', 2.4);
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
  showBanner(
    `ROUND ${G.round} · ${isCT ? 'COUNTER-TERRORISTS WIN' : 'TERRORISTS WIN'}`,
    isCT ? '反恐精英胜利' : '恐怖分子胜利',
    `${reason} · ${winner === player.team ? '我方获胜' : '我方失利'} · 回合奖励 +$${reward}`,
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
  UI.matchEnd.querySelector('.end-panel').classList.toggle('defeat', !win);
  UI.endEyebrow.textContent = win ? 'MISSION COMPLETE' : 'MISSION FAILED';
  UI.endTitle.textContent = win ? '行动成功' : '行动失败';
  const winLine = G.ctScore > G.tScore ? `反恐精英以 ${G.ctScore} : ${G.tScore} 赢得本场爆破行动` : `恐怖分子以 ${G.tScore} : ${G.ctScore} 赢下本场爆破行动`;
  UI.endSub.textContent = `${win ? '你所在的' + TEAM_LABEL[player.team] + '获胜' : '你所在的' + TEAM_LABEL[player.team] + '落败'} · ${winLine}${G.ot > 0 ? ' · 经过 ' + G.ot + ' 次加时' : ''}`;
  UI.endCt.textContent = G.ctScore; UI.endT.textContent = G.tScore;
  const acc = G.stats.shots > 0 ? Math.round(G.stats.hits / G.stats.shots * 100) : 0;
  const cells = [
    ['击杀', G.stats.kills], ['助攻', G.stats.assists || 0], ['死亡', G.stats.deaths], ['爆头击杀', G.stats.headshots],
    ['命中率', acc + '%'], ['造成伤害', Math.round(G.stats.damage || 0)], ['最高连杀', G.bestStreak], ['拆除炸弹', G.stats.defuses],
    ['安放炸弹', G.stats.plants || 0], ['剩余资金', fmtMoney(player.money)]
  ];
  UI.endStats.innerHTML = cells.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  UI.matchEnd.classList.remove('hidden');
  G.softUnlock = true;
  if (document.pointerLockElement) document.exitPointerLock();
  UI.app.classList.remove('ui-cursor');
}

/* ---------------- game state transitions (UI side) ---------------- */
function startGameFromMenu(noLock = false) {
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
  startMatch();
  if (!noLock) requestLock();
}

function pauseGame() {
  if (G.state !== 'playing' || G.paused) return;
  blurActive();
  if (G.buyOpen) { closeBuyMenu(true); }
  G.paused = true;
  G.pausedAt = performance.now();
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = keys.ControlLeft = keys.Space = keys.KeyE = false;
  input.fireHeld = false; input.firePressed = false;
  hideScoreboard();
  syncSettingsUI();
  UI.pause.classList.remove('hidden');
  UI.app.classList.add('paused-mode', 'ui-cursor');
  G.softUnlock = true;
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (!G.paused) return;
  blurActive();
  G.paused = false;
  G.softUnlock = false;
  UI.pause.classList.add('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor');
  requestLock();
}

function restartFromPause() {
  blurActive();
  G.paused = false; G.softUnlock = false;
  UI.pause.classList.add('hidden');
  UI.app.classList.remove('paused-mode', 'ui-cursor');
  camera.fov = 75; camera.updateProjectionMatrix();
  startMatch();
  requestLock();
}

function quitToMenu() {
  blurActive();
  G.state = 'menu'; G.paused = false; G.buyOpen = false; G.softUnlock = false; G.fallbackLock = false;
  G.flashTimer = 0; G.dmgFlash = 0; G.shake = 0;
  clearTimeout(bannerTimer); clearTimeout(toastTimer);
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
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = keys.ControlLeft = keys.Space = keys.KeyE = false;
  input.fireHeld = false; input.firePressed = false;
  if (document.pointerLockElement) document.exitPointerLock();
  camera.fov = 52; camera.updateProjectionMatrix();
  G.menuT = 0;
  drawMenuRadar();
}

/* ---------------- pointer lock ---------------- */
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
  if (G.fallbackLock) return;
  const cvs = renderer.domElement;
  if (!cvs.requestPointerLock) { enableFallbackLock(); return; }
  try {
    const p = cvs.requestPointerLock();
    if (p && p.catch) p.catch(() => { enableFallbackLock(); });
  } catch (e) { enableFallbackLock(); return; }
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => {
    if (!G.locked && G.state === 'playing' && !G.paused && !G.buyOpen && !G.softUnlock) {
      enableFallbackLock();
    }
  }, 650);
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
  window.addEventListener('blur', () => {
    keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = keys.ControlLeft = keys.Space = keys.KeyE = false;
    input.fireHeld = false; input.firePressed = false;
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    G.locked = locked;
    pointerLook.edgeX = pointerLook.edgeY = 0;
    if (locked) {
      clearTimeout(lockTimer);
      G.fallbackLock = false;
      UI.app.classList.remove('fallback-lock');
      if (UI.toast && !UI.toast.classList.contains('hidden') && UI.toast.textContent.includes('鼠标锁定')) UI.toast.classList.add('hidden');
    } else if (G.state === 'playing' && !G.paused && !G.buyOpen && !G.softUnlock && !G.fallbackLock) {
      pauseGame();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    if (G.state === 'playing' && !G.paused && !G.buyOpen) enableFallbackLock();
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
        let sy = (G.specYaw === null || G.specYaw === undefined) ? ((G.spectateBot ? G.spectateBot.yaw : player.yaw)) : G.specYaw;
        sy -= dx * sens;
        if (sy > Math.PI) sy -= Math.PI * 2; else if (sy < -Math.PI) sy += Math.PI * 2;
        G.specYaw = sy;
        G.specPitch = clamp(((G.specPitch === null || G.specPitch === undefined) ? 0.22 : G.specPitch) - dy * sens, -0.5, 1.2);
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
    if (G.state !== 'playing' || G.paused || G.buyOpen) return;
    const t = e.target;
    if (t && t.closest && t.closest('button, input, .overlay, .screen')) return;
    if (!G.locked && !G.fallbackLock) return;
    if (!G.locked) tryRelock();
    if (!player || !player.alive) {
      if (e.button === 0) { G.spectateIdx++; G.specYaw = null; }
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
    if (G.state !== 'playing' || G.paused || G.buyOpen || !player || !player.alive) return;
    if (!G.locked && !G.fallbackLock) return;
    e.preventDefault();
    cycleSlot(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  document.addEventListener('keydown', (e) => {
    const code = e.code;
    if (code === 'Tab') e.preventDefault();
    if (code === 'Escape') {
      if (G.buyOpen) { closeBuyMenu(); return; }
      if (G.scoreOpen) { hideScoreboard(); return; }
      if (G.state === 'playing' && G.paused) {
        if (performance.now() - (G.pausedAt || 0) > 260) resumeGame();
        return;
      }
      if (G.state === 'playing' && !G.paused && (G.locked || G.fallbackLock)) { pauseGame(); return; }
      return;
    }
    if (G.state === 'playing' && G.paused) return;
    if (code === 'Tab') {
      if (G.state === 'playing' && !G.buyOpen) showScoreboard();
      return;
    }
    if (code === 'KeyB' && !e.repeat) {
      if (G.state !== 'playing') return;
      if (G.buyOpen) { closeBuyMenu(); return; }
      if (G.phase === 'buy') { openBuyMenu(); return; }
      if (!G.paused) showToast('购买阶段已结束', 1.5);
      return;
    }
    if (G.buyOpen) {
      if (code === 'Enter') { e.preventDefault(); closeBuyMenu(); }
      return;
    }
    if (G.state !== 'playing' || G.paused) return;
    if (!G.locked && G.fallbackLock) tryRelock();
    if (code === 'Enter' && G.phase === 'buy' && !e.repeat) { e.preventDefault(); beginLivePhase(); return; }
    if (isTypingTarget(e)) return;
    keys[code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    if (e.repeat) return;
    if (!player.alive) {
      if (code === 'Space') { G.spectateIdx++; G.specYaw = null; }
      else if (code === 'KeyV') { G.spectateFP = !G.spectateFP; }
      return;
    }
    if (code === 'KeyE') { if (player.nearBombDrop) tryPickupBomb(); else tryPickupNearby(); }
    else if (code === 'KeyR') { if (G.phase === 'live' || G.phase === 'planted' || G.phase === 'roundEnd') startReload(); }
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
  });
  document.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Tab') hideScoreboard();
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
  // crosshair & interface settings (saved to localStorage)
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
    Sound.init(); Sound.resume();
    UI.matchEnd.classList.add('hidden');
    G.state = 'playing'; G.softUnlock = false;
    camera.fov = 75; camera.updateProjectionMatrix();
    startMatch();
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

/* ============================================================
   DUST PROTOCOL — damage, assists, deaths and loot generation
   ============================================================ */
/* ---------------- damage & kills ---------------- */
// CS2 game-data armor ratios, translated to HP damage (vdata ratio / 2).
// Range and base damage still use DUST PROTOCOL's own arena tuning.
const WEAPON_ARMOR_HP = Object.freeze({
  awp: .975, ssg08: .85, ak47: .775, m4a4: .70, m4a1s: .70,
  aug: .90, sg553: 1, famas: .70, galil: .775,
  usp: .505, glock: .47, p250: .64, fiveseven: .9115, deagle: .932,
  mp9: .60, mac10: .575, mp5sd: .625, ump45: .65, p90: .69, mag7: .75
});
function computeHitDamage(raw, zone, weaponId, wdef, armor, helmet) {
  const head = zone === 'head', legs = zone === 'legs';
  const guarded = (zone === 'body' || zone === 'stomach' || (head && helmet)) && armor > 0;
  const shot = wdef?.kind === 'gun';
  const headMult = weaponId === 'ak47' || weaponId === 'm4a4' ? 4 :
    (weaponId === 'm4a1s' ? 3.475 : (wdef?.headMult || 3));
  const preArmor = raw * (head ? headMult : (legs ? .75 : (zone === 'stomach' ? 1.25 : 1)));
  if (!guarded) return { dmg: Math.max(1, Math.round(preArmor)), armor, absorbed: false };
  // Keep pre-existing blast/knife behavior; bullets spend only the armor that absorbs damage.
  if (!shot) {
    return { dmg: Math.max(1, Math.round(preArmor * (head ? .62 : .55))),
      armor: Math.max(0, armor - raw * .5), absorbed: true };
  }
  const desired = preArmor * (WEAPON_ARMOR_HP[weaponId] ?? .55);
  const spent = Math.min(armor, Math.max(0, preArmor - desired) * .5);
  return { dmg: Math.max(1, Math.round(preArmor - spent * 2)), armor: armor - spent, absorbed: spent > 0 };
}
function applyDamage(entity, raw, zone, attacker, weaponId, flags) {
  if (!entity || !entity.alive) return { killed: false, dmg: 0 };
  // Post-round movement and shooting may continue, but damage is disabled.
  if (G.phase === 'roundEnd' || G.state !== 'playing') return { killed: false, dmg: 0 };
  const { dmg, armor, absorbed } = computeHitDamage(raw, zone, weaponId, WEAPONS[weaponId], entity.armor || 0, entity.helmet);
  entity.armor = armor;
  const hpBefore = entity.health;
  const eff = Math.min(dmg, Math.max(0, entity.health));   // overkill is not credited as damage
  entity.health -= dmg;
  // per-unit damage dealt (scoreboard + match stats); self-inflicted damage never counts
  if (attacker && attacker !== entity) {
    if (attacker.isPlayer) G.stats.damage = (G.stats.damage || 0) + eff;
    else if (attacker.isBot) attacker.damage = (attacker.damage || 0) + eff;
    // Major comparison credits opposing HP only, identically for humans and AI.
    if (attacker.team !== entity.team) {
      if (attacker.isPlayer) G.stats.enemyDamage = (G.stats.enemyDamage || 0) + eff;
      else if (attacker.isBot) attacker.enemyDamage = (attacker.enemyDamage || 0) + eff;
      const id = attacker.isPlayer ? 'player' : attacker.id;
      if (id) {
        const contrib = (entity.damageContrib ||= {});
        contrib[id] = (contrib[id] || 0) + eff;
      }
    }
  }
  if (entity.isPlayer) {
    player.lastDamage = Math.max(0, Math.round(hpBefore - Math.max(0, entity.health)));
    player.lastDamageT = G.time;
    G.dmgFlash = 1;
    G.shake = Math.min(1, G.shake + 0.2);
    if (attacker && attacker.pos) addDamageIndicator(attacker.pos);
    player.lastHurtT = G.time;
    player.lastAttacker = attacker || null;
    Sound.hurt();
    if (entity.health <= 0) {
      entity.health = 0;
      killPlayer(attacker, weaponId, zone === 'head', flags);
      return { killed: true, dmg, absorbed };
    }
    return { killed: false, dmg, absorbed };
  }
  // bot
  entity.lastHitBy = attacker; entity.lastHitT = G.time; entity.alertT = G.time + 2.8;
  entity.hitShake = Math.min(1.4, (entity.hitShake || 0) + 0.55 + dmg / 90);
  if (attacker && attacker.pos && attacker.team !== entity.team) hearBotSound(entity, attacker.pos, 32, 'impact');

  if (entity.health <= 0) {
    entity.health = 0;
    killBot(entity, attacker, weaponId, zone === 'head', flags);
    return { killed: true, dmg, absorbed };
  }
  return { killed: false, dmg, absorbed };
}

// Enemy loadout is hidden intel: only record the weapon when our side actually sees the bot using it.
function markWeaponKnown(bot) {
  if (!bot || !bot.alive || !player.alive || bot.team === player.team) return;
  if (bot.knownWeaponId) return;
  const d = Math.hypot(bot.pos.x - player.pos.x, bot.pos.z - player.pos.z);
  if (d < 46 && losClear(player.pos.x, player.pos.z, bot.pos.x, bot.pos.z, true)) bot.knownWeaponId = bot.weapon;
}
function assistContributors(victim, attacker) {
  if (!attacker || attacker.team === victim.team) return [];
  const helpers = [];
  for (const [id,damage] of Object.entries(victim.damageContrib || {})) {
    if (damage < 40) continue;
    const helper = id === 'player' ? player : bots.find(b => b.id === id);
    if (helper && helper !== attacker && helper.team === attacker.team) helpers.push(helper);
  }
  return helpers;
}
function collectAssists(victim, attacker) {
  return assistContributors(victim,attacker).map(helper=>helper===player?'你':helper.name);
}
function killFlags(flags) {
  const f = flags || {};
  return { wallbang: !!f.wallbang, smokeKill: !!f.smokeKill, blindShooter: !!f.blindShooter };
}

function killPlayer(attacker, weaponId, headshot, flags) {
  if (!player.alive) return;
  player.alive = false; player.wasDead = true; player.defusing = false;
  if (player.team === CT && player.defuseKit) dropDefuseKit(player);
  G.stats.deaths++; player.deaths++;
  G.currentStreak = 0;
  if (player.scoped) { player.scoped = false; $('scopeOverlay').classList.remove('on'); $('crosshair').classList.remove('scoped'); }
  $('crosshair').classList.add('dead');
  if (view.model) view.model.outer.visible = false;
  if (bomb.state === 'carried' && bomb.carrier === player) dropBomb(player.pos);
  G.spectateIdx = 0; G.spectateTargetId = null;
  const pTeam = player.team, eTeam = pTeam === CT ? TT : CT;
  if (attacker && attacker.isBot && attacker.team === pTeam) {
    // a bot teammate killed the player with friendly fire (grenades hurt allies too)
    addKillfeed({ sys: true, text: `${attacker.name} 误伤队友 你` });
  } else if (attacker && attacker.isBot) {
    attacker.kills++;
    grantAssists(player, attacker);
    addKillfeed(Object.assign({ assists: collectAssists(player,attacker), killerName: attacker.name, killerTeam: attacker.team, victimName: player.displayName || '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId, headshot, me: true }, killFlags(flags)));
  } else if (attacker === player) {
    const selfSrc = weaponId === 'molotov' ? '燃烧瓶' : (weaponId === 'he' ? '高爆手雷' : fmtWeaponShort(weaponId));
    addKillfeed(Object.assign({ cause: 'self', killerName: selfSrc, killerTeam: eTeam, victimName: player.displayName || '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId, headshot: false, me: true }, killFlags(flags)));
  } else {
    addKillfeed(Object.assign({ cause: 'objective', killerName: 'C4', killerTeam: TT, victimName: player.displayName || '你', victimTeam: pTeam, weapon: fmtWeaponShort(weaponId), weaponId: null, headshot: false, me: true }, killFlags(flags)));
  }
  $('spectateBar').classList.remove('hidden');
  Sound.hurt();
  checkRoundEnd();
}

function grantAssists(bot, attacker) {
  for (const helper of assistContributors(bot,attacker)) {
    if (helper === player) {
      player.assists++; G.stats.assists = (G.stats.assists || 0) + 1;
      const rew = 300;
      player.money = Math.min(MAX_MONEY, player.money + rew);
      showMoneyDelta(rew);
      addKillfeed({ sys: true, text: `助攻 ${bot.name}  +$${rew}`, assist: true });
      showKillPop(`助攻 ${bot.name}  +$${rew}`);
    } else if (helper.isBot) {
      helper.assists++;
    }
  }
}

function dropBotLoot(bot) {
  if (!bot || !bot.pos) return;
  const dropPos = { x: bot.pos.x, z: bot.pos.z };
  if (bot.team === CT && bot.defuseKit) dropDefuseKit(bot);
  // remaining grenades drop as individual pickups at the body
  if (bot.nades) {
    for (const type of ['he', 'flash', 'smoke', 'molotov']) {
      const n = bot.nades[type] | 0;
      if (n > 0) {
        spawnPickup('nade', type, dropPos, { count: Math.min(2, n), delay: 0.5 });
        bot.nades[type] = 0;
      }
    }
  }
  const w = WEAPONS[bot.weapon];
  if (!w || w.kind !== 'gun') return;
  // default pistols are only worth dropping if they still have a decent magazine
  if ((bot.weapon === 'usp' || bot.weapon === 'glock') && (bot.ammoMag | 0) <= 0) return;
  spawnPickup('weapon', bot.weapon, dropPos, {
    ammo: { mag: Math.max(0, bot.ammoMag | 0), reserve: Math.max(0, bot.ammoReserve | 0) },
    delay: 0.55
  });
}

function killBot(bot, attacker, weaponId, headshot, flags) {
  if (!bot.alive) return;
  bot.alive = false; bot.health = 0; bot.state = 'dead'; bot.deathT = 0;
  bot.moving = false; bot.speedNow = 0; bot.defusing = false; bot.planting = false; bot.target = null;
  bot.deaths++;
  bot.fallSide = Math.random() < 0.5 ? -1 : 1;
  if (bot.mesh.flash) bot.mesh.flash.visible = false;
  bot.mesh.pack.visible = false;
  const wShort = weaponId === 'c4' ? 'C4' : fmtWeaponShort(weaponId);
  const selfKill = !!attacker && attacker === bot;
  const teamkill = !!attacker && !selfKill && attacker.team === bot.team;
  const playerTK = teamkill && attacker === player;
  const botTK = teamkill && attacker && attacker.isBot;
  const assistNames = teamkill ? [] : collectAssists(bot, attacker);
  const kf = Object.assign({ weapon: wShort, weaponId, headshot, assists: assistNames }, killFlags(flags));
  if (playerTK) {
    player.money = Math.max(0, player.money - 300);
    showMoneyDelta(-300);
    addKillfeed(Object.assign({ killerName: player.displayName || '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, me: true }, kf));
    showKillPop(`误伤队友 ${bot.name}  -$300`);
    G.currentStreak = 0;
  } else if (botTK) {
    // friendly fire is on for every grenade — a bot that kills its own teammate gets no kill credit
    addKillfeed({ sys: true, text: `${attacker.name} 误伤队友 ${bot.name}` });
  } else if (selfKill) {
    addKillfeed({ sys: true, text: `${bot.name} 被自己的投掷物炸死` });
  } else if (attacker === player) {
    player.kills++; G.stats.kills++;
    if (headshot) G.stats.headshots++;
    const reward = wdefKillReward(weaponId);
    player.money = Math.min(MAX_MONEY, player.money + reward);
    showMoneyDelta(reward);
    G.currentStreak++;
    if (G.currentStreak > G.bestStreak) G.bestStreak = G.currentStreak;
    let streakTxt = '';
    if (G.currentStreak === 2) streakTxt = ' · 双杀';
    else if (G.currentStreak === 3) streakTxt = ' · 三连杀';
    else if (G.currentStreak === 4) streakTxt = ' · 四连杀';
    else if (G.currentStreak >= 5) streakTxt = ' · 五连绝世';
    addKillfeed(Object.assign({ killerName: player.displayName || '你', killerTeam: player.team, victimName: bot.name, victimTeam: bot.team, reward, me: true }, kf));
    const tags = [];
    if (kf.wallbang) tags.push('穿墙');
    if (kf.smokeKill) tags.push('穿烟');
    if (kf.blindShooter) tags.push('盲杀');
    showKillPop(`击杀 ${bot.name}${headshot ? ' · 爆头' : ''}${tags.length ? ' · ' + tags.join('/') : ''}${streakTxt}  +$${reward}`);
  } else if (attacker && attacker.isBot) {
    attacker.kills++;
    attacker.money = Math.min(MAX_MONEY, (attacker.money || 800) + wdefKillReward(weaponId));
    addKillfeed(Object.assign({ killerName: attacker.name, killerTeam: attacker.team, victimName: bot.name, victimTeam: bot.team }, kf));
  } else {
    addKillfeed(Object.assign({ cause: 'objective', killerName: 'C4', killerTeam: TT, victimName: bot.name, victimTeam: bot.team, weaponId: null, headshot: false }, kf));
  }
  if (!teamkill) grantAssists(bot, attacker);
  // drop weapon & remaining grenades for pickup
  dropBotLoot(bot);
  // bomb interactions
  if (bomb.state === 'carried' && bomb.carrier === bot) {
    dropBomb(bot.pos);
  } else if (bomb.state === 'dropped' && bot.team === TT && (bomb.retriever === bot || !bomb.retriever || !bomb.retriever.alive)) {
    assignBombRetriever();
  }
  if (bomb.state === 'planted' && bot.team === CT &&
      (bot.retakeDefuser || bomb.botDefuser === bot || !bots.some(b => b.alive && b.team === CT && b.retakeDefuser))) {
    if (bomb.botDefuser === bot) bomb.botDefuser = null;
    reassignDefuser();
  }
  checkRoundEnd();
}

function wdefKillReward(weaponId) {
  if (weaponId === 'he') return 300;
  const w = WEAPONS[weaponId];
  return w && w.killReward !== undefined ? w.killReward : 300;
}

// A virtual sound is a fallible position hint. It cannot grant line of sight.

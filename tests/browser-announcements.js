(() => {
  const d=__DP,G=d.G,E=id=>document.getElementById(id),feed=E('killfeed'),checks=[];
  const must=(ok,msg)=>{if(!ok)throw Error(msg);checks.push(msg);};
  d.quitToMenu();d.startMatch({startingSide:'CT'});
  must(E('bannerTitle').textContent.includes('第 1 回合')&&E('bannerEyebrow').textContent.includes('购买阶段'),'round opening uses concise Chinese buy-phase cue');
  d.beginLivePhase();
  const foes=d.bots.filter(b=>b.team!==d.player.team);
  const carrier=d.bomb.carrier;
  must(carrier?.isBot,'defender setup has an opposing bomb carrier');
  d.applyDamage(carrier,500,'head',d.player,'ak47',{wallbang:true,smokeKill:true});
  const own=feed.querySelector('.kf.me');
  must(own.textContent.includes('穿透')&&own.textContent.includes('穿烟')&&own.textContent.includes('爆头')&&!own.textContent.includes('+$'),'kill notice preserves the event tags without duplicate reward');
  must(d.bomb.state==='dropped'&&!feed.textContent.includes('C4 已掉落'),'defenders do not get an unearned bomb-drop notification');
  d.applyDamage(foes.find(b=>b.alive),500,'body',null,'c4');
  const blast=feed.querySelector('.kf.neutral');
  must(blast?.textContent.includes('C4')&&blast.textContent.includes('引爆')&&!blast.textContent.includes('爆头'),'C4 kill is neutral and not a firearm headshot');
  if(innerWidth<=720){
    for(const b of d.bots.filter(x=>x.alive).slice(0,3))d.applyDamage(b,900,'body',null,'c4');
    const rows=[...feed.querySelectorAll('.kf')];
    must(rows.length>=4&&getComputedStyle(rows[0]).display==='none'&&getComputedStyle(rows.at(-1)).display!=='none','narrow HUD keeps newest notices, not oldest');
  }
  d.quitToMenu();d.startMatch({startingSide:'T'});d.beginLivePhase();
  const ownBomb=d.bomb.carrier, shooter=d.bots.find(b=>b.team!==ownBomb.team);
  d.applyDamage(ownBomb,500,'head',shooter,'ak47');
  must(feed.querySelector('.kf-note.objective')?.textContent.includes('C4 已掉落'),'attacking side sees its own bomb-drop notice');
  d.endRound('CT','Fixture reason','time');
  must(E('bannerTitle').textContent==='反恐精英获胜'&&E('bannerEyebrow').textContent.includes('1:0')&&
    E('bannerSub').textContent.includes('未安放炸弹'),'winner, score and timeout are shown together in Chinese');
  d.quitToMenu();
  return {checks,passed:checks.length};
})()

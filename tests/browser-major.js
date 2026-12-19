(() => {
  'use strict';
  const d=window.__DP,G=d.G, checks=[];
  const E=id=>document.getElementById(id);
  const must=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  const choose=(name)=>{E('majorTeam').value=[...E('majorTeam').options].find(o=>o.textContent.includes(name)).value;E('majorTeam').dispatchEvent(new Event('change'));};
  d.quitToMenu();
  E('btnMajor').click();
  must(E('majorTeam').options.length===32 && !E('majorPanel').classList.contains('hidden'),'32 actual teams in a separate mode');
  choose('FURIA');
  must(E('majorStarter').options.length===5 && [...E('majorStarter').options].some(o=>o.value==='KSCERATO' && o.textContent.includes('Kaike')),'FURIA five includes KSCERATO');
  E('majorStarter').value='KSCERATO';E('majorNew').click();
  let career=d.debug.majorCampaign();
  must(career.handle==='KSCERATO'&&career.state.stage===3&&career.state.status==='active','FURIA begins at its real invitation stage');
  must(E('majorSeries').textContent.includes('BO3') && E('majorBadge').querySelector('img')?.src.startsWith('data:image/'),'Stage 3 BO3 and an offline official badge');
  E('majorPlay').click();
  d.renderScoreboard();
  must(G.state==='playing'&&d.player.displayName==='KSCERATO'&&d.bots.length===9&&d.bots.filter(b=>b.team===d.player.team).length===4,'human replaces exactly one of the five members');
  must(document.querySelector('.sb-row.me').textContent.includes('KSCERATO')&&document.querySelector('.sb-team.is-local-side').textContent.includes('FURIA'),'scoreboard shows the real roster and club');
  must(E('majorRoundBadge').title.includes('FURIA') && E('majorRoundBadge').textContent.includes('0:0'),'live Major overlay names teams and shows series score');
  must(!d.bots.some(x=>x.name==='KSCERATO'), 'chosen member has no AI duplicate');
  const wonMap=()=>{
    d.beginLivePhase();
    if(d.player.team==='CT') {G.ctScore=12;G.tScore=3;} else {G.tScore=12;G.ctScore=3;}
    d.endRound(d.player.team,'test','elim');
    d.debug.simulate(5.3,.05);
    must(G.state==='matchEnd','game map reaches formal result');
  };
  wonMap();
  career=d.debug.majorCampaign();
  must(E('btnAgain').textContent.includes('Major')&&career.state.matches.some(m=>m.teamA===career.teamId&&m.score[0]===1||m.teamB===career.teamId&&m.score[1]===1),'one played win advances the series by exactly one map');
  E('btnAgain').click();
  must(E('majorSeries').textContent.includes('1:0') && E('majorPlay').textContent.includes('第 2'),'continue from played map two, rather than restarting the series');
  const save=JSON.parse(localStorage.getItem('dust_protocol_major_singapore_2026_v1'));
  must(save.handle==='KSCERATO' && save.state.matches.length===career.state.matches.length,'map result saved locally');
  E('majorPlay').click();wonMap();E('btnAgain').click();
  must(E('majorRecord').textContent.includes('1 胜') && E('majorResults').textContent.includes('2:0'),'second map win completes BO3 and dashboard records the series');
  let extraMaps=0;
  while(d.debug.majorCampaign().state.status==='active' && extraMaps<18){
    E('majorPlay').click();
    d.beginLivePhase();
    if(d.player.team==='CT') {G.ctScore=12;G.tScore=3;} else {G.tScore=12;G.ctScore=3;}
    d.endRound(d.player.team,'test','elim');
    d.stepSim(G.roundEndDur+.05);
    if(G.state!=='matchEnd')throw Error('following career map failed to reach match end');
    E('btnAgain').click();extraMaps++;
  }
  const title=d.debug.majorCampaign().state;
  must(title.status==='champion' && title.champion===title.teamId && E('majorTrophy').textContent.includes('冠军') && E('majorPlay').disabled,'winning all series awards tournament trophy in real dashboard');
  E('majorNew').click();
  must(d.debug.majorCampaign().state.status==='champion','first new-career click does not erase the current save');
  E('majorExit').click();
  d.startMatch({startingSide:'CT'}); d.renderScoreboard();
  must(!d.player.displayName && !document.querySelector('.sb-team.is-local-side').textContent.includes('FURIA') && E('majorRoundBadge').classList.contains('hidden'),'ordinary matches stay independent');
  return {passed:checks.length,checks};
})()

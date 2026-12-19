(() => {
  'use strict';
  const d=window.__DP,G=d.G, checks=[];
  const E=id=>document.getElementById(id);
  const must=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  const clickNamed=(root,text)=>[...root.querySelectorAll('button')].find(x=>x.textContent.trim()===text)?.click();
  const search=phrase=>{const el=E('majorTeamSearch');el.value=phrase;el.dispatchEvent(new Event('input',{bubbles:true}));};
  d.quitToMenu();
  E('btnMajor').click();
  must(E('majorTeam').options.length===32 && !E('majorPanel').classList.contains('hidden'),'32 actual teams in a separate mode');
  must(E('majorClubGrid').querySelectorAll('.hub-club-card').length===32 && E('majorClubGrid').querySelectorAll('img').length===32,'club grid renders 32 offline team badges');
  clickNamed(E('majorClubFilters'),'第三阶段');
  must(E('majorClubGrid').querySelectorAll('button').length===8,'entry-stage filter returns the eight direct third-stage invitees');
  clickNamed(E('majorClubFilters'),'全部 32 队');
  search('KSCERATO');
  must(E('majorClubGrid').querySelectorAll('.hub-club-card').length===1,'can find a club by a player handle');
  E('majorClubGrid').querySelector('.hub-club-card').click();
  search('');
  must(E('majorStarter').options.length===5 && [...E('majorStarter').options].some(o=>o.value==='KSCERATO' && o.textContent.includes('Kaike')),'FURIA five includes KSCERATO');
  must(E('majorPeopleGrid').querySelectorAll('.hub-person').length===5,'five real starter cards rather than a dropdown');
  E('majorPeopleGrid').querySelector('[data-handle="KSCERATO"]').click();
  must(E('majorPeopleGrid').querySelector('[data-handle="KSCERATO"]').getAttribute('aria-pressed')==='true','starter card exposes the selected seat');
  E('majorNew').click();
  let career=d.debug.majorCampaign();
  must(career.handle==='KSCERATO'&&career.state.stage===3&&career.state.status==='active','FURIA begins at its real invitation stage');
  must(E('majorSeries').textContent.includes('BO3') && E('majorBadge').querySelector('img')?.src.startsWith('data:image/'),'Stage 3 BO3 and an offline official badge');
  must(E('majorFixture').querySelectorAll('img').length===2 && E('majorFixture').textContent.includes('0 : 0'),'next fixture shows both crests and series score');
  must(E('majorPath').querySelectorAll('.hub-path-steps li').length===4&&E('majorPath').querySelector('[aria-current=step]').textContent.includes('第三阶段')&&E('majorPath').textContent.match(/直邀跳过/g).length===2,'qualification path exposes two direct-invite skips');
  must(E('majorFixture').querySelector('.hub-fixture-reason').textContent.includes('第三阶段所有系列赛为 BO3'),'current fixture explains the actual series-length rule');
  clickNamed(E('majorHubTabs'),'真实赛事');
  must(E('majorHubContent').querySelectorAll('.hub-archive-match').length===8&&E('majorHubContent').textContent.includes('FURIA'),'official history includes eight actual playoff fixtures before playing');
  clickNamed(E('majorHubTabs'),'赛制');
  must(['BO1','BO3','BO5','三胜','三负'].every(t=>E('majorHubContent').textContent.includes(t)),'format explains best-of and qualification before playing');
  clickNamed(E('majorHubTabs'),'赛程');
  must(E('majorHubContent').querySelectorAll('.hub-match-round').length===5 && E('majorHubContent').querySelectorAll('.hub-match').length>=8,'Swiss schedule shows all rounds, real fixtures and pending slots');
  clickNamed(E('majorHubTabs'),'积分榜');
  must(E('majorHubContent').querySelectorAll('.hub-standings tbody tr').length===16 && E('majorHubContent').querySelector('.is-own-team'),'standings include the field and highlight the player team');
  clickNamed(E('majorHubTabs'),'赛程');
  E('majorPlay').click();
  d.renderScoreboard();
  must(G.state==='playing'&&d.player.displayName==='KSCERATO'&&d.bots.length===9&&d.bots.filter(b=>b.team===d.player.team).length===4,'human replaces exactly one of the five members');
  must(document.querySelector('.sb-row.me').textContent.includes('KSCERATO')&&document.querySelector('.sb-team.is-local-side').textContent.includes('FURIA'),'scoreboard shows the real roster and club');
  must(E('majorRoundBadge').title.includes('FURIA') && E('majorRoundBadge').textContent.includes('0:0'),'live Major overlay names teams and shows series score');
  must(!d.bots.some(x=>x.name==='KSCERATO'), 'chosen member has no AI duplicate');
  must(d.bots.find(x=>x.name==='molodoy')?.majorRole?.role==='awp' || d.bots.find(x=>x.name==='molodoy')?.majorRole?.gear==='scope','supported Major specialist gets its sourced role');
  const wonMap=()=>{
    d.beginLivePhase();
    if(d.player.team==='CT') {G.ctScore=12;G.tScore=3;} else {G.tScore=12;G.ctScore=3;}
    d.endRound(d.player.team,'test','elim');
    d.debug.simulate(5.3,.05);
    must(G.state==='matchEnd','game map reaches formal result');
  };
  Object.assign(G.stats,{kills:17,deaths:8,assists:6,damage:1460,shots:31,hits:19});
  wonMap();
  career=d.debug.majorCampaign();
  must(E('btnAgain').textContent.includes('Major')&&career.state.matches.some(m=>m.teamA===career.teamId&&m.score[0]===1||m.teamB===career.teamId&&m.score[1]===1),'one played win advances the series by exactly one map');
  E('btnAgain').click();
  must(E('majorSeries').textContent.includes('1:0') && E('majorPlay').textContent.includes('第 2'),'continue from played map two, rather than restarting the series');
  const save=JSON.parse(localStorage.getItem('dust_protocol_major_singapore_2026_v1'));
  must(save.handle==='KSCERATO' && save.state.matches.length===career.state.matches.length,'map result saved locally');
  must(save.playerPerformance?.length===1&&save.playerPerformance[0].kills===17&&save.playerPerformance[0].damage===1460,
       'only this finished game map contributes the human performance record');
  must(E('majorPlayerPerformance').textContent.includes('17')&&E('majorPlayerPerformance').textContent.includes('KSCERATO'),
       'career dashboard shows saved game figures next to, not as, the replaced pro data');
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
  must(!d.player.displayName && !d.bots.some(x=>x.majorRole) && !document.querySelector('.sb-team.is-local-side').textContent.includes('FURIA') && E('majorRoundBadge').classList.contains('hidden'),'ordinary matches stay independent and clear spectator roster biases');
  return {passed:checks.length,checks};
})()

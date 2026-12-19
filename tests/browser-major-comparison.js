(() => {
  const d=__DP,G=d.G,E=id=>document.getElementById(id), checks=[];
  const must=(ok,msg)=>{if(!ok)throw Error(msg);checks.push(msg);};
  const tab=label=>[...E('majorHubTabs').querySelectorAll('button')].find(b=>b.textContent===label);
  d.quitToMenu();E('btnMajor').click();
  E('majorTeamSearch').value='KSCERATO';E('majorTeamSearch').dispatchEvent(new Event('input'));
  E('majorClubGrid').firstElementChild.click();E('majorPeopleGrid').querySelector('[data-handle="KSCERATO"]').click();
  E('majorNew').click();if(d.debug.majorCampaign()?.handle!=='KSCERATO')E('majorNew').click();
  const models=E('majorFixture').querySelector('.hub-model-roster');
  must(models.querySelectorAll('.major-sim-profile').length===5&&models.textContent.includes('模拟评分'),'next opponent has five individual sourced model cards');
  tab('赛程').click();
  const panel=E('majorHubContent').querySelector('.hub-sim-report');
  must(panel&&!E('majorHubContent').querySelector('.is-next .hub-sim-report'),'only completed non-player series offer generated reports');
  panel.querySelector('summary').click();
  const sim=panel.querySelector('.major-sim-series'),map=sim.querySelector('.major-sim-map');
  map.open=true;
  must(sim.open&&sim.textContent.includes('非真实赛果')&&map.querySelectorAll('tbody tr').length===10,'AI series distinguishes simulated map data with all ten named seats');
  tab('我的赛后对比').click();
  must(E('majorHubContent').textContent.includes('完成一张 Major 地图')&&!document.querySelector('.major-review-table'),'empty state never invents scores');
  tab('真实赛事').click();
  const archive=E('majorHubContent'),legend=archive.querySelector('.major-archive-legend');
  must(legend.textContent.includes('贡献回合率')&&legend.textContent.includes('同一回合只计一次'),'Chinese glossary explains KAST without counting a round twice');
  const fixture=[...archive.querySelectorAll('.hub-archive-match')].find(x=>x.textContent.includes('FURIA')&&x.textContent.includes('Natus Vincere'));
  fixture.open=true;const real=fixture.querySelector('.hub-map-players');real.open=true;
  const header=[...real.querySelectorAll('thead button')].find(b=>b.textContent.includes('回合均伤'));
  must(real.querySelectorAll('tbody tr').length===10&&real.querySelector('.archive-club')&&header,'real maps display ten players, clubs and Chinese labels');
  header.click();
  must(header.parentNode.getAttribute('aria-sort')==='descending'&&real.querySelector('tbody tr:first-child .archive-leader'),'historical sort reveals map ADR leader without MVP fabrication');
  E('majorPlay').click();d.beginLivePhase();
  const ally=d.bots.filter(x=>x.team===d.player.team),enemy=d.bots.filter(x=>x.team!==d.player.team);
  for(const a of [d.player,...ally,...enemy]){a.armor=0;a.health=100;}
  d.applyDamage(ally[0],22,'body',d.player,'ak47');
  d.applyDamage(enemy[0],50,'body',d.player,'ak47');d.applyDamage(enemy[0],100,'body',d.player,'ak47');
  d.applyDamage(d.player,45,'body',enemy[1],'ak47');d.applyDamage(d.player,100,'body',enemy[2],'ak47');
  must(G.stats.damage===122&&G.stats.enemyDamage===100,'enemy-only damage omits own friendly damage and overkill');
  must(enemy[1].assists===1&&enemy[2].kills===1,'opponent bots get assists when their teammate kills the human');
  d.swapSides();
  must(ally.every(b=>b.team===d.player.team),'club follows the human through the side switch');
  if(d.player.team==='CT'){G.ctScore=12;G.tScore=3;}else{G.tScore=12;G.ctScore=3;}
  d.endRound(d.player.team,'review smoke test','elim');d.debug.simulate(5.3,.05);
  const records=d.debug.majorCampaign().playerPerformance, row=records.at(-1);
  const me=row.roster.find(x=>x.human);
  must(me.handle==='KSCERATO'&&me.kills===1&&me.deaths===1&&me.enemyDamage===100,'settlement saves real human actions');
  must(row.roster.filter(x=>x.side==='own'&&!x.human).length===4&&row.roster.filter(x=>x.side==='opponent').length===5&&
    ally.every(b=>row.roster.some(x=>x.side==='own'&&b.name===x.handle))&&row.score.join(':')==='13:3','all nine measured bots and score orientation persist after swap');
  must(!E('btnMajorReview').classList.contains('hidden'),'Major settlement has a direct data review button');
  E('btnMajorReview').click();
  const report=E('majorHubContent').querySelector('.major-comparison');
  must(document.activeElement===report&&report.querySelectorAll('tbody tr').length===10&&report.querySelector('.is-player').textContent.includes('你 · 实打'),'dashboard focuses ten-person local comparison with highlighted human');
  must(report.querySelectorAll('tbody .is-ally').length===4&&report.querySelectorAll('tbody .is-opponent').length===5&&report.textContent.includes('模拟 AI'),'comparison clearly labels two bot groups as simulated');
  const sort=[...report.querySelectorAll('thead button')].find(b=>b.textContent==='对敌伤害');sort.click();sort.click();
  must(sort.parentElement.getAttribute('aria-sort')==='ascending'&&report.querySelector('tbody tr:last-child').classList.contains('is-player'),'live comparison toggles sort direction against actual damage');
  must(JSON.parse(localStorage.getItem('dust_protocol_major_singapore_2026_v1')).playerPerformance.at(-1).roster.length===10,'ten measured rows survive serialization');
  return {checks,passed:checks.length};
})()

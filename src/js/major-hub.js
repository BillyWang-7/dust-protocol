/* Offline tournament presentation; career pairing remains owned by MajorEngine. */
const MajorHub = (() => {
  const E=id=>document.getElementById(id);
  const stageNames=['','第一阶段','第二阶段','第三阶段','淘汰赛'];
  let teams=[],selectionStage=0,scheduleStage=1,scheduleRound=0,archiveStage=4,view='rules',workspace='roster',snapshot={},wired=false;
  const byId=id=>teams.find(t=>t.id===id);
  const entry=t=>Number(t.stage ?? t.entryStage ?? t.startStage ?? t.invitedStage ?? ((t.seed??t.rank)<=8?3:(t.seed??t.rank)<=16?2:1));
  function el(tag,cls='',txt=''){const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;}
  function clubBadge(team){
    const n=el('span','hub-crest');
    if(/^data:image\/(png|webp|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(team?.logo||'')){
      const img=el('img');img.src=team.logo;img.alt='';n.append(img);
    } else n.textContent=team?.tag||team?.name?.slice(0,4)||'—';
    return n;
  }
  function press(root,label,active,action){
    const n=el('button','hub-tab',label);n.type='button';n.setAttribute('aria-pressed',String(active));
    n.addEventListener('click',()=>{action();[...root.children].find(b=>b.textContent===label)?.focus();});root.append(n);
  }
  function commit(select,value){
    if(select.value===value)return;
    select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  const roleLabel={entry:'突破手',awp:'主狙',anchor:'守点',lurk:'自由人',support:'道具支援',rifle:'步枪手',igl:'指挥',frontIgl:'前置指挥',flexIgl:'灵活指挥'};
  function updateSelection(){
    const teamSel=E('majorTeam'),personSel=E('majorStarter'),selected=byId(teamSel.value);
    const filters=E('majorClubFilters');
    if(!filters.childElementCount)for(let i=0;i<4;i++)press(filters,i?stageNames[i]:'全部 32 队',selectionStage===i,()=>{selectionStage=i;updateSelection();});
    [...filters.children].forEach((n,i)=>n.setAttribute('aria-pressed',String(i===selectionStage)));
    const q=E('majorTeamSearch').value.toLowerCase().trim();
    const shown=teams.filter(t=>(!selectionStage||entry(t)===selectionStage)&&(!q||[t.name,t.tag,...(t.players||[]).flatMap(p=>[p.handle,p.name])].some(x=>String(x||'').toLowerCase().includes(q))));
    const clubs=E('majorClubGrid');clubs.replaceChildren();
    E('majorClubEmpty').classList.toggle('hidden',!!shown.length);
    for(const t of shown){
      const c=el('button','hub-club-card');c.type='button';c.dataset.team=t.id;c.setAttribute('aria-pressed',String(t.id===teamSel.value));
      c.append(clubBadge(t),el('b','',t.name),el('small','',stageNames[entry(t)]||'参赛队伍'));
      c.addEventListener('click',()=>{commit(teamSel,t.id);updateSelection();[...clubs.children].find(x=>x.dataset.team===t.id)?.focus();});clubs.append(c);
    }
    E('majorRosterTitle').textContent=selected?selected.name+' · 首发名单':'首发名单';
    const people=E('majorPeopleGrid');people.replaceChildren();
    for(const p of selected?.players||[]){
      const b=el('button','hub-person');b.type='button';b.dataset.handle=p.handle;b.setAttribute('aria-pressed',String(p.handle===personSel.value));b.append(el('b','',p.handle),el('span','',p.name||p.handle),el('small','',p.handle===personSel.value?'你接替':'可接替'));
      const profile=MajorStyles.get(selected.id,p.handle);
      if(profile) b.append(el('span','hub-role',roleLabel[profile.role]||''));
      b.addEventListener('click',()=>{commit(personSel,p.handle);updateSelection();[...people.children].find(x=>x.dataset.handle===p.handle)?.focus();});people.append(b);
    }
    const handle=personSel.value;
    if(handle){
      people.append(playerStatsBox(handle));
      const profile=MajorSimView.profile(selected?.players?.find(p=>p.handle===handle),MajorSim.profile(selected?.id,handle));
      if(profile)people.append(profile);
    }
  }
  const historyStats=()=>typeof MAJOR_PLAYER_STATS==='undefined'?{}:MAJOR_PLAYER_STATS;
  const mapStats=()=>typeof MAJOR_PLAYER_MAP_STATS==='undefined'?{}:MAJOR_PLAYER_MAP_STATS;
  const number=(n,d=0)=>typeof n==='number'&&Number.isFinite(n)?n.toFixed(d):'—';
  const approx=(n,suffix='')=>Number.isFinite(n)?'≈'+number(n,1)+suffix:'—';
  function kda(s){return [s?.kills,s?.deaths,s?.assists].map(x=>number(x)).join(' / ');}
  function playerFact(label,value){const n=el('div','hub-player-fact');n.append(el('small','',label),el('strong','',value));return n;}
  function playerStatsBox(handle,personal){
    const box=el('section','hub-player-stats');
    const real=historyStats()[handle];
    const history=el('article');history.append(el('h4','','真实赛事 · '+handle));
    if(real) history.append(playerFact('地图 / 回合',number(real.maps)+' / '+number(real.rounds)),playerFact('击杀 / 死亡 / 助攻',kda(real)),playerFact('回合均伤（ADR）／贡献回合率（KAST）',approx(real.adr)+' · '+approx(real.kast,'%')),playerFact('爆头击杀',number(real.headshots)));
    else history.append(el('p','hub-subnote','此选手暂无可展示的赛事统计。'));
    box.append(history);
    if(personal!==undefined){
      const save=el('article');save.append(el('h4','','你的存档 · 仅本人实打'));
      if(personal?.maps)save.append(playerFact('已完成地图',number(personal.maps)),playerFact('击杀 / 死亡 / 助攻',kda(personal)),playerFact('每回合总伤害／总伤害（含友伤）',number(personal.adr,1)+' · '+number(personal.damage)),playerFact('开火 · 命中',number(personal.shots)+' · '+number(personal.hits)));
      else save.append(el('p','hub-subnote','完成一局后显示你的数据。'));
      box.append(save);
    }
    return box;
  }
  function leaders(host){
    host.append(MajorArchiveView.legend());
    host.append(el('p','hub-subnote','真实赛事资料按已收录地图的 回合均伤（ADR）排序，不是官方 MVP 排名；不同选手的覆盖场次可能不同。'));
    const grid=el('div','hub-leader-list');
    const data=Object.entries(historyStats()).filter(([,s])=>Number.isFinite(s?.adr)).sort((a,b)=>b[1].adr-a[1].adr||b[1].maps-a[1].maps||a[0].localeCompare(b[0]));
    for(const [handle,stats] of data.slice(0,12)){
      const club=teams.find(t=>t.players?.some(p=>p.handle===handle));
      const row=el('details','hub-archive-match'),summary=el('summary');
      summary.textContent=handle+' · '+(club?.tag||club?.name||'—')+' · '+approx(stats.adr)+' 回合均伤 · '+number(stats.maps)+' 张图';
      row.append(summary,playerStatsBox(handle));grid.append(row);
    }
    if(!data.length)grid.append(el('p','hub-subnote','暂无可核对的选手数据。'));
    host.append(grid);
  }
  function teamLine(id){
    const n=el('span','hub-team-line'),t=byId(id);
    n.append(clubBadge(t),el('b','',t?.name||'待定'));return n;
  }
  function rules(host){
    const grid=el('div','hub-rules');
    for(const [title,description] of [
      ['第一、二阶段','每阶段 16 队参加瑞士轮。普通对抗 BO1，晋级或淘汰关口 BO3；三胜晋级、三负出局。'],
      ['第三阶段','16 队瑞士轮，本模拟全部 BO3；三胜晋级八强，三负出局。'],
      ['淘汰赛','八强赛与半决赛 BO3；总决赛 BO5。单败淘汰，无季军赛。'],
      ['你的比赛','你替换一名真实首发并亲自完成该队的每局，其他系列赛由程序模拟。未来配对要等上一轮结算；每个地图局都使用本作原创地图。']
    ]) {const card=el('article','hub-rule');card.append(el('h4','',title),el('p','',description));grid.append(card);}
    host.append(grid);
  }
  function ownStanding(n){
    const career=snapshot.campaign;
    if(!career||n>3)return null;
    return (snapshot.standingsByStage?.[n]||MajorEngine.standings(career.state,n)).find(r=>r.id===career.teamId)||null;
  }
  function drawPath(){
    const host=E('majorPath'),career=snapshot.campaign;
    if(!host)return;
    host.replaceChildren();
    if(!career)return;
    const {state,teamId}=career;
    const start=entry(byId(teamId)||{}),here=snapshot.current?.stage||0;
    const list=el('ol','hub-path-steps');
    for(let n=1;n<=4;n++){
      const row=ownStanding(n);
      const playoffEntry=state.playoffSeeds?.includes(teamId);
      let text=state.status==='active'?'待晋级':'未进入';
      if(n<start)text='直邀跳过';
      else if(n===4 && state.status==='champion')text='已夺冠';
      else if(n===4 && playoffEntry && state.status==='eliminated')text='淘汰赛止步';
      else if(n===here && row)text=row.wins+'胜 '+row.losses+'负 · 进行中';
      else if(n===here)text='进行中';
      else if(row?.status==='advanced')text=row.wins+'胜 '+row.losses+'负 · 已晋级';
      else if(row?.status==='eliminated')text=row.wins+'胜 '+row.losses+'负 · 已淘汰';
      const item=el('li',n===here?'hub-path-current':'');
      if(n===here)item.setAttribute('aria-current','step');
      item.append(el('b','',stageNames[n]),el('small','',text));list.append(item);
    }
    host.append(el('h4','','我的晋级路径'),list);
  }
  function whySeries(c){
    if(c.stage===4)return c.phase==='final'?'总决赛采用 BO5，先赢三局夺冠。':'淘汰赛采用 BO3，系列赛落败即出局。';
    const row=ownStanding(c.stage);
    const rule=c.stage===3?'第三阶段所有系列赛为 BO3。':c.bestOf===3?'晋级或淘汰关口为 BO3。':'普通瑞士轮为 BO1。';
    if(!row)return rule;
    const stakes=row.wins===2&&row.losses===2?'本场胜则晋级，负则淘汰。':row.wins===2?'本场胜则晋级。':row.losses===2?'本场负则淘汰。':'';
    return '瑞士轮第 '+c.round+' 轮 · '+row.wins+'胜 '+row.losses+'负。'+rule+stakes;
  }
  function drawPerformance(){
    let section=E('majorPlayerPerformance');
    if(!section){
      section=el('section','hub-performance');section.id='majorPlayerPerformance';section.tabIndex=-1;
      section.setAttribute('aria-label','选手档案：真实赛事及你的存档');
      E('majorDashboard').querySelector('.major-actions')?.after(section);
    }
    section.replaceChildren();
    const c=snapshot.campaign;
    if(!c)return;
    const stats=typeof MajorPerformance==='undefined'?null:MajorPerformance.summary(c);
    section.append(playerStatsBox(c.handle,stats));
    if(!stats?.records?.length)return;
    const details=el('details','hub-career-records');details.append(el('summary','','你的已完成地图明细'));
    const list=el('ol');
    for(const r of stats.records.slice().reverse()){
      const opponent=byId(r.opponent)?.name||r.opponent||'—';
      const card=el('li');
      card.append(el('strong','',stageNames[r.stage]+' · 第 '+(r.round??'—')+' 轮 · '+opponent+' · 第 '+((r.mapIndex??0)+1)+' 局 · '+(r.won?'胜':'负')+' · '+(Array.isArray(r.score)?r.score.join(' : ')+' · ':'')+kda(r)));
      card.append(el('small','','伤害 '+number(r.damage)+' · 开火／命中 '+number(r.shots)+' / '+number(r.hits)
        +' · 爆头 '+number(r.headshots)+' · 安放／拆除 '+number(r.plants)+' / '+number(r.defuses)));
      list.append(card);
    }
    details.append(list);section.append(details);
  }
  function drawFixture(){
    drawPerformance();
    drawPath();
    const box=E('majorFixture'),c=snapshot.current,career=snapshot.campaign;
    box.classList.toggle('hidden',!c||!career);box.replaceChildren();
    if(!c||!career)return;
    const label=el('div','hub-fixture-label','职业生涯 · 下一场');
    const line=el('div','hub-fixture-line');
    line.append(teamLine(career.teamId),el('strong','',c.playerScore+' : '+c.opponentScore),teamLine(c.opponent));
    box.append(label,line,el('p','',stageNames[c.stage]+' · BO'+c.bestOf+' · 第 '+(c.mapIndex+1)+' 局 · DUST PROTOCOL · '+c.startingSide+' 开局'),el('p','hub-fixture-reason',whySeries(c)));
    const roster=modelRoster(byId(c.opponent),'查看下场五名对手的数值模型');
    if(roster)box.append(roster);
  }
  function modelRoster(team,title){
    if(!team?.players?.length)return null;
    const d=el('details','hub-model-roster');const label=el('summary','',title);
    d.append(label);
    for(const p of team.players){
      const profile=MajorSimView.profile(p,MajorSim.profile(team.id,p.handle));
      if(profile)d.append(profile);
    }
    return d;
  }
  function stageControls(host,onChange){
    const tabs=el('div','hub-inline-tabs');
    for(let i=1;i<=4;i++)press(tabs,stageNames[i],scheduleStage===i,()=>{scheduleStage=i;scheduleRound=0;onChange();[...E('majorHubContent').querySelectorAll('.hub-tab')].find(b=>b.textContent===stageNames[i])?.focus();});
    host.append(tabs);
  }
  function matchRow(m){
    const n=el('article','hub-match'),middle=el('div','hub-result');
    middle.append(el('strong','',m.winner?m.score.join(' : '):m.maps?.length?m.score.join(' : '):'—'),el('small','',m.winner?'BO'+m.bestOf+' · 已结束':m.maps?.length?'BO'+m.bestOf+' · 进行中':m.bestOf?'BO'+m.bestOf+' · 待开赛':'配对待定'));
    if(m.id&&m.id===snapshot.current?.id){n.classList.add('is-next');middle.append(el('small','hub-next','你的下一场'));}
    n.append(teamLine(m.teamA),middle,teamLine(m.teamB));
    const career=snapshot.campaign,state=career?.state;
    if(m.id&&m.winner&&m.teamA!==career?.teamId&&m.teamB!==career?.teamId&&m.maps?.length){
      const panel=el('details','hub-sim-report'), summary=el('summary','','模拟战报 · 地图和选手数据');
      panel.append(summary);
      const fill=()=>{
        if(panel.children.length>1)return;
        const teams=[byId(m.teamA),byId(m.teamB)];
        const version=m.simulation;
        const report=version||MajorSim.series({seed:state.seed+':'+m.id,teamA:m.teamA,teamB:m.teamB,bestOf:m.bestOf,
          winners:m.maps.map(row=>row.winner)});
        if(!version)panel.append(el('p','hub-subnote','旧档已保存各地图胜负。其余数字是在不改变赛果的前提下补做的模拟，不是当时实录。'));
        const rendered=report&&MajorSimView.series(report,{teams});
        if(rendered)rendered.open=true;
        panel.append(rendered||el('p','hub-subnote','暂无可显示的模拟明细。'));
      };
      summary.addEventListener('click',()=>{if(!panel.open)fill();});
      panel.addEventListener('toggle',()=>{if(panel.open)fill();});
      n.append(panel);
    }
    return n;
  }
  function schedule(host){
    stageControls(host,updateCompetition);
    const phaseNames=scheduleStage===4?['八强','半决赛','总决赛']:['第 1 轮','第 2 轮','第 3 轮','第 4 轮','第 5 轮'];
    const tabs=el('div','hub-inline-tabs'),all=snapshot.campaign?.state?.matches||[];
    press(tabs,'全部',scheduleRound===0,()=>{scheduleRound=0;updateCompetition();E('majorHubContent').querySelectorAll('.hub-inline-tabs')[1]?.firstElementChild?.focus();});
    for(let i=1;i<=phaseNames.length;i++)press(tabs,phaseNames[i-1],scheduleRound===i,()=>{scheduleRound=i;updateCompetition();E('majorHubContent').querySelectorAll('.hub-inline-tabs')[1]?.children[i]?.focus();});
    host.append(tabs,el('p','hub-subnote','以下为当前存档的比赛，浏览不影响你的下一场对手。'));
    const actual=all.filter(m=>m.stage===scheduleStage);
    const grid=el('div',scheduleStage===4?'hub-match-grid hub-bracket':'hub-match-grid');
    for(let r=1;r<=phaseNames.length;r++){
      if(scheduleRound&&r!==scheduleRound)continue;
      const b=el('section','hub-match-round'),items=actual.filter(m=>m.round===r);
      b.append(el('h4','',phaseNames[r-1]));
      if(!items.length){
        if(scheduleStage===4){for(let i=0;i<Math.pow(2,3-r);i++)b.append(matchRow({}));}
        else b.append(el('p','hub-subnote','配对待定 · 等待前一阶段或轮次结束'));
      }else for(const m of items)b.append(matchRow(m));
      grid.append(b);
    }
    host.append(grid);
  }
  function standings(host){
    stageControls(host,updateCompetition);
    const state=snapshot.campaign?.state;
    const rows=state&&scheduleStage<4?(snapshot.standingsByStage?.[scheduleStage]||MajorEngine.standings(state,scheduleStage)):[];
    if(scheduleStage===4){host.append(el('p','hub-subnote','淘汰赛为单败制；请在赛程页查看对阵与结果。'));return;}
    if(!rows.length){host.append(el('p','hub-subnote','此阶段尚未开赛。'));return;}
    const table=el('table','hub-standings'),thead=el('thead'),header=el('tr');
    for(const h of ['队伍','胜–负','布赫霍尔茨分','资格'])header.append(el('th','',h));
    thead.append(header);table.append(thead);
    const body=el('tbody');
    for(const row of rows){
      const tr=el('tr');if(row.id===snapshot.campaign?.teamId)tr.className='is-own-team';
      const name=el('td');name.append(teamLine(row.id));
      tr.append(name,el('td','',row.wins+'–'+row.losses),el('td','',String(row.buchholz??'—')),el('td','hub-seat '+row.status,{advanced:'已晋级',eliminated:'已淘汰',active:'进行中'}[row.status]||'待定'));body.append(tr);
    }
    table.append(body);host.append(table);
  }
  function archive(host){
    host.append(el('p','hub-archive-note','主办方赛果 · 真实赛事只供回看，不会改变你的生涯配对。图名与比分来自该届 Major 记录。'));
    const filter=el('div','hub-inline-tabs');
    for(let i=1;i<=4;i++)press(filter,stageNames[i],archiveStage===i,()=>{
      archiveStage=i;updateCompetition();E('majorHubContent').querySelectorAll('.hub-inline-tabs button')[i-1]?.focus();
    });
    host.append(filter,MajorArchiveView.legend());
    const historical=typeof MAJOR_HISTORY==='undefined'?[]:MAJOR_HISTORY.filter(m=>m.stage===archiveStage);
    const mapName=id=>({dust2:'Dust II',ancient:'Ancient',inferno:'Inferno',cache:'Cache',mirage:'Mirage',nuke:'Nuke',anubis:'Anubis',overpass:'Overpass',vertigo:'Vertigo',train:'Train'}[id]||id);
    const roundName=m=>m.round?'第 '+m.round+' 轮':(/quarter/i.test(m.roundLabel)?'八强赛':/semi/i.test(m.roundLabel)?'半决赛':/third|3rd|bronze/i.test(m.roundLabel)?'季军赛':/^final$/i.test(m.roundLabel)?'总决赛':m.roundLabel||'淘汰赛');
    const list=el('div','hub-archive-list');
    for(const m of historical){
      const item=el('details','hub-archive-match'),summary=el('summary');
      const head=el('div','hub-archive-head');
      head.append(el('small','',roundName(m)));
      const line=el('div','hub-fixture-line hub-archive-line');
      line.append(teamLine(m.teams[0]),el('strong','',m.score.join(' : ')),teamLine(m.teams[1]));
      head.append(line);summary.append(head);item.append(summary);
      const maps=el('ol','hub-archive-maps');
      for(const [mi,map] of m.maps.entries()){
        const row=el('li');row.append(el('b','',mapName(map.name)),el('span','',map.score.join(' : ')));const details=MajorArchiveView.mapDetails(mapStats()[m.id]?.[mi],{teams:m.teams.map(byId)});if(details)row.append(details);maps.append(row);
      }
      item.append(maps);list.append(item);
    }
    if(!historical.length)list.append(el('p','hub-subnote','该阶段暂无可回看的记录。'));
    host.append(list);
  }
  function updateWorkspace(){
    const tabs=E('majorWorkspace');
    E('majorPanel').dataset.workspace=workspace;
    tabs.replaceChildren();
    press(tabs,'选队与首发',workspace==='roster',()=>{workspace='roster';updateWorkspace();});
    press(tabs,'赛事中心',workspace==='competition',()=>{workspace='competition';updateWorkspace();});
  }
  function updateCompetition(){
    const tabs=E('majorHubTabs'),host=E('majorHubContent');
    tabs.replaceChildren();host.replaceChildren();
    for(const [id,label] of [['rules','赛制'],['schedule','赛程'],['standings','积分榜'],['archive','真实赛事'],['leaders','选手榜'],['comparison','我的赛后对比']])press(tabs,label,id===view,()=>{view=id;updateCompetition();});
    ({rules,schedule,standings,archive,leaders,comparison})[view](host);
  }
  function init(source){
    if(wired||!E('majorClubPicker'))return;
    wired=true;teams=Array.isArray(source)?source:[];if(!teams.length)return;
    E('majorPanel').classList.add('major-enhanced');E('majorWorkspace').classList.remove('hidden');E('majorClubPicker').classList.remove('hidden');E('majorCompetition').classList.remove('hidden');E('majorPickerFallback').classList.add('hidden');
    E('majorTeamSearch').addEventListener('input',updateSelection);
    E('majorTeam').addEventListener('change',updateSelection);
    E('majorStarter').addEventListener('change',updateSelection);
    updateSelection();updateWorkspace();updateCompetition();
  }
  function render(next={}){
    if(!wired||!teams.length)return;
    const firstCareer=next.campaign&&snapshot.campaign!==next.campaign;
    snapshot=next;
    if(firstCareer){workspace='competition';view='schedule';scheduleStage=next.current?.stage||next.campaign.state.stage||1;scheduleRound=0;}
    updateSelection();drawFixture();updateWorkspace();updateCompetition();
  }
  function comparison(host){
    const career=snapshot.campaign;
    const records=MajorPerformance.allPlayedMaps(career);
    host.append(MajorComparisonView.view(records,{teamName:byId(career?.teamId)?.name,opponentName:id=>byId(id)?.name}));
  }
  function showComparison(){
    if(!wired||!teams.length)return;
    workspace='competition';view='comparison';updateWorkspace();updateCompetition();
    E('majorHubContent').querySelector('.major-comparison')?.focus();
  }
  function showHome(){
    if(!wired||!teams.length)return;
    workspace=snapshot.campaign?'competition':'roster';
    updateWorkspace();
  }
  return {init,render,showHome,showComparison};
})();

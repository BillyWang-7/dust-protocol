// Standalone offline Major career. Game worlds are played, not simulated, for the selected roster.
const MajorMode = (() => {
  const KEY='dust_protocol_major_singapore_2026_v1';
  const stageName={1:'第一阶段',2:'第二阶段',3:'第三阶段',4:'淘汰赛'};
  const phaseName={qf:'八强赛',sf:'半决赛',final:'总决赛'};
  const E=id=>document.getElementById(id);
  let campaign=null, match=null, replaceArmed=false, persistence=true, wired=false;
  const teams=()=>MajorEngine.teams;
  const byId=id=>teams().find(t=>t.id===id);
  const safeId=t=>typeof t==='string'&&t.length>0&&t.length<100;
  const valid=c=>{
    if(c?.schema!==1||!safeId(c.teamId)||!safeId(c.handle)||!byId(c.teamId)?.players?.some(p=>p.handle===c.handle))return false;
    const s=c.state;
    return s?.version===1 && s.teamId===c.teamId && Array.isArray(s.teams)&&s.teams.length===32&&s.teams.every(t=>byId(t.id)) &&
      Array.isArray(s.matches)&&Array.isArray(s.history)&&s.stages && [1,2,3,4].includes(s.stage)&&
      ['active','champion','eliminated'].includes(s.status);
  };
  const selectedPlayer=(id,handle)=>byId(id)?.players?.find(p=>p.handle===handle);
  const formatPlayer=p=>p.name&&p.name!==p.handle?p.handle+' · '+p.name:p.handle;
  const name=id=>byId(id)?.name||String(id||'—');
  function load(){
    try {
      const raw=localStorage.getItem(KEY);
      if(raw && raw.length<3000000){const c=JSON.parse(raw);if(valid(c)){if(c.state.status==='active')MajorEngine.current(c.state);campaign=c;}}
    } catch (_) {persistence=false;}
  }
  function save(){
    try{localStorage.setItem(KEY,JSON.stringify(campaign));}catch(_){persistence=false;}
  }
  function text(id,value){E(id).textContent=value;}
  function updateStarter(){
    const team=byId(E('majorTeam').value);
    const picker=E('majorStarter'), previous=picker.value;
    picker.replaceChildren();
    for(const p of team?.players||[])picker.add(new Option(formatPlayer(p),p.handle));
    if(previous&&team?.players?.some(p=>p.handle===previous))picker.value=previous;
    E('majorNew').disabled=!picker.options.length;
    replaceArmed=false;
    text('majorNew',campaign?'新建征程':'开启征程');
  }
  function appendResult(root,headline,detail){
    const row=document.createElement('div'), title=document.createElement('b'), desc=document.createElement('span');
    row.className='major-result-row';
    title.textContent=headline;desc.textContent=detail;
    row.append(title,desc);root.append(row);
  }
  function badge(node,team){
    node.replaceChildren();
    if(typeof team.logo==='string' && /^data:image\/(png|webp|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(team.logo)){
      const image=document.createElement('img');image.src=team.logo;image.alt=team.name;
      node.append(image);
    }else node.textContent=team.tag||team.name.slice(0,4);
  }
  function dashboard(){
    const panel=E('majorDashboard');
    panel.classList.toggle('hidden',!campaign);
    if(!campaign){text('majorStatus','请选择队伍和首发位置。');MajorHub.render({campaign:null,current:null,rows:[],standingsByStage:{}});return;}
    const s=campaign.state, team=byId(campaign.teamId), p=selectedPlayer(team.id,campaign.handle);
    const current=MajorEngine.current(s);
    const rows=MajorEngine.standings(s);
    const self=rows.find(t=>t.id===team.id);
    badge(E('majorBadge'),team);
    text('majorCampaignTitle',team.name+' / '+formatPlayer(p));
    text('majorStage',phaseName[current?.phase||s.finish]||stageName[s.stage]||'—');
    text('majorTrophy',s.status==='champion'?'🏆 Major 冠军':s.status==='eliminated'?'征程结束':'');
    text('majorSeries',current?name(current.opponent)+' · BO'+current.bestOf+' · '+current.playerScore+':'+current.opponentScore:'—');
    const played=s.matches.filter(m=>m.teamA===team.id || m.teamB===team.id);
    const playerMaps=played.reduce((a,m)=>a+(m.score?.[0]||0)+(m.score?.[1]||0),0);
    text('majorRecord',self?self.wins+' 胜 '+self.losses+' 负':'已打 '+playerMaps+' 局');
    text('majorPlay',current?(current.mapIndex?'继续第 '+(current.mapIndex+1)+' 局':'开始对阵'):'征程已结束');
    E('majorPlay').disabled=!current;
    const results=E('majorResults');
    results.replaceChildren();
    if (current) appendResult(results,'下一局 · '+name(current.opponent),'BO'+current.bestOf+' / 第 '+(current.mapIndex+1)+' 局 / '+(current.startingSide==='T'?'T':'CT')+' 开局');
    const ids=new Set(s.history);
    for(const m of played.filter(m=>ids.has(m.id)).slice(-8).reverse()){
      const us=m.teamA===team.id?0:1;
      const opp=name(us?m.teamA:m.teamB);
      const score=m.score||[0,0];
      appendResult(results,opp,(phaseName[m.phase]||stageName[m.stage])+' · '+score[us]+':'+score[1-us]+' · '+(score[us]>score[1-us]?'胜':'负'));
    }
    if(rows.length){
      for(const row of rows.slice(0,16))appendResult(results,name(row.id),row.wins+'-'+row.losses+' · '+({advanced:'晋级',eliminated:'出局',active:'比赛中'}[row.status]||''));
    }
    if(!results.children.length)appendResult(results,s.status==='champion'?'冠军':'暂无赛果','');
    const standingsByStage = Object.fromEntries([1,2,3].map(stage=>[stage,MajorEngine.standings(s,stage)]));
    MajorHub.render({campaign,current,rows,standingsByStage});
    text('majorStatus',s.status==='champion'?'恭喜，夺得本届 Major 冠军！':
      s.status==='eliminated'?'本次未能夺冠，可保留赛果或新建征程。':
      persistence?'进度在每局结束后保存在这台电脑。中途退出不会记作失败。':'存储不可用：本次可玩，刷新可能丢失进度。');
  }
  function openPanel(){
    replaceArmed=false;
    text('majorNew',campaign?'新建征程':'开启征程');
    E('menu').classList.add('hidden');
    E('majorPanel').classList.remove('hidden');
    dashboard();
    MajorHub.showHome();
    const primary=E('majorPlay');
    (campaign && !primary.disabled && primary.getClientRects().length ? primary : (E('majorTeamSearch')?.getClientRects().length ? E('majorTeamSearch') : (E('majorWorkspace')?.querySelector('[aria-pressed="true"]')||E('majorBack')))).focus();
  }
  function closePanel(reveal=true){
    replaceArmed=false;
    E('majorPanel').classList.add('hidden');
    if(reveal){E('menu').classList.remove('hidden');E('btnMajor').focus();}
  }
  function newCareer(){
    const team=byId(E('majorTeam').value), p=selectedPlayer(team?.id,E('majorStarter').value);
    if(!team||!p)return;
    if(campaign && !replaceArmed){
      replaceArmed=true;
      text('majorNew','确认替换现有征程');
      text('majorStatus','再次点击才能覆盖原存档；也可选择继续原征程。');return;
    }
    try{
      const seed=Date.now().toString(36)+':'+Math.floor(Math.random()*0x1000000).toString(36);
      const state=MajorEngine.create({teamId:team.id,seed});
      campaign={schema:1,teamId:team.id,handle:p.handle,state};
      save();replaceArmed=false;
      text('majorNew','新建征程');dashboard();E('majorPlay').focus();
    }catch(error){console.error(error);text('majorStatus','无法载入这届阵容。现有存档未被覆盖。');}
  }
  function launch(noLock=false){
    if(!campaign)return false;
    const current=MajorEngine.current(campaign.state);
    const own=byId(campaign.teamId), other=byId(current?.opponent);
    if(!current||!own||!other)return false;
    const major={token:current.token,round:current.round,stage:current.stage,bestOf:current.bestOf,mapIndex:current.mapIndex,
      own:own.id,other:other.id,handle:campaign.handle,score:[current.playerScore,current.opponentScore]};
    closePanel(false);
    startGameFromMenu(noLock,{startingSide:current.startingSide,major});
    return true;
  }
  function applyRoster(context){
    match=context||null;
    const badgeNode=E('majorRoundBadge');
    badgeNode?.classList.toggle('hidden',!match);
    if(badgeNode && match) {
      const own=byId(match.own), opp=byId(match.other);
      badgeNode.textContent='MAJOR / '+own.tag+' '+match.score.join(':')+' '+opp.tag+' / BO'+match.bestOf+' #'+(match.mapIndex+1);
      badgeNode.title=own.name+' vs '+opp.name;
    } else if(badgeNode) badgeNode.removeAttribute('title');
    if(!match){
      for(const bot of bots)bot.majorRole=null;
      return;
    }
    const own=byId(match.own), other=byId(match.other);
    const allies=own.players.filter(p=>p.handle!==match.handle), enemies=other.players;
    player.displayName=match.handle;
    let a=0,b=0;
    for(const bot of bots){
      const ally=bot.baseTeam===CT, member=ally?allies[a++]:enemies[b++];
      bot.name=member.handle;
      bot.majorRole=MajorStyles.get(ally?own.id:other.id,member.handle);
    }
  }
  function complete(win){
    if(!match||!campaign)return false;
    const draft=JSON.parse(JSON.stringify(campaign));
    try{if(!MajorEngine.playMap(draft.state,win,match.token))return false;}catch(error){console.error(error);return false;}
    const score=player.team===CT?[G.ctScore,G.tScore]:[G.tScore,G.ctScore];
    const rounds=G.roundHistory?.length?Math.max(G.roundHistory.length,G.round):0;
    const roster=[
      {handle:match.handle,side:'own',human:true,kills:G.stats.kills,deaths:G.stats.deaths,
        assists:G.stats.assists,enemyDamage:G.stats.enemyDamage||0},
      ...bots.map(b=>({handle:b.name,side:b.baseTeam===CT?'own':'opponent',human:false,
        kills:b.kills,deaths:b.deaths,assists:b.assists,enemyDamage:b.enemyDamage||0}))
    ];
    MajorPerformance.record(draft,match,G.stats,{won:win,score,rounds,roster});
    campaign=draft;save();
    return true;
  }
  function goHub(){
    if(!match)return false;
    quitToMenu();openPanel();
    return true;
  }
  function rematchPaused(){return match?launch():false;}
  function labelForSide(side){
    if(!match)return null;
    return name(side===player.team?match.own:match.other);
  }
  function bind(){
    if(wired)return;wired=true;load();
    const sel=E('majorTeam');
    for(const team of teams())sel.add(new Option(team.name+' · '+stageName[team.stage],team.id));
    if(campaign)sel.value=campaign.teamId;
    updateStarter();
    if(campaign)E('majorStarter').value=campaign.handle;
    sel.addEventListener('change',updateStarter);
    E('majorStarter').addEventListener('change',()=>{replaceArmed=false;text('majorNew',campaign?'新建征程':'开启征程');});
    MajorHub.init(teams());
    E('btnMajor').addEventListener('click',openPanel);
    E('btnMajorReview').addEventListener('click',()=>{if(goHub())MajorHub.showComparison();});
    for(const id of ['majorBack','majorExit']) E(id).addEventListener('click',()=>closePanel());
    E('majorNew').addEventListener('click',newCareer);
    E('majorPlay').addEventListener('click',()=>launch());
    E('majorPlayerShortcut').addEventListener('click',()=>{
      const stats=E('majorPlayerPerformance');
      if(stats){stats.focus({preventScroll:true});stats.scrollIntoView({block:'nearest'});}
    });
    E('majorPanel').addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closePanel();}
      if(event.key!=='Tab')return;
      const focusable=[...E('majorPanel').querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
      const first=focusable[0],last=focusable.at(-1);
      if((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last)){event.preventDefault();(event.shiftKey?last:first).focus();}
    });
  }
  return Object.freeze({bind,complete,applyRoster,goHub,rematchPaused,labelForSide,
    get activeMatch(){return match;},inspect(){return campaign?JSON.parse(JSON.stringify(campaign)):null;}});
})();

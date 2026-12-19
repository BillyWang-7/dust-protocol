/* Presentation for generated career results, never for the original event archive. */
const MajorSimView=(()=>{
  const el=(tag,cls='',txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
  const fine=(n,d=0)=>typeof n==='number'&&Number.isFinite(n)?n.toFixed(d):'—';
  const labels={kills:'击杀',deaths:'死亡',assists:'助攻',headshots:'爆头击杀',damage:'伤害',adr:'回合均伤',kast:'贡献回合率',impact:'影响力',entry:'先锋开局',support:'支援',aim:'枪法',awp:'狙击',clutch:'残局',utility:'道具',consistency:'稳定性',aggression:'进攻倾向',rating:'模拟评分',kd:'击杀／死亡比',kpr:'每回合击杀',dpr:'每回合死亡',apr:'每回合助攻',sampleWeight:'史料样本权重'};
  const values=['kills','deaths','assists','damage','adr','kast'];
  const notes=[
    ['击杀／死亡／助攻','模拟记分板中的次数。'],
    ['爆头击杀','以爆头方式计入的击杀次数，不是百分比。'],
    ['回合均伤（ADR）','平均每回合造成的伤害。'],
    ['贡献回合率（KAST）','有击杀、助攻、存活或被补枪的回合占比。'],
    ['选手模型','影响离线模拟，不是官方选手评分，也不是历史赛场成绩。']
  ];
  function legend(){
    const d=el('details','major-sim-legend');
    d.append(el('summary','','如何读懂模拟指标'));
    const l=el('dl');
    for(const [k,v] of notes)l.append(el('dt','',k),el('dd','',v));
    d.append(l);return d;
  }
  function profile(player,model){
    if(!player||!model)return null;
    const card=el('section','major-sim-profile'),handle=player.handle||player.name||'';
    card.append(el('small','major-sim-label','赛事模拟 · 选手模型'),el('h4','',handle));
    const grid=el('dl','major-sim-skills');
    for(const [key,v] of Object.entries({...model,...model.rates})){
      if(!labels[key]||typeof v!=='number'||!Number.isFinite(v))continue;
      const cell=el('div');cell.append(el('dt','',labels[key]),el('dd','',fine(key==='sampleWeight'?v*100:v,key==='adr'||key==='kast'?1:key==='sampleWeight'||Number.isInteger(v)?0:2)+(['kast','sampleWeight'].includes(key)?'%':'')));grid.append(cell);
    }
    if(grid.children.length){
      card.append(grid);
      const rounds=model.observed?.rounds;
      card.append(el('p','major-sim-note',rounds?'参考 '+rounds+' 个真实回合；样本越小，模型越靠近赛事平均。':'缺少可用参考样本，暂用赛事平均作为模型基线。'));
    }
    else card.append(el('p','major-sim-note','该选手暂无可显示的模拟数值。'));
    return card;
  }
  function scoreText(score){return Array.isArray(score)&&score.length===2?score.map(s=>fine(s)).join(' : '):'—';}
  function rosterIndex(teams){
    const index=new Map();
    for(const team of Array.isArray(teams)?teams:[])for(const p of team?.players||[])index.set(p.handle,team.tag||team.name||'');
    return index;
  }
  function playerList(map){
    const raw=map?.players||map?.stats;
    if(Array.isArray(raw))return raw.filter(r=>r&&typeof (r.handle??r.name)==='string').map(r=>[r.handle??r.name,r]);
    return Object.entries(raw||{});
  }
  function tableFor(list,index,label){
    if(!list.length)return null;
    const shell=el('div','major-sim-scroll');shell.tabIndex=0;shell.setAttribute('role','region');shell.setAttribute('aria-label',label+'（可横向滚动）');
    const table=el('table','major-sim-table'),head=el('thead'),tr=el('tr'),body=el('tbody');
    for(const key of ['选手',...values.map(k=>labels[k])]){const th=el('th','',key);th.scope='col';tr.append(th);}
    head.append(tr);table.append(head,body);
    for(const [handle,p] of list){
      const row=el('tr'),name=el('th','',handle);name.scope='row';
      const club=index.get(handle);
      if(club)name.append(el('small','',club));
      row.append(name);
      for(const [i,key] of values.entries()){
        const v=Array.isArray(p)?p[i]:p?.[key];
        const text=fine(v,key==='adr'||key==='kast'?1:0);
        row.append(el('td','',text+(key==='kast'&&text!=='—'?'%':'')));
      }
      body.append(row);
    }
    shell.append(table);return shell;
  }
  function series(report,{teams=[]}={}){
    if(!report)return null;
    const box=el('details','major-sim-series');
    box.append(el('summary','','模拟比赛报告'),el('p','major-sim-label','赛事模拟／非真实赛果'));
    const index=rosterIndex(teams),maps=Array.isArray(report.maps)?report.maps:[];
    const seriesScore=report.score||[report.scoreA,report.scoreB];
    if(seriesScore.every(n=>typeof n==='number'))box.append(el('p','major-sim-score','系列赛 '+scoreText(seriesScore)));
    if(!maps.length)box.append(el('p','major-sim-note','这场比赛还没有可展示的模拟地图报告。'));
    for(const [i,map] of maps.entries()){
      const detail=el('details','major-sim-map');
      const label='第 '+(i+1)+' 局'+(map.name?' · '+map.name:'');
      detail.append(el('summary','',label+' · '+scoreText(map.score||[map.scoreA,map.scoreB])));
      const t=tableFor(playerList(map),index,label+'模拟选手数据');detail.append(t||el('p','major-sim-note','本局没有可显示的选手数值。'));
      box.append(detail);
    }
    const totals=tableFor(playerList(report),index,'系列赛累计模拟选手数据');
    if(totals){const total=el('details','major-sim-map');total.append(el('summary','','系列赛累计选手数据'),totals);box.append(total);}
    box.append(legend());return box;
  }
  return Object.freeze({profile,series,legend});
})();

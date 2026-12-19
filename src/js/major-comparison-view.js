/* Offline post-map comparison. AI figures are measured in the player's match, not generated later. */
const MajorComparisonView = (() => {
  const fields = [
    ['kills','击杀','完成的敌方击杀'],['deaths','阵亡','被淘汰的次数'],['assists','助攻','对目标造成至少 40 点有效伤害，由同队其他人完成击杀'],
    ['enemyDamage','对敌伤害','只算实际扣掉的敌方生命值；不算友伤、过量伤害或引爆伤害'],
    ['adr','回合均伤','对敌伤害 ÷ 已完成回合数']
  ];
  const n=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const num=(x,d=0)=>Number.isFinite(x)?x.toFixed(d):'—';
  const avg=rows=>rows.length?rows.reduce((sum,r)=>sum+r.adr,0)/rows.length:null;
  function view(records, {teamName,opponentName}={}){
    const section=n('section','major-comparison');
    section.tabIndex=-1;
    section.setAttribute('aria-label','我的赛后对比');
    const lead=n('header','major-review-intro');
    lead.append(n('span','major-review-kicker','DUST PROTOCOL / 赛后报告'),n('h3','','我的赛后对比'),
      n('p','','同一场、同一张图、同一口径。你的数据来自实际操作，其余九名 AI 的数据来自同局模拟，不是职业选手的真实比赛成绩。'));
    section.append(lead);
    if(!records.length){
      section.append(n('p','major-review-empty','完成一张 Major 地图后，这里会记录你、队友和对手的表现。提前退出的地图不计。'));
      return section;
    }
    const comparable=records.filter(r=>r.roster);
    if(comparable.length){
      const rounds=comparable.reduce((sum,r)=>sum+r.rounds,0);
      const damage=comparable.reduce((sum,r)=>sum+r.roster.find(a=>a.human).enemyDamage,0);
      const strip=n('div','major-review-career');
      strip.append(n('b','','存档总览'),n('span','',records.length+' 张已完成地图'),
        n('span','',comparable.length+' 张可对比 · '+rounds+' 回合 · 你的回合均伤 '+num(damage/rounds,1)));
      section.append(strip);
    }
    const maps=[...records].reverse(),toolbar=n('label','major-review-picker','选择已完成的地图');
    const select=n('select');toolbar.append(select);
    maps.forEach((r,i)=>{
      const v=n('option','',(r.won?'胜':'负')+' · '+(opponentName?.(r.opponent)||r.opponent)+' · 第 '+(r.mapIndex+1)+' 图 · '+(r.score?.join(' : ')||'未记录比分'));
      v.value=String(i);select.append(v);
    });
    const stage=n('div','major-review-body');
    section.append(toolbar,stage);
    function render(){
      stage.replaceChildren();
      const r=maps[Number(select.value)]||maps[0],opp=opponentName?.(r.opponent)||r.opponent,score=r.score?.join(' : ')||'—';
      const scorebar=n('div','major-review-score '+(r.won?'review-won':'review-lost'));
      scorebar.append(n('b','',r.won?'胜利':'失利'),n('strong','', (teamName||'我方')+'  '+score+'  '+opp),n('span','',r.rounds==null?'旧存档 · 仅胜负':r.rounds+' 回合'));
      stage.append(scorebar);
      if(r.legacyOutcomeOnly){
        stage.append(n('p','major-review-empty','已读到旧存档里的胜负。原版本未记录这张图的回合比分、个人数据或同局 AI 数据，因此不计入场均统计。'));
        return;
      }
      if(!r.roster){
        stage.append(n('p','major-review-empty','旧版只保存了你的个人成绩，没有记录同局 AI。这里保留已有数据，不补造对比。'),
          n('p','','击杀 '+r.kills+' · 阵亡 '+r.deaths+' · 助攻 '+r.assists+' · 已存总伤害 '+r.damage));
        return;
      }
      const rows=r.roster.map(a=>({...a,adr:a.enemyDamage/r.rounds}));
      const me=rows.find(a=>a.human),allies=rows.filter(a=>a.side==='own'&&!a.human),others=rows.filter(a=>a.side==='opponent');
      const rank=1+rows.filter(a=>a.enemyDamage>me.enemyDamage).length;
      const tied=rows.filter(a=>a.enemyDamage===me.enemyDamage).length>1;
      const cards=n('div','major-review-metrics');
      for(const [label,v,detail] of [
        ['你的回合均伤',num(me.adr,1),(tied?'并列':'')+'全场第 '+rank+' / '+rows.length],
        ['队友平均',num(avg(allies),1),'仅 4 位 AI 队友，不含你'],
        ['对手平均',num(avg(others),1),'5 位 AI 对手']
      ]){
        const card=n('article','major-review-metric');card.append(n('span','',label),n('strong','',v),n('small','',detail));cards.append(card);
      }
      stage.append(cards);
      const notes=n('details','major-review-legend'),dl=n('dl');
      notes.append(n('summary','','怎么看这些数字？'));
      for(const [,label,detail] of fields)dl.append(n('dt','',label),n('dd','',detail));
      notes.append(dl);stage.append(notes);
      const sc=n('div','major-review-scroll');
      sc.tabIndex=0;sc.setAttribute('role','region');sc.setAttribute('aria-label','对局数据表，可横向滚动');
      const table=n('table','major-review-table'),head=n('thead'),tr=n('tr'),body=n('tbody');
      const caption=n('caption','','本场 10 人数据 · 点击列名排序');
      table.append(caption,head,body);head.append(tr);
      const name=n('th','','选手 / 来源');name.scope='col';tr.append(name);
      const status=n('span','major-archive-sr');status.setAttribute('role','status');
      let sort=null,reverse=false;
      const headings=[];
      for(const [id,label] of fields){
        const th=n('th'),button=n('button','',label);
        th.scope='col';button.type='button';th.append(button);tr.append(th);headings.push([id,th]);
        button.addEventListener('click',()=>{
          reverse=sort===id?!reverse:id!=='deaths';sort=id;drawRows();
          status.textContent='已按'+label+(reverse?'从高到低':'从低到高')+'排列';
        });
      }
      function drawRows(){
        for(const [id,cell] of headings)if(id===sort)cell.setAttribute('aria-sort',reverse?'descending':'ascending');else cell.removeAttribute('aria-sort');
        const list=[...rows].sort((a,b)=>(sort?(reverse?b[sort]-a[sort]:a[sort]-b[sort]):0)||
          Number(a.side==='opponent')-Number(b.side==='opponent')||Number(b.human)-Number(a.human)||b.enemyDamage-a.enemyDamage||a.handle.localeCompare(b.handle));
        body.replaceChildren();
        for(const row of list){
          const line=n('tr',row.human?'is-player':row.side==='opponent'?'is-opponent':'is-ally');
          const person=n('th','',row.handle);
          person.scope='row';
          person.append(n('small','',row.human?'你 · 实打':row.side==='opponent'?'对手 · 模拟 AI':'队友 · 模拟 AI'));
          line.append(person);
          for(const [id] of fields)line.append(n('td','',num(row[id],id==='adr'?1:0)));
          body.append(line);
        }
      }
      drawRows();sc.append(table);stage.append(sc,status);
    }
    select.addEventListener('change',render);render();
    return section;
  }
  return Object.freeze({view});
})();

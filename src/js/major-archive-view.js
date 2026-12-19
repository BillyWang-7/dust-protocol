/* Read-only historical player tables. No simulated or official award data. */
const MajorArchiveView = (() => {
  const columns = [
    ['选手', '', '比赛记录中的选手名称。'],
    ['击杀', 'K', '击败对手的次数。'],
    ['死亡', 'D', '被淘汰的次数。'],
    ['助攻', 'A', '协助完成击杀的次数。'],
    ['爆头击杀', 'HS', '以爆头完成的击杀次数，不是爆头率。'],
    ['回合均伤', 'ADR', '平均每回合造成的伤害。'],
    ['贡献回合率', 'KAST', '有击杀、助攻、存活或被队友补枪的回合比例；同一回合只计一次。']
  ];
  const el = (tag, cls, value) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value != null) n.textContent = value;
    return n;
  };
  const valid = n => typeof n === 'number' && Number.isFinite(n);
  function legend() {
    const panel = el('details','major-archive-legend');
    panel.append(el('summary','','如何读懂选手数据'));
    const dl = el('dl');
    for (const [label, acronym, note] of columns.slice(1)) {
      dl.append(el('dt','',label+'（'+acronym+'）'),el('dd','',note));
    }
    panel.append(dl);
    return panel;
  }
  function mapDetails(entry, {teams=[]}={}) {
    const rows = Object.entries(entry?.players || {}).filter(([,v]) => Array.isArray(v));
    if (!rows.length) return null;
    const groups = new Map();
    if (Array.isArray(teams)) teams.forEach((team,i) => {
      if (!Array.isArray(team?.players)) return;
      for (const p of team.players) if (typeof p?.handle === 'string') groups.set(p.handle,{order:i, name:team.tag||team.name||''});
    });
    const stats = el('details','hub-map-players major-archive-map');
    stats.append(el('summary','','选手数据 · '+rows.length+' 人'+(valid(entry.rounds)?' · '+entry.rounds+' 回合':'')));
    const scroll = el('div','major-archive-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role','region');
    scroll.setAttribute('aria-label','地图选手数据（可横向滚动）');
    const table = el('table','major-archive-table'), header = el('thead'), heading = el('tr'), body = el('tbody');
    const sortStatus = el('span','major-archive-sr');
    sortStatus.setAttribute('role','status');
    table.append(el('caption','major-archive-sr','真实比赛选手数据。选择列标题排序，缺项不计入排名。'));
    let sortColumn = -1, descending = false;
    const peak = Math.max(-Infinity,...rows.map(([,v])=>valid(v[4])?v[4]:-Infinity));
    const base = ([a],[b]) => (groups.get(a)?.order??Infinity)-(groups.get(b)?.order??Infinity) || a.localeCompare(b);
    const heads = [];
    function render(announce=false) {
      [...heads].forEach((h,i) => i===sortColumn ? h.setAttribute('aria-sort', descending?'descending':'ascending') : h.removeAttribute('aria-sort'));
      if (announce) sortStatus.textContent = '已按'+columns[sortColumn][0]+(descending?'降序':'升序')+'排列';
      const sorted = [...rows].sort((a,b) => {
        if (sortColumn < 0) return base(a,b);
        if (sortColumn === 0) return (descending?-1:1)*a[0].localeCompare(b[0]);
        const x=a[1][sortColumn-1],y=b[1][sortColumn-1];
        if (valid(x)!==valid(y)) return valid(x)?-1:1;
        return (valid(x)&&valid(y)?(descending?y-x:x-y):0)||base(a,b);
      });
      body.replaceChildren();
      for (const [handle,v] of sorted) {
        const group=groups.get(handle);
        const tr=el('tr',group?.order===0?'archive-team-a':group?.order===1?'archive-team-b':'');
        const player=el('th','',handle);player.scope='row';
        if(group?.name)player.append(el('small','archive-club',group.name));
        tr.append(player);
        for(let i=0;i<6;i++){
          const raw=v[i];
          const marked=i===4&&valid(raw)&&raw===peak;
          const cell=el('td',marked?'archive-leader':'',!valid(raw)?'—':i===4?raw.toFixed(1):i===5?raw.toFixed(1)+'%':String(raw));
          if(marked)cell.append(el('span','major-archive-sr',' · 本图已收录选手最高回合均伤'));
          tr.append(cell);
        }
        body.append(tr);
      }
    }
    columns.forEach(([label,acro,note],i)=>{
      const th=el('th');th.scope='col';heads.push(th);
      const button=el('button','',label);button.type='button';button.title=note;
      if(acro)button.append(el('small','',acro));
      button.addEventListener('click',()=>{descending=sortColumn===i?!descending:i>0;sortColumn=i;render(true);});
      th.append(button);heading.append(th);
    });
    header.append(heading);table.append(header,body);scroll.append(table);stats.append(scroll,sortStatus);render();
    return stats;
  }
  return Object.freeze({legend,mapDetails});
})();

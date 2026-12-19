// Local career only: historical professional data is in a separate read-only archive.
const MajorPerformance=(()=>{
  const keys=['kills','deaths','assists','damage','shots','hits','headshots','plants','defuses'];
  const count=(value,cap=2000000)=>Number.isFinite(value)?Math.min(cap,Math.max(0,Math.round(value))):0;
  const safeScore=score=>Array.isArray(score)&&score.length===2?score.map(x=>count(x,1000)):null;
  const validBottom=r=>r&&typeof r.token==='string'&&r.token.length<=220&&typeof r.opponent==='string'&&r.opponent.length<=90&&
    Number.isSafeInteger(r.rounds)&&r.rounds>0&&r.rounds<=1000&&keys.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=2000000);
  const matchKeys=['kills','deaths','assists','enemyDamage'];
  function roster(rows){
    if(!Array.isArray(rows)||rows.length!==10)return null;
    const handles=new Set(),out=[];
    for(const row of rows){
      if(!row||typeof row.handle!=='string'||!row.handle||row.handle.length>90||handles.has(row.handle)||
         !['own','opponent'].includes(row.side)||typeof row.human!=='boolean'||
         !matchKeys.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0&&row[k]<=2000000))return null;
      handles.add(row.handle);
      const clean={handle:row.handle,side:row.side,human:row.human};
      for(const k of matchKeys)clean[k]=row[k];
      out.push(clean);
    }
    return out.filter(r=>r.side==='own').length===5&&out.filter(r=>r.human).length===1&&out.some(r=>r.human&&r.side==='own')?out:null;
  }
  function record(campaign,match,stats,meta={}){
    if(!campaign||!match||!stats||typeof match.token!=='string'||!match.token||typeof match.other!=='string')return false;
    const records=Array.isArray(campaign.playerPerformance)?campaign.playerPerformance.filter(validBottom):[];
    if(records.some(r=>r.token===match.token))return false;
    const row={token:match.token,opponent:match.other,stage:count(match.stage,4),round:count(match.round,100),
      mapIndex:count(match.mapIndex,20),score:safeScore(meta.score),won:!!meta.won,rounds:count(meta.rounds,1000)};
    for(const k of keys)row[k]=count(stats[k]);
    if(!validBottom(row))return false;
    const field=roster(meta.roster);
    if(field&&field.some(r=>r.human&&r.handle===match.handle&&['kills','deaths','assists'].every(k=>r[k]===row[k])))row.roster=field;
    campaign.playerPerformance=records.concat(row).slice(-200);
    return true;
  }
  const ratio=(num,den)=>den>0?Math.round(num/den*100)/100:null;
  function summary(campaign){
    const records=Array.isArray(campaign?.playerPerformance)?campaign.playerPerformance.filter(validBottom).slice(-200):[];
    const o={maps:records.length,rounds:records.length?0:null,adr:null,kd:null,records:records.map(x=>({...x,score:safeScore(x.score),roster:roster(x.roster)}))};
    for(const k of keys)o[k]=records.length?0:null;
    for(const r of records){o.rounds+=r.rounds;for(const k of keys)o[k]+=r[k];}
    if(records.length){o.adr=ratio(o.damage,o.rounds);o.kd=ratio(o.kills,o.deaths);}
    return o;
  }
  function allPlayedMaps(campaign){
    const measured=summary(campaign).records;
    const state=campaign?.state,club=campaign?.teamId;
    if(!club||!Array.isArray(state?.matches))return measured;
    const byToken=new Map(measured.map(r=>[r.token,r]));
    const played=[];
    for(const m of state.matches){
      if(!m||typeof m.id!=='string'||(m.teamA!==club&&m.teamB!==club)||!Array.isArray(m.maps))continue;
      const other=m.teamA===club?m.teamB:m.teamA;
      for(const [index,map] of m.maps.entries()){
        if(!map||![club,other].includes(map.winner))continue;
        const token=state.seed+':'+club+':'+m.id+':'+index;
        const stored=byToken.get(token);
        if(stored){played.push(stored);byToken.delete(token);}
        else played.push({token,opponent:other,stage:m.stage,round:m.round,mapIndex:index,
          won:map.winner===club,score:null,rounds:null,roster:null,legacyOutcomeOnly:true});
      }
    }
    return played.concat([...byToken.values()]).slice(-200);
  }
  return Object.freeze({record,summary,allPlayedMaps});
})();

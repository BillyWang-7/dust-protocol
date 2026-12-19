// Local career only: historical professional data is in a separate read-only archive.
const MajorPerformance=(()=>{
  const keys=['kills','deaths','assists','damage','shots','hits','headshots','plants','defuses'];
  const count=(value,cap=2000000)=>Number.isFinite(value)?Math.min(cap,Math.max(0,Math.round(value))):0;
  const safeScore=score=>Array.isArray(score)&&score.length===2?score.map(x=>count(x,1000)):null;
  const validBottom=r=>r&&typeof r.token==='string'&&r.token.length<=220&&typeof r.opponent==='string'&&r.opponent.length<=90&&
    Number.isSafeInteger(r.rounds)&&r.rounds>0&&r.rounds<=1000&&keys.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=2000000);
  function record(campaign,match,stats,meta={}){
    if(!campaign||!match||!stats||typeof match.token!=='string'||!match.token||typeof match.other!=='string')return false;
    const records=Array.isArray(campaign.playerPerformance)?campaign.playerPerformance.filter(validBottom):[];
    if(records.some(r=>r.token===match.token))return false;
    const row={token:match.token,opponent:match.other,stage:count(match.stage,4),round:count(match.round,100),
      mapIndex:count(match.mapIndex,20),score:safeScore(meta.score),won:!!meta.won,rounds:count(meta.rounds,1000)};
    for(const k of keys)row[k]=count(stats[k]);
    if(!validBottom(row))return false;
    campaign.playerPerformance=records.concat(row).slice(-200);
    return true;
  }
  const ratio=(num,den)=>den>0?Math.round(num/den*100)/100:null;
  function summary(campaign){
    const records=Array.isArray(campaign?.playerPerformance)?campaign.playerPerformance.filter(validBottom).slice(-200):[];
    const o={maps:records.length,rounds:records.length?0:null,adr:null,kd:null,records:records.map(x=>({...x,score:safeScore(x.score)}))};
    for(const k of keys)o[k]=records.length?0:null;
    for(const r of records){o.rounds+=r.rounds;for(const k of keys)o[k]+=r[k];}
    if(records.length){o.adr=ratio(o.damage,o.rounds);o.kd=ratio(o.kills,o.deaths);}
    return o;
  }
  return Object.freeze({record,summary});
})();

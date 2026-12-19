// Offline Major career: simulated series, real player map results, plain JSON state.
// Valve format/seeding reference: https://github.com/ValveSoftware/counter-strike_rules_and_regs/blob/main/major-supplemental-rulebook.md
// DUST edition: Stage 3 all BO3 and grand final BO5; no third-place match.
const MajorEngine = (() => {
  const original=Object.freeze(Array.from({length:32},(_,i)=>Object.freeze({
    id:'seed'+(i+1),name:'Seed '+(i+1),seed:i+1,stage:i<8?3:i<16?2:1
  })));
  const getTeams=()=>typeof MAJOR_ROSTERS!=='undefined'?MAJOR_ROSTERS:original;
  const maps=Object.freeze([{id:'dust',name:'DUST PROTOCOL'}]);
  const rank=t=>Number(t.seed ?? t.rank);
  const entry=t=>Number(t.stage ?? t.entryStage ?? t.startStage ?? t.invitedStage ?? (rank(t)<=8?3:rank(t)<=16?2:1));
  const find=(s,id)=>s.teams.find(t=>t.id===id);
  function hash(...parts){
    const str=parts.join('|');
    let h=2166136261;
    for(let i=0;i<str.length;i++) h=Math.imul(h^str.charCodeAt(i),16777619);
    h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function standings(s,stage=s.stage){
    const st=s.stages[stage];
    if(!st)return [];
    return st.rows.map(t=>({
      id:t.id,seed:t.seed,wins:t.wins,losses:t.losses,
      buchholz:t.opponents.reduce((sum,id)=>{
        const r=st.rows.find(r=>r.id===id);
        return sum+r.wins-r.losses;
      },0),status:t.wins===3?'advanced':t.losses===3?'eliminated':'active'
    })).sort((a,b)=>b.wins-a.wins||a.losses-b.losses||b.buchholz-a.buchholz||a.seed-b.seed);
  }
  function beginStage(s,n,qualified=[]){
    const seeded=s.teams.filter(t=>t.stage===n).map(t=>t.id).concat(qualified);
    s.stage=n;s.round=0;
    s.stages[n]={rows:seeded.map((id,i)=>({id,seed:i+1,wins:0,losses:0,opponents:[]})),rounds:0};
  }
  const late=[
    [16,25,34],[16,24,35],[15,26,34],[15,24,36],[14,26,35],[14,25,36],
    [16,23,45],[15,23,46],[13,26,45],[13,25,46],[14,23,56],[13,24,56],
    [12,36,45],[12,35,46],[12,34,56]
  ];
  function swissPairs(ids,repeated,lateRound){
    if(lateRound && ids.length===6){
      let best=null,min=4;
      for(const p of late){
        const pairs=p.map(x=>[ids[Math.floor(x/10)-1],ids[x%10-1]]);
        const count=pairs.filter(([a,b])=>repeated(a,b)).length;
        if(count<min){best=pairs;min=count;}
        if(!count)break;
      }
      return best;
    }
    // Small memoized exact search: prefer high vs low, prioritizing no repeats.
    const memo=new Map();
    function solve(mask){
      if(!mask)return {penalty:0,pairs:[]};
      if(memo.has(mask))return memo.get(mask);
      let i=0;while(!(mask&(1<<i)))i++;
      let best=null;
      for(let j=ids.length-1;j>i;j--){
        if(!(mask&(1<<j)))continue;
        const tail=solve(mask^(1<<i)^(1<<j)), a=ids[i],b=ids[j];
        const score=Number(repeated(a,b))+tail.penalty;
        if(!best||score<best.penalty)best={penalty:score,pairs:[[a,b],...tail.pairs]};
        if(!score)break;
      }
      memo.set(mask,best);return best;
    }
    return solve((1<<ids.length)-1).pairs;
  }
  function addMatch(s,teamA,teamB,bestOf,phase){
    const id='s'+s.stage+'r'+s.round+'m'+(s.matches.length+1);
    const m={id,stage:s.stage,round:s.round,phase,teamA,teamB,bestOf,score:[0,0],maps:[],winner:null};
    s.matches.push(m);return m;
  }
  function swissRound(s){
    const st=s.stages[s.stage], rows=standings(s), byId=id=>st.rows.find(t=>t.id===id);
    s.round=++st.rounds;
    let pairs=[];
    if(s.round===1)pairs=rows.slice(0,8).map((t,i)=>[t.id,rows[i+8].id]);
    else{
      const buckets={};
      for(const t of rows) if(t.wins<3&&t.losses<3) (buckets[t.wins+':'+t.losses]??=[]).push(t.id);
      for(const ids of Object.values(buckets))pairs.push(...swissPairs(ids,(a,b)=>byId(a).opponents.includes(b),s.round>=4));
    }
    for(const [a,b] of pairs){
      const r=byId(a), bo=s.stage===3||r.wins===2||r.losses===2?3:1;
      addMatch(s,a,b,bo,'swiss');
    }
  }
  function schedule(s){
    if(s.stage<=3){
      const st=s.stages[s.stage];
      if(st.rounds<5){swissRound(s);return;}
      const qualified=standings(s).filter(t=>t.wins===3).map(t=>t.id);
      if(s.stage<3){beginStage(s,s.stage+1,qualified);swissRound(s);return;}
      s.stage=4;s.round=1;s.playoffSeeds=qualified;
      for(const [a,b] of [[0,7],[3,4],[1,6],[2,5]])addMatch(s,qualified[a],qualified[b],3,'qf');
      return;
    }
    const latest=s.matches.filter(m=>m.stage===4&&m.round===s.round).map(m=>m.winner);
    if(s.round===3){s.champion=latest[0];s.complete=true;return;}
    s.round++;
    for(let i=0;i<latest.length;i+=2)addMatch(s,latest[i],latest[i+1],s.round===3?5:3,s.round===3?'final':'sf');
  }
  function result(s,m,index){
    m.score[index]++;
    m.maps.push({index:m.maps.length,mapId:'dust',winner:index?m.teamB:m.teamA});
    if(m.score[index]<(m.bestOf+1)/2)return;
    const winner=index?m.teamB:m.teamA,loser=index?m.teamA:m.teamB;
    m.winner=winner;s.history.push(m.id);
    if(m.stage<=3){
      const rows=s.stages[m.stage].rows;
      const w=rows.find(t=>t.id===winner),l=rows.find(t=>t.id===loser);
      w.wins++;w.opponents.push(loser); l.losses++;l.opponents.push(winner);
      if(loser===s.teamId&&l.losses===3){s.status='eliminated';s.finish='stage'+m.stage;}
    }else if(loser===s.teamId){
      s.status='eliminated';s.finish=m.phase;
    }else if(winner===s.teamId&&m.phase==='final'){
      s.status='champion';s.finish='final';
    }
  }
  function makeView(s,m){
    const i=m.teamA===s.teamId?0:1,j=1-i, mapIndex=m.maps.length;
    return {id:m.id,mapIndex,token:s.seed+':'+s.teamId+':'+m.id+':'+mapIndex,stage:m.stage,round:m.round,phase:m.phase,
      teamA:m.teamA,teamB:m.teamB,opponent:i?m.teamA:m.teamB,bestOf:m.bestOf,score:m.score.slice(),
      playerScore:m.score[i],opponentScore:m.score[j],mapId:'dust',
      startingSide:hash(s.seed,m.id,mapIndex,'side')<0.5?'CT':'T'};
  }
  function current(s){
    if(s.status!=='active')return null;
    const m=s.matches.find(x=>!x.winner&&(x.teamA===s.teamId||x.teamB===s.teamId));
    return m?makeView(s,m):null;
  }
  function advance(s){
    let spins=0;
    while(!s.complete && spins++<250){
      // Simulate every other match in this round, independent of the user's map retries.
      const waiting=s.matches.filter(x=>!x.winner);
      for(const m of waiting){
        if(s.status==='active'&&(m.teamA===s.teamId||m.teamB===s.teamId))continue;
        if(!m.maps.length&&typeof MajorSim!=='undefined'){
          const report=MajorSim.series({seed:s.seed+':'+m.id,teamA:m.teamA,teamB:m.teamB,bestOf:m.bestOf});
          if(report?.maps?.length){
            m.simulation=report;
            for(const map of report.maps)result(s,m,map.scoreA>map.scoreB?0:1);
            continue;
          }
        }
        const a=find(s,m.teamA),b=find(s,m.teamB),bias=Math.max(-0.24,Math.min(0.24,((a.stage-b.stage)*8+b.seed-a.seed)*0.0065));
        while(!m.winner)result(s,m,hash(s.seed,m.id,m.maps.length,'simulate')<0.5+bias?0:1);
      }
      const next=current(s);
      if(next)return next;
      schedule(s);
    }
    if(!s.complete)throw Error('Major scheduler failed to reach a map or terminal state');
    return null;
  }
  function playMap(s,won,token){
    if(typeof won!=='boolean')return false;
    const c=current(s);
    if(!c||token!==c.token)return false;
    const m=s.matches.find(x=>x.id===c.id);
    const playerIndex=m.teamA===s.teamId?0:1;
    result(s,m,won?playerIndex:1-playerIndex);
    advance(s);
    return true;
  }
  function create({teamId,seed=1,teams=getTeams()}={}){
    const sorted=teams.map(t=>({id:t.id,seed:rank(t),stage:entry(t)})).sort((a,b)=>a.seed-b.seed || a.id.localeCompare(b.id));
    if(sorted.length!==32||new Set(sorted.map(t=>t.id)).size!==32||
        sorted.some(t=>typeof t.id!=='string'||!Number.isFinite(t.seed))||
        [16,8,8].some((n,i)=>sorted.filter(t=>t.stage===i+1).length!==n))throw Error('Invalid Major invite roster');
    const id=teamId??sorted.find(t=>t.stage===1).id;
    if(!sorted.some(t=>t.id===id))throw Error('Unknown Major team');
    const s={version:1,seed:String(seed),teamId:id,teams:sorted,stage:1,round:0,status:'active',finish:null,
      complete:false,champion:null,stages:{},matches:[],history:[],playoffSeeds:[]};
    beginStage(s,1);advance(s);return s;
  }
  return Object.freeze({create,current,playMap,advance,standings,maps,get teams(){return getTeams();}});
})();

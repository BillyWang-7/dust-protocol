// Offline statistical model. Historical references are not campaign results.
const MajorSim = (() => {
  const baseline={adr:75,kd:1,kast:72,kpr:.68,dpr:.68,apr:.22};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const teams=new Map(MAJOR_ROSTERS.map(x=>[x.id,x]));
  const reference=new Map(Object.entries(MAJOR_PLAYER_STATS).map(([h,r])=>[r.team+'/'+h.toLowerCase(),r]));
  function profile(teamId,handle){
    const canonical=teams.get(teamId)?.players.find(p=>p.handle.toLowerCase()===String(handle).toLowerCase())?.handle;
    if(!canonical)return null;
    const observed=reference.get(teamId+'/'+canonical.toLowerCase())||null;
    const n=observed?.rounds||0, sampleWeight=n/(n+160);
    const estimates={adr:observed?.adr,kd:observed?.deaths?observed.kills/observed.deaths:null,
      kast:observed?.kast,kpr:n?observed.kills/n:null,dpr:n?observed.deaths/n:null,apr:n?observed.assists/n:null};
    const rates=Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,Number.isFinite(estimates[k])?v+(estimates[k]-v)*sampleWeight:v]));
    const rating=clamp(1+(rates.adr-75)*.006+(rates.kd-1)*.37+(rates.kast-72)*.007,.65,1.45);
    return {teamId,handle:canonical,observed:observed?{...observed}:null,sampleWeight,rating,
      role:typeof MajorStyles!=='undefined'?MajorStyles.get(teamId,canonical)?.role||null:null,rates};
  }
  function generator(...parts){
    let x=2166136261;
    for(const c of JSON.stringify(parts)){x=Math.imul(x^c.charCodeAt(0),16777619);}
    return ()=>{x=(x+0x6d2b79f5)|0;let y=Math.imul(x^(x>>>15),1|x);y^=y+Math.imul(y^(y>>>7),61|y);return ((y^(y>>>14))>>>0)/4294967296;};
  }
  function pick(items, weight, rng) {
    let v=rng()*items.reduce((sum,x)=>sum+weight(x),0);
    for(const item of items){v-=weight(item);if(v<0)return item;}
    return items.at(-1);
  }
  function drawRounds(a,b,rng,terminal=false){
    const end=terminal?(a>b?0:1):null,list=Array(a-(end===0?1:0)).fill(0).concat(Array(b-(end===1?1:0)).fill(1));
    for(let i=list.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    if(terminal)list.push(end);
    return list;
  }
  function hydrate(score,rng){
    if(!Array.isArray(score)||score.length!==2||score.some(x=>!Number.isInteger(x)||x<0||x>200)||score[0]===score[1])throw Error('Invalid Major map score');
    const [a,b]=score, high=Math.max(a,b),low=Math.min(a,b),win=a>b?0:1;
    if(high===13&&low<=11)return drawRounds(a,b,rng,true);
    const extra=high-16, start=12+extra;
    if(extra<0||extra%3||low<start||low>start+2)throw Error('Invalid MR12/OT score');
    let rounds=drawRounds(12,12,rng);
    for(let i=0;i<extra;i+=3)rounds.push(...drawRounds(3,3,rng));
    const loss=low-start;
    rounds.push(...drawRounds(win?loss:4,win?4:loss,rng,true));
    return rounds;
  }
  function row(p){return {teamId:p.teamId,handle:p.handle,kills:0,deaths:0,assists:0,damage:0,eliminationDamage:0,kastRounds:0,rounds:0};}
  function summarize(r){return {...r,adr:r.rounds?+(r.damage/r.rounds).toFixed(1):0,kast:r.rounds?+(100*r.kastRounds/r.rounds).toFixed(1):0,kd:r.deaths?+(r.kills/r.deaths).toFixed(2):null};}
  function materialize(rounds,profiles,rng) {
    const all=profiles.flat(),out=all.map(row);
    for(const winner of rounds){
      const live=[profiles[0].map((_,i)=>i),profiles[1].map((_,i)=>i+5)];
      const kast=new Set(),killerByVictim=new Map(),killers=new Set();
      const loser=1-winner, wonLoss=Math.floor(rng()*5), lostLoss=rng()<.68?5:2+Math.floor(rng()*3);
      const remaining=winner===0?[wonLoss,lostLoss]:[lostLoss,wonLoss];
      function elimination(side){
        const victim=pick(live[side],i=>Math.max(.25,all[i].rates.dpr)+(['entry','opening','frontIgl'].includes(all[i].role)?.035:0),rng);
        const killer=pick(live[1-side],i=>Math.max(.25,all[i].rates.kpr),rng);
        const co=live[1-side].filter(i=>i!==killer);
        live[side].splice(live[side].indexOf(victim),1);
        const traded=killerByVictim.get(victim);
        if(traded!==undefined)kast.add(traded);
        killerByVictim.set(killer,victim);
        out[victim].deaths++;out[killer].kills++;killers.add(killer);kast.add(killer);
        if(co.length&&rng()<.31+.11*all[killer].rates.apr){
          const assist=pick(co,i=>Math.max(.08,all[i].rates.apr)+(String(all[i].role).toLowerCase().includes('support')?.035:0),rng);
          const assistedDamage=40+Math.floor(rng()*20);
          out[assist].assists++;out[assist].damage+=assistedDamage;out[assist].eliminationDamage+=assistedDamage;
          out[killer].damage+=100-assistedDamage;out[killer].eliminationDamage+=100-assistedDamage;kast.add(assist);
        }else{out[killer].damage+=100;out[killer].eliminationDamage+=100;}
      }
      // Keep each side armed until the decisive event; the winning side always has a survivor.
      while(remaining[0]+remaining[1]){
        const side=remaining[loser]>1&&remaining[winner]>0?(rng()<.47?winner:loser):remaining[winner]>0?winner:loser;
        elimination(side);remaining[side]--;
      }
      for(const i of [...live[0],...live[1]])kast.add(i);
      for(let i=0;i<10;i++){
        out[i].rounds++;
        if(kast.has(i))out[i].kastRounds++;
        if(!killers.has(i)&&rng()<.49)out[i].damage+=Math.round(rng()*all[i].rates.adr*.8);
      }
    }
    return out;
  }
  function playMap(profiles,rng){
    const strength=side=>side.reduce((v,p)=>v+p.rating,0)/side.length;
    const edge=clamp((strength(profiles[0])-strength(profiles[1]))*.55,-.21,.21);
    const volatility=(rng()-.5)*.08, initial=rng()<.5?1:-1;
    const score=[0,0],rounds=[];
    const tick=side=>{const winner=rng()<clamp(.50+edge+volatility+side*.025,.25,.75)?0:1;score[winner]++;rounds.push(winner);};
    for(let i=0;i<24&&score[0]<13&&score[1]<13;i++)tick(i<12?initial:-initial);
    for(let ot=0;score[0]===score[1];ot++){
      const goal=score[0]+4;
      for(let i=0;i<6&&score[0]<goal&&score[1]<goal;i++)tick(i<3?-initial:initial);
    }
    return {score,rounds};
  }
  function series({seed=0,teamA,teamB,bestOf,scores,winners}={}){
    if(!teams.has(teamA)||!teams.has(teamB))return null;
    if(teamA===teamB||![1,3,5].includes(bestOf))throw Error('Invalid Major series');
    if(scores!==undefined&&(!Array.isArray(scores)||scores.length>bestOf))throw Error('Invalid Major score list');
    if(winners!==undefined&&(scores!==undefined||!Array.isArray(winners)||winners.length>bestOf||winners.some(w=>w!==teamA&&w!==teamB)))throw Error('Invalid Major winner list');
    const profiles=[teamA,teamB].map(id=>teams.get(id).players.map(p=>profile(id,p.handle)));
    if(profiles.some(p=>p.length!==5||p.some(x=>!x)))throw Error('Invalid Major roster');
    const wins=[0,0],target=(bestOf+1)/2,maps=[],totals=profiles.flat().map(row);
    const rng=generator(seed,teamA,teamB,bestOf);
    while(wins[0]<target&&wins[1]<target){
      const slot=maps.length;
      if(scores&&slot>=scores.length)throw Error('Incomplete Major score list');
      let m;
      if(scores){const rounds=hydrate(scores[slot],rng);m={score:scores[slot].slice(),rounds};}
      else if(winners){
        if(slot>=winners.length)throw Error('Incomplete Major winner list');
        const want=winners[slot]===teamA;
        for(let i=0;i<64;i++){
          const model=playMap(profiles,rng);
          if((model.score[0]>model.score[1])===want){m=model;break;}
        }
        if(!m){
          const score=want?[13,10]:[10,13];
          m={score,rounds:hydrate(score,rng)};
        }
      }else m=playMap(profiles,rng);
      const winner=m.score[0]>m.score[1]?0:1;
      wins[winner]++;
      const per=materialize(m.rounds,profiles,rng);
      per.forEach((p,i)=>{for(const k of ['kills','deaths','assists','damage','eliminationDamage','kastRounds','rounds'])totals[i][k]+=p[k];});
      maps.push({index:slot,score:m.score,scoreA:m.score[0],scoreB:m.score[1],winner:winner?teamB:teamA,roundWinners:m.rounds.map(i=>i?teamB:teamA),players:per.map(summarize)});
    }
    if((scores||winners)&&(scores||winners).length!==maps.length)throw Error('Extra maps after Major series concluded');
    return {winner:wins[1]>wins[0]?teamB:teamA,score:wins,scoreA:wins[0],scoreB:wins[1],maps,players:totals.map(summarize),simulated:true,regenerated:!!(scores||winners)};
  }
  return Object.freeze({profile,series});
})();

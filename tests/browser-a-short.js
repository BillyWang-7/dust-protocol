(() => {
  const d=__DP,G=d.G,original=Math.random, runs=[];
  const insist=(x,label)=>{if(!x)throw Error(label);};
  try {
    for(const [seed,kind] of [[4321,'default'],[7651,'default'],[9767,'split']]){
      let rng=seed,startPlan=false;
      Math.random=()=>{if(startPlan){startPlan=false;return kind==='default'?.99:.55;}rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/4294967296;};
      d.quitToMenu();d.debug.start('T',false);
      G.tSite='A';G.lastTPlan=null;
      const t=d.bots.filter(b=>b.team==='T');
      d.bomb.carrier=t[0];d.bomb.state='carried';
      for(const bot of t)bot.buyStance='pistol';
      startPlan=true;d.beginLivePhase();
      insist(G.attackOrders.kind===kind,'seeded attack type differs');
      const assigned=G.attackOrders.roles.filter(r=>r.lane===1&&r.role!=='lurk'&&!r.fallback).map(r=>r.id);
      const long=G.attackOrders.roles.filter(r=>r.lane===0).map(r=>r.id);
      const traveled=new Map(),locations=new Map(),health=new Map();
      let firstSight=null,firstDamage=null;
      const begin=G.time,all=[d.player,...d.bots];
      for(const a of all)health.set(a,a.health);
      for(let i=0;i<39*30&&G.phase==='live';i++){
        d.stepSim(1/30);
        const sec=Math.round((G.time-begin)*100)/100;
        for(const bot of t) if(assigned.includes(bot.id)) {
          const {c,r}=d.worldToTile(bot.pos.x,bot.pos.z);
          const old=locations.get(bot.id);
          const point={sec,c,r,alive:bot.alive,state:bot.state,pathIdx:bot.pathIdx};
          if (!old || old.alive || bot.alive) locations.set(bot.id,point);
          if(bot.alive&&!traveled.has(bot.id)&&c>=37&&c<=39&&r>=15&&r<=20)traveled.set(bot.id,{sec,c,r});
        }
        if(!firstSight){
          const b=d.bots.find(b=>b.alive&&b.target?.alive&&b.target.team!==b.team);
          if(b){const {c,r}=d.worldToTile(b.pos.x,b.pos.z);firstSight={sec,team:b.team,c,r};}
        }
        if(firstDamage===null&&all.some(a=>a.health<health.get(a)))firstDamage=sec;
      }
      runs.push({seed,kind,assigned,long,reached:[...traveled],finalOrDeath:[...locations],firstSight,firstDamage});
    }
  }finally{Math.random=original;d.quitToMenu();}
  return {runs};
})()

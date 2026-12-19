(() => {
 const d=__DP,G=d.G,rows=[],rng=Math.random;
 const alive=()=>d.bots.filter(b=>b.alive);
 const tile=b=>{const t=d.worldToTile(b.pos.x,b.pos.z);return [t.c,t.r];};
 const shortMouth=b=>{const [c,r]=tile(b);return c>=37&&c<=41&&r>=14&&r<=20;};
 function health(){return d.bots.reduce((n,b)=>n+Math.max(0,b.health||0),0);}
 try{
  for(const seed of [0x259fa2e,0x513b071,0x37c31f4]){
   for(const site of ['A','B']){
    let s=seed,pickPlan=false;
    Math.random=()=>{if(pickPlan){pickPlan=false;return .99;}s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296;};
    d.startMatch({startingSide:'T',exhibition:true});
    G.tSite=site;G.lastTPlan=null;
    for(const bot of d.bots)if(bot.team==='T')bot.buyStance='pistol';
    d.bomb.carrier=d.bots.find(b=>b.team==='T');d.bomb.state='carried';
    pickPlan=true;d.beginLivePhase();
    if(G.attackOrders?.kind!=='default')throw Error('matrix did not pin the same default attack policy');
    const start=G.time, attacks=d.bots.filter(b=>b.team==='T'&&b.tacticalLane===1);
    const row={seed:seed>>>0,site,assigned:attacks.length,reached:0,sight:null,contactTile:null,targetTile:null,damage:null,plants:0,winner:null};
    const charged=new Set();const startingHealth=health();
    for(let i=0;i<2250;i++){
      d.stepSim(1/30);
      const t=Math.round((G.time-start)*100)/100;
      if(row.sight===null){
        const watcher=alive().find(b=>b.target?.alive&&!b.target.isMemory&&b.target.team!==b.team);
        if(watcher){row.sight=t;row.contactTile=tile(watcher);row.targetTile=tile(watcher.target);}
      }
      if(row.damage===null&&health()<startingHealth)row.damage=t;
      if(site==='A')for(const b of attacks)if(b.alive&&shortMouth(b))charged.add(b.id);
      if(G.phase==='planted')row.plants=1;
      if(G.phase==='roundEnd'){row.winner=G.roundEndWinner;break;}
    }
    row.reached=charged.size;rows.push(row);
   }
  }
 }finally{Math.random=rng;}
 return {rows,samples:rows.length};
})()

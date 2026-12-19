(() => {
 const d=__DP,G=d.G,original=Math.random,steps=[];
 let x=0x48192471;
 Math.random=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};
 try{
  d.startMatch({startingSide:"T",exhibition:true});
  let rounds=0,last='';const max=160000;const summary={plants:0,defuses:0,explosions:0,eliminations:0,time:0,halfChanges:0};
  let prevHalf=G.half;
  for(let i=0;i<max&&G.state==='playing';i++){
   if(G.phase==='buy' && G.round!==rounds){
    rounds=G.round;
    if(G.half!==prevHalf){summary.halfChanges++;prevHalf=G.half;}
    if(d.bots.length!==10||d.bots.filter(b=>b.team==="CT").length!==5||d.player.alive)throw Error("bad 5v5 exhibition roster");
    d.beginLivePhase();
   }
   d.stepSim(1/30);
   if(i%15===0&&d.bots.some(b=>!b.pos||![b.pos.x,b.pos.z,b.health,b.ammoMag,b.ammoReserve].every(Number.isFinite)))throw Error('non-finite bot state at tick '+i);
   const k=G.round+':'+G.phase;
   if(k!==last){
    if(G.phase==='planted')summary.plants++;
    if(G.phase==='roundEnd'){const map={defuse:'defuses',explosion:'explosions',elim:'eliminations',time:'time'};const v=map[G.roundEndType];if(v)summary[v]++;steps.push({round:G.round,result:G.roundEndType,team:G.roundEndWinner,score:[G.ctScore,G.tScore]});}
    last=k;
   }
  }
  if(G.state!=='matchEnd')throw Error('complete simulated match did not conclude');
  if(summary.halfChanges<1||rounds<13)throw Error('halftime or minimum-round guard failed');
  const result={rounds,overtime:G.ot,score:[G.ctScore,G.tScore],summary,steps};
  d.startMatch();
  if(G.round!==1||G.ctScore||G.tScore||d.bots.length!==9||!d.player.alive)throw Error('rematch did not clear state');
  return {...result,rematch:true};
 }finally{Math.random=original;}
})()

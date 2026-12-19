(() => {
  const d=__DP, G=d.G, original=Math.random, runs=[];
  const alive=()=>['CT','T'].map(side=>d.bots.filter(b=>b.team===side&&b.alive).length);
  const near=site=>{
    const pos=d.tileCenter(...d.PLANT_TILES[site]);
    return ['CT','T'].map(side=>d.bots.filter(b=>b.alive&&b.team===side&&Math.hypot(b.pos.x-pos.x,b.pos.z-pos.z)<25).length);
  };
  try {
    for (const seed of [0x48192471,0x973142cb]) {
      let x=seed;
      Math.random=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
      G.difficulty='normal'; d.startMatch({startingSide:'T',exhibition:true});
      const rows=[]; let r=0,row;
      for (let i=0;i<46000&&r<=8;i++) {
        if (G.phase==='buy'&&G.round!==r) {
          r=G.round; if(r>8) break;
          d.beginLivePhase();
          row={r,site:G.tSite,plan:G.tPlan,setup:G.ctSetup,reserve:G.defenseOrders.roles.some(x=>x.role==='reserve'),at:G.time};
          rows.push(row);
        }
        d.stepSim(1/30);
        if (!row||i%6!==0) continue;
        const t=Math.round(G.time-row.at);
        if (!row.first && alive().some(n=>n<5)) row.first={t,alive:alive(),site:near(row.site)};
        if (!row.relief && G.ctRotateSite) row.relief={t,site:G.ctRotateSite,near:near(row.site)};
        if (G.phase==='planted'&&!row.plant) row.plant={t,alive:alive(),site:near(row.site)};
        if (G.phase==='roundEnd'&&!row.win) {row.win=G.roundEndWinner;row.reason=G.roundEndType;row.left=alive();}
      }
      if (rows.length!==8||rows.some(row=>!row.win)) throw Error('Incomplete faction scenario '+seed);
      const wins={A:{CT:0,T:0}, B:{CT:0,T:0}};
      for (const row of rows) wins[row.site][row.win]++;
      runs.push({seed,wins,rows});
    }
    return runs;
  } finally { Math.random=original; }
})()

(() => {
 const d=__DP,G=d.G, checks=[];
 const must=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
 d.startMatch({startingSide:'CT'});
 must(G.phase==='buy'&&G.buyTime===10&&document.getElementById('roundTimer').textContent==='0:10','new matches show a ten-second preparation clock');
 d.openBuyMenu();d.updateHUD(true);
 must(document.getElementById('buyTimer').textContent==='0:10','the Armory shows that same real clock');
 for(let i=0;i<45;i++)d.stepSim(1/30);
 must(G.buyTime===10,'the offline Armory still pauses preparation while choosing');
 d.closeBuyMenu(true);
 for(let i=0;i<299;i++)d.stepSim(1/30);
 must(G.phase==='buy'&&G.buyTime>0&&G.buyTime<.05,'at 9.97 seconds the round has not started early');
 d.stepSim(1/30);d.stepSim(1/30);
 must(G.phase==='live'&&G.liveTime>114.9,'round starts at ten seconds without shortening the live clock');
 d.startRound(false);
 must(G.buyTime===10&&G.phase==='buy','subsequent rounds restore ten seconds');
 return {passed:checks.length,checks};
})()

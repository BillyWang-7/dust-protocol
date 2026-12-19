(() => {
  const d=__DP,G=d.G,doc=document,checks=[];
  const must=(ok,description)=>{if(!ok)throw Error(description);checks.push(description);};
  function key(type,code,key){doc.dispatchEvent(new KeyboardEvent(type,{code,key,bubbles:true,cancelable:true}));}
  function tap(){key('keydown','KeyV','v');key('keyup','KeyV','v');d.updateHUD(true);}
  function reset(){
    d.quitToMenu();d.debug.start('CT',false);d.beginLivePhase();
    G.spectateFP=false;G.spectateFree=false;d.updateHUD(true);
  }
  reset();
  tap();tap();
  must(d.player.alive&&!G.spectateFree,'living player cannot enable spectator flight');
  const opponent=d.bots.find(b=>b.team==='T');
  d.applyDamage(d.player,1000,'body',opponent,'ak47');
  tap();
  must(!d.player.alive&&G.spectateFP&&!G.spectateFree,'dead player can still follow a teammate in first person');
  tap();
  must(G.spectateFree&&doc.getElementById('hud').classList.contains('free-observer'),'death with all bot survivors unlocks free fly');
  const before=d.camera.position.clone();
  key('keydown','KeyW','w');for(let i=0;i<12;i++)d.stepSim(1/60);key('keyup','KeyW','w');
  must(d.camera.position.distanceTo(before)>.2,'unlocked spectator can actually fly with the camera');
  opponent.isBot=false;
  d.stepSim(.02);d.updateHUD(true);
  must(!G.spectateFree&&!doc.getElementById('hud').classList.contains('free-observer'),'a surviving human seat closes flight without ending the match');
  opponent.isBot=true;
  tap();tap();
  must(G.spectateFree,'free flight returns after only bots survive again');
  d.startRound(false);d.updateHUD(true);
  must(d.player.alive&&!G.spectateFree,'next round returns the player to normal first-person controls');
  d.applyDamage(d.player,1000,'body',opponent,'ak47');
  for(const b of d.bots)if(b.team===d.player.team)b.alive=false;
  G.spectateFP=false;G.spectateFree=false;d.updateHUD(true);
  tap();
  must(G.spectateFree,'no living teammate gives direct entry to free flight rather than an empty follow mode');
  return {passed:checks.length,checks};
})()

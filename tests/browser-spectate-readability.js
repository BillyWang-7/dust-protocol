(() => {
  const d=__DP,G=d.G,E=id=>document.getElementById(id),checks=[];
  const must=(ok,msg)=>{if(!ok)throw Error(msg);checks.push(msg);};
  d.quitToMenu();
  d.startMatch({startingSide:'CT',exhibition:true});
  d.beginLivePhase();
  const [a,b,c]=d.bots.filter(x=>x.team==='CT');
  Object.assign(a,{name:'Fixture rifle',weapon:'ak47',ammoMag:17,ammoReserve:61,health:63});
  Object.assign(b,{name:'Fixture utility',weapon:'m4a4',ammoMag:30,ammoReserve:89,health:28,throwT:.3,throwKind:'smoke'});
  G.ctScore=9;G.tScore=6;G.phase='planted';d.bomb.state='planted';d.bomb.timer=18;
  c.alive=false;G.spectateFP=true;
  const choose=x=>{G.spectateTargetId=x.id;d.updateHUD(true);};
  const bar=E('spectateBar'),snap=()=>[E('ctScore').textContent,E('tScore').textContent,E('bombStripText').textContent,E('bombStripTime').textContent].join('|');
  choose(a);const before=snap();
  must(bar.textContent.includes('Fixture rifle')&&bar.querySelector('.spec-num').textContent==='63'&&bar.querySelector('.spec-ammo').textContent==='17 / 61','selected rifle displays its own health, loaded rounds and reserve');
  must(before.startsWith('9|6')&&!E('bombStrip').classList.contains('hidden')&&E('ctPips').querySelectorAll('.dead').length===1,'shared scoreboard and planted timer render; eliminated pip remains dimmed');
  choose(b);
  must(bar.textContent.includes('Fixture utility')&&bar.querySelector('.spec-num').textContent==='28'&&bar.textContent.includes('烟雾弹')&&!bar.querySelector('.spec-ammo'),'switching POV clears old rifle numbers while the new target throws smoke');
  must(snap()===before,'switching POV does not reset shared score or planted status');
  b.throwT=0; b.defusing=true; b.defuseKit=true;choose(b);
  must(bar.textContent.includes('拆弹钳')&&!bar.querySelector('.spec-ammo'),'defusing replaces firearm and reserve in focus view');
  b.defusing=false;choose(b);
  must(bar.querySelector('.spec-ammo').textContent==='30 / 89','returning to rifle restores the new target’s own ammo');
  return {checks,passed:checks.length};
})()

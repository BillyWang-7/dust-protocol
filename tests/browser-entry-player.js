(() => {
const d=__DP,G=d.G,bar=document.getElementById('squadEntry'),checks=[];
const must=(b,label)=>{if(!b)throw Error(label);checks.push(label);};
const rand=Math.random;
try {
 d.quitToMenu();d.debug.start('T',false);const own=d.bots.filter(b=>b.team==='T');
 G.tSite='A';G.lastTPlan=null;d.bomb.carrier=own[0];own[0].buyStance='pistol';
 let pin=true;Math.random=()=>{if(pin){pin=false;return .99;}return rand();};
 d.beginLivePhase();Math.random=rand;
 const s=own.find(b=>b.shortSync),long=own.find(b=>b.tacticalRole==='entry');
 must(s&&long&&G.attackOrders.kind==='default','default A assigns a staged Short support and Long partner');
 const def=d.WEAPONS[s.weapon];
 s.pos.copy(d.tileCenter(...s.shortSync.short));s.speedNow=0;s.waitUntil=0;s.target=null;s.state='move';
 s.lastHitT=G.time-3;long.pos.copy(d.tileCenter(47,39));
 own[0].pos.copy(d.tileCenter(47,40));G.time+=.05;
 d.botStateUpdate(s,1/30,def);d.updateHUD(true);
 must(s.shortSync.arrivedAt==null&&bar.classList.contains('hidden'),'a human away from Long does not change normal AI staging');
 s.pos.copy(d.tileCenter(...s.shortSync.short));s.state='move';
 d.player.pos.copy(d.tileCenter(...s.shortSync.longBend));G.time+=.1;
 d.botStateUpdate(s,1/30,def);d.updateHUD(true);
 must(s.shortSync.arrivedAt!=null&&s.shortSync.releasedAt==null&&s.speedNow===0&&bar.textContent.includes('等长道')&&!bar.classList.contains('hidden'),'actual idle Long holds Short and displays why');
 const bounds=bar.getBoundingClientRect();
 must(bounds.width>0&&bounds.right<innerWidth*.55&&bounds.bottom<=innerHeight,'cue stays off the center aim area and inside viewport');
 d.player.pos.copy(d.tileCenter(...s.shortSync.long));G.time+=.2;
 d.botStateUpdate(s,1/30,def);d.updateHUD(true);
 must(s.shortSync.reason==='player-ready'&&s.shortSync.releasedAt-s.shortSync.arrivedAt<.3,'real player movement releases Short before timeout');
 must(bar.textContent.includes('你已到位')&&!bar.classList.contains('hidden'),'real player release gives visible feedback');
 G.time+=1.8;d.updateHUD(true);
 must(bar.classList.contains('hidden'),'acknowledgement disappears automatically');
 return {checks,passed:checks.length};
}finally{Math.random=rand;d.quitToMenu();}
})()

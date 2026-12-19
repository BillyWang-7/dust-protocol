// Display-only intel. Never feed HUD visibility or spectator state back to AI.
const ObjectiveHUD = (() => {
  let snapshot=null, nextScan=0, state='';
  function reset(){snapshot=null;nextScan=0;state='';}
  function visibleTo(viewer,pos){
    if(!viewer.alive||Math.hypot(pos.x-viewer.pos.x,pos.z-viewer.pos.z)>20) return false;
    if(viewer.isPlayer ? G.flashTimer>.28 : G.time<(viewer.flashUntil||0)) return false;
    if(!botSeenBy({pos},viewer))return false;
    const eye=new THREE.Vector3(viewer.pos.x,viewer.pos.y+1.62-(viewer.crouchK||0)*.44,viewer.pos.z);
    const delta=new THREE.Vector3(pos.x-eye.x,pos.y+.15-eye.y,pos.z-eye.z);
    const d=delta.length();
    return d<.08||!rayWorld(eye,delta.divideScalar(d),d-.04);
  }
  function marker(){
    if(typeof DustOnline!=='undefined'&&DustOnline.isGuest())return NetGuest.objectiveMarker();
    if(!player||!bomb)return null;
    const mode=bomb.state;
    if(state!==mode){snapshot=null;nextScan=0;state=mode;}
    if(mode!=='dropped'&&mode!=='planted')return null;
    const current=()=>({site:mode==='planted'?bomb.site:null,x:bomb.pos.x,z:bomb.pos.z});
    if(G.cpuOnly||player.team===TT)return current();
    // A local or allied line of sight can confirm the device even if the radio
    // audio/subtitles are muted. A drop expires; a planted device cannot move.
    if(G.time>=nextScan){
      nextScan=G.time+.20;
      if(visibleTo(player,bomb.pos)||bots.some(b=>b.team===player.team&&visibleTo(b,bomb.pos))){
        snapshot={...current(),until:mode==='planted'?Infinity:G.time+2.6};
      }
    }
    return snapshot&&G.time<snapshot.until?snapshot:null;
  }
  function plantNotice(){
    const point=marker()?.site;
    return point==='A'||point==='B'?`C4 已在 ${point} 点安放`:'C4 已安放';
  }
  return Object.freeze({marker,reset,plantNotice});
})();

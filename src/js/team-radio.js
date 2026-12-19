// Team radio reports current gameplay knowledge, not the opponent's hidden state.
const TeamRadio = (() => {
  const lines=Object.freeze({
    contact:'敌人露头，注意接应。',contactA:'A点附近见敌。',contactB:'B点附近见敌。',
    bombSeenA:'确认C4在A点。',bombSeenB:'确认C4在B点。',bombDropped:'看见C4落地。',
    bombPlanted:'C4已经启动，先确认位置。',plantA:'A点已经下包，稳住。',plantB:'B点已经下包，稳住。',
    timeLow:'时间不多了，盯紧目标。',roundWin:'这轮拿下，准备下一轮。',roundLoss:'这轮丢了，下轮调整。'
  });
  let queued=[], last=Object.create(null), nextScan=0, availableAt=0, order=0, stamp='';
  const enabled=()=>!!player && G.state==='playing' && !G.paused && !G.cpuOnly;
  const active=()=>G.phase==='live'||G.phase==='planted';
  const name=b=>b?.name || '队伍电台';
  const siteFor=b=>plantSiteAt(b.pos.x,b.pos.z);
  function reset(){
    queued=[];last=Object.create(null);nextScan=0;availableAt=0;order=0;stamp='';
    if(typeof clearTeamRadio==='function')clearTeamRadio();
  }
  function checkRound(){
    const now=G.round+':'+player.team;
    if(stamp!==now){reset();stamp=now;}
  }
  function enqueue(kind,{key=kind,speaker,priority=1,cooldown=Infinity,ttl=2.8,allow=active,valid}={}){
    if(!Object.hasOwn(lines,kind)||last[key]>G.time||queued.some(x=>x.key===key))return false;
    queued.push({kind,key,speaker:name(speaker),priority,cooldown,expires:G.time+ttl,order:order++,allow,valid});
    queued.sort((a,b)=>b.priority-a.priority||a.order-b.order);
    if(queued.length>6)queued.length=6;
    return true;
  }
  function flush(){
    queued=queued.filter(x=>x.expires>=G.time&&x.allow()&&(!x.valid||x.valid()));
    if(!queued.length||G.time<availableAt)return;
    const x=queued.shift();
    last[x.key]=G.time+x.cooldown;
    availableAt=G.time+2.75;
    if(typeof presentTeamRadio==='function')presentTeamRadio({
      kind:x.kind,text:lines[x.kind],speaker:x.speaker,priority:x.priority,duration:2.7
    });
  }
  function event(kind,data={}){
    if(!enabled())return;
    checkRound();
    if(kind==='planted'&&G.phase==='planted'){
      // Only the planting team gets the site from its own plant announcement.
      // CTs hear the public activation; an ally must actually see the device for a site call.
      const known=player.team===TT&&(data.site==='A'||data.site==='B');
      enqueue(known?'plant'+data.site:'bombPlanted',{
        key:'plant',priority:4,ttl:4.0,allow:()=>G.phase==='planted'
      });
      flush();
    }else if(kind==='roundEnd'&&G.phase==='roundEnd'&&(data.winner===CT||data.winner===TT)){
      if(last.result!==undefined)return;
      queued=[];
      availableAt=G.time;
      if(typeof clearTeamRadio==='function')clearTeamRadio();
      enqueue(data.winner===player.team?'roundWin':'roundLoss',{
        key:'result',priority:5,ttl:2,allow:()=>G.phase==='roundEnd'
      });
      flush();
    }
  }
  function allyReady(b){
    return b.alive&&b.team===player.team&&G.time>=(b.flashUntil||0);
  }
  function visibleTo(b,target,range){
    if(!target?.pos || Math.hypot(target.pos.x-b.pos.x,target.pos.z-b.pos.z)>range)return false;
    if(!botSeenBy(target,b))return false; // actual ally view cone and smoke/world occlusion
    if(typeof rayWorld==='function'&&typeof THREE!=='undefined'){
      const from=new THREE.Vector3(b.pos.x,b.pos.y+1.62-(b.crouchK||0)*.44,b.pos.z);
      const y=target.pos.y+(target.isBot||target.isPlayer?1.15:.12);
      const dx=target.pos.x-from.x,dy=y-from.y,dz=target.pos.z-from.z;
      const d=Math.hypot(dx,dy,dz);
      if(d>.05&&rayWorld(from,new THREE.Vector3(dx/d,dy/d,dz/d),d-.03))return false;
    }
    return true;
  }
  function collect(){
    let ally=null, seen=null, dist=Infinity;
    for(const b of bots){
      if(!allyReady(b))continue;
      if(!ally)ally=b;
      const t=b.target;
      if(t?.alive&&!t.isMemory&&t.team!==b.team&&visibleTo(b,t,42)){
        const d=Math.hypot(t.pos.x-b.pos.x,t.pos.z-b.pos.z);
        if(d<dist){seen={b,t};dist=d;}
      }
      const state=bomb?.state;
      if((state==='dropped'||state==='planted'&&player.team===CT)&&
         visibleTo(b,{pos:bomb.pos},state==='dropped'?18:19)){
        const site=bomb.site;
        if(state==='dropped'||site==='A'||site==='B'){
          enqueue(state==='dropped'?'bombDropped':'bombSeen'+site,{
            key:state==='dropped'?'bombDropped':'bombSeen',speaker:b,priority:3,ttl:3,cooldown:state==='dropped'?16:Infinity,
            valid:()=>bomb.state===state&&allyReady(b)&&visibleTo(b,{pos:bomb.pos},state==='dropped'?18:19)
          });
        }
      }
    }
    if(seen){
      const {b,t}=seen, site=siteFor(t);
      const key='contact-'+(site||'other');
      enqueue(site==='A'||site==='B'?'contact'+site:'contact',{
        key,speaker:b,ttl:1.25,cooldown:13,
        valid:()=>allyReady(b)&&t.alive&&b.target===t&&visibleTo(b,t,42)&&siteFor(t)===site
      });
    }
    if(ally&&G.phase==='live'&&G.phaseTime<=18&&G.phaseTime>3)
      enqueue('timeLow',{speaker:ally,priority:2,ttl:2.5,allow:()=>G.phase==='live'&&G.phaseTime>3});
  }
  function update(){
    if(!enabled())return;
    checkRound();
    if(active()&&G.time>=nextScan){nextScan=G.time+.45;collect();}
    flush();
  }
  return Object.freeze({update,event,reset});
})();

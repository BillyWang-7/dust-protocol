// Team radio reports current gameplay knowledge, not the opponent's hidden state.
const TeamRadio = (() => {
  const lines=Object.freeze({
    contact:'发现敌人，准备接应。',contactA:'A 点有敌人。',contactB:'B 点有敌人。',
    bombSeenA:'确认，炸弹在 A 点。',bombSeenB:'确认，炸弹在 B 点。',bombDropped:'炸弹掉了。',
    bombPlanted:'炸弹已安放，先确认位置。',plantA:'A 点已下包，守住。',plantB:'B 点已下包，守住。',
    timeLow:'快没时间了，盯紧目标。',roundCTWin:'反恐精英获胜。',roundTWin:'恐怖分子获胜。',
    reinforceA:'我去支援 A 点。',
    reinforceB:'我去支援 B 点。',
    utilitySmoke:'我先封烟。',utilityFlash:'闪光准备，别探头。',utilityHE:'手雷准备。',utilityMolotov:'我先铺火。',
    support:'我来掩护。',
    return:'支援结束，我回原位。'
  });
  let queued=[], last=Object.create(null), nextScan=0, availableAt=0, currentPriority=0, order=0, stamp='';
  const playing=()=>!!player && G.state==='playing' && !G.paused;
  const enabled=()=>playing() && !G.cpuOnly;
  const active=()=>G.phase==='live'||G.phase==='planted';
  const name=b=>b?.name || '队伍电台';
  const siteFor=b=>plantSiteAt(b.pos.x,b.pos.z);
  function reset(){
    queued=[];last=Object.create(null);nextScan=0;availableAt=0;currentPriority=0;order=0;stamp='';
    if(typeof clearTeamRadio==='function')clearTeamRadio();
  }
  function checkRound(){
    const now=G.round+':'+(G.cpuOnly?'spectator':player.team);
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
    if(x.key==='local-auto'){
      const area=x.kind==='contactA'?'A':x.kind==='contactB'?'B':'other';
      const buddyKey='contact-'+area;
      last[buddyKey]=Math.max(last[buddyKey]||0,G.time+4.5);
    }
    availableAt=G.time+2.75;currentPriority=x.priority;
    if(typeof presentTeamRadio==='function')presentTeamRadio({
      kind:x.kind,text:lines[x.kind],speaker:x.speaker,priority:x.priority,duration:2.7
    });
  }
  function event(kind,data={}){
    if(!playing()||(G.cpuOnly&&kind!=='roundEnd'))return;
    checkRound();
    if(kind==='planted'&&G.phase==='planted'){
      // Only the planting team gets the site from its own plant announcement.
      // CTs hear the public activation; an ally must actually see the device for a site call.
      const known=player.team===TT&&(data.site==='A'||data.site==='B');
      enqueue(known?'plant'+data.site:'bombPlanted',{
        key:'plant',priority:4,ttl:4.0,allow:()=>G.phase==='planted'
      });
      flush();
    }else if(kind==='playerContact'&&active()){
      const {sight,automatic=false,valid}=data;
      if(!player.alive||!sight||!(sight.expires>G.time))return;
      const area=sight.site==='A'||sight.site==='B'?sight.site:'other';
      const report=area==='other'?'contact':'contact'+area;
      if(automatic&&(typeof valid!=='function'||!valid()||last['contact-'+area]>G.time||queued.some(x=>x.key==='contact-'+area)))return;
      if(!automatic)queued=queued.filter(x=>x.key!=='local-auto');
      const ok=enqueue(report,{key:automatic?'local-auto':'local-spot',speaker:{name:player.displayName||'\u4f60'},
        priority:automatic?.8:2,ttl:automatic?.55:1.3,cooldown:automatic?12:3,
        valid:()=>player.alive&&sight.expires>G.time&&(!automatic||valid()&&!(last['contact-'+area]>G.time))});
      if(ok&&!automatic&&currentPriority<2)availableAt=G.time;
      flush();
    }else if(kind==='utilityOrder'&&active()){
      const {team,action,speaker,valid}=data;
      const cue={smoke:'utilitySmoke',flash:'utilityFlash',he:'utilityHE',molotov:'utilityMolotov'}[action];
      if(!cue||team!==player.team||!speaker||!allyReady(speaker)||typeof valid!=='function'||!valid())return;
      if(!enqueue(cue,{key:'utility-order',speaker,priority:3.15,cooldown:3.3,ttl:1,
        valid:()=>allyReady(speaker)&&valid()}))return;
      // A short pending warning can interrupt ordinary chatter, never the objective or result.
      if(currentPriority<3)availableAt=G.time;
      flush();
    }else if(kind==='aiOrder'&&active()){
      // Speech mirrors an accepted same-team action. It never supplies AI knowledge.
      const {team,action,site,speaker,valid}=data;
      if(team!==player.team||!speaker||!allyReady(speaker)||typeof valid!=='function'||!valid())return;
      let cue;
      if(action==='reinforce'&&(site==='A'||site==='B'))cue='reinforce'+site;
      else if(action==='support'||action==='return')cue=action;
      else return;
      enqueue(cue,{key:'order-'+cue,speaker,priority:2,cooldown:action==='return'?20:11,ttl:2.4,
        valid:()=>allyReady(speaker)&&valid()});
    }else if(kind==='roundEnd'&&G.phase==='roundEnd'&&(data.winner===CT||data.winner===TT)){
      if(last.result!==undefined)return;
      queued=[];
      availableAt=G.time;
      if(typeof clearTeamRadio==='function')clearTeamRadio();
      enqueue(data.winner===CT?'roundCTWin':'roundTWin',{
        key:'result',speaker:{name:'赛场播报'},priority:5,ttl:2,allow:()=>G.phase==='roundEnd'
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

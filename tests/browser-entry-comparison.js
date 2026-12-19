(() => {
 const d=__DP,G=d.G,original=Math.random,rows=[];
 const scenarios=[
  [4321,'A','default',false],[7651,'A','default',false],[9767,'A','split',false],
  [104729,'A','default',false],[134287,'A','split',false],[22273,'A','default',false],
  [0x259fa2e,'A','default',true],[0x513b071,'A','default',true],[0x37c31f4,'A','default',true],
  [0x259fa2e,'B','default',true],[0x513b071,'B','default',true],[0x37c31f4,'B','default',true]
 ];
 const tile=b=>{const {c,r}=d.worldToTile(b.pos.x,b.pos.z);return [c,r];};
 try {
  for(const [seed,site,kind,exhibition] of scenarios){
   let x=seed,pin=false;
   Math.random=()=>{if(pin){pin=false;return kind==='split'?.55:.99;}x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};
   d.quitToMenu();G.time=0;d.debug.start('T',exhibition);if(Boolean(G.cpuOnly)!==exhibition)throw Error('wrong simulation roster');G.tSite=site;G.lastTPlan=null;
      // Old builds keep the prior bot hit timestamp. Never let a test clock rewind
   // carry combat into another seed; run the same normalization on both builds.
   for(const b of d.bots){b.lastHitT=-10;b.lastHitBy=null;}
   const team=d.bots.filter(b=>b.team==='T');for(const b of team)b.buyStance='pistol';
   d.bomb.carrier=team[0];d.bomb.state='carried';pin=true;d.beginLivePhase();
   if(G.attackOrders.kind!==kind)throw Error('unexpected plan');
   const assignments=new Map(G.attackOrders.roles.filter(r=>!r.fallback&&r.role!=='lurk').map(r=>[r.id,r]));
   const tracked=team.filter(b=>assignments.has(b.id));
   const lane=b=>assignments.get(b.id).lane;
   const short=tracked.filter(b=>lane(b)===1),long=tracked.filter(b=>lane(b)===0);
   const row={seed,site,kind,exhibition,assigned:short.length,shortMouth:null,shortInner:null,longApproach:null,longStaged:null,longMouth:null,
    firstShortDamage:null,earlyShortDeaths:0,shortMouthCount:0,shortInnerCount:0,plant:null,outcome:null,marks:[]};
   const used=new Set(),inner=new Set(),syncEvents=new Map(),aliveById=new Set(short.map(b=>b.id)),hp=new Map(short.map(b=>[b.id,b.health]));
   const start=G.time;
   for(let i=0;i<60*30&&G.state==='playing';i++){
    d.stepSim(1/30);
    const sec=+(G.time-start).toFixed(2);
    if(site==='A'){
     for(const b of long)if(b.alive){
      const [c,r]=tile(b);
      if(row.longApproach===null&&c>=44&&c<=50&&r<=26)row.longApproach=sec;
      if(row.longStaged===null&&c>=44&&c<=50&&r<=24)row.longStaged=sec;
      if(row.longMouth===null&&c>=44&&c<=50&&r<=19)row.longMouth=sec;
     }
     for(const b of short){
      const [c,r]=tile(b);
      if(b.alive&&!used.has(b.id)&&c>=37&&c<=41&&r<=20&&r>=14){
       used.add(b.id);row.marks.push({id:b.id,event:'shortMouth',sec,tile:[c,r]});
       if(row.shortMouth===null)row.shortMouth=sec;
      }
      if(b.alive&&c>=37&&c<=41&&r<=16&&r>=14){inner.add(b.id);if(row.shortInner===null)row.shortInner=sec;}
      if(b.shortSync?.releasedAt!=null && !syncEvents.has(b.id))syncEvents.set(b.id,{id:b.id,...b.shortSync});
      if(row.firstShortDamage===null&&b.health<hp.get(b.id))row.firstShortDamage=sec;
      if(!b.alive&&aliveById.delete(b.id)){
       if(row.longApproach===null)row.earlyShortDeaths++;
       row.marks.push({id:b.id,event:'shortDeath',sec,tile:[c,r]});
      }
     }
    }
    if(G.phase==='planted'&&row.plant===null)row.plant=sec;
    if(G.phase==='roundEnd'){row.outcome=G.roundEndWinner;break;}
   }
   row.shortMouthCount=used.size;row.shortInnerCount=inner.size;row.sync=[...syncEvents.values()];
   if(row.shortMouth!==null&&row.longApproach!==null)row.approachGap=+(row.shortMouth-row.longApproach).toFixed(2);
   if(row.shortInner!==null&&row.longStaged!==null)row.entryGap=+(row.shortInner-row.longStaged).toFixed(2);
   rows.push(row);
  }
 }finally{Math.random=original;d.quitToMenu();}
 return {rows};
})()

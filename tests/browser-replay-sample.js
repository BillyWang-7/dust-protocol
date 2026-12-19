(async () => {
 const d=__DP,G=d.G,restore=Math.random;
 let seed=0x259fa2e,pickPlan=false;Math.random=()=>{if(pickPlan){pickPlan=false;return .99;}seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 try{
  d.startMatch({startingSide:'T',exhibition:true});G.tSite='A';G.lastTPlan=null;pickPlan=true;d.beginLivePhase();
  const lead=d.bots.find(b=>b.team==='T'&&b.tacticalLane===1);
  if(!lead)throw Error('no actual A Short seat in this setup');
  G.spectateIdx=d.bots.filter(b=>b.alive).indexOf(lead);G.spectateFP=true;G.spectateFree=false;
  for(let i=0;i<650;i++)d.stepSim(1/30);
  const canvas=d.renderer.domElement,stream=canvas.captureStream(0),track=stream.getVideoTracks()[0];
  const chunks=[],rec=new MediaRecorder(stream,{mimeType:MediaRecorder.isTypeSupported('video/webm;codecs=vp8')?'video/webm;codecs=vp8':'video/webm'});
  const completed=new Promise((resolve,reject)=>{rec.onstop=resolve;rec.onerror=reject;});
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.start();
  const frames=[],timeline=[];
  for(let i=0;i<48;i++){
    for(let j=0;j<3;j++)d.stepSim(1/30);
    d.updateHUD(true);d.renderScene();track.requestFrame();
    if(i%16===0){frames.push(canvas.toDataURL('image/jpeg',.72));timeline.push({time:G.time,pos:lead.pos.toArray(),alive:lead.alive});}
    await new Promise(r=>setTimeout(r,66));
  }
  rec.stop();await completed;track.stop();
  const blob=new Blob(chunks,{type:'video/webm'});
  if(blob.size<4000)throw Error('renderer capture empty');
  window.__dustReplay=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(reader.result);reader.onerror=rej;reader.readAsDataURL(blob);});
  window.__dustReplayFrames=frames;
  return {recordedFrames:48,bytes:blob.size,timeline};
 }finally{Math.random=restore;}
})()

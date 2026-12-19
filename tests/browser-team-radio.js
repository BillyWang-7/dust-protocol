(async () => {
  const d=__DP, checks=[], E=id=>document.getElementById(id);
  const must=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
  const captions=()=>E('teamRadioCaption');
  const switches=[...document.querySelectorAll('.radio-settings input')];
  must(switches.length===4 && captions().getAttribute('aria-live')==='polite','menu and pause have accessible independent radio toggles');
  d.debug.start('CT',false);d.beginLivePhase();
  await new Promise(resolve=>setTimeout(resolve,160));
  const original=AudioBufferSourceNode.prototype.start;
  let heard=[];
  AudioBufferSourceNode.prototype.start=function(...args){
    if(this.buffer?.numberOfChannels===1&&this.buffer.duration>=1.2&&this.buffer.duration<3){
      heard.push({duration:this.buffer.duration,rate:this.buffer.sampleRate});
    }
    return original.apply(this,args);
  };
  try {
    d.endRound('CT','test','elim');
    must(!captions().hidden && captions().textContent.includes('这轮拿下'),'normal map win presents the original Mandarin round-end cue');
    must(heard.length===1,'real WebAudio starts one bundled Mandarin clip in Edge');
    switches[0].checked=false;switches[0].dispatchEvent(new Event('change',{bubbles:true}));
    must(!switches[2].checked && JSON.parse(localStorage.getItem('dust_team_radio_audio_v1')).voice===false,'voice mute persists and mirrors across settings');
    d.startRound(false);d.beginLivePhase();
    d.endRound('T','test','elim');
    must(heard.length===1 && !captions().hidden && captions().textContent.includes('这轮丢了'),'muted audio leaves loss captions on');
    switches[1].checked=false;switches[1].dispatchEvent(new Event('change',{bubbles:true}));
    must(captions().hidden && !switches[3].checked,'caption choice is independent and resolves immediately');
    d.quitToMenu();
    must(captions().hidden && captions().textContent==='','return to menu clears all radio state');
  } finally {
    AudioBufferSourceNode.prototype.start=original;
    for(const i of [0,1]){switches[i].checked=true;switches[i].dispatchEvent(new Event('change',{bubbles:true}));}
  }
  return {passed:checks.length,checks,played:heard};
})()

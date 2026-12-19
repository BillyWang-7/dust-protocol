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
    if(this.buffer?.numberOfChannels===1&&this.buffer.duration>=.75&&this.buffer.duration<3){
      const data=this.buffer.getChannelData(0);
      let fingerprint=0; for(let i=0;i<data.length;i+=37)fingerprint+=Math.abs(data[i])*(1+i%19);
      heard.push({duration:this.buffer.duration,rate:this.buffer.sampleRate,fingerprint});
    }
    return original.apply(this,args);
  };
  try {
    d.endRound('CT','test','elim');
    must(!captions().hidden && captions().textContent.includes('反恐精英获胜'),'normal map win presents the correct CT result caption');
    must(heard.length===1,'real WebAudio starts one bundled English faction announcement in Edge');
    switches[0].checked=false;switches[0].dispatchEvent(new Event('change',{bubbles:true}));
    must(!switches[2].checked && JSON.parse(localStorage.getItem('dust_team_radio_audio_v1')).voice===false,'voice mute persists and mirrors across settings');
    d.startRound(false);d.beginLivePhase();
    d.endRound('T','test','elim');
    must(heard.length===1 && !captions().hidden && captions().textContent.includes('恐怖分子获胜'),'muted audio leaves the true T winner caption on');
    switches[1].checked=false;switches[1].dispatchEvent(new Event('change',{bubbles:true}));
    must(captions().hidden && !switches[3].checked,'caption choice is independent and resolves immediately');
    switches[0].checked=true;switches[0].dispatchEvent(new Event('change',{bubbles:true}));
    switches[1].checked=true;switches[1].dispatchEvent(new Event('change',{bubbles:true}));
    d.startMatch({startingSide:'CT',exhibition:true});d.beginLivePhase();
    d.endRound('T','neutral test','elim');
    must(captions().textContent.includes('恐怖分子获胜'),'neutral 5v5 view hears the same actual winning faction');
    must(heard.length===2 && heard[0].fingerprint!==heard[1].fingerprint,'CT and T produce distinct bundled English recordings');
    d.quitToMenu();
    must(captions().hidden && captions().textContent==='','return to menu clears all radio state');
  } finally {
    AudioBufferSourceNode.prototype.start=original;
    for(const i of [0,1]){switches[i].checked=true;switches[i].dispatchEvent(new Event('change',{bubbles:true}));}
  }
  return {passed:checks.length,checks,played:heard};
})()

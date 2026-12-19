import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const ctx=vm.createContext({atob,assert,G:{volume:.7},setTimeout:()=>1,clearTimeout(){},console});
vm.runInContext(read('src/js/team-radio-audio.js')+'\n'+read('src/js/audio.js')+`
  const clips=Object.keys(TEAM_RADIO_CLIPS);
  assert.equal(clips.length,12,'every event has one bundled original Mandarin clip');
  const sources=[];
  const fakeNode=()=>({connect(){},disconnect(){},frequency:{},gain:{},Q:{}});
  const fake={
    state:'running',createBuffer(_n,length,rate){const data=new Float32Array(length);return {duration:length/rate,getChannelData:()=>data};},
    createBufferSource(){
      const source={...fakeNode(),start(){this.started=true;},stop(){this.stopped=true;}};
      sources.push(source);return source;
    },
    createBiquadFilter:fakeNode,createGain:fakeNode
  };
  for(const cue of clips){
    const clip=teamRadioBuffer(fake,cue), data=clip.getChannelData(0);
    assert.ok(clip.duration>1.2 && clip.duration<2.8,cue+' short measured duration');
    assert.ok(data.every(v=>Number.isFinite(v)&&Math.abs(v)<1),cue+' no clipping');
    const rms=Math.sqrt(data.reduce((acc,s)=>acc+s*s,0)/data.length);
    assert.ok(rms>.03 && rms<.28,cue+' audible bounded energy');
    assert.equal(teamRadioBuffer(fake,cue),clip,cue+' cached decode');
  }
  Sound.ctx=fake;Sound.ready=true;Sound.buses={feedback:fakeNode()};
  assert.ok(radioVoice('contactA')>1.2,'PCM scheduled on Web Audio bus');
  assert.equal(sources[0].started,true);
  assert.equal(radioVoice('unknown'),0,'unlisted phrase does not synthesize or fetch');
  assert.ok(presentTeamRadio({kind:'roundWin',text:'这轮拿下。',speaker:'队伍电台',priority:8}));
  assert.equal(sources[0].stopped,true,'new higher-priority announcement preempts previous speech');
  assert.equal(presentTeamRadio({kind:'contactB',text:'B点附近见敌。',priority:1}),false,'routine chatter cannot cut off result');
  setTeamRadioPreference('voice',false);
  assert.equal(sources[1].stopped,true,'turning voice off stops current clip');
  assert.equal(radioVoice('roundLoss'),0,'voice toggle prevents scheduling');
  clearTeamRadio();
  console.log('Radio clips: 12 local Mandarin cues, verified PCM bounds and timing, priority, mute, and cleanup.');
`,ctx);


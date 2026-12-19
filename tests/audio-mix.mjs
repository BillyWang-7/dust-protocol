import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Optional argument: a scratch-built index.html containing the current source.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dust-audio-verify-'));
try {
  const source = fs.readFileSync(new URL('../src/js/audio.js', import.meta.url), 'utf8');
  const factory = JSON.stringify(source + '\nreturn Sound;');
  const scenario = String.raw`(async () => {
    const create = new Function('G', 'window', 'Math', __FACTORY__);
    const testMath = Object.create(Math);
    let seed = 0x7e57cafe;
    testMath.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const checks = [];
    const must = (bool, name) => { if (!bool) throw Error(name); checks.push(name); };
    const audioContext = (seconds=1.25) => new OfflineAudioContext(2, Math.round(seconds*48000), 48000);
    const knobs = () => ({volume:1});
    async function render(fn, seconds=1.25) {
      const c=audioContext(seconds), game=knobs(), sound=create(game, window, testMath);
      sound.ctx=c; sound._bindMix(c); sound.ready=true;
      fn(sound, game, c);
      const out=await c.startRendering();
      return [out.getChannelData(0),out.getChannelData(1),sound];
    }
    function stats(data) {
      let peak=0, sum=0;
      for(const x of data) { if (!Number.isFinite(x)) throw Error('Non-finite PCM'); peak=Math.max(peak,Math.abs(x));sum+=x*x; }
      return {peak,rms:Math.sqrt(sum/data.length)};
    }
    function band(data, freq, start=0.013, dur=0.045) {
      let i=Math.round(start*48000), n=Math.round(dur*48000), a=0, b=0;
      for(let j=0;j<n;j++){const x=data[i+j]*Math.sin(Math.PI*j/n)**2; a+=x*Math.cos(2*Math.PI*freq*j/48000); b+=x*Math.sin(2*Math.PI*freq*j/48000);}
      return Math.hypot(a,b);
    }
    let a=await render(s=>s.step(0.65,-0.85)), l=stats(a[0]), r=stats(a[1]);
    must(l.peak>0.009&&l.rms>r.rms*3, 'left footstep is audible and directional');
    a=await render(s=>s.step(0.65,0.85));l=stats(a[0]);r=stats(a[1]);
    must(r.peak>0.009&&r.rms>l.rms*3,'right footstep is audible and directional');
    const fuse=(await render(s=>s.beep(1650,0.07,0.16,0)))[0];
    const defuse=(await render(s=>s.defuseTick()))[0];
    const buy=(await render(s=>s.buy()))[0];
    const lowError=(await render(s=>s.error()))[0];
    must(band(fuse,1650)>band(defuse,1650)*3 && band(fuse,1650)>0.4, 'fuse is distinct from tool clicks');
    must(band(buy,1318,0.050,0.047)>band(lowError,1318,0.050,0.047)*5, 'purchase and error do not share cue');
    const body=(await render(s=>s.hit(false,false)))[0], head=(await render(s=>s.hit(true,false)))[0], kill=(await render(s=>s.hit(true,true)))[0];
    must(band(head,1580,0.007,0.027)>band(body,1580,0.007,0.027)*2, 'head cue differs from body cue');
    must(band(kill,1362,0.062,0.07)>band(head,1362,0.062,0.07)*5, 'kill confirmation remains distinguishable');
    const silenced=stats((await render(s=>s.gun('usp')))[0]), heavy=stats((await render(s=>s.gun('awp')))[0]);
    must(heavy.rms>silenced.rms*1.35 && silenced.rms>0.002,'gun cues maintain weight separation');
    let scheduled;
    const stress=await render(s=>{
      for(let i=0;i<30;i++){s.gun('ak47',1,i%2 ? -0.5 : 0.5);s.explosion(1);}
      s.beep();s.defuseTick();s.hit(true,true);s.buy();s.roundWin();
      scheduled=s.voices;
    },1.4);
    const peak=Math.max(stats(stress[0]).peak,stats(stress[1]).peak);
    must(peak>0.05&&peak<0.90,'simultaneous firing and announcements remain below full scale');
    must(scheduled<=60 && stress[2].voices===0,'voice budget enforced and finished nodes released');
    const mute=await render(s=>{s.setVolume(0);s.gun('awp');s.beep();s.startAmbient();s.setVolume(Infinity);});
    must(stats(mute[0]).peak===0 && stats(mute[1]).peak===0,'muted output is truly silent, even with ambience');
    const game=knobs(), live=create(game, window, testMath);
    live.init();
    await Promise.race([live._resumePending||Promise.resolve(),new Promise(r=>setTimeout(r,2200))]);
    const liveState=live.ctx?.state;
    try {
      must(navigator.userActivation.hasBeenActive && live.ready && liveState==='running','live audio starts after actual menu interaction');
    } finally {
      if(live.ctx && live.ctx.state!=='closed') await live.ctx.close();
    }
    return {passed:checks.length, checks, stressPeak:peak, stressScheduled:scheduled, liveState};
  })()`.replace('__FACTORY__',()=>factory);
  const fixture = path.join(dir, 'scenario.js');
  fs.writeFileSync(fixture, scenario);
  const runner = fileURLToPath(new URL('./browser.mjs', import.meta.url));
  const html = path.resolve(process.argv[2] || fileURLToPath(new URL('../index.html', import.meta.url)));
  const out = spawnSync(process.execPath, [runner, html, path.join(dir, 'smoke.png'), fixture], {stdio: 'inherit', windowsHide: true});
  if (out.error) throw out.error;
  process.exitCode = out.status ?? 1;
} finally {
  // Only remove the fixture directory created by this process.
  if (path.dirname(path.resolve(dir)) === path.resolve(os.tmpdir()) && path.basename(dir).startsWith('dust-audio-verify-')) {
    try { fs.rmSync(dir, { recursive:true, force:true }); } catch {}
  }
}

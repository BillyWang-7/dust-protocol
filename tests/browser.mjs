import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dust-browser-'));
const exe=process.env.DUST_BROWSER || [
 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 'C:/Program Files/Google/Chrome/Application/chrome.exe',
 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge','/usr/bin/chromium'
].find(p=>fs.existsSync(p));
if (!exe) throw Error('Set DUST_BROWSER to a Chrome/Edge executable.');
const browser=spawn(exe,['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','--disable-background-networking','--no-default-browser-check','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--window-size=1366,768','about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const retry=async(fn,limit=20000)=>{const end=Date.now()+limit;let err;while(Date.now()<end){try{const val=await fn();if(val)return val;}catch(e){err=e;}await sleep(100);} throw Error('Timed out: '+(err?.message||'no result'));};
let ws;
const errors=[],external=[],pending=new Map();
let id=0;
try {
 const port=await retry(()=>fs.readFileSync(path.join(dir,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0]);
 const pg=await retry(async()=> (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page'));
 ws=new WebSocket(pg.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Edge DevTools connection timed out')),12000);
   ws.onopen=()=>{clearTimeout(timer);resolve();};
   ws.onerror=()=>{clearTimeout(timer);reject(Error('Edge DevTools connection failed'));};
 });
 ws.onclose=()=>{
   for(const [,fail,method] of pending.values()) fail(Error('Edge DevTools closed waiting for '+method));
   pending.clear();
 };
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id&&pending.has(m.id)){const [ok,bad]=pending.get(m.id);pending.delete(m.id);m.error?bad(Error(m.error.message)):ok(m.result);return;}
 if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(x=>x.value||x.description).join(' '));
 if(m.method==='Network.requestWillBeSent'&&/^https?:/i.test(m.params.request.url))external.push(m.params.request.url);
 };
 const call=(method,params={})=>new Promise((resolve,reject)=>{
   const n=++id, timeout=method==='Runtime.evaluate' ? 120000 : 30000;
   const timer=setTimeout(()=>{pending.delete(n);reject(Error('Timed out waiting for '+method));},timeout);
   const fail=e=>{clearTimeout(timer);pending.delete(n);reject(e);};
   pending.set(n,[v=>{clearTimeout(timer);resolve(v);},fail,method]);
   try {ws.send(JSON.stringify({id:n,method,params}));} catch(e){fail(e);}
 });
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const press=async (type,key,code,vk)=>call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
 const key=async(key,code,vk)=>{await press('keyDown',key,code,vk);await press('keyUp',key,code,vk);};
 const click=async selector=>{const {x,y}=await ev('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await call('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});};
 await Promise.all(['Page.enable','Runtime.enable','Network.enable'].map(m=>call(m)));
 const size=/^(\d{3,4})x(\d{3,4})$/.exec(process.env.DUST_VIEWPORT||'');
 if(size)await call('Emulation.setDeviceMetricsOverride',{width:+size[1],height:+size[2],deviceScaleFactor:1,mobile:false});
 await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 const dest=pathToFileURL(path.resolve(process.argv[2]||fileURLToPath(new URL('../index.html',import.meta.url)))).href;
 await call('Page.navigate',{url:dest});
 await retry(()=>ev('typeof __DP==="object" && document.getElementById("loading").classList.contains("hidden")'),40000);
 const out={at:dest,version:await ev('__DP.version'),title:await ev('document.title')};
 const menuShot=process.env.DUST_MENU_CAPTURE;
 if(menuShot){const p=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(menuShot,Buffer.from(p.data,'base64'));}
 const startBox=await ev('(r=>({x:r.x,y:r.y,w:r.width,h:r.height,top:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id||null,height:innerHeight}))(document.querySelector("#btnStart").getBoundingClientRect())');
 await click('#btnStart');
 try { await retry(()=>ev('__DP.G.state==="playing"')); } catch(e) { throw Error(e.message+' starting game '+JSON.stringify({startBox,errors})); }
 await key('b','KeyB',66);
 await retry(()=>ev('__DP.G.buyOpen'));
 out.buyOpened=await ev('__DP.G.buyOpen');
 await key('b','KeyB',66);
 await retry(()=>ev('!__DP.G.buyOpen'));
 await key('Enter','Enter',13);
 await retry(()=>ev('__DP.G.phase==="live"'));
 const before=await ev('__DP.debug.state().pos');
 const movingSince=await ev('__DP.G.time');
 await press('keyDown','w','KeyW',87);
 try {
   // CDP sends an actual W key. If the OS throttles background rAF, tick the
   // real game under that held input so a slow software renderer isn't a false failure.
   try { await retry(()=>ev('__DP.G.time > '+(movingSince+0.55)),4500); }
   catch (e) {
     const held=await ev('__DP.keys.KeyW===true && !__DP.G.paused && !__DP.G.buyOpen');
     if (!held) throw e;
     await ev('__DP.debug.simulate(.56,1/30)');
     out.movementClock='stepped (background rAF throttled)';
   }
 } finally { await press('keyUp','w','KeyW',87); }
 const after=await ev('__DP.debug.state().pos');
 out.beforeFrame=await ev('({paused:__DP.G.paused, lock:!!document.pointerLockElement, time:__DP.G.time, x:__DP.player.pos.x, z:__DP.player.pos.z})');
 if(JSON.stringify(before)===JSON.stringify(after)){await press('keyDown','d','KeyD',68); await sleep(1100); await press('keyUp','d','KeyD',68); out.otherMove=await ev('__DP.debug.state().pos');}
 if(JSON.stringify(before)===JSON.stringify(out.otherMove||after))throw Error('Player did not move after keyboard input.');
 out.move={before,after};out.render=await ev('({calls:__DP.renderStats?.drawCalls??__DP.renderer.info.render.calls, triangles:__DP.renderStats?.triangles??__DP.renderer.info.render.triangles,frames:__DP.frameCount,webgl:__DP.renderer.capabilities.isWebGL2})');
 if(process.argv[3] && process.argv[3]!=='--no-screenshot'){const p=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(process.argv[3],Buffer.from(p.data,'base64'));}
 const tour=process.env.DUST_TOUR;
 if(tour){
  fs.mkdirSync(tour,{recursive:true});
  // Keep the frames comparable and clear; this is a visual QA tour, not a live match.
  for(const [label,x,z,yaw] of [['ct-spawn',-1,-44,0],['t-spawn',-1,42,Math.PI],['a-site',34,-26,-Math.PI/2],['b-site',-31,-30,Math.PI/2],['mid-market',-7,4,-.55]]){
   await ev(`(()=>{const d=__DP;d.startMatch({startingSide:${JSON.stringify(label==='t-spawn'?'T':'CT')}});d.beginLivePhase();d.G.fallbackLock=false;d.bots.forEach(b=>{b.mesh.root.visible=false;});d.debug.give(${JSON.stringify(label==='t-spawn'?'glock':'usp')},false,false,[0,0,0,0]);d.player.pos.set(${x},0,${z});d.player.yaw=${yaw};d.player.pitch=.03;d.player.vel.set(0,0,0);d.updatePlayer(0);d.updateHUD(true);d.renderScene();})()`);
   const capture=await call('Page.captureScreenshot',{format:'jpeg',quality:77});
   fs.writeFileSync(path.join(tour,label+'.jpg'),Buffer.from(capture.data,'base64'));
  }
  out.visualTour=5;
 }
 const src=process.argv[4]||fileURLToPath(new URL('./browser-scenarios.js',import.meta.url));if(src!=='--smoke')out.scenarios=await ev(fs.readFileSync(src,'utf8'));
 const replay=process.env.DUST_REPLAY_OUT;
 if(replay){
  const data=await ev('({video:window.__dustReplay,frames:window.__dustReplayFrames||[]})');
  const decode=s=>Buffer.from(s.slice(s.indexOf(',')+1),'base64');
  if(typeof data.video!=='string'||!data.video.startsWith('data:video/webm;'))throw Error('No browser-recorded replay');
  fs.writeFileSync(replay,decode(data.video));
  data.frames.forEach((frame,i)=>fs.writeFileSync(replay.replace(/\.webm$/i,'')+'-frame-'+i+'.jpg',decode(frame)));
 }
 const afterShot=process.env.DUST_SCREENSHOT_AFTER;
 if(afterShot){const p=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(afterShot,Buffer.from(p.data,'base64'));}
 out.errors=errors;out.external=external;
 console.log(JSON.stringify(out,null,2));
 if(errors.length||external.length)process.exitCode=1;
} finally{
 ws?.close();browser.kill();
 await sleep(550);
 try {if(path.dirname(path.resolve(dir))===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('dust-browser-')) fs.rmSync(dir,{recursive:true,force:true,maxRetries:2,retryDelay:150});}catch{}
}

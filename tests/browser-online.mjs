import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {startRoomServer} from '../online/server.mjs';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dust-net-proof-'));
const browser=process.env.DUST_BROWSER||[
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/chromium',
].find(fs.existsSync);
if(!browser)throw Error('Set DUST_BROWSER to a Chromium-compatible executable');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pendingBrowsers=[];
const protocolErrors=[];
const timings={};
async function until(fn,label,t=50000){
  const end=Date.now()+t;
  while(Date.now()<end){const v=await fn();if(v)return v;await sleep(80);}
  throw Error('Timed out: '+label+' '+JSON.stringify(protocolErrors));
}
async function open(name,url){
  const sub=path.join(dir,name);fs.mkdirSync(sub);
  const process=spawn(browser,['--headless=new','--remote-debugging-port=0','--user-data-dir='+sub,'--no-first-run','--disable-background-networking',
   '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=690,510','about:blank'],{windowsHide:true,stdio:'ignore'});
  const client={process,close(){client.ws?.close();process.kill();}};pendingBrowsers.push(client);
  const port=await until(()=>{try{return fs.readFileSync(path.join(sub,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];}catch{return null;}},name+' DevTools');
  const tab=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page');
  const ws=new WebSocket(tab.webSocketDebuggerUrl);client.ws=ws;
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  const requests=new Map();
  let id=0;
  ws.onmessage=event=>{
    const m=JSON.parse(event.data);
    if(m.id){
      const entry=requests.get(m.id);if(!entry)return;
      requests.delete(m.id);clearTimeout(entry.timer);
      m.error?entry.reject(Error(m.error.message)):entry.resolve(m.result);
    }else if(m.method==='Runtime.exceptionThrown'){
      protocolErrors.push(name+': '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text));
    }
  };
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const n=++id;
    const timer=setTimeout(()=>{requests.delete(n);reject(Error(name+' timed out on '+method+' '+(params.expression||'').slice(0,96)));},30000);
    requests.set(n,{resolve,reject,timer});ws.send(JSON.stringify({id:n,method,params}));
  });
  client.stop=()=>call('Browser.close').catch(()=>{});
  client.eval=async expression=>{
    const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(name+': '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));
    return r.result.value;
  };
  await call('Runtime.enable');await call('Page.enable');await call('Page.navigate',{url});
  await until(()=>client.eval("!!window.__DP && document.querySelector('#onlineDialog')?.open"),name+' online page');
  return client;
}
let server;
try {
  const file=process.argv[2]||path.resolve('index.html');
  const lan=process.env.DUST_TEST_LAN==='1';
  server=await startRoomServer({port:0,lan,clientFile:file});
  const host=await open('host',server.url);
  await host.eval("document.querySelector('#onlineCreate').click()");
  const invite=await until(()=>host.eval("document.querySelector('#onlineInvite').value"),'room invite');
  const guest=await open('guest',invite);
  await guest.eval("document.querySelector('#onlineJoin').requestSubmit()");
  await until(()=>guest.eval("window.__DP.G.state==='playing' && !document.querySelector('#onlineDialog').open"),'guest replica');
  const netState=await until(()=>host.eval("window.__DP.bots.find(b=>b.remoteHuman)?.id"),'host claims remote seat');
  assert.ok(netState);
  await host.eval("window.__DP.beginLivePhase()");
  await until(()=>guest.eval("window.__DP.G.phase==='live'"),'live replicated');
  // Place just the host-owned guest avatar in an open test lane. Guest moves
  // only by real bound keyboard events, not by writing either avatar position.
  await host.eval(`(()=>{
   const d=__DP,b=d.bots.find(x=>x.remoteHuman);
   for(let r=8;r<49;r++)for(let c=5;c<50;c++){
     const here=d.tileCenter(c,r),next=d.tileCenter(c,r-2);
     if(!d.circleBlocked(here.x,here.z,.55)&&!d.circleBlocked(next.x,next.z,.55)&&d.losClear(here.x,here.z,next.x,next.z)){
       if(Math.hypot(d.player.pos.x-next.x,d.player.pos.z-next.z)<8)continue;
       const start=new d.THREE.Vector3(here.x,here.y+1.62,here.z), end=new d.THREE.Vector3(next.x,next.y+1.15,next.z);
       const v=end.sub(start), length=v.length();
       if(d.rayWorld(start,v.divideScalar(length),length-.03))continue;
       b.pos.copy(here);b.yaw=0;
       const enemy=d.bots.find(x=>x.team!==b.team&&x.alive);
       if(!enemy)throw Error('missing enemy test seat');
       enemy.pos.copy(next);enemy.mesh.root.visible=false;
       d.player.yaw=Math.atan2(next.x-d.player.pos.x,next.z-d.player.pos.z);
       for(const actor of d.bots)if(actor!==b){actor.thinkT=999;actor.target=null;}
       window.testVisibleEnemy=enemy.id;
       return [here.x,here.z];
     }
   }
   throw Error('no real lane');
  })()`);
  await sleep(170);
  await guest.eval("__DP.player.yaw=0;__DP.player.pitch=0");
  const remoteReport=source=>host.eval("(()=>{const q=__DP.G.ctTacticalContacts?.[window.testVisibleEnemy];return !!(q?.observer?.remoteHuman&&q.source==="+JSON.stringify(source)+")})()");
  await until(()=>remoteReport('automatic'),'guest own sight automatically updates host-team intel',6500);
  await guest.eval("document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',code:'KeyZ',bubbles:true,cancelable:true}))");
  await until(()=>remoteReport('manual'),'guest Z is independently verified by the host',6500);
  await guest.eval("document.dispatchEvent(new KeyboardEvent('keyup',{key:'z',code:'KeyZ',bubbles:true,cancelable:true}))");
  const position=()=>host.eval("(()=>{const p=__DP.bots.find(b=>b.remoteHuman).pos;return [p.x,p.z]})()");
  const before=await position();
  await guest.eval("document.dispatchEvent(new KeyboardEvent('keydown',{key:'w',code:'KeyW',bubbles:true,cancelable:true}))");
  await until(async()=>{const p=await position(); return Math.hypot(p[0]-before[0],p[1]-before[1])>.45;},'guest input moves authoritative host avatar',6000);
  await guest.eval("document.dispatchEvent(new KeyboardEvent('keyup',{key:'w',code:'KeyW',bubbles:true,cancelable:true}))");
  const ammo=()=>host.eval("__DP.bots.find(b=>b.remoteHuman).ammoMag");
  const originalAmmo=await ammo();
  assert.ok(originalAmmo>0);
  await guest.eval("document.querySelector('#stage canvas').dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}))");
  await until(async()=>await ammo()<originalAmmo,'guest fire spends authoritative ammo',6500);
  await guest.eval("document.querySelector('#stage canvas').dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}))");
  await until(()=>guest.eval("Object.values(__DP.player.ammo).some(a=>a.mag >= 0 && a.mag<"+originalAmmo+" && a.mag>0)"),'guest ammo display receives host state',6500);
  await guest.eval("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))");
  await until(()=>guest.eval("document.querySelector('#onlineDialog').open"),'guest opens room controls');
  await guest.eval("document.querySelector('#onlineLeave').click()");
  await until(()=>host.eval("__DP.G.state==='menu' && document.querySelector('#onlineDialog').open"),'peer disconnect restores room menu',9000);
  await host.eval("document.querySelector('#onlineCreate').click()");
  await until(()=>host.eval("document.querySelector('#onlineInvite').value"),'second room awaits a guest');
  await host.eval("document.querySelector('#onlineClose').click();document.querySelector('#btnStart').click()");
  await until(()=>host.eval("__DP.G.state==='playing' && !document.querySelector('#onlineInvite').value"),'starting offline cancels the idle private room');
  assert.deepEqual(protocolErrors,[]);
  console.log(JSON.stringify({transport:lan?'private LAN address':'loopback',twoBrowser:true,joined:true,match:true,authoritativeMovement:true,authoritativeShot:true,autoSpot:true,manualSpot:true,ammoReflected:true,disconnect:true,offlineDoesNotKeepRoom:true,errors:protocolErrors}));
}finally{
  await Promise.race([Promise.all(pendingBrowsers.map(item=>item.stop?.())),sleep(1800)]);
  for(const item of pendingBrowsers)item.close();
  await server?.close();
  await sleep(700);
  if(path.dirname(path.resolve(dir))===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('dust-net-proof-')){
    try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:2,retryDelay:140});}catch{}
  }
}

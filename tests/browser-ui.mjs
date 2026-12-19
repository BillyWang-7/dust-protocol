import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {spawn} from 'node:child_process';
const target=process.argv[2] || fileURLToPath(new URL('../index.html',import.meta.url)), strict=true, p=fs.mkdtempSync(path.join(os.tmpdir(),'dust-ui-recheck-'));
const edge=process.env.DUST_BROWSER || [
 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 'C:/Program Files/Google/Chrome/Application/chrome.exe',
 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
 '/usr/bin/chromium'
].find(p=>fs.existsSync(p));
if(!edge)throw Error('Set DUST_BROWSER to the Chrome/Edge executable.');
const c=spawn(edge,['--headless=new','--remote-debugging-port=0','--user-data-dir='+p,'--no-first-run','--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--window-size=1280,760','about:blank'],{windowsHide:true,stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));const checks=[];
try {
 let port;for(let i=0;i<130&&!port;i++){try{port=+fs.readFileSync(path.join(p,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];}catch{await delay(150);}}
 if(!port)throw Error('no CDP port');const tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const ws=new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b;});
 let serial=0;const pending=new Map(), errors=[], external=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const entry=pending.get(m.id);if(!entry)return;const [a,b,t]=entry;clearTimeout(t);pending.delete(m.id);m.error?b(Error(m.error.message)):a(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params);else if(m.method==='Network.requestWillBeSent'&&/^https?:/i.test(m.params.request.url))external.push(m.params.request.url);};
 const call=(method,params={})=>new Promise((a,b)=>{const id=++serial;const t=setTimeout(()=>{pending.delete(id);b(Error(method+' CDP timeout'));},25000);pending.set(id,[a,b,t]);ws.send(JSON.stringify({id,method,params}));});
 ws.onclose=()=>{for(const [id,[,reject,t]] of pending){clearTimeout(t);reject(Error('Edge target disconnected'));pending.delete(id);}};
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const key=(type,key,code,vk,autoRepeat=false)=>call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,autoRepeat});
 const tap=async(k,co,v)=>{await key('keyDown',k,co,v);await key('keyUp',k,co,v);};
 const check=async(name,expression)=>{const value=await ev(expression);checks.push([name,value]);};
 await call('Runtime.enable');await call('Page.enable');await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});await call('Page.navigate',{url:pathToFileURL(path.resolve(target)).href});
 let ready=false;for(let i=0;i<200&&!ready;i++){ready=await ev('!!window.__DP && document.querySelector("#loading").classList.contains("hidden")'); if(!ready)await delay(150);}if(!ready)throw Error('boot timed out');
 await check('menu and pause display consistent MR12 rules','document.querySelector("[data-match-target]").textContent.includes("13") && [...document.querySelectorAll("[data-match-format]")].every(e=>e.textContent.includes("MR12")&&e.textContent.includes("12:12"))');
 await tap('Tab','Tab',9);await check('Tab can focus menu buttons',"document.activeElement.tagName==='BUTTON'");
 await check('five difficulty tiers are ordered and selectable','[...document.querySelectorAll("#diffGroup [data-diff]")].map(b=>b.dataset.diff).join(",")==="easy,trained,normal,hard,elite"');
 await ev('document.querySelector("[data-diff=elite]").click()');
 await check('top difficulty is applied and announced','__DP.G.difficulty==="elite" && document.querySelector("[data-diff=elite]").getAttribute("aria-pressed")==="true"');
 await ev('document.querySelector("[data-diff=trained]").click()');
 await check('intermediate difficulty works','__DP.G.difficulty==="trained" && document.querySelector("[data-diff=trained]").getAttribute("aria-pressed")==="true"');
 await check('all five render tiers are ordered in menu and pause','["#videoMenu","#videoPause"].every(id=>[...document.querySelectorAll(id+" [data-video]")].map(b=>b.dataset.video).join(",")==="auto,performance,balanced,quality,ultra")');
 await ev('document.querySelector("#videoMenu [data-video=balanced]").click()');
 await check('video choice syncs menus and labels actual scaling','document.querySelectorAll("[data-video=balanced][aria-pressed=true]").length===2 && document.querySelector("#videoMenu .video-meter").textContent.includes("%")');
 await ev('document.querySelector("#videoMenu [data-video=performance]").click(); __DP.debug.start()');
 await key('keyDown','Tab','Tab',9);
 await check('Tab shows scoreboard only while held in live gameplay','__DP.G.scoreOpen');
 await check('scoreboard conceals enemy money and shows round format','document.querySelector("#sbPhase").textContent.includes("MR12") && [...document.querySelectorAll("#scoreBody .sb-team:not(.is-local-side) .sb-money")].every(e=>e.textContent==="—") && [...document.querySelectorAll("#scoreBody .is-local-side .sb-money")].every(e=>e.textContent.startsWith("$"))');
 await key('keyUp','Tab','Tab',9);
 await check('release Tab hides scoreboard','!__DP.G.scoreOpen');
 await ev('__DP.openBuyMenu()');
 await check('armory shows projected loss bonus','document.querySelector("#buyLossBonus").textContent.includes("$")');
 await ev('document.querySelector("#buyFilters button:nth-child(2)").click()');
 await check('armory category hides other cards','document.querySelector("#buyGrid").classList.contains("filtered") && document.querySelector("[data-id=flash]").closest(".buy-section").classList.contains("hidden")');
 await ev('document.querySelector("#buyFilters [data-buy-filter=all]").click();document.querySelector("[data-id=flash]").focus()');await tap('Enter','Enter',13);
 await check('Enter on focused card buys without closing','__DP.G.buyOpen&&__DP.player.inv.nades.flash===1');
 await key('keyDown','Enter','Enter',13,true);await key('keyUp','Enter','Enter',13);
 await check('held Enter does not rebuy or refund repeatedly','__DP.G.buyOpen&&__DP.player.inv.nades.flash===1');
 await ev('__DP.closeBuyMenu(true); __DP.pauseGame()');await check('Enter on focus can resume or navigate','document.activeElement.id==="btnResume"');
 await ev('document.querySelector("[data-pause-tab=display]").click()');
 await check('pause tabs show only the selected settings group','!document.querySelector("#pauseDisplay").classList.contains("hidden")&&document.querySelector("#pauseControls").classList.contains("hidden")&&document.querySelector("#pauseAim").classList.contains("hidden")');
 await ev('document.querySelector("[data-pause-tab=aim]").click(); document.querySelector("[data-cross-mode=dynamic]").click()');
 await check('dynamic sight tightens after a stationary reset and expands when moving','(()=>{const p=__DP.player; const gap=()=>parseFloat(document.querySelector("#crosshair").style.getPropertyValue("--gap"));__DP.debug.give("m4a4",false);p.onGround=true;p.bloom=0;p.crouchK=0;p.vel.set(0,0,0);__DP.updateHUD(true);const stopped=gap();const focal=innerHeight/(2*Math.tan(__DP.camera.fov*Math.PI/360));const base=__DP.G.cross.gap;const expected=Math.round(base+Math.min(28,Math.tan(__DP.WEAPONS.m4a4.spread)*focal));p.vel.set(6,0,0);__DP.updateHUD(true);return gap()>stopped && stopped===expected;})()');
 await ev('document.querySelector("[data-cross-mode=static]").click()');
 await check('static sight uses configured gap at any weapon speed','(()=>{__DP.debug.give("m4a4",false);__DP.player.vel.set(7,0,0);__DP.updateHUD(true);return document.querySelector("#crosshair").style.getPropertyValue("--gap")===__DP.G.cross.gap+"px";})()');
 await ev('document.querySelector("[data-cross-mode=dot]").click(); document.querySelector("#chSwatches .swatch:last-child").click();');
 await check('dot preset only shows center dot and disables arm controls','getComputedStyle(document.querySelector("#crosshair .ch")).display==="none" && getComputedStyle(document.querySelector("#crosshair .dot")).display!=="none" && document.querySelector("#chGap").disabled && document.querySelector("#chLen").disabled && document.querySelector("#crosshair").style.getPropertyValue("--ch-color")===__DP.G.cross.color');
 await delay(420);await key('keyDown','Escape','Escape',27,true);await check('repeat Escape cannot resume','__DP.G.paused');await key('keyUp','Escape','Escape',27);
 await ev('__DP.resumeGame();__DP.keys.ControlRight=__DP.keys.ShiftRight=__DP.keys.KeyC=__DP.input.jumpQueued=true;window.dispatchEvent(new Event("blur"));');
 await check('blur clears right-side modifiers/queued jump','!__DP.keys.ControlRight&&!__DP.keys.ShiftRight&&!__DP.keys.KeyC&&!__DP.input.jumpQueued');
 await check('blur pauses fallback session','__DP.G.paused');
 await ev('__DP.resumeGame();__DP.debug.give("m4a4",false);window.beforeSlot=__DP.player.slot;document.dispatchEvent(new WheelEvent("wheel",{deltaX:30,deltaY:0,bubbles:true,cancelable:true}));');
 await check('own ammo displays partly filled reserve as one additional magazine','(()=>{const a=__DP.player.ammo.m4a4;const m=document.querySelector("#ammoMeter");a.reserve=31;a.mag=9;__DP.updateHUD(true);return document.querySelector("#ammoReserve").textContent==="2"&&m.max===30&&m.value===9&&m.hasAttribute("aria-label");})()');
 await check('horizontal wheel never changes gear','__DP.player.slot===window.beforeSlot');

 // Rebinding is tested through native keyboard events, while debug.start keeps headless pointer lock deterministic.
 await ev('__DP.pauseGame();document.querySelector("[data-pause-tab=keys]").click();document.querySelector("[data-rebind=forward]").click()');
 await tap('a','KeyA',65);
 await check('remap rejects an occupied physical key','document.querySelector("#bindingStatus").textContent.includes("左移") && !!document.querySelector("[data-rebind=forward].listening")');
 await tap('1','Digit1',49);
 await check('remap rejects invariant weapon keys','document.querySelector("#bindingStatus").textContent.includes("不可绑定") && !!document.querySelector("[data-rebind=forward].listening")');
 await tap('Escape','Escape',27);
 await check('cancel remap keeps pause open','__DP.G.paused && !document.querySelector("[data-rebind=forward].listening")');
 await ev('document.querySelector("[data-rebind=forward]").click()');
 await tap('ArrowUp','ArrowUp',38);
 await check('successful capture relabels menu and binding editor','document.querySelector("[data-key-label=forward]").textContent==="↑" && document.querySelector("[data-rebind=forward] kbd").textContent==="↑"');
 await ev('document.querySelector("[data-rebind=buy]").click()');
 await tap('q','KeyQ',81);
 await ev('__DP.resumeGame()');
 await key('keyDown','w','KeyW',87);
 await check('old mapped movement no longer controls player','!__DP.keys.KeyW');
 await key('keyUp','w','KeyW',87);
 await key('keyDown','ArrowUp','ArrowUp',38);
 await check('new physical key activates stable logical motion','__DP.keys.KeyW===true');
 await key('keyUp','ArrowUp','ArrowUp',38);
 await check('new physical key releases stable logical motion','!__DP.keys.KeyW');
 await key('keyDown','Shift','ShiftLeft',160);
 await key('keyDown','Shift','ShiftRight',161);
 await key('keyUp','Shift','ShiftLeft',160);
 await check('alternate modifier remains held after the other side releases','__DP.keys.ShiftLeft===true');
 await key('keyUp','Shift','ShiftRight',161);
 await check('releasing last modifier releases the action','!__DP.keys.ShiftLeft');
 await ev('__DP.debug.start();__DP.updateHUD(true)');
 await check('contextual buy hint reflects remapped key','document.querySelector("#phaseHint kbd").textContent==="Q"');
 await tap('b','KeyB',66);
 await check('old buy shortcut no longer opens armory','!__DP.G.buyOpen');
 await tap('q','KeyQ',81);
 await check('remapped buy shortcut opens armory','__DP.G.buyOpen && document.querySelector("#btnCloseBuy kbd").textContent==="Q"');
 await tap('q','KeyQ',81);
 await check('remapped buy shortcut closes armory','!__DP.G.buyOpen');
 // Navigate away first so headless Edge releases the old WebGL scene before recreating it.
 async function reopenOffline() {
   await call('Page.navigate',{url:'about:blank'});
   const blankUntil=Date.now()+40000;
   let blank=false;
   while(!blank&&Date.now()<blankUntil){
     try { blank=await ev('location.href==="about:blank"'); }
     catch(e){if(!/context|timeout/i.test(e.message)||ws.readyState!==WebSocket.OPEN)throw e;}
     if(!blank)await delay(100);
   }
   if(!blank)throw Error('previous WebGL page did not unload');
   await call('Page.navigate',{url:pathToFileURL(path.resolve(target)).href});
   const until=Date.now()+70000;
   let same=false;
   while(!same&&Date.now()<until){
     try { same=await ev('!!window.__DP && document.querySelector("#loading").classList.contains("hidden")'); }
     catch(e){if(!/context|target|timeout/i.test(e.message)||ws.readyState!==WebSocket.OPEN)throw e;}
     if(!same)await delay(125);
   }
   if(!same)throw Error('reopen boot timed out');
 }
 await reopenOffline();
 await check('remap persists on reopening the offline file','document.querySelector("[data-key-label=forward]").textContent==="↑" && document.querySelector("[data-key-label=buy]").textContent==="Q"');
 await ev('__DP.debug.start();__DP.pauseGame();document.querySelector("[data-pause-tab=keys]").click();document.querySelector("#bindingReset").click()');
 await check('dot sight and trained difficulty persist after reopening','__DP.G.cross.mode==="dot" && document.querySelector("[data-cross-mode=dot]").getAttribute("aria-pressed")==="true" && __DP.G.difficulty==="trained"');
 await check('reset restores HUD labels and stored defaults','document.querySelector("[data-key-label=forward]").textContent==="W" && document.querySelector("[data-key-label=buy]").textContent==="B" && localStorage.getItem("dust_protocol_keys_v1")==="{}"');

 await ev('__DP.quitToMenu()');
 await check('starting side defaults to random in fresh offline profile','__DP.G.startSidePreference==="random" && document.querySelector("[data-start-side=random]").getAttribute("aria-pressed")==="true"');
 await ev('document.querySelector("[data-start-side=T]").click()');
 await check('T selection updates accessibility and briefing','__DP.G.startSidePreference==="T" && document.querySelector("[data-start-side=T]").getAttribute("aria-pressed")==="true" && document.querySelector("#startSideNote").textContent.startsWith("先攻")');
 await ev('__DP.debug.start();__DP.player.kills=4;__DP.player.assists=2;__DP.player.deaths=1;__DP.G.stats.damage=119;__DP.updateHUD(true);__DP.renderScoreboard()');
 await check('T opening roster puts player and stats under T only','__DP.player.team==="T" && document.querySelectorAll("#scoreBody .me").length===1 && document.querySelector("#scoreBody [data-team=T] .me .sb-dmg").textContent==="119" && document.querySelector("#scoreBody [data-team=T] .me .sb-num").textContent==="4" && document.querySelector("#tSide").classList.contains("is-local-side")');
 await ev('__DP.swapSides();__DP.updateHUD(true);__DP.renderScoreboard()');
 await check('half-time keeps identity and stats in the correct CT column','__DP.player.team==="CT" && document.querySelectorAll("#scoreBody .me").length===1 && document.querySelector("#scoreBody [data-team=CT] .me .sb-dmg").textContent==="119" && document.querySelector("#scoreBody [data-team=CT] .me .sb-num").textContent==="4" && document.querySelector("#ctSide").classList.contains("is-local-side")');
 await ev('__DP.quitToMenu();document.querySelector("[data-start-side=CT]").click();__DP.debug.start();__DP.renderScoreboard()');
 await check('CT opening roster puts player in CT','__DP.player.team==="CT" && !!document.querySelector("#scoreBody [data-team=CT] .me")');
 await reopenOffline();
 await check('starting-side preference persists across reload','__DP.G.startSidePreference==="CT" && document.querySelector("[data-start-side=CT]").getAttribute("aria-pressed")==="true"');

 await ev('document.querySelector("#btnWatch").click();__DP.updateHUD(true);__DP.renderScoreboard()');
 await check('watch starts a neutral 5v5 without a fake player row','__DP.G.cpuOnly && !__DP.player.alive && __DP.bots.filter(b=>b.team==="CT"&&b.alive).length===5 && __DP.bots.filter(b=>b.team==="T"&&b.alive).length===5 && !document.querySelector("#scoreBody .me") && !document.querySelector("#topbar .is-local-side")');
 await check('new exhibition has an empty round ledger','document.querySelector("#roundLedger li").classList.contains("round-ledger-empty")');
 await ev('__DP.G.roundHistory=[{round:1,half:1,ot:0,winner:"T",site:"A",type:"explosion"},{round:13,half:2,ot:0,winner:"CT",type:"time"},{round:28,half:2,ot:1,otHalf:2,winner:"CT",site:"B",type:"defuse"}];__DP.renderScoreboard()');
 await check('round ledger shows newest first with historical side, phase and outcome','(()=>{const cells=[...document.querySelectorAll("#roundLedger li")];return cells.map(e=>e.dataset.round).join(",")==="28,13,1"&&cells[0].textContent.includes("OT1")&&cells[0].textContent.includes("B")&&cells[0].querySelector(".ledger-winner.ct")&&!!cells[2].querySelector(".ledger-winner.t");})()');
 await check('neutral exhibition shows all five living bots on each side','["#ctPips","#tPips"].every(id=>document.querySelectorAll(id+" .pip:not(.dead)").length===5)');
 await ev('__DP.G.spectateFP=false;__DP.G.spectateFree=false;__DP.updateHUD(true)');
 await tap('v','KeyV',86);
 await check('neutral V switches orbit to first person','__DP.G.spectateFP&&!__DP.G.spectateFree');
 await tap('v','KeyV',86);
 await ev('__DP.updateHUD(true)');
 await ev('window.flyFrom=__DP.camera.position.clone()');
 await key('keyDown','w','KeyW',87);
 await check('free flight moves independently of the tracked target','(()=>{for(let i=0;i<10;i++)__DP.stepSim(1/60);return __DP.camera.position.distanceTo(flyFrom)>.2;})()');
 await key('keyUp','w','KeyW',87);
 await check('neutral V switches eyes to free flight without carried HUD','__DP.G.spectateFree && document.querySelector("#hud").classList.contains("free-observer") && getComputedStyle(document.querySelector("#ammoBox")).display==="none" && !document.querySelector(".pip.watched")');
 await tap('v','KeyV',86);
 await ev('__DP.updateHUD(true)');
 await check('neutral V switches free flight back to marked orbit target','!__DP.G.spectateFree && !__DP.G.spectateFP && document.querySelectorAll(".pip.watched").length===1');
 await check('exhibition displays the observer UI, not a buy prompt','document.querySelector("#hud").classList.contains("observer") && !document.querySelector("#phaseHint").textContent.includes("军火库")');
 await ev('window.initialObserverName = document.querySelector("#spectateBar .spec-top b").textContent');
 await tap(' ','Space',32);
 await ev('__DP.updateHUD(true);window.observerTarget = __DP.G.spectateTargetId;window.observerName = document.querySelector("#spectateBar .spec-top b").textContent');
 await check('space selects a different living spectator target by id','window.observerTarget!=null && observerName!==initialObserverName');
 await ev('__DP.bots.find(b=>b.alive).alive=false;__DP.updateHUD(true)');
 await check('earlier roster death leaves the same spectator target selected','window.observerTarget===__DP.G.spectateTargetId && observerName===document.querySelector("#spectateBar .spec-top b").textContent');
 await check('spectator ammo uses watched bot reserve and magazine fill','(()=>{const b=__DP.bots.find(b=>b.id===__DP.G.spectateTargetId);b.weapon="m4a4";b.ammoMag=5;b.ammoReserve=1;__DP.updateHUD(true);const m=document.querySelector("#ammoMeter");return document.querySelector("#ammoReserve").textContent==="1"&&m.value===5&&m.max===30;})()');
 await check('observed utility hides gun ammo while preserving carried inventory and clock','(()=>{const b=__DP.bots.find(x=>x.id===__DP.G.spectateTargetId),clock=document.querySelector("#roundTimer").textContent;b.nades.smoke=1;b.throwT=.3;__DP.updateHUD(true);const hidden=getComputedStyle(document.querySelector(".ammo-nums")).display==="none"&&document.querySelector("#nadeRow .nade-chip:last-child b")!==null;b.throwT=0;__DP.updateHUD(true);return hidden && getComputedStyle(document.querySelector(".ammo-nums")).display!=="none" && document.querySelector("#roundTimer").textContent===clock;})()');
 await check('observed knife keeps inventory visible without numeric ammo','(()=>{const b=__DP.bots.find(x=>x.id===__DP.G.spectateTargetId);const old=b.weapon;b.weapon="knife";__DP.updateHUD(true);const hidden=getComputedStyle(document.querySelector(".ammo-nums")).display==="none"&&document.querySelector("#slotRow .slot-chip.active");b.weapon=old;__DP.updateHUD(true);return !!hidden;})()');
 await ev('__DP.G.spectateFP=false;__DP.updateHUD(true)');
 await check('third-person observer has no crosshair','getComputedStyle(document.querySelector("#crosshair")).visibility==="hidden"');
 await ev('__DP.G.spectateFP=true;__DP.G.cross.mode="dynamic";__DP.G.flashTimer=1;__DP.player.scoped=true;__DP.updateHUD(true)');
 await check('first-person observer shows a centered sight, ignoring stale local scope and flash','(()=>{let el=document.querySelector("#crosshair");return getComputedStyle(el).visibility==="visible" && +getComputedStyle(el).opacity===1 && el.style.getPropertyValue("--gap")===__DP.G.cross.gap+"px";})()');
 await check('first-person observation carries into the round-end camera','(()=>{const phase=__DP.G.phase;__DP.G.phase="roundEnd";__DP.updateHUD(true);const visible=getComputedStyle(document.querySelector("#crosshair")).visibility==="visible";__DP.G.phase=phase;return visible;})()');
 await ev('__DP.bots.forEach(b=>b.alive=false);__DP.updateHUD(true)');
 await check('first-person observer with no living target has no crosshair','getComputedStyle(document.querySelector("#crosshair")).visibility==="hidden"');
  checks.push(['no page exceptions',errors.length===0],['no external fetches',external.length===0]);
 console.log(JSON.stringify({checks,errors,external},null,2));if(strict&&checks.some(x=>x[1]!==true))process.exitCode=1;ws.close();
}finally{
 c.kill();
 await delay(400);
 const resolved=path.resolve(p);
 if(path.dirname(resolved)===path.resolve(os.tmpdir())&&path.basename(resolved).startsWith('dust-ui-recheck-')){
  try{fs.rmSync(resolved,{recursive:true,force:true,maxRetries:2,retryDelay:150});}catch{}
 }
}

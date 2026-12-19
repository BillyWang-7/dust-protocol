(() => {
 const d=__DP,q=s=>document.querySelector(s),must=(v,m)=>{if(!v)throw Error(m);};
 d.quitToMenu();
 const menu=q('#menu'),primary=q('#btnStart'),major=q('#btnMajor'),watch=q('#btnWatch'),device=q('.menu-device');
 must(primary.closest('[aria-labelledby=quickPlayTitle]'),'single quick-play grouping owns primary action');
 must(major.closest('.menu-mode-stack')&&watch.closest('.menu-mode-stack')&&!watch.classList.contains('btn-primary'),'secondary modes are discoverable without competing primary buttons');
 must(primary.getBoundingClientRect().height>=42&&major.getBoundingClientRect().height>=45,'launch action targets too small');
 must(menu.scrollWidth<=menu.clientWidth+3,'menu must not force horizontal scrolling');
 if(innerWidth<=520){const rules=q('#menu .menu-desc');must(rules.scrollHeight<=rules.clientHeight+2,'full match rules remain readable in a narrow window');}
 must(!device.open&&q('#sensRange').getClientRects().length===0,'advanced device settings are collapsed');
 q('.menu-device summary').click();
 must(device.open&&q('#sensRange').getClientRects().length>0,'device disclosure expands keyboard/native controls');
 d.debug.start();d.pauseGame(true);
 const nav=q('#pauseTabs'),p=q('#pauseDisplay');
 must(nav.closest('.pause-workspace')&&p.closest('.pause-workspace'),'navigation and sections occupy pause workspace');
 nav.querySelector('[data-pause-tab=display]').click();
 must(!p.classList.contains('hidden'),'native pause nav opens display settings');
 must(q('#btnResume').getBoundingClientRect().height>=35,'resume remains reachable in pause actions');
 return {quick:true,major:true,watch:true,device:true,pause:true,viewport:[innerWidth,innerHeight]};
})()

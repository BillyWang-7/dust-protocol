// The room transport is a private alpha. The host alone advances the simulation.
// This module does no network work unless launched by the user from /play?online=1.
const DustOnline=(()=>{
  const protocol=()=>location.protocol==='https:'||location.protocol==='http:';
  const readyPage=()=>protocol()&&new URLSearchParams(location.search).get('online')==='1';
  let ws=null,role='',code='',peer=false,session=false,lastSend=0,seq=0,lastRev=-1,serial=0,returnFocus=null;
  let elements=null;
  const isGuest=()=>session&&role==='guest';
  const isHost=()=>session&&role==='host';
  const isLive=()=>session;
  const panelOpen=()=>!!elements?.panel.open;
  const send=value=>{
    if(!ws||ws.readyState!==WebSocket.OPEN||ws.bufferedAmount>65536)return false;
    ws.send(JSON.stringify(value));return true;
  };
  const notice=message=>{if(elements)elements.status.textContent=message;};
  function refresh(){
    if(!elements)return;
    const showLink=!!code&&role==='host';
    const link=showLink?new URL('/play?online=1&room='+encodeURIComponent(code),location.origin).href:'';
    elements.inviteGroup.hidden=!showLink;
    elements.invite.value=link;
    elements.back.hidden=!session;
    elements.leave.hidden=!ws&&!role;
    elements.controls.hidden=!readyPage()||!!role||!!ws;
    elements.setup.hidden=readyPage();
    elements.dock.hidden=!session;
    UI.app.classList.toggle('online-guest',isGuest());
    elements.dock.textContent=role==='host'?'联机私房 · 房主 · Esc 查看房间':'联机私房 · 队员 · Esc 查看房间';
  }
  function showPanel(){
    if(!elements||elements.panel.open)return;
    returnFocus=document.activeElement;
    if(session){
      clearHeldInput();
      releaseGamePointer();
      notice(role==='host'?'房间 '+code+' · 对局继续，请保持房主页在前台。':'房间 '+code+' · 对局继续。');
    }else if(!readyPage()){
      notice('此文件仍可离线玩。使用联机服务提供的网页才能建立或加入私房。');
    }
    refresh();elements.panel.showModal();
    (session?elements.back:readyPage()&&!role?elements.create:elements.close).focus();
  }
  function closePanel(){
    if(!elements?.panel.open)return;
    elements.panel.close();
    if(session){
      G.fallbackLock=true;
      UI.app.classList.add('fallback-lock');
    }else returnFocus?.focus?.();
  }
  function resetRoom(message, closeSocket=true){
    const old=ws, wasActive=session;
    ws=null;serial++;role='';code='';peer=false;session=false;lastRev=-1;lastSend=0;seq=0;
    NetHost.detach();NetGuest.reset();
    if(closeSocket && old){try{old.close(1000);}catch{}}
    if(wasActive&&G.state!=='menu')quitToMenu();
    notice(message||'已退出私房。');refresh();
  }
  function startHost(){
    if(session)return;
    session=true;lastSend=0;
    closePanel();
    startGameFromMenu(true,{startingSide:CT});
    NetHost.init();
    refresh();
    showToast('队友已加入 · 联机体验对局',2);
  }
  function handle(m){
    if(!m||typeof m!=='object')return;
    if(m.type==='error'){
      const message=typeof m.message==='string'?m.message.slice(0,120):'连接未成功。';
      if(!role){resetRoom(message);if(!panelOpen())showPanel();}
      else notice(message);
      return;
    }
    if(m.type==='room'){
      if(!['host','guest'].includes(m.role)||!validCode(m.code))return;
      role=m.role;code=m.code.toUpperCase();peer=false;
      refresh();
      notice(role==='host'?'房间已建立。发出邀请链接，等待队友进入。':'已加入房间，等待房主同步比赛。');
      return;
    }
    if(m.type==='peer'){
      peer=m.present===true;
      if(!peer&&session){
        resetRoom('对方退出了这场体验对局。可建立或加入新房间。');
        showPanel();return;
      }
      if(peer&&role==='host')startHost();
      return;
    }
    if(m.type==='input'&&isHost())NetHost.input(m);
    if(m.type==='snapshot'&&role==='guest'&&peer&&Number.isSafeInteger(m.rev)&&m.rev>lastRev){
      if(!session){
        session=true;closePanel();NetGuest.init();refresh();
      }
      const accepted=NetGuest.apply(m);
      if(accepted!==false)lastRev=m.rev;
    }
  }
  function validCode(value){return typeof value==='string'&&/^[A-Za-z0-9]{5,24}$/.test(value);}
  function connect(intent){
    if(!readyPage()||ws)return false;
    const target=new URL('/ws',location.origin);
    target.protocol=location.protocol==='https:'?'wss:':'ws:';
    const token=++serial;
    let next;
    try{next=new WebSocket(target.href);}catch{notice('浏览器无法打开本房间的连接。');return false;}
    ws=next;refresh();notice('正在连接私房服务…');
    next.addEventListener('open',()=>{if(serial===token)send(intent);});
    next.addEventListener('message',event=>{
      if(serial!==token||typeof event.data!=='string'||event.data.length>65536)return;
      try{handle(JSON.parse(event.data));}catch{resetRoom('无法同步这一场。请重新加入。');showPanel();}
    });
    next.addEventListener('close',()=>{if(serial===token){resetRoom('连接已断开。可重新建立或加入。',false);showPanel();}});
    next.addEventListener('error',()=>{if(serial===token)notice('连接失败。请确认房主服务器仍在运行。');});
    setTimeout(()=>{if(serial===token&&!role){resetRoom('连接超时。请核对私房网页地址。');showPanel();}},8000);
    return true;
  }
  function frame(now,dt){
    if(!session)return;
    if(isGuest())NetGuest.tick(Math.min(dt||0,.05));
    if(now-lastSend<50||!peer)return;
    lastSend=now;
    if(isHost()){
      const snap=NetHost.snapshot();
      if(snap)send({...snap,type:'snapshot'});
    }else{
      const packet=NetGuest.input(++seq);
      if(packet)send({...packet,type:'input'});
    }
  }
  function bind(){
    const get=id=>document.getElementById(id);
    elements={panel:get('onlineDialog'),create:get('onlineCreate'),join:get('onlineJoin'),code:get('onlineCode'),status:get('onlineNotice'),close:get('onlineClose'),back:get('onlineBack'),leave:get('onlineLeave'),invite:get('onlineInvite'),inviteGroup:get('onlineInviteGroup'),copy:get('onlineCopy'),controls:get('onlineControls'),setup:get('onlineSetup'),dock:get('onlineDock')};
    get('btnOnline').addEventListener('click',showPanel);
    elements.close.addEventListener('click',closePanel);
    elements.back.addEventListener('click',closePanel);
    elements.leave.addEventListener('click',()=>{resetRoom();refresh();});
    elements.panel.addEventListener('cancel',event=>{event.preventDefault();closePanel();});
    elements.create.addEventListener('click',()=>connect({type:'create'}));
    elements.join.addEventListener('submit',event=>{
      event.preventDefault();const candidate=elements.code.value.trim().toUpperCase();
      if(!validCode(candidate)){notice('请输入完整的私房码。');elements.code.focus();return;}
      connect({type:'join',code:candidate});
    });
    elements.copy.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(elements.invite.value);notice('邀请链接已复制。');}
      catch{elements.invite.select();notice('已选中邀请链接，可按 Ctrl+C 复制。');}
    });
    for(const id of ['btnStart','btnWatch','btnMajor']){
      get(id)?.addEventListener('click',()=>{
        if(!session&&(ws||role))resetRoom('已取消等待，返回离线玩法。');
      },true);
    }
    for(const id of ['btnQuit','btnMenu','btnAgain','btnRestart']){
      get(id)?.addEventListener('click',event=>{
        if(!isLive())return;event.stopImmediatePropagation();event.preventDefault();resetRoom();showPanel();
      },true);
    }
    const invite=new URLSearchParams(location.search).get('room');
    if(validCode(invite))elements.code.value=invite.toUpperCase();
    refresh();
    if(readyPage())showPanel();
  }
  return Object.freeze({bind,frame,isGuest,isHost,isLive,panelOpen,showPanel});
})();

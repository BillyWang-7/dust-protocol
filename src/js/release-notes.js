// Native modal keeps keyboard focus in the offline version history.
function initReleaseNotes(){
  const dialog=$('releaseDialog'), select=$('releaseVersion'), body=$('releaseBody');
  if(!dialog||!select||!body)return;
  const articles=[...body.querySelectorAll('[data-release]')];
  let trigger=null;
  function showVersion(id){
    for(const article of articles)article.hidden=article.dataset.release!==id;
    body.scrollTop=0;
  }
  select.addEventListener('change',()=>showVersion(select.value));
  for(const button of document.querySelectorAll('[data-open-release-notes]'))button.addEventListener('click',()=>{
    if(dialog.open)return;
    trigger=button;
    select.value=articles.some(article=>article.dataset.release===GAME_VERSION)?GAME_VERSION:articles[0]?.dataset.release||'';
    showVersion(select.value);
    dialog.showModal();
    select.focus();
  });
  function close(){
    if(!dialog.open)return;
    dialog.close();
    trigger?.focus();
    trigger=null;
  }
  $('releaseClose').addEventListener('click',close);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('keydown',event=>{
    // Escape closes this dialog, never the game pause screen beneath it.
    if(event.key==='Escape'){event.preventDefault();close();}
    event.stopPropagation();
  });
}

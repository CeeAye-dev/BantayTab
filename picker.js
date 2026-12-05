(() => {
  'use strict';
  if(window.__bantayPicker)return;
  const host=document.createElement('div');
  const root=host.attachShadow({mode:'closed'});
  const box=document.createElement('div'), hint=document.createElement('div');
  root.append(box,hint);
  host.style.cssText='position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;';
  hint.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);padding:9px 14px;color:white;background:#211c20;border-radius:9px;font:600 13px system-ui;white-space:nowrap;box-shadow:0 2px 14px #0005;';
  box.style.cssText='display:none;position:fixed;box-sizing:border-box;border:2px solid #f22545;background:#f2254530;border-radius:3px;';
  hint.textContent='BantayTab: click an element to hide it · Esc to cancel';
  document.documentElement.append(host);
  let busy=false, finished=false, timer;
  const stopper = e => {e.preventDefault();e.stopImmediatePropagation();};
  function clean(){
    finished=true;window.__bantayPicker=false;
    for(const [t,f] of events) window.removeEventListener(t,f,true);
    host.remove();clearTimeout(timer);
  }
  function find(e){
    const el=document.elementFromPoint(e.clientX,e.clientY);
    return el && el!==document.documentElement && el!==document.body && el!==host?el:null;
  }
  function locate(el){
    const id=el.id;
    if(id && /^[a-zA-Z][\w-]{0,79}$/.test(id) && document.querySelectorAll('#'+id).length===1)return '#'+id;
    const path=[];
    for(let n=el;n&&n!==document.body&&n!==document.documentElement;n=n.parentElement){
      if(!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(n.localName))return '';
      const anchor=n.id;
      if(anchor && /^[a-zA-Z][\w-]{0,79}$/.test(anchor) && document.querySelectorAll('#'+anchor).length===1){path.unshift('#'+anchor);break;}
      const k=[...n.parentElement.children].filter(x=>x.localName===n.localName).indexOf(n)+1;
      path.unshift(n.localName+':nth-of-type('+k+')');
    }
    const selector=path[0]?.startsWith('#')?path.join(' > '):'body > '+path.join(' > ');
    return selector.length<=500 && document.querySelectorAll(selector).length===1 ? selector:'';
  }
  function move(e){
    const el=find(e);if(!el){box.style.display='none';return;}
    const r=el.getBoundingClientRect();
    Object.assign(box.style,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  }
  async function select(e){
    stopper(e); if(busy||finished)return;
    const el=find(e), selector=el?locate(el):'';
    if(!selector){hint.textContent='Choose a more specific element · Esc to cancel';return;}
    busy=true;
    try{const result=await chrome.runtime.sendMessage({type:'pick',selector});if(!result?.ok)throw Error(result?.error||'Could not hide this element.');clean();}
    catch(err){busy=false;hint.textContent=err.message+' · Esc to cancel';}
  }
  function key(e){if(e.key==='Escape'){stopper(e);clean();}}
  const events=[['pointermove',move],['pointerdown',stopper],['mousedown',stopper],['pointerup',stopper],['mouseup',stopper],['click',select],['contextmenu',stopper],['keydown',key]];
  for(const [t,f] of events)window.addEventListener(t,f,{capture:true,passive:false});
  window.__bantayPicker=true;timer=setTimeout(clean,30000);
})();


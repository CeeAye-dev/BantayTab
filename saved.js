'use strict';
(async()=>{
  const r=await chrome.runtime.sendMessage({type:'apply'});
  if(!r?.ok||!r.autoplay)return;
  const stop=(v)=>{if(v?.localName==='video'&&!navigator.userActivation.hasBeenActive){v.removeAttribute('autoplay');v.pause();}};
  window.addEventListener('play',ev=>stop(ev.target),true);
  document.querySelectorAll('video[autoplay],video:not([paused])').forEach(stop);
})().catch(()=>{});

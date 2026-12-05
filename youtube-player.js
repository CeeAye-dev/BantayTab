'use strict';
(() => {
  const isTargetHost = ['youtube.com','www.youtube.com','m.youtube.com'].includes(location.hostname);
  if (!isTargetHost || location.protocol !== 'https:') return;
  const adFields = ['playerAds','adPlacements','adSlots'];
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const nativeParse = JSON.parse, nativeStringify = JSON.stringify;
  function filterPlayer(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        (!own(value,'playabilityStatus') && !own(value,'videoDetails') && !own(value,'streamingData'))) return false;
    let changed = false;
    for (const field of adFields) {
      if (own(value,field) && Array.isArray(value[field]) && value[field].length) {
        try { value[field] = []; changed = true; } catch {}
      }
    }
    return changed;
  }
  function isPlayerURL(url) {
    try {
      const u = new URL(url);
      return u.origin === location.origin && u.pathname === '/youtubei/v1/player';
    } catch { return false; }
  }
  // Handle the initial document's player object before the first video starts.
  const key = 'ytInitialPlayerResponse';
  try {
    const desc = Object.getOwnPropertyDescriptor(window,key);
    if (!desc || (desc.configurable && desc.writable && own(desc,'value'))) {
      let data = desc?.value;
      filterPlayer(data);
      Object.defineProperty(window,key,{
        configurable:true, enumerable:desc?.enumerable ?? true,
        get:()=>data,
        set:value=>{try{filterPlayer(value);}catch{}data=value;},
      });
    }
  } catch {}
  // Later player responses can be consumed as JSON or text. Do not touch
  // unrelated requests, account state, response headers, or media URLs.
  for (const method of ['json','text']) {
    try {
      const desc = Object.getOwnPropertyDescriptor(Response.prototype,method);
      if (!desc || typeof desc.value !== 'function') continue;
      const original = desc.value;
      Object.defineProperty(Response.prototype,method,{...desc,value:function (...args) {
        const result = Reflect.apply(original,this,args);
        if (!this.ok || !isPlayerURL(this.url)) return result;
        return result.then(value=>{
          try {
            if (method === 'json') { filterPlayer(value); return value; }
            const parsed = nativeParse(value);
            return filterPlayer(parsed) ? nativeStringify(parsed) : value;
          } catch { return value; }
        });
      }});
    } catch {}
  }
})();

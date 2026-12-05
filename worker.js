"use strict";
const dnr = chrome.declarativeNetRequest;
const OFF = 9001, SCRIPT = 'bantaytab-saved-elements';
const defaults = {disabled:[], hidden:{}, pages:[], custom:{}, mode:'standard', categories:{ads:true,trackers:true}};
const PAGE=9100, MAX_PAGES=100;
const CUSTOM_KEYS=['autoplay','javascript','popups'];
const WEB_ORIGINS=['https://*/*','http://*/*'];
let queue = Promise.resolve();
const httpURL = (raw) => {try {const u=new URL(raw); return ['http:','https:'].includes(u.protocol)?u:null;}catch{return null;}};
const isOff = (host,list) => list.some(s=>host===s || host.endsWith('.'+s));
const originPattern = u => u.protocol+'//'+u.hostname+'/*';
const pageKey = u => u.origin+u.pathname;
const isPaused = (u,s) => isOff(u.hostname,s.disabled)||s.pages.includes(pageKey(u));
const needsSiteAccess = x => !!(x?.cookies||x?.regional||x?.autoplay||x?.adspaces);
const YOUTUBE_HOSTS=['youtube.com','www.youtube.com','m.youtube.com'];
const YOUTUBE_SCRIPT='bantaytab-youtube-player';
const youtubeHost = h => YOUTUBE_HOSTS.includes(h);
async function syncYouTube(s){
  const current=await chrome.scripting.getRegisteredContentScripts({ids:[YOUTUBE_SCRIPT]});
  const allowed=[];
  if(s.mode==='strict'&&s.categories.ads)for(const host of YOUTUBE_HOSTS){
    const origin='https://'+host;
    if(isOff(host,s.disabled)||s.pages.some(x=>x.startsWith(origin+'/')))continue;
    const pattern=origin+'/*';
    if(await chrome.permissions.contains({origins:[pattern]}))allowed.push(pattern);
  }
  if(allowed.length){
    const script={id:YOUTUBE_SCRIPT,matches:allowed,js:['youtube-player.js'],runAt:'document_start',world:'MAIN',persistAcrossSessions:true};
    if(current.length)await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  }else if(current.length)await chrome.scripting.unregisterContentScripts({ids:[YOUTUBE_SCRIPT]});
}
const weatherHost = h => h==='weather.com'||h.endsWith('.weather.com');
const weatherAdSlots=['section.adContainer[aria-label="Advertisement" i]','div.hide-empty:has(> section.adContainer[aria-label="Advertisement" i]:only-child)'];
const escRE = s => [...s].map(c => ('.*+?^$()|[]'.includes(c)||[92,123,125].includes(c.charCodeAt(0)))?String.fromCharCode(92)+c:c).join('');

const sane = s => typeof s==='string' && s.length<=500 && /^(?:#[A-Za-z][\w-]{0,79}(?: > [A-Za-z][A-Za-z0-9-]*:nth-of-type\([1-9]\d*\))*|body(?: > [A-Za-z][A-Za-z0-9-]*:nth-of-type\([1-9]\d*\))+)$/.test(s) && !/[\r\n]/.test(s);
const cssFor = selectors => selectors.filter(sane).map(s=>s+' { display: none !important; }').join('\n');
async function settings(){return chrome.storage.local.get(defaults);}
async function rebuild(ds,pages){
  const cached=await dnr.getDynamicRules();
  const allow=ds.length?[{id:OFF,priority:100,action:{type:'allowAllRequests'},condition:{requestDomains:ds,resourceTypes:['main_frame']}}]:[];
  for(const [i,path] of pages.entries())allow.push({id:PAGE+i,priority:110,action:{type:'allowAllRequests'},condition:{regexFilter:'^'+escRE(path)+'([?]|$)',resourceTypes:['main_frame'],isUrlFilterCaseSensitive:true}});
  await dnr.updateDynamicRules({removeRuleIds:cached.filter(x=>x.id===OFF||(x.id>=PAGE&&x.id<PAGE+MAX_PAGES)).map(x=>x.id),addRules:allow});
}
async function applyModes(s){
  const all=['ads','trackers','strict','strict_ads'];
  const wanted=[...(s.categories.ads?['ads']:[]),...(s.categories.trackers?['trackers']:[]),...(s.categories.trackers&&s.mode==='strict'?['strict']:[]),...(s.categories.ads&&s.mode==='strict'?['strict_ads']:[])];
  const have=await dnr.getEnabledRulesets();
  await dnr.updateEnabledRulesets({enableRulesetIds:wanted.filter(x=>!have.includes(x)),disableRulesetIds:all.filter(x=>have.includes(x)&&!wanted.includes(x))});
}
async function applySettings(s,key){
  if(!await chrome.permissions.contains({permissions:['contentSettings']}))return;
  const api=chrome.contentSettings[key];
  await api.clear({scope:'regular'});
  for(const [url,v] of Object.entries(s.custom)){
    const u=httpURL(url);
    if(v[key] && u && !isOff(u.hostname,s.disabled)){
      await api.set({primaryPattern:originPattern(u),setting:'block',scope:'regular'});
    }
  }
}
async function regs(hidden,custom={}){
  const global=await chrome.permissions.contains({origins:WEB_ORIGINS});
  const granted=global?[]:(await chrome.permissions.getAll()).origins||[];
  const origins=[...Object.entries(hidden).filter(([,v])=>v.length).map(([origin])=>origin),...Object.entries(custom).filter(([,v])=>needsSiteAccess(v)).map(([origin])=>origin)];
  const pats = [...new Set(origins.map(httpURL).filter(Boolean).map(originPattern))];
  const allowed = global ? WEB_ORIGINS : [...new Set(granted.filter(x=>/^(?:https?|\*):\/\/(?:\*|(?:\*\.)?[\w.-]+)\/\*$/.test(x)))];
  if(!global) for(const p of pats){if(!allowed.includes(p)&&await chrome.permissions.contains({origins:[p]}))allowed.push(p);}
  const old = await chrome.scripting.getRegisteredContentScripts({ids:[SCRIPT]});
  if(allowed.length){
    const spec={id:SCRIPT,matches:allowed,js:['saved.js'],runAt:'document_start',persistAcrossSessions:true};
    if(old.length) await chrome.scripting.updateContentScripts([spec]);
    else await chrome.scripting.registerContentScripts([spec]);
  } else if(old.length) await chrome.scripting.unregisterContentScripts({ids:[SCRIPT]});
}
async function applySaved(sender,u){
  const s=await settings();
  const paused=isPaused(u,s), filters=paused?{}:s.custom[u.origin]||{};
  const cookies=['#onetrust-banner-sdk','#CybotCookiebotDialog','.qc-cmp2-container','[data-testid="cookie-banner"]'];
  const regional=['[aria-label="Patalastas" i]','[aria-label="Patalastas na naka-sponsor" i]','[data-ad-label="Patalastas" i]'];
  const strictAds=['ins.adsbygoogle','aside[aria-label="Advertisement" i]','section[aria-label="Advertisement" i]','iframe[title="Advertisement" i]'];
  const css = paused?'':cssFor(s.hidden[u.origin]||[])+[...cookies,...(s.categories.ads?regional:[]),...(s.categories.ads&&s.mode==='strict'?strictAds:[]),...(s.categories.ads&&weatherHost(u.hostname)?weatherAdSlots:[])].map(x=>x+' { display: none !important; }').join('\n');
  if(css)await chrome.scripting.insertCSS({target:{tabId:sender.tab.id,documentIds:[sender.documentId]},css,origin:'USER'});
  return {autoplay:!!filters.autoplay};
}
async function handle(m,sender){
  if(!m || typeof m.type!=='string') throw Error('Invalid request.');
  if(m.type==='apply' || m.type==='pick'){
    const u=httpURL(sender.url);
    if(!u || !sender.tab || sender.frameId!==0 || !sender.documentId) throw Error('Open a regular website first.');
    if(!await chrome.permissions.contains({origins:[originPattern(u)]})) throw Error('Site access was not granted.');
    if(m.type==='apply')return applySaved(sender,u);
    if(!sane(m.selector)) throw Error('This element cannot be saved.');
    const s=await settings(); if(isPaused(u,s)) throw Error('BantayTab is paused here.');
    const previous=s.hidden[u.origin]||[];
    if(previous.length>=30 && !previous.includes(m.selector))throw Error('Remove a saved element before adding another.');
    if(!previous.includes(m.selector)){
      const next={...s.hidden,[u.origin]:[...previous,m.selector]};
      await regs(next,s.custom);
      await chrome.storage.local.set({hidden:next});
      await chrome.scripting.insertCSS({target:{tabId:sender.tab.id,documentIds:[sender.documentId]},css:cssFor([m.selector]),origin:'USER'});
    }
    return {};
  }
  if(sender.url!==chrome.runtime.getURL('popup.html'))throw Error('Invalid sender.');
  if(m.type==='mode'){
    if(!['standard','strict'].includes(m.value))throw Error('Invalid mode.');
    const s=await settings(), next={...s,mode:m.value};await applyModes(next);await chrome.storage.local.set({mode:next.mode});await syncYouTube(next);
    return {};
  }
  if(m.type==='category'){
    if(!['ads','trackers'].includes(m.key) || typeof m.value!=='boolean')throw Error('Invalid category.');
    const s=await settings(), categories={...s.categories,[m.key]:m.value};
    await applyModes({...s,categories});await chrome.storage.local.set({categories});await syncYouTube({...s,categories});
    if(m.key==='ads' && Number.isInteger(m.tabId))await chrome.tabs.reload(m.tabId).catch(()=>{});
    return {};
  }
  const tab=Number.isInteger(m.tabId)?await chrome.tabs.get(m.tabId):null;
  const u=httpURL(tab?.url);
  if(m.type==='repairWeather'){
    if(!u || !weatherHost(u.hostname) || u.origin!==m.origin)throw Error('Open Weather.com first.');
    const s=await settings();
    if(!s.categories.ads || isPaused(u,s))throw Error('Turn on Ads and resume protection first.');
    const grant=originPattern(u);
    if(!await chrome.permissions.contains({origins:[grant]}))throw Error('Site access was not granted.');
    await regs(s.hidden,s.custom);
    // Reapply to this document as well, without waiting for the next navigation.
    const targets=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>location.origin});
    const page=targets[0];
    if(page?.result!==u.origin || !page.documentId)throw Error('The tab changed. Open BantayTab again.');
    await applySaved({tab,documentId:page.documentId},u);
    return {};
  }
  if(m.type==='enableYouTubePrevention'){
    if(!u||!youtubeHost(u.hostname)||m.origin!==u.origin)throw Error('Open YouTube first.');
    if(!await chrome.permissions.contains({origins:[originPattern(u)]}))throw Error('Site access was not granted.');
    const s=await settings();
    await regs(s.hidden,s.custom);
    await syncYouTube(s);
    await chrome.tabs.reload(tab.id);
    return {};
  }
  if(m.type==='enableAutoHiding'){
    if(!await chrome.permissions.contains({origins:WEB_ORIGINS}))throw Error('Site access was not granted.');
    const s=await settings();
    await regs(s.hidden,s.custom);
    if(u)await chrome.tabs.reload(tab.id);
    return {};
  }
  if(m.type==='state'){
    const s=await settings();
    const sitePaused=u?isOff(u.hostname,s.disabled):false;
    const pagePaused=u?s.pages.includes(pageKey(u)):false;
    const filter=s.custom[u?.origin]||{};
    let pageStart=null;
    if(u && m.includePageStart===true)try{
      const stamp=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>performance.timeOrigin});
      if(Number.isFinite(stamp[0]?.result))pageStart=Math.floor(stamp[0].result);
    }catch{}
    return {active:!!u,host:u?.hostname??'',path:u?.pathname??'',paused:sitePaused||pagePaused,sitePaused,pagePaused,
      ownPause:u?s.disabled.includes(u.hostname):false,count:u?(s.hidden[u.origin]?.length||0):0,mode:s.mode,categories:s.categories,filter,pageStart,youtubeAccess:!!u&&youtubeHost(u.hostname)&&await chrome.permissions.contains({origins:[originPattern(u)]}),weatherAccess:!!u&&weatherHost(u.hostname)&&await chrome.permissions.contains({origins:[originPattern(u)]}),autoHidingGranted:await chrome.permissions.contains({origins:WEB_ORIGINS})};
  }
  if(!u || u.origin!==m.origin) throw Error('The tab changed. Reopen BantayTab.');
  const s=await settings();
  if(m.type==='toggle'){
    if(isOff(u.hostname,s.disabled) && !s.disabled.includes(u.hostname)) throw Error('Resume protection from the parent domain first.');
    const ds=s.disabled.includes(u.hostname)?s.disabled.filter(x=>x!==u.hostname):[...s.disabled,u.hostname];
    if(ds.length>250)throw Error('Too many paused sites.');
    await rebuild(ds,s.pages);await chrome.storage.local.set({disabled:ds});await syncYouTube({...s,disabled:ds});
    await applySettings({...s,disabled:ds},'popups');await applySettings({...s,disabled:ds},'javascript');
    await chrome.tabs.reload(tab.id);return {};
  }
  if(m.type==='page'){
    if(isOff(u.hostname,s.disabled))throw Error('Turn website protection on first.');
    const k=pageKey(u);if(k.length>500)throw Error('This page address is too long.');
    const pages=s.pages.includes(k)?s.pages.filter(x=>x!==k):[...s.pages,k];
    if(pages.length>MAX_PAGES)throw Error('Too many page overrides.');
    await rebuild(s.disabled,pages);await chrome.storage.local.set({pages});await syncYouTube({...s,pages});
    await chrome.tabs.reload(tab.id);return {};
  }
  if(m.type==='custom'){
    if(!CUSTOM_KEYS.includes(m.key)||typeof m.value!=='boolean')throw Error('Invalid filter.');
    if(m.value&&isOff(u.hostname,s.disabled))throw Error('Turn website protection on first.');
    if(['javascript','popups'].includes(m.key)&&!await chrome.permissions.contains({permissions:['contentSettings']}))throw Error('Browser settings permission was not granted.');
    if(m.key==='autoplay'&&m.value&&!await chrome.permissions.contains({origins:[originPattern(u)]}))throw Error('Site access was not granted.');
    const custom={...s.custom,[u.origin]:{...s.custom[u.origin],[m.key]:m.value}};
    if(['javascript','popups'].includes(m.key))await applySettings({...s,custom},m.key);
    else await regs(s.hidden,custom);
    await chrome.storage.local.set({custom});await chrome.tabs.reload(tab.id);return {};
  }
  if(m.type==='undo' || m.type==='reset'){
    const prev=s.hidden[u.origin]||[]; if(!prev.length)return {};
    const newRules=m.type==='undo'?prev.slice(0,-1):[];
    const hidden={...s.hidden}; if(newRules.length)hidden[u.origin]=newRules;else delete hidden[u.origin];
    await chrome.storage.local.set({hidden});await regs(hidden,s.custom);
    await chrome.tabs.reload(tab.id);return {};
  }
  throw Error('Unknown action.');
}
function serialize(work){const job=queue.then(work);queue=job.catch(()=>{});return job;}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  serialize(()=>handle(m,sender)).then(v=>respond({ok:true,...v}),e=>respond({ok:false,error:e?.message||'Could not apply the change.'}));return true;
});
const restore=()=>serialize(async()=>{const s=await settings();await rebuild(s.disabled,s.pages);await applyModes(s);await syncYouTube(s);await regs(s.hidden,s.custom);await applySettings(s,'popups');await applySettings(s,'javascript');}).catch(console.error);
chrome.runtime.onInstalled.addListener(restore);
chrome.runtime.onStartup.addListener(restore);
chrome.permissions.onRemoved.addListener(restore);
chrome.permissions.onAdded.addListener(restore);


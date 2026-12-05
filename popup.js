"use strict";
const $=id=>document.getElementById(id);
let tab, url, weatherAccess=false, pageStart=null, resumeAction=null, refreshing=false;
function paintCount(tally,note){
  const total=tally===null?null:tally.ads+tally.trackers;
  $('total').textContent=total??'—';
  $('adCount').textContent=tally?.ads??'—';
  $('trackerCount').textContent=tally?.trackers??'—';
  $('counterHint').textContent=note||(total===null?'Page count unavailable':'Ad and tracker requests blocked on this page');
  $('arc').setAttribute('stroke-dasharray',Math.min((total??0)*4,100)+' 100');
}
async function refreshCount(manual=false){
  if(refreshing||pageStart===null)return;
  refreshing=true;
  try{
    // Keep the request before the first await for a genuine button click.
    const result=await chrome.declarativeNetRequest.getMatchedRules({tabId:tab.id,minTimeStamp:pageStart});
    const tally={ads:0,trackers:0};
    for(const {rule} of result.rulesMatchedInfo){
      if(rule.rulesetId==='ads'||rule.rulesetId==='strict_ads')tally.ads++;
      if(rule.rulesetId==='trackers'||rule.rulesetId==='strict')tally.trackers++;
    }
    paintCount(tally);
  }catch(e){
    const quota=/quota/i.test(e?.message||'');
    const note=quota?(manual?'Browser limited the count. Try again in a few minutes.':'Browser limited automatic counts. Click ↻ to refresh.'):
      /permission|access/i.test(e?.message||'')?'Browser denied access to block counts.':'Browser could not return block counts.';
    if($('total').textContent==='—')paintCount(null,note);
    else $('counterHint').textContent='Showing last count. '+note;
  }finally{refreshing=false;}
}

const custom=['autoplay','popups','javascript'];
const modes=[...document.querySelectorAll('[data-mode]')];
const explain={standard:'Common ads and trackers. Recommended for most sites.',strict:'Blocks more third-party ads and trackers. Some site features may stop working.'};
function error(e){$('notice').textContent=e?.message||'Something went wrong.';}
async function tell(type,extra={}){
  const r=await chrome.runtime.sendMessage({type,tabId:tab?.id,origin:url?.origin,...extra});
  if(!r?.ok)throw Error(r?.error||'BantayTab could not apply this change.');
  return r;
}
async function state(initial=false){
  const r=await tell('state',{includePageStart:initial});
  $('savedPause').hidden=!r.paused;
  $('pauseInfo').textContent=r.sitePaused&&!r.ownPause?'Protection is paused by a saved parent-site exception. Open the parent site to resume.':'Protection paused by a saved exception.';
  $('resume').hidden=!r.paused||(r.sitePaused&&!r.ownPause);
  resumeAction=r.sitePaused?'toggle':'page';
  if(initial){
    pageStart=Number.isFinite(r.pageStart)?r.pageStart:null;
    if(pageStart===null)paintCount(null,r.active?'Page count unavailable. Reopen BantayTab on this tab.':'Open a website to see its count.');
  }
  $('refreshCount').disabled=pageStart===null;
  $('popupCount').textContent=r.filter.popups&&!r.sitePaused?'On':'Browser';
  for(const k of ['ads','trackers']){
    $(k).disabled=false;$(k).setAttribute('aria-checked',String(r.categories[k]));
  }
  const youtube=r.active&&['youtube.com','www.youtube.com','m.youtube.com'].includes(r.host);
  $('youtubeHelp').hidden=!youtube;
  $('enableYouTube').hidden=!!r.youtubeAccess;
  $('youtubeStatus').textContent=r.paused||!r.categories.ads||r.mode!=='strict'?'Requires Strict mode and Ads on.':
    r.youtubeAccess?'Experimental: filters recognized ads before playback. Reload after changing modes.':'Allow YouTube-only access to try filtering ads before playback.';
  const weather=r.active&&(r.host==='weather.com'||r.host.endsWith('.weather.com'));
  weatherAccess=!!r.weatherAccess;
  $('weatherHelp').hidden=!weather;
  $('repairWeather').disabled=!weather||r.paused||!r.categories.ads;
  $('repairWeather').textContent=weatherAccess?'Hide ad spaces again':'Allow on this site';
  $('weatherStatus').textContent=r.paused?'Protection is paused.':!r.categories.ads?'Turn on Ads to hide these spaces.':
    weatherAccess?'Automatic hiding is on. Reapply it if a labeled ad space is still visible.':'Allow access to Weather.com only to hide its labeled ad spaces automatically.';
  $('enableAutoCard').hidden=!!r.autoHidingGranted||weather||youtube;
  for(const k of custom){
    $(k).disabled=!r.active||r.sitePaused;$(k).setAttribute('aria-checked',String(!!r.filter[k]));
  }
  $('hiddenCount').textContent=String(r.count);
  $('pick').disabled=!r.active||r.paused;
  $('undo').disabled=$('reset').disabled=!r.active||!r.count;
  for(const b of modes){b.disabled=false;b.setAttribute('aria-pressed',String(b.dataset.mode===r.mode));}
  $('modeHint').textContent=explain[r.mode];
}
let busy=false;
async function change(type,value){
  if(busy)return; busy=true;$('notice').textContent='';
  try{await tell(type,{value});await state();}catch(e){error(e);}
  finally{busy=false;}
}
for(const b of modes){b.disabled=true;b.addEventListener('click',()=>change('mode',b.dataset.mode));}
$('refreshCount').addEventListener('click',()=>refreshCount(true));
async function filterChange(key,kind){
  if(busy)return;busy=true;$('notice').textContent='';
  const button=$(key), value=button.getAttribute('aria-checked')!=='true';
  try {
    if(kind==='custom'&&value){
      const browserSetting=key==='popups'||key==='javascript';
      if(key==='javascript'&&!window.confirm('Disable all JavaScript on this website? It might break logins or interactive features.'))return;
      const grant=browserSetting?{permissions:['contentSettings']}:{origins:[url.protocol+'//'+url.hostname+'/*']};
      if(!await chrome.permissions.request(grant))throw Error('Permission not granted. No setting was changed.');
    }
    await tell(kind,{key,value});
    await state();
  } catch(e){error(e);}
  finally{busy=false;}
}
for(const k of ['ads','trackers'])$(k).addEventListener('click',()=>filterChange(k,'category'));
for(const k of custom)$(k).addEventListener('click',()=>filterChange(k,'custom'));
$('enableYouTube').addEventListener('click',async()=>{
  if(busy||!url)return;
  busy=true;$('notice').textContent='';
  try {
    if(!await chrome.permissions.request({origins:[url.protocol+'//'+url.hostname+'/*']}))throw Error('Site access was not granted.');
    await tell('enableYouTubePrevention');
    await state();
  }catch(e){error(e);}finally{busy=false;}
});
$('repairWeather').addEventListener('click',async()=>{
  if(busy||!url)return;
  busy=true;$('notice').textContent='';
  try {
    if(!weatherAccess&&!await chrome.permissions.request({origins:[url.protocol+'//'+url.hostname+'/*']}))throw Error('Site access was not granted.');
    await tell('repairWeather');
    await state();
    $('notice').textContent='Weather.com ad-space filter reapplied.';
  }catch(e){error(e);}finally{busy=false;}
});
$('enableAuto').addEventListener('click',async()=>{
  if(busy)return;
  busy=true;$('notice').textContent='';
  try{
    if(!await chrome.permissions.request({origins:['https://*/*','http://*/*']}))throw Error('Site access was not granted.');
    await tell('enableAutoHiding');
    await state();
  }catch(e){error(e);}finally{busy=false;}
});
$('resume').addEventListener('click',()=>{if(resumeAction)change(resumeAction);});
$('undo').addEventListener('click',()=>change('undo'));
$('reset').addEventListener('click',()=>{if(window.confirm('Show every element BantayTab hid on this site?'))change('reset');});
$('pick').addEventListener('click',async()=>{
  if(!url||busy)return;
  busy=true;$('pick').disabled=true;$('notice').textContent='';
  try{
    const origin=url.protocol+'//'+url.hostname+'/*';
    if(!await chrome.permissions.request({origins:[origin]}))throw Error('Site access was not granted. No elements were changed.');
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:['picker.js']});
    window.close();
  }catch(e){error(e);$('pick').disabled=false;busy=false;}
});
(async()=>{
  try{[tab]=await chrome.tabs.query({active:true,currentWindow:true});if(/^https?:\/\//.test(tab?.url||''))url=new URL(tab.url);await state(true);await refreshCount();}
  catch(e){error(e);}
})();

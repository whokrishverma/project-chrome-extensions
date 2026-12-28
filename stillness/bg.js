importScripts('store.js');
let queue=Promise.resolve();
const run=f=>(queue=queue.then(f).catch(console.error));
async function finish(c,completed){
 const s=c.session;if(!s)return;
 const mins=Math.round((Math.min(Date.now(),s.end)-(s.end-s.mins*60000))/60000);
 const d=c.stats[today()]||={blocks:0,mins:0};d.mins+=mins;
 // per-mode minutes and session count, for the Data view
 const name=s.mode?c.modes.find(m=>m.id===s.mode)?.name||'Deleted mode':'General blocklist';
 (d.modes||={})[name]=(d.modes[name]||0)+mins;d.sessions=(d.sessions||0)+1;
 c.session=null;await chrome.storage.local.set({session:null,stats:c.stats});
 await chrome.alarms.clear('end');
 if(completed)chrome.notifications.create({type:'basic',iconUrl:'icon128.png',title:'Session complete',message:`${s.mins} minutes of focus. Take a short break.`});
}
async function sync(){
 const c=await load();
 if(c.session&&c.session.end<=Date.now())await finish(c,true);
 const {sites,allow}=blockSpec(c);
 const rule=(id,extra)=>({id,priority:1,condition:{regexFilter:'^https?://.*',resourceTypes:['main_frame'],...extra},
  action:{type:'redirect',redirect:{regexSubstitution:chrome.runtime.getURL('blocked.html')+'#\\0'}}});
 const rules=[];
 if(sites.length)rules.push(rule(1,{requestDomains:sites}));
 if(allow)rules.push(rule(2,allow.length?{excludedRequestDomains:allow}:{}));
 const on=rules.length>0||(isActive(c)&&c.words.length>0);
 const old=await chrome.declarativeNetRequest.getDynamicRules();
 await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:old.map(r=>r.id),addRules:rules});
 await chrome.action.setBadgeText({text:on?'on':''});
 await chrome.action.setBadgeBackgroundColor({color:'#5856d6'});
 if(on)for(const t of await chrome.tabs.query({url:['http://*/*','https://*/*']})){
  const h=new URL(t.url).hostname;
  if(isBlocked(c,h))
   chrome.tabs.update(t.id,{url:chrome.runtime.getURL('blocked.html')+'#'+t.url});
  else blockWord(c,t);
 }
}
chrome.runtime.onMessage.addListener((m,_,reply)=>{
 if(['word','returnTab','focusTabs','island','exit','switch'].includes(m.type))return;
 run(async()=>{
  const c=await load();
  if(m.type==='start'&&!c.session){
   const end=Date.now()+m.mins*60000;
   await chrome.storage.local.set({session:{end,mins:m.mins,strict:m.strict,mode:m.mode}});
   chrome.alarms.create('end',{when:end});
  }
  if(m.type==='stop'&&!isStrict(c))await finish(c,false);
  if(m.type==='blocked'){
   const d=c.stats[today()]||={blocks:0,mins:0};d.blocks++;
   await chrome.storage.local.set({stats:c.stats});return;
  }
  await sync();
 }).then(()=>reply(true));
 return true;
});
chrome.storage.onChanged.addListener(ch=>{if(ch.sites||ch.words||ch.modes||ch.always||ch.schedule)run(sync)});
function boot(){chrome.alarms.create('tick',{periodInMinutes:1});run(sync)}
chrome.runtime.onInstalled.addListener(boot);
chrome.runtime.onStartup.addListener(boot);
chrome.alarms.onAlarm.addListener(()=>run(sync));

// Focus windows: every chosen tab gets its own full-screen window and stays in it until Exit,
// so switching only raises a window that is already drawn, island included
async function toFocus(id,place){
 const t=await chrome.tabs.get(id);
 const from=place||{windowId:t.windowId,index:t.index,pinned:t.pinned}; // remember its place before moving
 // an open toolbar panel lives in the page, so close it or it comes along
 await chrome.scripting.executeScript({target:{tabId:id},func:()=>window.__stillness?.()}).catch(()=>{});
 const win=await chrome.windows.create({tabId:id,type:'popup',focused:true});
 await chrome.windows.update(win.id,{state:'maximized'});
 const {focus={}}=await chrome.storage.session.get('focus');
 focus[id]={focusWin:win.id,...from};
 await chrome.storage.session.set({focus});
 await chrome.scripting.executeScript({target:{tabId:id},files:['island.js']}).catch(()=>{}); // browser pages refuse
 chrome.tabs.sendMessage(id,{type:'showIsland'}).catch(()=>{});
}
// bring a tab's focus window to the front, making one only if it has none
async function raise(id){
 const t=await chrome.tabs.get(id).catch(()=>null);if(!t)return;
 const {focus={}}=await chrome.storage.session.get('focus');
 if(focus[id]?.focusWin===t.windowId)await chrome.windows.update(t.windowId,{focused:true});
 else await toFocus(id);
}
async function openFocus(ids){
 const tabs=await Promise.all(ids.map(id=>chrome.tabs.get(id)));
 const first=tabs.find(t=>t.active)||tabs[0];
 const {focus={}}=await chrome.storage.session.get('focus');
 await chrome.storage.session.set({tray:ids});
 await stepBack(tabs.filter(t=>focus[t.id]?.focusWin!==t.windowId));
 // places are read before anything moves, because moving a tab shifts the ones after it
 for(const t of [...tabs.filter(t=>t!==first),first]){
  if(focus[t.id]?.focusWin!==t.windowId)await toFocus(t.id,{windowId:t.windowId,index:t.index,pinned:t.pinned});
 }
 await raise(first.id);
 for(const t of tabs)chrome.tabs.sendMessage(t.id,{type:'showIsland'}).catch(()=>{});
}
async function switchTo(current,id){
 const {tray=[]}=await chrome.storage.session.get('tray');
 if(id===current||!tray.includes(id))return;
 await chrome.tabs.sendMessage(id,{type:'showIsland'}).catch(()=>{}); // have its island showing before it comes forward
 await raise(id);
}
// Exit sends every tab back without selecting it, so you land on the tab you were last using
async function exitFocus(current){
 const {tray=[],focus={}}=await chrome.storage.session.get(['tray','focus']);
 const ids=(tray.includes(current)?tray:[current]).filter(i=>focus[i]);
 if(!ids.includes(current))return;
 const others=ids.filter(i=>i!==current);
 const wins=await chrome.windows.getAll({windowTypes:['normal']});
 const home=wins.find(w=>w.id===focus[current].windowId)||wins[0];
 const [landing]=home?await chrome.tabs.query({windowId:home.id,active:true}):[];
 if(home){ // come forward first, under the curtain; the tabs then move out of sight
  if(landing)await chrome.tabs.sendMessage(landing.id,{type:'cover'}).catch(()=>{});
  await chrome.windows.update(home.id,{focused:true});
 }
 // with no window left to go back to, the one you're viewing goes first and becomes that window
 for(const id of home?[...others,current]:[current,...others])await returnTab(id,!!home||id!==current).catch(console.warn);
 // left to right restores the original order
 for(const id of [...ids].sort((a,b)=>focus[a].index-focus[b].index))
  await chrome.tabs.move(id,{index:focus[id].index}).catch(console.warn);
 if(landing)await chrome.tabs.sendMessage(landing.id,{type:'exitDone'}).catch(()=>{});
}
// before the selected tab leaves a window, go back to the one you used before it
async function stepBack(leaving){
 for(const t of leaving.filter(t=>t.active)){
  const rest=(await chrome.tabs.query({windowId:t.windowId})).filter(x=>!leaving.some(l=>l.id===x.id));
  const last=rest.sort((a,b)=>(b.lastAccessed||0)-(a.lastAccessed||0))[0];
  if(last)await chrome.tabs.update(last.id,{active:true});
 }
}
async function autoOpen(tab){
 const c=await load(),{focusSites=[]}=await chrome.storage.local.get('focusSites');
 if(!isActive(c)||!tab.url?.startsWith('http')||!focusSites.includes(cleanDomain(tab.url)))return;
 const {wins=[]}=await chrome.storage.session.get('wins');
 const win=await chrome.windows.get(tab.windowId);
 const {kept=[]}=await chrome.storage.session.get('kept');
 if(!kept.includes(tab.id)&&win.type==='normal'&&!wins.includes(win.id))await openFocus([tab.id]);
}
chrome.tabs.onUpdated.addListener((_,change,tab)=>{if(change.url)run(()=>autoOpen(tab))});
chrome.runtime.onMessage.addListener(m=>{
 if(m.type==='focusTabs')run(()=>openFocus(m.ids));
 // queued after the session starts, so already-open focus sites move too
 if(m.type==='start')run(async()=>{for(const t of await chrome.tabs.query({}))await autoOpen(t)});
});

// words are checked on every address or title change, so in-page navigation (YouTube etc.) counts too
function blockWord(c,tab){
 const w=wordHit(c,tab.url,tab.title);
 if(w)return chrome.tabs.update(tab.id,{url:chrome.runtime.getURL('blocked.html')+'?w='+encodeURIComponent(w)+'#'+tab.url});
}
chrome.tabs.onUpdated.addListener(async(_,change,tab)=>{if(change.url||change.title)blockWord(await load(),tab)});
chrome.runtime.onMessage.addListener((m,sender)=>{
 if(m.type==='word'&&sender.tab)chrome.tabs.update(sender.tab.id,{url:chrome.runtime.getURL('blocked.html')+'?w='+encodeURIComponent(m.word)+'#'+sender.tab.url});
});

// put a tab back where it came from; Chrome only moves tabs between normal windows
async function returnTab(id,quiet){
 const {focus={},kept=[]}=await chrome.storage.session.get(['focus','kept']);
 const from=focus[id];if(!from)return;
 delete focus[id];
 chrome.tabs.sendMessage(id,{type:'hideIsland'}).catch(()=>{});
 await chrome.storage.session.set({focus,kept:[...kept,id]}); // don't auto-open it again
 const wins=await chrome.windows.getAll({windowTypes:['normal']});
 const target=wins.find(w=>w.id===from.windowId)||wins.find(w=>w.id!==from.focusWin);
 const tab=await chrome.tabs.get(id);
 if((await chrome.windows.get(tab.windowId)).type!=='normal'){
  // a popup's tab has to pass through a normal window; keep that stop off screen
  const temp=await chrome.windows.create({tabId:id,type:'normal',...(target&&{focused:false,state:'minimized'})});
  if(!target)return chrome.windows.update(temp.id,{state:'maximized'});
 }
 if(!target)return;
 await chrome.tabs.move(id,{windowId:target.id,index:from.index});
 await chrome.tabs.update(id,{pinned:from.pinned,...(!quiet&&{active:true})});
 if(!quiet)await chrome.windows.update(target.id,{focused:true});
}
chrome.runtime.onMessage.addListener(m=>{
 if(m.type==='returnTab')run(()=>returnTab(m.id));
 if(m.type==='start')run(()=>chrome.storage.session.remove('kept'));
});

// toolbar icon: popup pinned to the page's top-right corner
function togglePanel(src){
 if(window.__stillness)return window.__stillness();
 const host=document.createElement('div'),frame=document.createElement('iframe');
 // !important stops page CSS moving it; the popover top layer ignores transformed page containers
 host.style.cssText='all:initial!important;display:block!important;position:fixed!important;inset:0 0 auto auto!important;margin:0!important;width:max-content!important;z-index:2147483647!important';
 host.popover='manual';
 frame.src=src;
 frame.style.cssText='display:block;width:520px;max-width:100vw;height:420px;max-height:100vh;border:0;border-radius:0 0 0 12px;box-shadow:0 8px 30px #0006';
 host.attachShadow({mode:'closed'}).append(frame);
 const close=()=>{host.remove();delete window.__stillness;
  removeEventListener('message',msg);removeEventListener('pointerdown',out,true);removeEventListener('keydown',esc,true)};
 const msg=e=>{if(e.source!==frame.contentWindow)return;if(e.data?.height)frame.style.height=e.data.height+'px';if(e.data?.close)close()};
 const out=e=>{if(e.target!==host)close()},esc=e=>{if(e.key==='Escape')close()};
 addEventListener('message',msg);addEventListener('pointerdown',out,true);addEventListener('keydown',esc,true);
 window.__stillness=close;
 document.documentElement.append(host);
 host.showPopover?.();
}
chrome.action.onClicked.addListener(async tab=>{
 const token=crypto.randomUUID(); // stops websites from framing popup.html themselves
 await chrome.storage.session.set({panel:token});
 try{await chrome.scripting.executeScript({target:{tabId:tab.id},func:togglePanel,args:[chrome.runtime.getURL('popup.html')+'?t='+token]})}
 catch{ // browser pages don't allow injection: use the normal toolbar popup there
  await chrome.action.setPopup({tabId:tab.id,popup:'popup.html'});
  await chrome.action.openPopup().catch(console.warn);
 }
});

// island in the focus windows
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(!sender.tab)return;
 const id=sender.tab.id;
 if(m.type==='exit')run(()=>exitFocus(id).finally(()=>chrome.tabs.sendMessage(id,{type:'exitDone'}).catch(()=>{})));
 if(m.type==='switch')run(()=>switchTo(id,m.id));
 if(m.type!=='island')return;
 (async()=>{
  const {focus={},tray=[]}=await chrome.storage.session.get(['focus','tray']);
  if(focus[id]?.focusWin!==sender.tab.windowId)return reply(null);
  const all=await chrome.tabs.query({});
  const ids=tray.includes(id)?tray:[id];
  reply(ids.map(i=>all.find(t=>t.id===i)).filter(Boolean).map(t=>({id:t.id,title:t.title,icon:t.favIconUrl,current:t.id===id})));
 })();
 return true;
});

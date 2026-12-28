// draggable island in every full-screen focus window; it stays wherever you drop it,
// and fades out 4 seconds after the cursor leaves
(()=>{
 if(window.__isle)return;window.__isle=true;
 let host,root,drawn='',latest=0,drag=null,dragged=false,timer,awake=true,over=false,leaving=false,spot={x:.5,y:.985},dir='horizontal';
 const hide=()=>{latest++;host?.remove()};
 const make=(tag,props)=>Object.assign(document.createElement(tag),props);
 // spot is a share of the free space, so it fits any window size and can't end up off screen
 const clamp=v=>Math.min(1,Math.max(0,v));
 const room=()=>({x:Math.max(1,innerWidth-host.offsetWidth),y:Math.max(1,innerHeight-host.offsetHeight)});
 function place(){
  if(!host?.isConnected)return;
  const r=room();
  host.style.setProperty('left',spot.x*r.x+'px','important');
  host.style.setProperty('top',spot.y*r.y+'px','important');
 }
 // follow the pointer across the whole window: a quick flick leaves the island before the drag starts
 function move(e){
  if(!drag)return;
  if(!(e.buttons&1)){drop();return}
  // a few pixels of slack, so a click is still a click
  if(!dragged){
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
   dragged=true;drag.isle.setPointerCapture(drag.id);
  }
  const r=room();
  spot={x:clamp((e.clientX-drag.dx)/r.x),y:clamp((e.clientY-drag.dy)/r.y)};
  place();
 }
 function drop(){
  if(!drag)return;
  drag=null;
  removeEventListener('pointermove',move,true);
  removeEventListener('pointerup',drop,true);removeEventListener('pointercancel',drop,true);
  if(dragged)chrome.storage.local.set({islandSpot:spot});
 }
 function movable(isle){
  isle.onpointerdown=e=>{
   dragged=false;
   if(e.button)return;
   const box=host.getBoundingClientRect();
   drag={isle,id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-box.left,dy:e.clientY-box.top};
   addEventListener('pointermove',move,true);
   addEventListener('pointerup',drop,true);addEventListener('pointercancel',drop,true);
  };
  // letting go after a drag must not count as a click on a tab or Exit
  isle.addEventListener('click',e=>{if(dragged){e.stopPropagation();e.preventDefault();dragged=false}},true);
 }
 function paint(){
  if(!host)return;
  // fades out, but comes back instantly
  const set=(k,v)=>host.style.setProperty(k,v,'important');
  set('transition',awake?'none':'opacity .25s,visibility .25s');
  set('opacity',awake?'1':'0');set('visibility',awake?'visible':'hidden');
 }
 function arm(){
  clearTimeout(timer);
  timer=setTimeout(()=>{
   // never while you're on it or dragging it; a background window keeps it, ready for the next switch
   if(drag||document.hidden||over)return arm();
   awake=false;paint();
  },4000);
 }
 function wake(){if(leaving)return;awake=true;paint();arm()}
 // Chrome can't animate a tab between windows, so a soft curtain covers the move:
 // it fades in, travels with the tab, and fades away once everything has settled
 let curtain,sheet,giveUp;
 const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const fade=(el,frames,ms,easing='cubic-bezier(.4,0,.2,1)')=>el.animate(frames,{duration:still?0:ms,easing,fill:'both'});
 function cover(instant){
  curtain=make('div',{popover:'manual'});
  curtain.style.cssText='all:initial!important;display:block!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important';
  sheet=make('div');
  sheet.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#111114;color:#f5f5f7;font:500 15px system-ui,sans-serif';
  const label=make('span',{textContent:'Leaving focus'});
  sheet.append(label);curtain.attachShadow({mode:'closed'}).append(sheet);
  document.documentElement.append(curtain);curtain.showPopover?.();
  fade(label,[{opacity:0,transform:'translateY(6px)'},{opacity:.85,transform:'none'}],360);
  return fade(sheet,[{opacity:0},{opacity:1}],instant?0:320).finished;
 }
 function lift(){
  clearTimeout(giveUp);
  const old=curtain;if(!old)return;
  curtain=null;leaving=false;
  if(document.hidden){old.remove();return} // nothing to animate out of sight
  fade(sheet,[{opacity:1},{opacity:0}],450);
  setTimeout(()=>old.remove(),500); // a timer, because a background tab's animation may never finish
 }
 async function exit(){
  if(leaving)return;
  leaving=true;awake=false;clearTimeout(timer);paint();
  await cover();
  giveUp=setTimeout(lift,6000); // never leave the page covered
  chrome.runtime.sendMessage({type:'exit'});
 }
 // bring it back when the cursor returns to where it sits
 addEventListener('mousemove',e=>{
  if(!host?.isConnected)return;
  const b=host.getBoundingClientRect(),near=24;
  if(e.clientX>=b.left-near&&e.clientX<=b.right+near&&e.clientY>=b.top-near&&e.clientY<=b.bottom+near)wake();
 },{capture:true,passive:true});
 function show(tabs){
  if(drag)return; // don't redraw under the cursor
  if(!host){
   host=make('div',{popover:'manual'});
   root=host.attachShadow({mode:'closed'});
   host.onmouseenter=host.onmousemove=()=>over=true;
   host.onmouseleave=()=>{over=false;arm()}; // the 4 seconds start when you leave
  }
  // unchanged: leave the island exactly as it is, so it never blinks
  const next=JSON.stringify([dir,tabs]);
  if(next===drawn&&host.isConnected)return;
  drawn=next;
  host.style.cssText='all:initial!important;display:block!important;position:fixed!important;inset:auto!important;margin:0!important;width:max-content!important;height:max-content!important;max-width:96vw!important;z-index:2147483647!important';
  const isle=make('div',{className:dir==='vertical'?'isle side':'isle'});
  movable(isle);
  for(const t of tabs){
   const b=make('button',{title:t.title,className:t.current?'on':''});
   if(t.icon){const i=make('img',{src:t.icon,alt:''});i.onerror=()=>i.remove();b.append(i)}
   b.append(make('span',{textContent:t.title}));
   b.onclick=()=>{if(!t.current)chrome.runtime.sendMessage({type:'switch',id:t.id})};
   isle.append(b);
  }
  isle.append(make('button',{id:'exit',textContent:'Exit',onclick:exit}));
  root.replaceChildren(make('style',{textContent:`
   .isle{display:flex;gap:6px;padding:7px;border-radius:30px;background:#1c1c1ff2;box-shadow:0 8px 30px #0008;font:13px system-ui,sans-serif;cursor:grab;user-select:none;touch-action:none}
   img{pointer-events:none}
   .side{flex-direction:column;border-radius:24px;max-height:90vh;overflow-y:auto}.side button{flex:none;justify-content:center}
   button{display:flex;align-items:center;gap:7px;min-width:0;max-width:200px;height:34px;padding:0 14px;border:0;border-radius:20px;background:#343438;color:#f5f5f7;font:inherit;cursor:pointer}
   button.on{background:#6e6cf0}img{width:16px;height:16px}span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
   #exit{flex:none;background:#f5f5f7;color:#1d1d1f;font-weight:600}`}),isle);
  const fresh=!host.isConnected;
  if(fresh){
   document.documentElement.append(host);
   if(!document.fullscreenElement)host.showPopover?.();
  }
  place();
  fresh?wake():paint();
 }
 // ask whether this tab is in a focus window, and draw or remove the island to match
 async function refresh(){
  if(!chrome.runtime?.id)return clearInterval(poll);
  const mine=++latest;
  const tabs=await chrome.runtime.sendMessage({type:'island'}).catch(()=>undefined);
  if(mine!==latest||tabs===undefined)return;
  tabs?show(tabs):host?.remove();
 }
 chrome.runtime.onMessage.addListener(m=>{
  if(m.type==='showIsland'){wake();refresh()}
  if(m.type==='hideIsland')hide();
  if(m.type==='cover'&&!curtain){cover(true);giveUp=setTimeout(lift,6000)}
  if(m.type==='exitDone')setTimeout(lift,250); // let the page finish resizing
 });
 // until you first drag it, start where the old Island setting had it
 chrome.storage.local.get(['islandSpot','islandPos','islandDir']).then(v=>{
  dir=v.islandDir||dir;
  spot=v.islandSpot||{x:.5,y:v.islandPos==='top'?.015:.985};refresh();
 });
 chrome.storage.onChanged.addListener(c=>{if(c.islandSpot){spot=c.islandSpot.newValue;place()}});
 chrome.storage.onChanged.addListener(c=>{if(c.islandDir){dir=c.islandDir.newValue;refresh()}});
 addEventListener('resize',place);
 addEventListener('focus',()=>{wake();refresh()});
 document.addEventListener('visibilitychange',()=>{over=false;if(!document.hidden){wake();refresh()}});
 // stay out of the way of a full-screen video
 document.addEventListener('fullscreenchange',()=>{if(host?.isConnected)document.fullscreenElement?host.hidePopover():(host.showPopover(),place())});
 // keeps titles current, and puts the island back if the page removes it
 const poll=setInterval(()=>{if(!document.hidden)refresh()},2000);
})();

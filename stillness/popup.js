const $=id=>document.getElementById(id);let mins=25,c;
const params=new URLSearchParams(location.search),framed=window!==top;
// inside a web page, only run if the extension itself opened this panel
if(framed)chrome.storage.session.get('panel').then(({panel})=>{
 if(!panel||panel!==params.get('t'))return document.body.remove();
 chrome.storage.session.remove('panel');
 new ResizeObserver(()=>parent.postMessage({height:document.body.offsetHeight},'*')).observe(document.body);
 addEventListener('keydown',e=>{if(e.key==='Escape')close_()});
});
const close_=()=>framed?parent.postMessage({close:true},'*'):window.close();
const fmt=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function draw(){
 const s=c.session,left=s?Math.max(0,Math.ceil((s.end-Date.now())/1000)):0;
 $('time').textContent=fmt(s?left:mins*60);
 $('ring').style.setProperty('--p',s?left/(s.mins*60)*100+'%':'100%');
 $('state').textContent=s?(c.modes.find(m=>m.id===s.mode)?.name||'Focusing'):isActive(c)?'Blocking is on':'Ready';
 $('setup').hidden=!!s;
 $('pill').textContent=isActive(c)?'Blocking':'Off';$('pill').classList.toggle('on',isActive(c));
 $('go').textContent=s?(s.strict?'Locked until the timer ends':'End session'):'Start focus';
 const list=c.modes.find(m=>m.id===$('mode').value)?.sites||c.sites,empty=!s&&!list.length&&!c.words.length&&!c.modes.find(m=>m.id===$('mode').value)?.allow;
 if(empty)$('go').textContent='Add sites to this list first';
 $('go').disabled=!!(s&&s.strict)||empty;
 const d=c.stats[today()]||{blocks:0,mins:0};
 $('stats').textContent=`Today: ${d.mins} min focused, ${d.blocks} visits blocked`;
}
const refresh=async()=>{c=await load();
 $('mode').replaceChildren(new Option('General blocklist',''),...c.modes.map(m=>new Option(m.allow?`${m.name} (allow only)`:m.name,m.id)));
 $('mode').value=c.modes.some(m=>m.id===c.lastMode)?c.lastMode:'';draw()};
$('mode').onchange=e=>chrome.storage.local.set({lastMode:e.target.value});
const pick=b=>[...$('seg').children].forEach(x=>x.classList.toggle('on',x===b));
$('custom').oninput=e=>{const v=Math.round(+e.target.value);if(v>=1&&v<=720){mins=v;pick(e.target);draw()}};
$('seg').onclick=e=>{if(!e.target.dataset.m)return;mins=+e.target.dataset.m;
 [...$('seg').children].forEach(b=>b.classList.toggle('on',b===e.target));draw()};
$('go').onclick=()=>chrome.runtime.sendMessage(c.session?{type:'stop'}:{type:'start',mins,mode:$('mode').value,strict:$('strict').checked});
$('block').onclick=async()=>{
 const [t]=await chrome.tabs.query({active:true,currentWindow:true});
 const d=t.url?.startsWith('http')&&cleanDomain(t.url);
 if(!d){$('block').textContent='Not available';return}
 const run=c.modes.find(m=>m.id===c.session?.mode);
 if(run?.allow){
  await chrome.storage.local.set({modes:c.modes.map(m=>m===run?{...m,sites:m.sites.filter(x=>!matches([x],d))}:m)});
  $('block').textContent='Site blocked';return;
 }
 await chrome.storage.local.set({...(c.modes.some(m=>m.id===c.session?.mode)?{modes:c.modes.map(m=>m.id===c.session.mode?{...m,sites:[...new Set([...m.sites,d])]}:m)}:{sites:[...new Set([...c.sites,d])]})});
 $('block').textContent='Site blocked';
};
$('opts').onclick=()=>chrome.runtime.openOptionsPage();
chrome.storage.onChanged.addListener(refresh);
refresh();setInterval(refresh,1000);

(async()=>{
 const [t]=await chrome.tabs.query({active:true,currentWindow:true});
 const d=t.url?.startsWith('http')&&cleanDomain(t.url);
 const {focusSites=[]}=await chrome.storage.local.get('focusSites');
 $('auto').disabled=!d;$('auto').checked=focusSites.includes(d);
 $('auto').onchange=async e=>{
  const {focusSites=[]}=await chrome.storage.local.get('focusSites');
  await chrome.storage.local.set({focusSites:e.target.checked?[...new Set([...focusSites,d])]:focusSites.filter(x=>x!==d)});
 };
 $('win').onclick=async()=>{
  const tabs=await chrome.tabs.query({highlighted:true,currentWindow:true});
  chrome.runtime.sendMessage({type:'focusTabs',ids:tabs.map(x=>x.id)});close_();
 };
})();

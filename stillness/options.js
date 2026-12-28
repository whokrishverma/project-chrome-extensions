const $=id=>document.getElementById(id);let c,editing='',renaming=false,sure=false;
const save=o=>chrome.storage.local.set(o);
const el=(tag,props,...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
async function draw(){
 c=await load();const lock=isStrict(c),s=c.schedule;
 $('lock').hidden=!lock;
 $('pill').textContent=isActive(c)?'Blocking':'Off';$('pill').classList.toggle('on',isActive(c));
 $('count').textContent=`${c.sites.length} sites, for schedule and all-time blocking`;
 $('list').replaceChildren(...(c.sites.length?c.sites.map(d=>el('div',{className:'row site'},logo(d),el('span',{title:d},d),
  el('button',{className:'plain',textContent:'Remove',disabled:lock,onclick:()=>save({sites:c.sites.filter(x=>x!==d)})}))):[el('p',{className:'sub'},'Add a website to start blocking.')]));
 const mode=c.modes.find(m=>m.id===editing)||c.modes[0];editing=mode?.id||'';
 $('pickMode').replaceChildren(...c.modes.map(m=>renaming&&m.id===editing?renameBox(m):el('button',{textContent:m.name,ariaPressed:String(m.id===editing),onclick:()=>{editing=m.id;renaming=sure=false;draw()}})));
 $('renMode').disabled=!mode||lock;
 $('delMode').textContent=sure?'Confirm delete':'Delete';
 $('pickMode').querySelector('input')?.select();
 $('delMode').disabled=!mode||lock;
 $('modeSite').disabled=$('addModeSite').disabled=!mode||lock&&!!mode.allow;
 for(const [id,v] of [['typeBlock',false],['typeAllow',true]]){const b=$(id);b.disabled=!mode||lock;b.classList.toggle('on',!!mode&&!!mode.allow===v);
  b.onclick=()=>save({modes:c.modes.map(m=>m.id===mode.id?{...m,allow:v}:m)})}
 $('modeSites').replaceChildren(...(mode?.sites.length?mode.sites.map(d=>el('div',{className:'row site'},logo(d),el('span',{title:d},d),
  el('button',{className:'plain',textContent:'Remove',disabled:lock&&!mode.allow,onclick:()=>setModeSites(mode.sites.filter(x=>x!==d))}))):[el('p',{className:'sub'},mode?mode.allow?'No sites yet. Add the ones you want to stay open.':'No sites yet. Add the ones this mode should block.':'Create a mode to get started.')]));
 $('words').replaceChildren(...(c.words.length?c.words.map(w=>el('div',{className:'row site'},el('span',{title:w},w),
  el('button',{className:'plain',textContent:'Remove',disabled:lock,onclick:()=>save({words:c.words.filter(x=>x!==w)})}))):[el('p',{className:'sub'},'No blocked words yet.')]));
 $('always').checked=c.always;$('on').checked=s.on;$('start').value=s.start;$('end').value=s.end;
 $('days').replaceChildren(...['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((n,i)=>el('button',{textContent:n[0],title:n,ariaLabel:n,disabled:lock,ariaPressed:String(s.days.includes(i)),
  onclick:()=>save({schedule:{...s,days:s.days.includes(i)?s.days.filter(x=>x!==i):[...s.days,i]}})})));
 for(const id of ['always','on','start','end'])$(id).disabled=lock;
 const week=[0,1,2,3,4,5,6].map(i=>{const day=new Date();day.setDate(day.getDate()-day.getDay()+i);
  return {day,mins:0,blocks:0,...c.stats[day.toLocaleDateString('en-CA')]}});
 const max=Math.max(60,...week.map(v=>v.mins));
 $('mins').textContent=week.reduce((a,v)=>a+v.mins,0);$('hits').textContent=week.reduce((a,v)=>a+v.blocks,0);
 $('hist').replaceChildren(...week.map(v=>el('div',{className:'bar',title:`${v.mins} min focused, ${v.blocks} blocked`},
  el('div',{},el('i',{style:`height:${v.mins/max*100}%`})),el('small',{},v.day.toLocaleDateString(undefined,{weekday:'narrow'})))));
}
function add(){const d=cleanDomain($('site').value);
 if(!d){$('site').setCustomValidity('Enter a website like example.com');$('site').reportValidity();return}
 $('site').value='';save({sites:[...new Set([...c.sites,d])]})}
$('add').onclick=add;
$('site').oninput=()=>$('site').setCustomValidity('');
$('site').onkeydown=e=>{if(e.key==='Enter')add()};
$('always').onchange=e=>save({always:e.target.checked});
for(const id of ['on','start','end'])$(id).onchange=e=>{const v=id==='on'?e.target.checked:e.target.value;if(v!=='')save({schedule:{...c.schedule,[id]:v}})};
chrome.storage.onChanged.addListener(draw);draw();
function addMode(){const name=$('name').value.trim();if(!name)return;
 editing=crypto.randomUUID();$('name').value='';save({modes:[...c.modes,{id:editing,name,sites:[]}]})}
$('addMode').onclick=addMode;
$('name').onkeydown=e=>{if(e.key==='Enter')addMode()};
$('delMode').onclick=()=>{
 if(!sure){sure=true;draw();setTimeout(()=>{if(sure){sure=false;draw()}},3000);return}
 sure=false;save({modes:c.modes.filter(m=>m.id!==editing)});
};
$('renMode').onclick=()=>{renaming=true;sure=false;draw()};
// Enter or clicking away saves, Escape cancels
function renameBox(mode){
 const done=async keep=>{if(!renaming)return;renaming=false;const name=box.value.trim();
  if(keep&&name&&name!==mode.name)await save({modes:c.modes.map(m=>m.id===mode.id?{...m,name}:m)});draw()};
 const box=el('input',{value:mode.name,maxLength:30,ariaLabel:'Mode name',onblur:()=>done(true),
  onkeydown:e=>{if(e.key==='Enter')done(true);if(e.key==='Escape')done(false)}});
 return box;
}
const setModeSites=sites=>save({modes:c.modes.map(m=>m.id===editing?{...m,sites}:m)});
function addModeSite(){const i=$('modeSite'),d=cleanDomain(i.value),m=c.modes.find(x=>x.id===editing);
 if(!d){i.setCustomValidity('Enter a website like example.com');i.reportValidity();return}
 i.value='';if(m)setModeSites([...new Set([...m.sites,d])])}
$('addModeSite').onclick=addModeSite;
$('modeSite').oninput=()=>$('modeSite').setCustomValidity('');
$('modeSite').onkeydown=e=>{if(e.key==='Enter')addModeSite()};
function addWord(){const w=normalize($('word').value).trim();if(!w)return;
 $('word').value='';save({words:[...new Set([...c.words,w])]})}
$('addWord').onclick=addWord;
$('word').onkeydown=e=>{if(e.key==='Enter')addWord()};
// icon comes straight from the site itself, so your list isn't sent to a third party
const icons={};
function logo(d){
 const box=el('i',{},d[0]),paths=['apple-touch-icon.png','favicon.ico'];
 const img=new Image();img.alt='';
 let n=0;
 img.onload=()=>{icons[d]=img.src;box.replaceChildren(img)};
 img.onerror=()=>{if(++n<paths.length)img.src=`https://${d}/${paths[n]}`};
 if(icons[d]){img.src=icons[d];box.replaceChildren(img)}else img.src=`https://${d}/${paths[0]}`;
 return box;
}
// open tabs that can be moved into the full-screen focus window
const picked=new Set();
function openButton(){
 $('openTabs').disabled=!picked.size;
 $('openTabs').textContent=picked.size?`Open ${picked.size} full screen`:'Open full screen';
}
async function drawTabs(){
 const wins=await chrome.windows.getAll({populate:true,windowTypes:['normal','popup']});
 const {focus={}}=await chrome.storage.session.get('focus');
 const {focusSites=[]}=await chrome.storage.local.get('focusSites');
 const inFocus=t=>focus[t.id]?.focusWin===t.windowId;
 const tabs=wins.flatMap(w=>w.tabs.filter(t=>t.url?.startsWith('http')&&(w.type==='normal'||inFocus(t))))
  .sort((a,b)=>inFocus(b)-inFocus(a));
 for(const id of picked)if(!tabs.some(t=>t.id===id&&!inFocus(t)))picked.delete(id);
 const rows=tabs.map(t=>{
  const icon=el('i',{},(cleanDomain(t.url)||'•')[0]);
  if(t.favIconUrl)icon.replaceChildren(el('img',{src:t.favIconUrl,alt:''}));
  const name=el('span',{title:t.url},t.title||t.url);
  if(inFocus(t))return el('div',{className:'row site'},icon,name,el('small',{},'In full screen'),
   el('button',{className:'plain',textContent:'Return',onclick:()=>chrome.runtime.sendMessage({type:'returnTab',id:t.id})}));
  return el('label',{className:'row site'},icon,name,
   el('input',{type:'checkbox',checked:picked.has(t.id),onchange:e=>{e.target.checked?picked.add(t.id):picked.delete(t.id);openButton()}}));
 });
 const auto=focusSites.map(d=>el('div',{className:'row site'},logo(d),el('span',{},d),el('small',{},'Always full screen'),
  el('button',{className:'plain',textContent:'Remove',onclick:()=>chrome.storage.local.set({focusSites:focusSites.filter(x=>x!==d)})})));
 $('tabs').replaceChildren(...rows,...auto);
 if(!rows.length&&!auto.length)$('tabs').append(el('p',{className:'sub'},'Open a website in another tab and it will appear here.'));
 openButton();
}
chrome.storage.onChanged.addListener((ch,area)=>{if(area==='session'||ch.focusSites)drawTabs()});
$('openTabs').onclick=()=>{chrome.runtime.sendMessage({type:'focusTabs',ids:[...picked]});picked.clear();openButton()};
for(const ev of ['onCreated','onRemoved','onAttached'])chrome.tabs[ev].addListener(drawTabs);
chrome.tabs.onUpdated.addListener((_,ch)=>{if(ch.title||ch.url||ch.favIconUrl)drawTabs()});
drawTabs();
// which way the focus island is laid out
chrome.storage.local.get({islandDir:'horizontal'}).then(v=>$('islandDir').value=v.islandDir);
$('islandDir').onchange=e=>chrome.storage.local.set({islandDir:e.target.value});

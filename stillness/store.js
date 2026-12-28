const DEFAULTS={sites:['youtube.com','instagram.com','x.com','facebook.com','reddit.com'],session:null,always:false,words:[],lastMode:'',
 modes:[{id:'work',name:'Work',sites:['youtube.com','instagram.com','x.com','facebook.com','reddit.com']}],
 schedule:{on:false,days:[1,2,3,4,5],start:'09:00',end:'17:00'},stats:{}};
const load=()=>chrome.storage.local.get(DEFAULTS);
const today=()=>new Date().toLocaleDateString('en-CA');
function inSchedule(s,now=new Date()){
 if(!s.on)return false;
 const t=now.toTimeString().slice(0,5),d=now.getDay();
 if(s.start<s.end)return s.days.includes(d)&&t>=s.start&&t<s.end;
 // overnight: early hours belong to the previous day's window
 return (s.days.includes(d)&&t>=s.start)||(s.days.includes((d+6)%7)&&t<s.end);
}
const isActive=c=>!!(c.session&&c.session.end>Date.now())||c.always||inSchedule(c.schedule);
const isStrict=c=>!!(c.session?.strict&&c.session.end>Date.now());
function cleanDomain(v){
 try{const h=new URL(v.includes('://')?v.trim():'https://'+v.trim()).hostname.replace(/^www\./,'');
  return h.includes('.')?h:null}catch{return null}
}
// what is blocked right now: listed sites, plus (allow-only mode) everything not allowed
function blockSpec(c){
 const s=c.session&&c.session.end>Date.now()?c.session:null;
 const mode=s&&c.modes.find(m=>m.id===s.mode);
 const general=c.always||inSchedule(c.schedule)||(s&&!mode)?c.sites:[];
 return {sites:[...new Set([...general,...(mode&&!mode.allow?mode.sites:[])])],allow:mode?.allow?mode.sites:null};
}
const matches=(list,h)=>list.some(d=>h===d||h.endsWith('.'+d));
function isBlocked(c,h){const {sites,allow}=blockSpec(c);return matches(sites,h)||!!allow&&!matches(allow,h)}
// matches words that start with a blocked word, in any text, in any language
const normalize=t=>' '+t.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).join(' ')+' ';
function wordHit(c,url,title=''){
 if(!isActive(c)||!url?.startsWith('http'))return;
 let u=url;try{u=decodeURIComponent(url)}catch{}
 const text=normalize(u)+normalize(title);
 return c.words.find(w=>text.includes(' '+w));
}

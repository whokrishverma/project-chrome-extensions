const url=location.hash.slice(1),host=cleanDomain(url)||'This site';
const word=new URLSearchParams(location.search).get('w');
document.getElementById('msg').textContent=word?`This page mentions “${word}”, a blocked word.`:`${host} is blocked so you can focus.`;
chrome.runtime.sendMessage({type:'blocked'});
document.getElementById('back').onclick=()=>chrome.tabs.getCurrent(t=>chrome.tabs.update(t.id,{url:'chrome://newtab'}));
// return to the page once blocking ends
setInterval(async()=>{const c=await load();
 if(url.startsWith('http')&&(!isActive(c)||(!isBlocked(c,new URL(url).hostname)&&!(word&&c.words.includes(word)))))location.replace(url)},3000);

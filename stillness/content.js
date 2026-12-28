// checks the visible page text, including content that loads later
async function scan(){
 if(!chrome.runtime?.id)return clearInterval(timer);
 const c=await load();
 if(!c.words.length||document.hidden||!document.body)return;
 const word=wordHit(c,location.href,document.title+' '+document.body.innerText);
 if(word)chrome.runtime.sendMessage({type:'word',word});
}
const timer=setInterval(scan,2000);
chrome.storage.onChanged.addListener(scan);
document.addEventListener('visibilitychange',scan);
scan();

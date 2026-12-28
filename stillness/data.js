// totals for today and all time, from the daily stats
(()=>{
 const time=m=>m<60?m+'m':Math.floor(m/60)+'h '+m%60+'m';
 const sum=days=>days.reduce((a,d)=>{
  for(const k of ['blocks','mins','sessions'])a[k]+=d[k]||0;
  for(const [n,m] of Object.entries(d.modes||{}))a.modes[n]=(a.modes[n]||0)+m;
  return a;
 },{blocks:0,mins:0,sessions:0,modes:{}});
 async function draw(){
  const {stats}=await load(),now=sum([stats[today()]||{}]),all=sum(Object.values(stats));
  const row=(cells,tag='td')=>{const tr=document.createElement('tr');
   tr.append(...cells.map(t=>Object.assign(document.createElement(tag),{textContent:t})));return tr};
  const modes=Object.keys(all.modes).sort((a,b)=>all.modes[b]-all.modes[a]);
  document.getElementById('dataTable').replaceChildren(
   row(['','Today','Till date'],'th'),
   row(['Visits blocked',now.blocks,all.blocks]),
   row(['Time focused',time(now.mins),time(all.mins)]),
   row(['Sessions',now.sessions,all.sessions]),
   ...(modes.length?[row(['Time by focus mode','',''],'th'),...modes.map(n=>row([n,time(now.modes[n]||0),time(all.modes[n]||0)]))]:[]));
  const first=Object.keys(stats).sort()[0];
  document.getElementById('dataNote').textContent=(first?`Tracking since ${first}. `:'')+'Sessions and mode times count from this version on.';
 }
 chrome.storage.onChanged.addListener(draw);draw();
})();

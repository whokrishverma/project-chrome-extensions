// two tabs in the side bar: the focus controls and the full settings
const tabs=[...document.querySelectorAll('[role=tab]')],page=document.getElementById('page');
const show=name=>{
 for(const t of tabs){const on=t.dataset.page===name;t.classList.toggle('on',on);t.setAttribute('aria-selected',on)}
 if(!page.src.endsWith(name))page.src=name;
};
for(const t of tabs)t.onclick=()=>show(t.dataset.page);
// the gear inside the focus controls switches tabs instead of opening a new page
addEventListener('message',e=>{if(e.source===page.contentWindow&&e.data?.settings)show('options.html')});

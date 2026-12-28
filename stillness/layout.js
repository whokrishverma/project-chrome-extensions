// in edit mode drag a panel anywhere to move it, or pull any edge or corner to resize; the layout is saved on this device
(()=>{
 const box=document.querySelector('.cols'),cards=[...box.querySelectorAll('.card')],KEY='layout';
 const wide=matchMedia('(min-width:821px)'),EDGE=10,MINW=240,MINH=160;
 let saved=null,top=1,editing=false;
 try{const s=JSON.parse(localStorage.getItem(KEY));if(s?.length===cards.length)saved=s}catch{}
 const place=(el,r)=>Object.assign(el.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px',zIndex:r.z||1});
 function apply(){
  const free=!!saved&&wide.matches;
  box.classList.toggle('free',free);
  cards.forEach((c,i)=>{if(free){place(c,saved[i]);top=Math.max(top,saved[i].z||1)}else c.removeAttribute('style')});
 }
 // which edges the pointer is on: '', 'n', 'se', ...
 const edges=(c,e)=>{const r=c.getBoundingClientRect();
  return(e.clientY-r.top<EDGE?'n':r.bottom-e.clientY<EDGE?'s':'')+(e.clientX-r.left<EDGE?'w':r.right-e.clientX<EDGE?'e':'')};
 const cursor=d=>d?({n:'ns',s:'ns',e:'ew',w:'ew',ne:'nesw',sw:'nesw',nw:'nwse',se:'nwse'})[d]+'-resize':'move';
 function begin(e,i){
  if(!editing||e.button||!wide.matches)return;
  e.preventDefault();
  const el=cards[i],dir=edges(el,e);
  if(!saved){ // first move: freeze every panel where it is now
   const b=box.getBoundingClientRect();
   saved=cards.map(c=>{const r=c.getBoundingClientRect();return{x:r.left-b.left,y:r.top-b.top,w:r.width,h:r.height,z:1}});
  }
  const r=saved[i],o={...r},sx=e.clientX+box.scrollLeft,sy=e.clientY+box.scrollTop;
  let px=e.clientX,py=e.clientY,frame=0,over=-1,timer=0,swapped=false;
  r.z=++top;apply();
  el.setPointerCapture(e.pointerId);
  document.body.style.cursor=cursor(dir);
  const draw=()=>{
   frame=0;
   const dx=px+box.scrollLeft-sx,dy=py+box.scrollTop-sy;
   if(!dir){r.x=Math.max(0,o.x+dx);r.y=Math.max(0,o.y+dy)}
   if(dir.includes('e'))r.w=Math.max(MINW,o.w+dx);
   if(dir.includes('s'))r.h=Math.max(MINH,o.h+dy);
   // left and top edges move the panel while the opposite edge stays put
   if(dir.includes('w')){r.x=Math.max(0,Math.min(o.x+dx,o.x+o.w-MINW));r.w=o.x+o.w-r.x}
   if(dir.includes('n')){r.y=Math.max(0,Math.min(o.y+dy,o.y+o.h-MINH));r.h=o.y+o.h-r.y}
   place(el,r);
  };
  // holding a moved panel over another for a moment swaps their positions and sizes
  const under=()=>cards.reduce((best,c,j)=>{const b=c.getBoundingClientRect();
   return j!==i&&px>=b.left&&px<=b.right&&py>=b.top&&py<=b.bottom&&(best<0||saved[j].z>saved[best].z)?j:best},-1);
  const aim=j=>{
   if(j===over)return;
   clearTimeout(timer);cards[over]?.classList.remove('swap');over=j;
   if(j>=0){cards[j].classList.add('swap');timer=setTimeout(swap,700)}
  };
  function swap(){
   const j=over,t=saved[j],target={...t};
   swapped=true;aim(-1);cancelAnimationFrame(frame);el.onpointermove=hover;
   Object.assign(t,o,{z:target.z});Object.assign(r,target,{z:r.z});
   place(cards[j],t);place(el,r);
   el.releasePointerCapture(e.pointerId); // ends this drag
  }
  el.onpointermove=m=>{px=m.clientX;py=m.clientY;frame||=requestAnimationFrame(draw);if(!dir)aim(under())}; // one update per screen frame
  el.onlostpointercapture=()=>{
   aim(-1);cancelAnimationFrame(frame);if(!swapped)draw();
   el.onlostpointercapture=null;el.onpointermove=hover;document.body.style.cursor='';
   localStorage.setItem(KEY,JSON.stringify(saved));
  };
 }
 function hover(e){this.style.cursor=editing&&wide.matches?cursor(edges(this,e)):''}
 cards.forEach((c,i)=>{c.onpointerdown=e=>begin(e,i);c.onpointermove=hover});
 document.getElementById('reset').onclick=()=>{localStorage.removeItem(KEY);saved=null;apply()};
 const btn=document.getElementById('edit');
 const setEditing=on=>{editing=on;box.classList.toggle('editing',on);if(!on)cards.forEach(c=>c.style.cursor='');btn.textContent=on?'Done':'Edit layout';btn.setAttribute('aria-pressed',on)};
 btn.onclick=()=>setEditing(!editing);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&editing)setEditing(false)});
 // presets: named copies of the current layout (null means the default one)
 const $=id=>document.getElementById(id),copy=v=>JSON.parse(JSON.stringify(v));
 let presets=[];
 try{const p=JSON.parse(localStorage.getItem('presets'));if(Array.isArray(p))presets=p}catch{}
 const node=(tag,props)=>Object.assign(document.createElement(tag),props);
 function list(){
  localStorage.setItem('presets',JSON.stringify(presets));
  $('presetList').replaceChildren(...(presets.length?presets.map((p,i)=>{
   const row=node('div',{className:'row'});
   row.append(node('span',{textContent:p.name}),
    node('button',{className:'plain',textContent:'Apply',onclick:()=>{
     saved=copy(p.layout);
     if(saved)localStorage.setItem(KEY,JSON.stringify(saved));else localStorage.removeItem(KEY);
     apply();$('presets').hidePopover();
    }}),
    node('button',{className:'plain',textContent:'Delete',onclick:()=>{presets.splice(i,1);list()}}));
   return row;
  }):[node('p',{className:'sub',textContent:'Arrange the panels, then save the layout here.'})]));
 }
 $('presetForm').onsubmit=e=>{
  e.preventDefault();
  const name=$('presetName').value.trim();if(!name)return;
  const preset={name,layout:copy(saved)},i=presets.findIndex(p=>p.name===name);
  if(i<0)presets.push(preset);else presets[i]=preset; // same name overwrites
  $('presetName').value='';list();
 };
 list();
 wide.onchange=apply;apply();
})();

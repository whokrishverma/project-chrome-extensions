// "coming soon" list, saved on this device
(()=>{
 const KEY='archive',$=id=>document.getElementById(id);
 let items=['Popup UI fix','Music BGM','Hover Dynamic Island or popup in full-screen mode'];
 try{const s=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(s))items=s}catch{}
 const save=()=>{localStorage.setItem(KEY,JSON.stringify(items));draw()};
 function draw(){
  $('ideas').replaceChildren(...items.map((text,i)=>{
   const row=document.createElement('div'),label=document.createElement('span'),del=document.createElement('button');
   row.className='row';label.textContent=text;del.className='plain';del.textContent='Remove';
   del.onclick=()=>{items.splice(i,1);save()};
   row.append(label,del);return row;
  }));
 }
 $('ideaForm').onsubmit=e=>{e.preventDefault();const v=$('idea').value.trim();if(v){items.push(v);$('idea').value='';save()}};
 draw();
})();

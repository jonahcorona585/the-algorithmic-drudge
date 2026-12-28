(()=>{
"use strict";
const target=document.getElementById("radio-rankings-list");if(!target)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/rankings";
let pending=false,last=0;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
async function refresh(){
 if(pending)return;pending=true;
 try{
  const res=await fetch(api,{cache:"no-store"});if(!res.ok)throw Error();
  const {rankings=[]}=await res.json();target.replaceChildren();
  if(!rankings.length){target.append(el("p","community-note","No standings yet. Join MLK Park to earn your first point."));return;}
  const list=el("ol","radio-rank-list");
  for(const row of rankings){
   const item=el("li","radio-rank-row"),rank=el("span","radio-rank-number",String(row.rank).padStart(2,"0"));
   const m=/^style:([1-8])$/.exec(row.appearance_seed||""),img=el("img","radio-rank-avatar");
   img.alt="";img.loading="lazy";img.src="park-cast/night-0"+(m?m[1]:"1")+".webp";
   item.append(rank,img,el("strong","radio-rank-name",row.nickname),el("span","radio-rank-points",row.points+" pts"));list.append(item);
  }
  target.append(list);last=Date.now();
 }catch{if(!last)target.textContent="Rankings are temporarily unavailable.";}
 finally{pending=false;}
}
window.addEventListener("585:points-changed",refresh);
document.addEventListener("click",e=>{if(e.target.closest('[data-tab="rankings"]'))refresh();});
window.addEventListener("hashchange",()=>{if(location.hash==="#rankings")refresh();});
setInterval(()=>{if(!document.hidden&&!target.closest("[hidden]")&&Date.now()-last>60000)refresh();},60000);
refresh();
})();

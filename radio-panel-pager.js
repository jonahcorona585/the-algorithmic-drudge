(()=>{
"use strict";
function mount(){
 const list=document.getElementById("talent-list");if(!list||document.querySelector(".radio-list-pager"))return;
 const controls=document.createElement("div");controls.className="radio-list-pager";controls.setAttribute("aria-label","Playlist pages");
 const prev=document.createElement("button"),next=document.createElement("button"),count=document.createElement("span");
 prev.type=next.type="button";prev.textContent="‹ Previous";next.textContent="Next ›";count.setAttribute("aria-live","polite");
 controls.append(prev,count,next);list.before(controls);
 let page=0;
 const cards=()=>Array.from(list.querySelectorAll(":scope > .talent-track"));
 function render(){
  const items=cards();page=Math.max(0,Math.min(page,items.length-1));
  items.forEach((item,i)=>item.toggleAttribute("data-radio-page-hidden",i!==page));
  controls.hidden=items.length<2;prev.disabled=page===0;next.disabled=page>=items.length-1;
  count.textContent=items.length?(page+1)+" of "+items.length:"";
 }
 function go(n){page=n;render();const panel=controls.closest(".mobile-radio-panel");if(panel)panel.scrollTop=0;}
 prev.onclick=()=>go(page-1);next.onclick=()=>go(page+1);
 new MutationObserver(render).observe(list,{childList:true});
 render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
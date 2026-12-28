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
(()=>{
"use strict";
function mountUploadSteps(){
 const form=document.getElementById("upload-form");if(!form||form.dataset.stepsReady)return;
 const labels=Array.from(form.querySelectorAll(":scope > label")),submit=form.querySelector('button[type="submit"]');
 if(labels.length!==5||!submit)return;
 form.dataset.stepsReady="true";
 const groups=[labels.slice(0,3),[labels[3]],[labels[4]]],titles=["Track details","Audio file","Permission"];
 const bar=document.createElement("div");bar.className="upload-stepper";
 const label=document.createElement("span"),back=document.createElement("button"),next=document.createElement("button");
 label.setAttribute("aria-live","polite");back.type=next.type="button";back.textContent="Back";next.textContent="Continue";
 bar.append(back,label,next);submit.before(bar);
 const rules=[document.getElementById("artist-upload-policy"),document.getElementById("upload-status")].filter(Boolean);
 if(rules.length){
  const details=document.createElement("details");details.className="upload-rules";const summary=document.createElement("summary");summary.textContent="Upload rules and limits";details.append(summary);
  rules[0].before(details);rules.forEach(n=>details.append(n));
 }
 let step=0;
 function show(){
  groups.forEach((group,i)=>group.forEach(n=>{n.hidden=i!==step;}));
  back.hidden=step===0;next.hidden=step===groups.length-1;submit.hidden=step!==groups.length-1;
  label.textContent=(step+1)+" / "+groups.length+" · "+titles[step];
 }
 function advance(){
  for(const group of groups[step])for(const field of group.querySelectorAll("input,select,textarea"))if(!field.reportValidity())return;
  step=Math.min(groups.length-1,step+1);show();
  const field=groups[step][0].querySelector("input,select,textarea");field?.focus({preventScroll:true});
 }
 back.onclick=()=>{step=Math.max(0,step-1);show();};next.onclick=advance;
 form.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&step<groups.length-1&&e.target.matches("input:not([type=file]):not([type=checkbox]),select")){e.preventDefault();advance();}});
 form.addEventListener("reset",()=>setTimeout(()=>{step=0;show();},0));show();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mountUploadSteps,{once:true});else mountUploadSteps();
})();

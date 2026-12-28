(()=>{
"use strict";
function mount(){
 const list=document.getElementById("talent-list");if(!list||document.querySelector(".radio-list-pager"))return;
 const tools=document.createElement("div");tools.className="rotation-tools";
 const searchLabel=document.createElement("label"),search=document.createElement("input");
 searchLabel.textContent="Search tracks";search.type="search";search.placeholder="Title or artist";searchLabel.append(search);
 const sortLabel=document.createElement("label"),sort=document.createElement("select");sortLabel.textContent="Sort by";
 for(const [value,label] of [["station","Station order"],["votes","Most upvoted"],["plays","Most played"],["title","Title A–Z"]]){const o=document.createElement("option");o.value=value;o.textContent=label;sort.append(o);}sortLabel.append(sort);
 tools.append(searchLabel,sortLabel);list.before(tools);
 const controls=document.createElement("div");controls.className="radio-list-pager";controls.setAttribute("aria-label","Playlist pages");
 const prev=document.createElement("button"),next=document.createElement("button"),count=document.createElement("span");
 prev.type=next.type="button";prev.textContent="‹ Previous";next.textContent="Next ›";count.setAttribute("aria-live","polite");
 controls.append(prev,count,next);list.before(controls);
 const empty=document.createElement("p");empty.className="rotation-empty";empty.textContent="No tracks match your search. Try another title or artist.";empty.hidden=true;list.after(empty);
 let page=0;
 const cards=()=>Array.from(list.querySelectorAll(":scope > .talent-track"));
 function render(){
  const all=cards(),q=search.value.trim().toLocaleLowerCase();
  let matching=all.filter(n=>!q||((n.querySelector(".talent-track-head strong")?.textContent||"")+" "+(n.querySelector(".talent-track-head .community-note")?.textContent||"")).toLocaleLowerCase().includes(q));
  const title=n=>n.querySelector(".talent-track-head strong")?.textContent||"";
  const votes=n=>Number(n.querySelector('[data-vote="up"] + .vote-count')?.textContent)||0;
  const plays=n=>Number(n.querySelector(".talent-play-count")?.textContent.match(/[\d,]+/)?.[0]?.replace(/,/g,""))||0;
  if(sort.value==="votes")matching.sort((a,b)=>votes(b)-votes(a)||plays(b)-plays(a));
  if(sort.value==="plays")matching.sort((a,b)=>plays(b)-plays(a)||votes(b)-votes(a));
  if(sort.value==="title")matching.sort((a,b)=>title(a).localeCompare(title(b)));
  page=Math.max(0,Math.min(page,matching.length-1));
  const shown=matching[page];all.forEach(n=>n.toggleAttribute("data-radio-page-hidden",n!==shown));
  controls.hidden=matching.length<2;prev.disabled=page===0;next.disabled=page>=matching.length-1;
  count.textContent=matching.length?(page+1)+" of "+matching.length:"";
  empty.hidden=!q||!all.length||matching.length>0;
 }
 function go(n){page=n;render();const panel=controls.closest(".mobile-radio-panel");if(panel)panel.scrollTop=0;}
 prev.onclick=()=>go(page-1);next.onclick=()=>go(page+1);
 search.addEventListener("input",()=>go(0));sort.addEventListener("change",()=>go(0));
 new MutationObserver(render).observe(list,{childList:true});render();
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

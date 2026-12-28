(()=>{
"use strict";
const root=document.querySelector(".station-console"),scene=document.querySelector(".street-scene");if(!root||!scene)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const names=window.__585SceneLayouts?.names||{};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const box=el("details",null,"friends-map"),summary=el("summary","Downtown events · Watch scenes"),panel=el("div",null,"friends-panel");
const random=el("button","Watch a random scene"),stop=el("button","Return to my scene"),schedule=el("details"),form=el("form"),status=el("p"),list=el("div",null,"event-list");
const title=el("input"),description=el("input"),place=el("select"),time=el("input"),minutes=el("select"),tracks=el("select"),submit=el("button","Schedule event"),login=el("button","Sign in");
title.placeholder="Event name";title.required=true;title.maxLength=80;description.placeholder="Description";description.maxLength=300;
time.type="datetime-local";time.required=true;minutes.setAttribute("aria-label","Duration");place.setAttribute("aria-label","Scene");tracks.multiple=true;tracks.setAttribute("aria-label","Optional playlist, up to 8 tracks");
for(const [id,name] of Object.entries(names)){const o=el("option",name);o.value=id;place.append(o);}
for(const m of [15,30,60,90,120,180]){const o=el("option",m+" minutes");o.value=m;minutes.append(o);}minutes.value="60";
for(const b of [random,stop,login])b.type="button";submit.type="submit";stop.hidden=true;
for(const n of [title,description])n.setAttribute("aria-label",n.placeholder);
form.append(title,description,place,time,minutes,el("small","Optional station tracks · select up to 8"),tracks,submit);
schedule.append(el("summary","Schedule a virtual event"),login,form);
status.setAttribute("role","status");panel.append(random,stop,schedule,list,status);box.append(summary,panel);root.append(box);
const token=()=>window.__585ParkAccount?.token()||"",identity=()=>window.__585ParkIdentity?.get();
async function req(path,body){
 const h={};if(token())h.Authorization="Bearer "+token();if(body)h["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Events unavailable.");return d;
}
let watching=false,prior="mlk";
function go(id,slot){
 if(!names[id])return;
 const focus=()=>{if(slot)window.__585FocusSlot?.(slot);};
 if(id!==window.__585SceneId)window.addEventListener("585:scene-change",focus,{once:true});else focus();
 window.__585SelectScene?.(id);scene.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
async function watch(id,slot){
 if(window.__585Preview)return;
 try{
  if(!watching){
   prior=window.__585SceneId||"mlk";const i=identity();
   if(i)await req("/api/radio/flex",{action:"watch",enabled:true,avatar_id:i.avatar_id,scene:prior});
   watching=window.__585Watching=true;stop.hidden=false;
  }
  go(id,slot);status.textContent="Watching "+names[id]+".";
 }catch(e){status.textContent=e.message;}
}
window.__585StopWatching=async()=>{
 if(!watching)return;
 const i=identity();
 if(i)try{await req("/api/radio/flex",{action:"watch",enabled:false,avatar_id:i.avatar_id,scene:window.__585SceneId||"mlk"});}catch{}
 watching=window.__585Watching=false;stop.hidden=true;window.dispatchEvent(new Event("585:park-identity"));go(prior);status.textContent="Returned to your spot.";
};
random.onclick=()=>{const choices=Object.keys(names).filter(n=>n!==window.__585SceneId);watch(choices[Math.floor(Math.random()*choices.length)]);};
stop.onclick=()=>window.__585StopWatching();
login.onclick=()=>window.dispatchEvent(new Event("585:account-open"));
window.addEventListener("585:watch-scene",e=>watch(e.detail.scene,e.detail.slot));
function render(d){
 login.hidden=!!token();form.hidden=!token();list.replaceChildren();
 if(!d.events?.length){list.append(el("p","No upcoming events yet."));return;}
 for(const e of d.events){
  const row=el("article",null,"event-row"),when=new Date(e.starts_at).toLocaleString(),head=el("strong",e.title),meta=el("small",names[e.scene_id]+" · "+when+" · "+e.attendees+" attending · Hosted by "+e.host_name);
  const attend=el("button",e.attending?"Cancel RSVP":"Attend"),view=el("button","Watch scene");
  attend.type=view.type="button";view.onclick=()=>watch(e.scene_id);
  attend.onclick=async()=>{if(!token()){login.click();return;}try{await req("/api/radio/events",{action:"rsvp",id:e.id,attending:!e.attending});await load();if(!e.attending)await watch(e.scene_id);}catch(err){status.textContent=err.message;}};
  row.append(head,meta,el("p",e.description),attend,view);
  if(e.mine){const cancel=el("button","Cancel event");cancel.type="button";cancel.onclick=async()=>{try{await req("/api/radio/events",{action:"cancel",id:e.id});await load();}catch(err){status.textContent=err.message;}};row.append(cancel);}
  if(e.tracks?.length){
   const audio=el("audio");audio.controls=true;audio.preload="none";let i=0;audio.src=e.tracks[0].public_url;
   audio.onplay=()=>window.dispatchEvent(new Event("585:pause-station"));audio.onended=()=>{if(++i<e.tracks.length){audio.src=e.tracks[i].public_url;audio.play().catch(()=>{});}};row.append(audio);
  }
  list.append(row);
 }
}
async function load(){try{render(await req("/api/radio/events"));}catch(e){status.textContent=e.message;}}
async function loadTracks(){
 try{const d=await req("/api/talent/tracks");tracks.replaceChildren();for(const t of (d.tracks||[]).slice(0,100)){const o=el("option",t.artist+" · "+t.title);o.value=t.id;tracks.append(o);}}catch{}
}
form.onsubmit=async e=>{
 e.preventDefault();const selected=[...tracks.selectedOptions].map(o=>o.value);if(selected.length>8){status.textContent="Choose up to 8 tracks.";return;}
 submit.disabled=true;try{await req("/api/radio/events",{action:"create",title:title.value,description:description.value,scene:place.value,starts_at:new Date(time.value).getTime(),minutes:Number(minutes.value),tracks:selected});form.reset();status.textContent="Event scheduled.";await load();}catch(err){status.textContent=err.message;}finally{submit.disabled=false;}
};
box.ontoggle=()=>{if(box.open){load();loadTracks();}};
window.addEventListener("585:park-identity",()=>{if(box.open)load();});
})();

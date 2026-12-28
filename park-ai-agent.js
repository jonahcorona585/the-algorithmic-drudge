(()=>{
"use strict";
const scene=document.querySelector(".street-scene"),layer=scene?.querySelector(".park-people");
if(!scene||!layer)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const status=document.createElement("span");
status.className="park-ai-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
scene.append(status);
// Resident DJ is part of the scene and never requires visitor authentication.
const resident=document.createElement("div");
resident.className="park-resident-dj";
resident.setAttribute("role","img");resident.setAttribute("aria-label","DJ Rook, resident park DJ");
resident.innerHTML=`<svg viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<ellipse cx="40" cy="108" rx="33" ry="4" fill="#090a0c" opacity=".65"/>
<path d="M24 70 L22 102 M54 70 L58 102" stroke="#262d36" stroke-width="13" stroke-linecap="round"/>
<path d="M13 104h16m24 0h16" stroke="#111820" stroke-width="7" stroke-linecap="round"/>
<g class="rook-body"><path d="M25 34 Q40 28 55 34 L59 72 Q40 79 21 72Z" fill="#594537" stroke="#241e1c" stroke-width="2"/>
<path d="M31 36 L40 48 49 36 46 68 34 68Z" fill="#232932"/>
<path d="M24 38 Q17 43 16 59 L29 66" class="rook-arm-left" fill="none" stroke="#66503d" stroke-width="10" stroke-linecap="round"/>
<path d="M55 38 Q65 43 64 57 L51 64" class="rook-arm-right" fill="none" stroke="#66503d" stroke-width="10" stroke-linecap="round"/>
<g class="rook-head"><path d="M29 17 Q40 10 51 17 L50 28 Q45 37 39 37 Q30 32 29 23Z" fill="#a66f49"/>
<path d="M27 19 Q28 7 41 7 Q53 8 54 20 L47 17 32 19Z" fill="#20242a"/>
<path d="M27 24 Q22 5 40 4 Q59 5 54 24" fill="none" stroke="#b9a784" stroke-width="3"/>
<path d="M26 19v8m28-8v8" stroke="#1b2027" stroke-width="6" stroke-linecap="round"/></g></g>
<path d="M6 66 L74 66 79 76 1 76Z" fill="#41464b" stroke="#171a1f" stroke-width="2"/>
<path d="M4 76h72l-4 11H8Z" fill="#25282c"/>
<g fill="#171b20" stroke="#9b8c72" stroke-width="1"><ellipse cx="19" cy="70" rx="10" ry="3"/><ellipse cx="61" cy="70" rx="10" ry="3"/></g>
<path d="M34 69h12m-12 3h12" stroke="#b39459" stroke-width="1.5"/>
</svg>`;
const residentStyle=document.createElement("style");
residentStyle.textContent=`
.park-resident-dj{position:absolute;left:64%;top:70%;width:8%;aspect-ratio:80/112;transform:translate(-50%,-100%);z-index:5;pointer-events:none;filter:drop-shadow(1px 2px 2px #0009)}
.park-resident-dj svg{width:100%;height:100%;overflow:visible}
.park-resident-dj .rook-body{transform-origin:40px 72px;transform:rotate(var(--rook-lean,0deg))}
.park-resident-dj .rook-head{transform-origin:40px 33px;transform:rotate(var(--rook-nod,0deg))}
.park-resident-dj .rook-arm-left{transform-origin:24px 38px;transform:rotate(var(--rook-left,0deg))}
.park-resident-dj .rook-arm-right{transform-origin:55px 38px;transform:rotate(var(--rook-right,0deg))}
@media(prefers-reduced-motion:reduce){.park-resident-dj *{transform:none!important}}
`;
document.head.append(residentStyle);layer.append(resident);
const music=document.getElementById("talent-audio"),reduced=matchMedia("(prefers-reduced-motion: reduce)");
let motionFrame=0;
function moveResident(){
 motionFrame=0;
 if(!music||music.paused||music.ended||document.hidden||reduced.matches)return;
 // Playback time keeps the DJ's nod and hands aligned after seeking or pausing.
 const t=music.currentTime,beat=t*Math.PI*2*1.85;
 resident.style.setProperty("--rook-lean",(Math.sin(beat/2)*2.5)+"deg");
 resident.style.setProperty("--rook-nod",(Math.sin(beat)*8)+"deg");
 resident.style.setProperty("--rook-left",(Math.sin(beat)*5)+"deg");
 resident.style.setProperty("--rook-right",(Math.cos(beat)*5)+"deg");
 motionFrame=requestAnimationFrame(moveResident);
}
function resumeMotion(){if(!motionFrame)moveResident();}
function stopMotion(){if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;for(const p of ["--rook-lean","--rook-nod","--rook-left","--rook-right"])resident.style.removeProperty(p);}
music?.addEventListener("playing",resumeMotion);music?.addEventListener("pause",stopMotion);music?.addEventListener("ended",stopMotion);
document.addEventListener("visibilitychange",()=>document.hidden?stopMotion():resumeMotion());
reduced.addEventListener?.("change",()=>reduced.matches?stopMotion():resumeMotion());
resumeMotion();
function showResident(message){
 let bubble=resident.querySelector(".park-chat-bubble");
 if(!bubble){bubble=document.createElement("span");bubble.className="park-chat-bubble";resident.append(bubble);}
 bubble.textContent=message.message;
 clearTimeout(showResident.timer);showResident.timer=setTimeout(()=>bubble.remove(),10500);
}

const actors=new Map(),seen=new Set();
let busy=false,lastPoll=0;
function syncActors(){
 const live=new Set();
 for(const node of layer.querySelectorAll(".park-person[data-avatar-id]")){
  const id=node.dataset.avatarId;live.add(id);
  if(!actors.has(id))actors.set(id,{node,lastMessage:0,until:0});
 }
 for(const [id] of actors)if(!live.has(id))actors.delete(id);
 status.textContent=actors.size?("MLK PARK · "+actors.size+" LIVE "+(actors.size===1?"VISITOR":"VISITORS")):"MLK PARK · LIVE CHAT";
}
function show(message,actor){
 const node=actor.node;
 let bubble=node.querySelector(".park-chat-bubble");
 if(!bubble){bubble=document.createElement("span");bubble.className="park-chat-bubble";bubble.setAttribute("role","status");bubble.setAttribute("aria-live","polite");node.append(bubble);}
 bubble.textContent=message.message;
 bubble.title=message.nickname+" in 585 Radio live chat";
 bubble.dataset.personality=node.dataset.personality||"listener";
 actor.lastMessage=Number(message.id)||Date.now();actor.until=Date.now()+10500;
 bubble.hidden=false;
 clearTimeout(actor.hideTimer);
 actor.hideTimer=setTimeout(()=>{if(bubble.isConnected)bubble.remove();},10500);
}
async function pollChat(){
 if(busy||document.hidden)return;busy=true;
 try{
  syncActors();
  const r=await fetch(api+"/api/radio/chat",{cache:"no-store"});
  if(!r.ok)throw Error("chat unavailable");
  const data=await r.json();
  const messages=data.messages||[];
  const cutoff=Date.now()-60000;
  for(const message of messages){
   const id=Number(message.id)||0;
   if(!id||seen.has(id))continue;
   if(message.role==="dj"){seen.add(id);if((Date.parse(message.created_at)||0)>=cutoff)showResident(message);continue;}
   const actor=actors.get(message.park_avatar_id);
   if(!actor)continue;
   const when=Date.parse(message.created_at)||Date.now();
   if(when<cutoff){seen.add(id);continue;}
   seen.add(id);show(message,actor);
  }
  while(seen.size>600)seen.delete(seen.values().next().value);
 }catch{}
 finally{busy=false;}
}
new MutationObserver(syncActors).observe(layer,{childList:true});
syncActors();pollChat();
setInterval(()=>{syncActors();pollChat();},5000);
window.__585ParkAI={active:true,kind:"social-login character and chat-bubble agent",get visitors(){syncActors();return actors.size;}};
})();
(()=>{
"use strict";
const scene=document.querySelector(".street-scene"),layer=scene?.querySelector(".park-people");
if(!scene||!layer)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const status=document.createElement("span");
status.className="park-ai-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
scene.append(status);
const actors=new Map(),seen=new Set();
let busy=false,lastPoll=0;
function syncActors(){
 const live=new Set();
 for(const node of layer.querySelectorAll(".park-person[data-avatar-id]")){
  const id=node.dataset.avatarId;live.add(id);
  if(!actors.has(id))actors.set(id,{node,lastMessage:0,until:0});
 }
 for(const [id] of actors)if(!live.has(id))actors.delete(id);
 status.textContent=actors.size?("MLK PARK · "+actors.size+" LIVE "+(actors.size===1?"VISITOR":"VISITORS")):"MLK PARK · NO LIVE CHATTERS";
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
  syncActors();if(!actors.size)return;
  const r=await fetch(api+"/api/radio/chat",{cache:"no-store"});
  if(!r.ok)throw Error("chat unavailable");
  const data=await r.json();
  const messages=data.messages||[];
  const cutoff=Date.now()-60000;
  for(const message of messages){
   const id=Number(message.id)||0;
   if(!id||seen.has(id)||message.role==="dj")continue;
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
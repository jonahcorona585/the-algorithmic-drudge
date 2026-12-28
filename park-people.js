(()=>{
"use strict";
const scene=document.querySelector(".street-scene"),consoleEl=document.querySelector(".station-console");
if(!scene||!consoleEl)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const preview=!!window.__585Preview,layer=el("div","park-cast-layer");
(scene.querySelector(".scene-world")||scene).append(layer);
const nodes=Array.from({length:13},(_,i)=>{
 if(!i)return null;
 const n=el("div","park-cast-person"),shadow=el("span","cast-ground-shadow"),night=el("img","cast-night"),day=el("img","cast-day");
 for(const im of [night,day]){im.alt="";im.draggable=false;im.decoding="async";im.crossOrigin="anonymous";n.append(im);}
 const label=el("span","cast-name"),bubble=el("span","cast-bubble"),mic=el("span","cast-mic","🎤");
 bubble.hidden=mic.hidden=n.hidden=true;n.prepend(shadow);n.append(mic,label,bubble);layer.append(n);
 return {n,night,day,label,bubble,owner:null};
});
const presence=el("div","park-presence"),join=el("button","park-join-action","Enter downtown"),leave=el("button","park-leave","Leave world"),
who=el("span","park-composer-name"),form=el("form","park-composer"),input=el("input"),send=el("button","","Send"),status=el("span","teleport-status");
join.type=leave.type="button";send.type="submit";input.required=true;input.maxLength=320;input.placeholder="Message downtown";input.setAttribute("aria-label","Message downtown");
form.append(who,input,send,leave);presence.append(join,form,status);consoleEl.append(presence);
status.setAttribute("role","status");form.hidden=true;
const previewLink=el("a","radio-small-action","Preview Jonah’s simulation");previewLink.href="?preview=jonah";presence.append(previewLink);
if(preview){
 previewLink.textContent="Exit simulation preview";previewLink.href=location.pathname;
 join.hidden=form.hidden=true;status.textContent="Simulation preview · Jonah";
}
let token="",user=null,avatar=null,active=false,visitors=[],messages=[],polling=false,slots=[],lastScene="",inView=true;
try{token=sessionStorage.getItem("585-community-token")||localStorage.getItem("585-community-token")||"";}catch{}
async function call(path,body=null,bearer=token){
 const h={};if(bearer)h.Authorization="Bearer "+bearer;if(body&&!(body instanceof FormData))h["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Downtown unavailable.");return d;
}
function save(){
 try{for(const storage of [sessionStorage,localStorage]){if(token)storage.setItem("585-community-token",token);else storage.removeItem("585-community-token");}}catch{}
 if(!preview){join.hidden=active;form.hidden=!active;form.style.setProperty("display",active?"flex":"none","important");who.textContent=user?.nickname||"";
  join.textContent=token?"Enter downtown":"Sign in to enter";window.dispatchEvent(new Event("585:park-identity"));}
}
async function ready(){
 const d=await call("/api/radio/user-avatar");
 return !!(d.enabled&&d.views?.some(v=>v.view==="stand-front"));
}
async function enter(){
 if(preview)return;
 if(!token){window.dispatchEvent(new Event("585:account-open"));return;}
 join.disabled=true;
 try{
  if(!await ready()){status.textContent="Create and publish your photo avatar to enter.";window.__585PhotoAvatar?.open();return;}
  user=await call("/auth/me").then(d=>d.user);
  const d=await call("/park/avatar",{action:"join",consent:true});avatar=d.avatar_id;active=true;status.textContent="";save();
  try{await call("/api/radio/points/visit",{avatar_id:avatar});}catch{}
  await poll();input.focus();
 }catch(e){status.textContent=e.message;}finally{join.disabled=false;}
}
join.onclick=enter;
leave.onclick=async()=>{
 try{if(token)await call("/park/avatar",{action:"leave"});}catch{}
 active=false;avatar=null;save();render();await poll();
};
async function accept(d){
 token=d.token;active=false;avatar=null;user=await call("/auth/me").then(x=>x.user);save();
 if(!preview)status.textContent="Create or publish your photo avatar, then enter downtown.";
}
async function signout(){
 try{if(active)await call("/park/avatar",{action:"leave"});if(token)await call("/auth/logout",{});}catch{}
 token="";user=null;avatar=null;active=false;save();render();
}
async function restore(){
 if(preview)return;
 const match=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
 try{
  if(match){history.replaceState(null,"",location.pathname+location.search);await accept(await call("/auth/exchange",{code:match[1]},""));return;}
  if(token){
   user=await call("/auth/me").then(d=>d.user);const s=await call("/park/status");
   if(s.active&&await ready()){const d=await call("/park/avatar",{action:"join",consent:true});avatar=d.avatar_id;active=true;}
  }
 }catch{token="";user=null;active=false;avatar=null;}
 save();await poll();
}
window.__585ParkAccount={accept,signout,token:()=>token,name:()=>user?.nickname||"",openPark:enter,
 setBattle:async enabled=>{if(!active)throw Error("Enter downtown first.");return (await call("/auth/battle-mode",{enabled})).enabled;},
 getBattle:async()=>token?(await call("/auth/battle-mode")).enabled:false};
window.__585ParkIdentity={get:()=>active&&avatar?{avatar_id:avatar,token,nickname:user?.nickname||""}:null,join:enter};
window.addEventListener("585:open-park-chat",()=>active?input.focus():enter());
form.onsubmit=async e=>{
 e.preventDefault();const message=input.value.trim();if(!active||!message)return;send.disabled=true;
 try{await call("/api/radio/chat",{nickname:user.nickname,message,visitor_id:avatar});input.value="";await poll();window.dispatchEvent(new Event("585:points-changed"));}
 catch(err){status.textContent=err.message;}finally{send.disabled=false;}
};
function draw(){
 const id=window.__585SceneId||"mlk";
 const list=preview?[{avatar_id:"jonah-preview",nickname:"Jonah",scene_slot:3,preview:true}]:visitors.filter(v=>(v.scene_id||"mlk")===id);
 const assigned=new Map();
 for(const v of list){const i=Number(v.scene_slot);if(i>=1&&i<=12&&!assigned.has(i))assigned.set(i,v);}
 const seated=new Set([...assigned].filter(([,v])=>v.preview||v.photo_views?.["seat-front"]).map(([i])=>i));
 slots=window.__585EcosystemLayout?.layout(id,seated)||[];
 for(let i=1;i<=12;i++){
  const p=nodes[i],v=assigned.get(i),s=slots[i];
  if(!v||!s){p.n.hidden=true;p.n.classList.remove("ecosystem-rendered");p.owner=null;continue;}
  const seat=s.kind==="seat",view=seat?"seat-front":"stand-front";
  if(!v.preview&&!v.photo_views?.[view]){p.n.hidden=true;continue;}
  const src=v.preview?"scene-cast/jonah-"+(seat?"seat":"stand")+".webp":api+"/api/radio/user-avatar?member="+encodeURIComponent(v.avatar_id)+"&view="+view+"&v="+v.photo_views[view].version;
  const ratio=v.preview?(seat?368/508:240/663):v.photo_views[view].width/v.photo_views[view].height;
  const h=s.h,w=h*ratio,x=seat?s.x:s.x+s.w/2,top=seat?s.foot-h:s.y;
  p.n.hidden=false;p.n.dataset.kind=s.kind;p.n.dataset.slot=String(i);p.n.dataset.avatarId=v.avatar_id;
  p.n.style.left=(x/1671*100)+"%";p.n.style.top=(top/941*100)+"%";p.n.style.width=(w/1671*100)+"%";p.n.style.height=(h/941*100)+"%";
  p.n.style.zIndex=String(Math.round((seat?s.foot:top+h)/941*100));p.n.style.setProperty("--cast-depth",p.n.style.zIndex);
  if(p.night.getAttribute("src")!==src){p.night.src=src;p.day.src=src;}
  p.label.textContent=v.nickname;p.n.title=v.preview?"Jonah · simulation preview":v.nickname;p.owner=v.avatar_id;
  p.n.querySelector(".cast-mic").hidden=!v.battle_ready;
  const m=messages.find(m=>(m.park_avatar_id||m.visitor_id)===v.avatar_id);
  p.bubble.hidden=!m;p.bubble.textContent=m?.message||"";p.n.classList.toggle("has-bubble",!!m);
 }
}
const engine=window.__585CreateEcosystem?.(layer,nodes),reduced=matchMedia("(prefers-reduced-motion: reduce)");
const hash=s=>{let n=2166136261;for(const c of String(s))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;};
let raf=0,last=0;
function frame(t){
 raf=0;if(document.hidden||!inView)return;
 if(t-last<33&&!reduced.matches){raf=requestAnimationFrame(frame);return;}last=t;
 const scale=(scene.querySelector(".scene-world")?.getBoundingClientRect().width||scene.clientWidth)/1671,motions=[];
 const occupied=slots.filter((s,i)=>nodes[i]&&!nodes[i].n.hidden);
 for(let i=1;i<=12;i++){
  const p=nodes[i],s=slots[i];if(!p||!s||p.n.hidden)continue;
  const m=reduced.matches?{x:0,amp:0,phase:0}:window.__585EcosystemWalk(s,i,hash(p.owner),Date.now(),p.n.dataset.flexMotion,occupied);
  motions[i]=m;p.n.style.setProperty("--npc-x",m.x*scale+"px");p.n.style.setProperty("--npc-y",m.y*scale+"px");p.n.style.setProperty("--npc-scale",String(m.scale||1));
 }
 engine?.draw(motions,reduced.matches?0:t);
 if(!reduced.matches&&nodes.some(p=>p&&!p.n.hidden))raf=requestAnimationFrame(frame);
}
function start(){if(raf)cancelAnimationFrame(raf);raf=0;if(!document.hidden&&inView)raf=requestAnimationFrame(frame);}
if("IntersectionObserver" in window)new IntersectionObserver(es=>{inView=es[0].isIntersecting;start();}).observe(scene);
document.addEventListener("visibilitychange",start);reduced.addEventListener?.("change",start);
for(const p of nodes.filter(Boolean))p.night.addEventListener("load",start);
async function poll(){
 if(preview){draw();start();return;}if(polling||document.hidden)return;polling=true;
 const id=window.__585SceneId||"mlk";
 try{
  const [a,c]=await Promise.all([call("/park/avatars?scene="+id,null,""),call("/api/radio/chat",null,"")]);
  if(id!==(window.__585SceneId||"mlk"))return;
  visitors=a.avatars||[];messages=(c.messages||[]).slice().reverse();draw();start();
 }catch{}finally{polling=false;}
}
window.addEventListener("585:scene-change",()=>{visitors=[];draw();if(preview)window.__585FocusSlot?.(3);poll();});
window.addEventListener("585:photo-changed",async()=>{
 if(active){try{if(!await ready()){active=false;avatar=null;save();renderEmpty();return;}}catch{} }
 poll();
});
function renderEmpty(){visitors=[];draw();start();}

window.__585FocusSlot=i=>{const s=slots[Number(i)];if(s)window.__585FocusWorld?.(s.kind==="seat"?s.x:s.x+s.w/2);};
if(preview){
 const control=el("button","radio-small-action","Next preview scene");control.type="button";control.classList.add("preview-next");presence.append(control);
 const ids=["mlk","highfalls","market","ontario","genesee","kodak","subway"];let n=0;
 const next=()=>{n=(n+1)%ids.length;window.__585SelectScene?.(ids[n]);status.textContent="Simulation preview · "+window.__585SceneLayouts.names[ids[n]];};
 control.onclick=next;setInterval(()=>{if(!document.hidden&&!reduced.matches)next();},30000);
 draw();window.__585FocusWorld?.(955);start();
}else{
 restore();setInterval(poll,6000);start();
 const heartbeat=async()=>{if(!active||document.hidden)return;try{await call("/park/avatar",{action:"heartbeat"});}catch{active=false;avatar=null;save();renderEmpty();}};
 setInterval(heartbeat,25000);document.addEventListener("visibilitychange",()=>{if(!document.hidden){heartbeat();poll();}});
}
})();

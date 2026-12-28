(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/flex";
const scene=document.querySelector(".street-scene"),consoleEl=document.querySelector(".station-console"),presence=document.querySelector(".park-presence");
if(!scene||!consoleEl||!presence)return;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const teleport=el("button","Teleport","scene-teleport"),teleportStatus=el("span","","teleport-status");
teleport.type="button";teleport.title="Travel to a random Rochester scene and spot";teleportStatus.setAttribute("role","status");
presence.append(teleport,teleportStatus);
teleport.onclick=async()=>{
 if(window.__585Watching)await window.__585StopWatching?.();
 const i=identity();
 if(!i){window.__585ParkIdentity?.join();return;}
 teleport.disabled=true;traveling=true;teleportStatus.textContent="Traveling…";
 while(loading)await new Promise(resolve=>setTimeout(resolve,50));
 try{
  const d=await req({action:"teleport",avatar_id:i.avatar_id,scene:sceneId()});
  lastPresence=Date.now();
  const focus=()=>window.__585FocusSlot?.(d.slot);
  if(d.scene!==sceneId())window.addEventListener("585:scene-change",focus,{once:true});
  window.__585SelectScene?.(d.scene);
  const name=window.__585SceneLayouts?.names[d.scene]||d.scene;
  teleportStatus.textContent=name+" · "+(d.pose==="seat"?"Seated":"Standing");
  scene.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
  window.dispatchEvent(new Event("585:photo-changed"));
  setTimeout(()=>sync(true),100);
 }catch(e){teleportStatus.textContent=e.message;}
 finally{traveling=false;teleport.disabled=false;sync(true);}
};
const box=el("details",null,"flex-wallet"),summary=el("summary","Flex Points · Scene effects"),panel=el("div",null,"flex-panel"),balance=el("strong","Sign in to see your balance"),catalog=el("div",null,"flex-catalog"),status=el("p"),label=el("label"),allow=el("input"),target=el("select");
allow.type="checkbox";label.append(allow,document.createTextNode(" Allow other avatars to use a comic slap on me"));
target.setAttribute("aria-label","Consenting avatar for comic slap");status.setAttribute("role","status");
panel.append(balance,el("p","Win a battle to earn 25 Flex Points. Spend them on temporary scene effects."),label,target,catalog,status);box.append(summary,panel);consoleEl.append(box);
const fx=el("div",null,"flex-stage-fx");fx.setAttribute("aria-hidden","true");(scene.querySelector(".scene-world")||scene).append(fx);
const identity=()=>window.__585ParkIdentity?.get(),token=()=>window.__585ParkAccount?.token()||"";
const sceneId=()=>window.__585SceneId||"mlk";
let events=[],catalogData=[],seen=new Set(),sceneKey="",lastPresence=0,loading=false,walletBusy=false,traveling=false;
async function req(body,query=""){
 const h={};if(token())h.Authorization="Bearer "+token();if(body)h["Content-Type"]="application/json";
 const r=await fetch(api+query,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Flex unavailable.");return d;
}
function people(){return Array.from(scene.querySelectorAll(".park-cast-person[data-avatar-id]"));}
function targets(){
 const old=target.value;target.replaceChildren(new Option("Choose a consenting avatar",""));
 for(const p of people())if(p.dataset.avatarId!==identity()?.avatar_id)target.add(new Option(p.title,p.dataset.avatarId));
 if(Array.from(target.options).some(o=>o.value===old))target.value=old;
}
async function wallet(){
 if(!box.open||walletBusy)return;walletBusy=true;
 try{
  const d=await req();catalogData=d.catalog||[];balance.textContent=d.balance==null?"Sign in to see your balance":d.balance+" Flex Points";allow.checked=d.allow_taps;
  allow.disabled=d.balance==null;catalog.replaceChildren();targets();
  for(const item of catalogData){
   const row=el("div",null,"flex-item"),copy=el("span"),b=el("button","Use · "+item.cost+" FP");b.type="button";
   copy.append(el("strong",item.name),el("small",item.description));b.disabled=d.balance==null||d.balance<item.cost||!identity();
   b.onclick=async()=>{
    const i=identity();if(!i)return;const chosen=item.id==="comic-tap"?target.value:null;
    if(item.id==="comic-tap"&&!chosen){status.textContent="Choose an avatar first.";return;}
    b.disabled=true;
    try{await req({action:"activate",avatar_id:i.avatar_id,scene:sceneId(),effect:item.id,target:chosen,request_id:crypto.randomUUID()});status.textContent=item.name+" activated.";await sync(true);await walletAfter();}
    catch(e){status.textContent=e.message;b.disabled=false;}
   };
   row.append(copy,b);catalog.append(row);
  }
 }catch(e){status.textContent=e.message;}finally{walletBusy=false;}
}
async function walletAfter(){walletBusy=false;await wallet();}
allow.onchange=async()=>{try{await req({action:"preferences",allow_taps:allow.checked});status.textContent="Preference saved.";}catch(e){allow.checked=!allow.checked;status.textContent=e.message;}};
box.ontoggle=()=>{if(box.open)wallet();};
// Original vector overlays. The car's body and finish change together each Rochester month.
const chain='<svg viewBox="0 0 100 65"><path d="M13 4 Q50 60 87 4" fill="none" stroke="#6c3909" stroke-width="12"/><path d="M13 4 Q50 60 87 4" fill="none" stroke="#ffd568" stroke-width="8" stroke-dasharray="5 2"/><path d="M46 42h8l3 12-7 7-7-7z" fill="#ffc850" stroke="#8a4e13" stroke-width="2"/></svg>';
const crown='<svg viewBox="0 0 100 52"><path d="M8 12l18 15 15-23 14 22 20-19 15 8-8 30H18z" fill="#efb832" stroke="#88511d" stroke-width="3"/><path d="M18 39h64" stroke="#ffe6a0" stroke-width="7"/><circle cx="50" cy="30" r="5" fill="#a32816"/></svg>';
const shades='<svg viewBox="0 0 100 35"><path d="M3 5h38l6 7h6l6-7h38l-5 21-25 3-11-12h-9L36 29 9 26z" fill="#161820" stroke="#d9ad59" stroke-width="3"/></svg>';
const cash='<svg viewBox="0 0 100 75"><g fill="#84a86e" stroke="#304a2b" stroke-width="2"><path d="M42 68L3 25l12-12 42 48z"/><path d="M42 68L22 9l17-5 17 57z"/><path d="M42 68L46 4l17 2-7 57z"/><path d="M42 68L72 12l17 8-33 45z"/></g><path d="M36 55l20-2 2 13-20 3z" fill="#d9a53f"/></svg>';
const mic='<svg viewBox="0 0 50 70"><path d="M17 35l-7 28 8 3 10-27" fill="#b78b4d" stroke="#332417" stroke-width="3"/><ellipse cx="28" cy="21" rx="14" ry="20" fill="#d5bd83" stroke="#43351f" stroke-width="3"/><path d="M16 17h24m-25 6h26m-23 7h20" stroke="#635139" stroke-width="2"/></svg>';
function month(){
 const k=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit"}).format(new Date());
 let n=2166136261;for(const c of k)n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;
}
function car(){
 const n=month(),colors=["#b49a6e","#2c5267","#7a292a","#77777d","#264d41","#342c49"],color=colors[n%colors.length],roof=[49,57,63,54][(n>>>5)%4];
 return '<svg viewBox="0 0 240 95"><path d="M8 65l6-17 29-8 '+roof+'-26 65 2 37 24 54 11 27 13-2 16-12 5H17z" fill="'+color+'" stroke="#211e22" stroke-width="3"/><path d="M57 39l23-20 48 1 29 21z" fill="#26323d" stroke="#a99a80" stroke-width="2"/><path d="M91 20l-3 20m41-18 7 20" stroke="#8b806b" stroke-width="2"/><path d="M15 55q75-12 207 0" fill="none" stroke="#e3c48c" stroke-width="2"/><path d="M213 48l15 6-3 5-17-4z" fill="#ffe0a0"/><g fill="#16171a" stroke="#363238" stroke-width="3"><circle cx="50" cy="73" r="15"/><circle cx="185" cy="73" r="15"/></g><g fill="#b9a98c"><circle cx="50" cy="73" r="7"/><circle cx="185" cy="73" r="7"/></g></svg>';
}
const art={"gold-chain":chain,crown,shades,"cash-fan":cash,"mic-flourish":mic};
function paint(){
 const nodes=people(),now=Date.now(),active=events.filter(e=>e.ends_at>now-3000);
 let motionChanged=false;
 for(const p of nodes){
  const motion=active.find(e=>e.avatar_id===p.dataset.avatarId&&["scene-strut","scene-dance"].includes(e.effect)&&e.ends_at>now)?.effect||"";
  if((p.dataset.flexMotion||"")!==motion){
   if(motion)p.dataset.flexMotion=motion;else delete p.dataset.flexMotion;
   motionChanged=true;
  }
  const applicable=active.filter(e=>e.avatar_id===p.dataset.avatarId&&!["comic-tap","luxury-ride","scene-strut","scene-dance"].includes(e.effect)&&e.ends_at>now);
  const keys=new Set(applicable.map(e=>e.id));
  for(const n of p.querySelectorAll(".flex-wear"))if(!keys.has(n.dataset.id))n.remove();
  for(const e of applicable){
   if(Array.from(p.querySelectorAll(".flex-wear")).some(n=>n.dataset.id===e.id))continue;
   const w=el("span",null,"flex-wear flex-"+e.effect);w.dataset.id=e.id;w.innerHTML=art[e.effect]||"";p.append(w);
  }
 }
 if(motionChanged)window.dispatchEvent(new Event("585:flex-motion"));

 for(const e of active){
  if(e.effect==="comic-tap"&&!seen.has(e.id)){
   const a=nodes.find(p=>p.dataset.avatarId===e.avatar_id),b=nodes.find(p=>p.dataset.avatarId===e.target_avatar);
   if(!a||!b)continue;
   seen.add(e.id);const ar=a.getBoundingClientRect(),br=b.getBoundingClientRect(),sr=fx.getBoundingClientRect();
   const hand=el("span","🖐","flex-slap");hand.style.setProperty("--ax",(ar.left+ar.width*.8-sr.left)+"px");hand.style.setProperty("--ay",(ar.top+ar.height*.45-sr.top)+"px");
   hand.style.setProperty("--dx",(br.left+br.width*.5-ar.left-ar.width*.8)+"px");hand.style.setProperty("--dy",(br.top+br.height*.2-ar.top-ar.height*.45)+"px");
   fx.append(hand);setTimeout(()=>hand.remove(),1800);
  }
  if(e.effect==="luxury-ride"&&e.ends_at>now&&!Array.from(fx.children).some(n=>n.dataset.id===e.id)){
   const c=el("span",null,"flex-car scene-"+sceneId());c.dataset.id=e.id;c.innerHTML=car();fx.append(c);setTimeout(()=>c.remove(),Math.max(500,e.ends_at-now));
  }
 }
 for(const c of fx.querySelectorAll(".flex-car"))if(!active.some(e=>e.id===c.dataset.id))c.remove();
 if(seen.size>500)seen.clear();
}
async function sync(force=false){
 if(loading||traveling||document.hidden)return;loading=true;
 try{
  const id=sceneId(),i=identity();
  if(id!==sceneKey){sceneKey=id;events=[];fx.replaceChildren();for(const n of scene.querySelectorAll(".flex-wear"))n.remove();}
  if(i&&!window.__585Watching&&(force||Date.now()-lastPresence>15000)){await req({action:"presence",avatar_id:i.avatar_id,scene:id});lastPresence=Date.now();}
  const d=await req(null,"?scene="+id);if(id!==sceneId())return;if(Number.isFinite(d.server_time))window.__585SceneClockOffset=d.server_time-Date.now();events=d.events||[];paint();if(box.open)targets();
 }catch{}finally{loading=false;}
}
window.addEventListener("585:scene-change",()=>sync(true));
window.addEventListener("585:park-identity",()=>{lastPresence=0;sync(true);wallet();});
window.addEventListener("585:points-changed",wallet);
setInterval(()=>{sync();paint();},3000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync(true);});sync(true);
})();

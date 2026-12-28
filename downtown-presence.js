(()=>{
"use strict";
const consoleEl=document.querySelector(".station-console");if(!consoleEl)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev",preview=false;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const presence=el("div","park-presence"),join=el("button","park-join-action","Sign in to enter"),leave=el("button","park-leave","Leave world"),
 who=el("span","park-composer-name"),form=el("form","park-composer"),input=el("input"),send=el("button","","Send"),status=el("span","teleport-status");
join.type=leave.type="button";send.type="submit";input.required=true;input.maxLength=320;input.placeholder="Message downtown";input.setAttribute("aria-label","Message downtown");
form.append(who,input,send,leave);presence.append(join,form,status);consoleEl.append(presence);status.setAttribute("role","status");form.hidden=true;
let token="",user=null,avatar=null,active=false;
try{token=sessionStorage.getItem("585-community-token")||localStorage.getItem("585-community-token")||"";}catch{}
async function call(path,body=null,bearer=token){
 const h={};if(bearer)h.Authorization="Bearer "+bearer;if(body&&!(body instanceof FormData))h["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok){const e=Error(d.error||"Downtown unavailable.");e.status=r.status;throw e;}return d;
}
function save(){
 for(const storage of [localStorage,sessionStorage])try{if(token)storage.setItem("585-community-token",token);else storage.removeItem("585-community-token");}catch{}
 if(!preview){join.hidden=active;form.hidden=!active;form.style.setProperty("display",active?"flex":"none","important");who.textContent=user?.nickname||"";
  join.textContent=token?"Enter downtown":"Sign in to enter";window.dispatchEvent(new Event("585:park-identity"));}
}
async function ready(){
 const d=await call("/api/radio/user-avatar");
 return !!(d.enabled&&d.views?.some(v=>v.view==="stand-front"));
}
async function enter(){
 if(preview)return;
 if(!token){window.dispatchEvent(new CustomEvent("585:account-open",{detail:"login"}));return;}
 join.disabled=true;
 try{
  if(!await ready()){status.textContent="Create and publish your player to enter.";window.__585PhotoAvatar?.open();return;}
  user=await call("/auth/me").then(d=>d.user);
  const d=await call("/park/avatar",{action:"join",consent:true});avatar=d.avatar_id;active=true;window.__585World?.setOwn(avatar);status.textContent="";save();
  try{await call("/api/radio/points/visit",{avatar_id:avatar});}catch{}
  await poll();input.focus();
 }catch(e){status.textContent=e.message;}finally{join.disabled=false;}
}
join.onclick=enter;
leave.onclick=async()=>{
 try{if(token)await call("/park/avatar",{action:"leave"});}catch{}
 active=false;avatar=null;window.__585World?.setOwn("");save();render();await poll();
};
async function accept(d){
 token=d.token;active=false;avatar=null;user=d.user||null;save();
 try{user=await call("/auth/me").then(x=>x.user);save();}catch{}
 if(!preview)status.textContent="Create or publish your player, then enter downtown.";
}
async function signout(){
 try{if(active)await call("/park/avatar",{action:"leave"});if(token)await call("/auth/logout",{});}catch{}
 token="";user=null;avatar=null;active=false;window.__585World?.setOwn("");save();render();
}
async function restore(){
 if(preview)return;
 const match=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
 try{
  if(match){history.replaceState(null,"",location.pathname+location.search);await accept(await call("/auth/exchange",{code:match[1]},""));return;}
  if(token){
   user=await call("/auth/me").then(d=>d.user);
   try{await call("/auth/refresh",{});}catch{}
   const s=await call("/park/status");
   if(s.active&&await ready()){const d=await call("/park/avatar",{action:"join",consent:true});avatar=d.avatar_id;active=true;window.__585World?.setOwn(avatar);}
  }
 }catch(e){if(e.status===401){token="";user=null;active=false;avatar=null;}}
 save();await poll();
 const url=new URL(location.href);
 if(url.searchParams.get("joinPark")==="1"&&token&&user&&!active){
  url.searchParams.delete("joinPark");history.replaceState(null,"",url);await enter();
 }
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

let inFlight=false;
async function poll(){
 if(inFlight||document.hidden||(["localhost","127.0.0.1"].includes(location.hostname)&&new URLSearchParams(location.search).has("world-test")))return;inFlight=true;
 try{
  const current=active&&token?avatar:"";
  const [a,c]=await Promise.all([current?call("/park/self"):Promise.resolve({player:null,server_time:Date.now()}),call("/api/radio/chat",null,"")]);
  const own=current&&active&&avatar===current&&a.player?.avatar_id===current?a.player:null;
  window.__585World?.setPlayers(own?[own]:[],(c.messages||[]).slice().reverse(),a.server_time);
 }catch{}finally{inFlight=false;}
}
window.addEventListener("585:photo-changed",async()=>{
 if(active){try{if(!await ready()){active=false;avatar=null;window.__585World?.setOwn("");save();window.__585World?.setPlayers([],[]);return;}}catch{}}
 poll();
});
function render(){poll();}
restore();setInterval(poll,6000);
const heartbeat=async()=>{if(!active||document.hidden)return;try{await call("/park/avatar",{action:"heartbeat"});}catch{active=false;avatar=null;window.__585World?.setOwn("");save();window.__585World?.setPlayers([],[]);}};
setInterval(heartbeat,25000);
setInterval(()=>{if(token&&!document.hidden)call("/auth/refresh",{}).catch(()=>{});},86400000);document.addEventListener("visibilitychange",()=>{if(!document.hidden){heartbeat();poll();}});
})();

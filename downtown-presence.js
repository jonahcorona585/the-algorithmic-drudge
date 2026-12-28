(()=>{
"use strict";
const consoleEl=document.querySelector(".station-console");if(!consoleEl)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const presence=el("div","park-presence"),join=el("button","park-join-action","Sign in to chat"),
 who=el("span","park-composer-name"),form=el("form","park-composer"),input=el("input"),send=el("button","","Send"),status=el("span","teleport-status");
join.type="button";send.type="submit";input.required=true;input.maxLength=320;input.placeholder="Message the station";input.setAttribute("aria-label","Message the station");
form.append(who,input,send);presence.append(join,form,status);consoleEl.append(presence);status.setAttribute("role","status");
let token="",user=null;
try{token=localStorage.getItem("585-community-token")||sessionStorage.getItem("585-community-token")||"";}catch{}
async function call(path,body=null,bearer=token){
 const headers={};if(bearer)headers.Authorization="Bearer "+bearer;if(body)headers["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok){const e=Error(d.error||"Radio unavailable");e.status=r.status;throw e;}return d;
}
function normalize(u){return u?{id:u.id||u.user_id,nickname:u.nickname}:null;}
function save(){
 for(const store of [localStorage,sessionStorage])try{if(token)store.setItem("585-community-token",token);else store.removeItem("585-community-token");}catch{}
 const active=!!(token&&user?.id);join.hidden=active;form.hidden=!active;
 form.style.setProperty("display",active?"flex":"none","important");who.textContent=user?.nickname||"";
 window.dispatchEvent(new Event("585:park-identity"));
}
function enter(){
 if(token&&user){input.focus();return;}
 window.dispatchEvent(new CustomEvent("585:account-open",{detail:"login"}));
}
join.onclick=enter;
async function accept(d){
 token=d.token;user=normalize(d.user);
 try{user=normalize((await call("/auth/me")).user);}catch(e){if(e.status===401){token="";user=null;}}
 status.textContent="";save();
}
async function signout(){
 try{if(token)await call("/auth/logout",{});}catch{}
 token="";user=null;save();
}
window.__585ParkAccount={accept,signout,token:()=>token,name:()=>user?.nickname||"",openPark:enter,
 setBattle:async()=>{throw Error("Players are curated by the station.");},getBattle:async()=>false};
window.__585ParkIdentity={get:()=>null,join:enter};
window.addEventListener("585:open-park-chat",enter);
form.onsubmit=async e=>{
 e.preventDefault();const message=input.value.trim();if(!user?.id||!message)return;send.disabled=true;
 try{await call("/api/radio/chat",{nickname:user.nickname,message,visitor_id:user.id});input.value="";status.textContent="";await poll();}
 catch(e){status.textContent=e.message;}finally{send.disabled=false;}
};
let polling=false;
async function poll(){
 if(polling||document.hidden)return;polling=true;
 try{const d=await call("/api/radio/chat",null,"");window.__585World?.setPlayers([],(d.messages||[]).slice().reverse(),Date.now());}
 catch{}finally{polling=false;}
}
async function restore(){
 const match=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
 try{
  if(match){history.replaceState(null,"",location.pathname+location.search);await accept(await call("/auth/exchange",{code:match[1]},""));}
  else if(token){user=normalize((await call("/auth/me")).user);}
 }catch(e){if(e.status===401){token="";user=null;}}
 save();await poll();
}
restore();setInterval(poll,6000);
})();

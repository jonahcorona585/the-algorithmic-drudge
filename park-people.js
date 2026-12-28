(()=>{
"use strict";
const scene=document.querySelector(".street-scene"),consoleEl=document.querySelector(".station-console");
if(!scene||!consoleEl)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev",guestApi=api+"/api/park/guests";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const hash=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h;};
const layer=el("div","park-cast-layer");scene.append(layer);
const slots=[
 {kind:"dj",x:315,y:490,w:190,h:214,f:"DJ Rook",art:1},
 {kind:"rear",x:118,y:601,w:357,h:340,f:"Malik",art:2},
 {kind:"rear",x:440,y:751,w:241,h:190,f:"Jules",art:3},
 {kind:"rear",x:1060,y:638,w:325,h:303,f:"Dez",art:4},
 {kind:"rear",x:1330,y:691,w:285,h:250,f:"Nia",art:5},
 {kind:"rear",x:1530,y:670,w:285,h:271,f:"Andre",art:6},
 ...[[760,759,90,1,"Kade"],[860,715,80,2,"Imani"],[960,650,62,3,"Micah"],
     [1050,647,58,4,"Tess"],[1385,655,65,7,"Rae"],[1510,662,65,8,"Eli"]]
   .map(([x,foot,h,art,f])=>({kind:"seat",x,foot,h,art,f}))
];
const ratios=[0,340/323,274/400,288/400,340/363,171/400,173/400,267/395,234/400];
const nodes=slots.map((s,i)=>{
 const n=el("div","park-cast-person");n.dataset.kind=s.kind;n.style.zIndex=String(s.kind==="rear"?20+i:s.kind==="dj"?12:5+i);
 const night=el("img","cast-night"),day=el("img","cast-day");for(const im of [night,day]){im.alt="";im.draggable=false;im.decoding="async";n.append(im);}
 const label=el("span","cast-name"),bubble=el("span","cast-bubble");bubble.hidden=true;n.append(label,bubble);layer.append(n);
 return {n,night,day,label,bubble,owner:null};
});
const join=el("button","park-join","Enter MLK Park");join.type="button";scene.append(join);
const dialog=el("dialog","park-dialog");document.body.append(dialog);
const heading=el("h2","","Join MLK Park"),description=el("p","","Choose a park name and join the scene."),providers=el("div","park-providers");
const guestForm=el("form","park-guest-form"),guestName=el("input"),consent=el("input"),consentText=el("label"),guestButton=el("button","","Join as guest");
guestName.placeholder="Your park name";guestName.maxLength=22;guestName.required=true;consent.type="checkbox";consent.required=true;
consentText.append(consent,el("span","","Show my name and character publicly in the park."));guestButton.type="submit";guestForm.append(guestName,consentText,guestButton);
const status=el("p","park-status");status.setAttribute("role","status");
const close=el("button","park-close","Close");close.type="button";
dialog.append(heading,description,providers,guestForm,status,close);
const composer=el("form","park-composer"),who=el("span","park-composer-name"),input=el("input"),send=el("button","","Send"),leave=el("button","park-leave","Leave");
input.placeholder="Message the park";input.maxLength=320;input.required=true;input.setAttribute("aria-label","Message the park");send.type="submit";leave.type="button";
composer.append(who,input,send,leave);composer.hidden=true;consoleEl.prepend(composer);
let guest=null,token="",user=null,avatar=null,active=false,visitors=[],messages=[],lastPoll=0,polling=false;
try{token=sessionStorage.getItem("585-community-token")||"";guest=JSON.parse(sessionStorage.getItem("585-park-guest")||"null");}catch{}
function save(){
 try{
  if(token)sessionStorage.setItem("585-community-token",token);else sessionStorage.removeItem("585-community-token");
  if(guest)sessionStorage.setItem("585-park-guest",JSON.stringify(guest));else sessionStorage.removeItem("585-park-guest");
  if(active&&avatar)sessionStorage.setItem("585-park-avatar-id",avatar);else sessionStorage.removeItem("585-park-avatar-id");
 }catch{}
 join.hidden=active;composer.hidden=!active;composer.style.setProperty("display",active?"flex":"none","important");who.textContent=user?.nickname||guest?.nickname||"";
 }
async function call(path,body,bearer=token){
 const h={};if(bearer)h.Authorization="Bearer "+bearer;if(body)h["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Park unavailable.");return d;
}
function open(){
 status.textContent="";consent.checked=false;social.hidden=!token;guestForm.hidden=!!token;dialog.showModal();providers.replaceChildren();
 if(!token)call("/auth/providers").then(d=>{
  for(const p of d.providers||[]){const b=el("button","park-provider","Continue with "+p);b.type="button";b.onclick=()=>location.assign(api+"/auth/"+encodeURIComponent(p)+"/start");providers.append(b);}
 }).catch(()=>{});
 }
join.onclick=open;close.onclick=()=>dialog.close();
window.addEventListener("585:open-park-chat",()=>{if(!active&&!dialog.open)open();else if(active)input.focus();});
guestForm.onsubmit=async e=>{
 e.preventDefault();guestButton.disabled=true;
 try{
  guest=await call("/api/park/guests",{action:"join",nickname:guestName.value,consent:consent.checked},"");
  user={nickname:guest.nickname};avatar=guest.avatar_id;active=true;save();dialog.close();await poll();input.focus();
 }catch(err){guest=null;status.textContent=err.message;}finally{guestButton.disabled=false;}
};
async function restore(){
 try{
  const m=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
  if(m){history.replaceState(null,"",location.pathname+location.search);const d=await call("/auth/exchange",{code:m[1]},"");token=d.token;}
  if(guest?.token){const g=await call("/api/park/guests",{action:"heartbeat"},guest.token);guest={...guest,...g};user={nickname:g.nickname};avatar=g.avatar_id;active=true;}
  else if(token){
   user=(await call("/auth/me")).user;const st=await call("/park/status");
   if(st.created){const j=await call("/park/avatar",{action:"join",consent:true});avatar=j.avatar_id;active=!!avatar;}
  }
 }catch{guest=null;active=false;avatar=null;}
 save();if(new URLSearchParams(location.search).has("joinPark")&&!active)open();
 }
// Social users explicitly consent before their saved character enters.
const social=el("div","park-social"),socialConsent=el("input"),socialLabel=el("label"),socialJoin=el("button","","Enter with saved account");
socialConsent.type="checkbox";socialLabel.append(socialConsent,el("span","","Show my name and character publicly in the park."));socialJoin.type="button";social.append(socialLabel,socialJoin);dialog.insertBefore(social,status);
socialJoin.onclick=async()=>{
 if(!socialConsent.checked){status.textContent="Please agree to show your character.";return;}
 try{const j=await call("/park/avatar",{action:"join",consent:true});user=await call("/auth/me").then(d=>d.user);avatar=j.avatar_id;active=!!avatar;save();dialog.close();await poll();input.focus();}
 catch(err){status.textContent=err.message;}
};
dialog.addEventListener("toggle",()=>{social.hidden=!token;guestForm.hidden=!!token;});
join.addEventListener("click",()=>{social.hidden=!token;guestForm.hidden=!!token;});
leave.onclick=async()=>{
 try{if(guest)await call("/api/park/guests",{action:"leave"},guest.token);else if(token)await call("/park/avatar",{action:"leave"});}
 catch{}
 guest=null;active=false;avatar=null;user=null;save();await poll();
};
composer.onsubmit=async e=>{
 e.preventDefault();const message=input.value.trim();if(!message||!active||!avatar)return;
 send.disabled=true;
 try{
  const d=await call("/api/radio/chat",{nickname:user.nickname,message,visitor_id:avatar},guest?.token||token);
  messages.unshift({id:d.id,park_avatar_id:avatar,nickname:user.nickname,message,created_at:d.created_at,role:"listener"});
  if(d.dj_reply)messages.unshift(d.dj_reply);input.value="";render();
  input.setCustomValidity("");
 }catch(err){input.setCustomValidity(err.message);input.reportValidity();}
 finally{send.disabled=false;}
};
input.oninput=()=>input.setCustomValidity("");
function geometry(n,s,kind,art,live){
 let x=s.x,y=s.y,w=s.w,h=s.h;
 if(kind==="seat"){
  h=s.h*((art===5||art===6)?1.38:1);w=h*ratios[art];y=s.foot-h;
 }
 n.style.left=(x/1671*100)+"%";n.style.top=(y/941*100)+"%";n.style.width=(w/1671*100)+"%";n.style.height=(h/941*100)+"%";
 n.classList.toggle("cast-live-dj",kind==="dj"&&live);
 }
function render(){
 const recent=new Map();for(const m of messages.slice(0,20)){
  const id=m.park_avatar_id||m.visitor_id;if(id){if(!recent.has(id))recent.set(id,[]);recent.get(id).push(m);}
 }
 const list=[...visitors];list.sort((a,b)=>{
  const am=recent.get(a.avatar_id)?.[0]?.id||0,bm=recent.get(b.avatar_id)?.[0]?.id||0;
  return bm-am||a.avatar_id.localeCompare(b.avatar_id);
 });
 const assignment=new Map(),free=new Set(slots.map((_,i)=>i));
 for(const v of list.slice(0,slots.length)){
  const start=hash(v.avatar_id)%slots.length;
  let i=Array.from({length:slots.length},(_,j)=>(start+j)%slots.length).find(k=>free.has(k));
  if(i==null)break;free.delete(i);assignment.set(i,v);
 }
 nodes.forEach((p,i)=>{
  const s=slots[i],v=assignment.get(i),live=!!v;
  let art=s.art,base="fallback-",name=s.f;
  if(live){
   name=v.nickname;
   if(s.kind==="rear"){art=2+hash(v.avatar_id)%5;base="fallback-";}
   else if(s.kind==="dj"){art=5+hash(v.avatar_id)%2;base="";}
   else{art=1+hash(v.avatar_id)%8;base="";}
  }else if(s.kind==="seat")base="";
  const id=String(art).padStart(2,"0");
  const night=base?"park-cast/"+base+"night-"+id+".webp":"park-cast/night-"+id+".webp";
  const day=base?"park-cast/"+base+"day-"+id+".webp":"park-cast/day-"+id+".webp";
  if(p.night.getAttribute("src")!==night){p.night.src=night;p.day.src=day;}
  geometry(p.n,s,s.kind,art,live);p.label.textContent=name;p.n.title=name;p.owner=v?.avatar_id||null;
  const queue=live?recent.get(v.avatar_id)||[]:[];
  const m=queue.length?queue[Math.floor(Date.now()/8000)%queue.length]:null;
  p.bubble.hidden=!m;p.bubble.textContent=m?.message||"";
  p.n.classList.toggle("has-bubble",!!m);
 });
 const dj=messages.find(m=>m.role==="dj");
 if(dj){djBubble.hidden=false;djBubble.textContent="DJ Rook · "+dj.message;}else djBubble.hidden=true;
 requestAnimationFrame(layoutLabels);
}
function layoutLabels(){
 const bounds=scene.getBoundingClientRect();if(!bounds.width)return;
 const occupied=[];
 for(const p of nodes){
  p.n.style.setProperty("--label-x","0px");p.n.style.setProperty("--label-up","0px");
  let r=p.label.getBoundingClientRect(),dx=Math.max(bounds.left+2-r.left,Math.min(0,bounds.right-2-r.right)),up=0;
  const overlaps=(a,b)=>a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
  while(occupied.some(o=>overlaps({left:r.left+dx,right:r.right+dx,top:r.top-up,bottom:r.bottom-up},o))&&up<48)up+=Math.max(10,r.height+2);
  p.n.style.setProperty("--label-x",dx+"px");p.n.style.setProperty("--label-up",up+"px");
  occupied.push({left:r.left+dx,right:r.right+dx,top:r.top-up,bottom:r.bottom-up});
 }
}
window.addEventListener("resize",()=>requestAnimationFrame(layoutLabels));
const djBubble=el("span","park-dj-bubble");djBubble.hidden=true;layer.append(djBubble);
async function poll(){
 if(polling||document.hidden)return;polling=true;
 try{
  const [g,s,c]=await Promise.allSettled([call("/api/park/guests",null,""),call("/park/avatars",null,""),call("/api/radio/chat",null,"")]);
  visitors=[...(g.value?.avatars||[]),...(s.value?.avatars||[])];messages=(c.value?.messages||[]).slice().reverse().slice(0,20);
  if(active&&avatar&&!visitors.some(v=>v.avatar_id===avatar))visitors.unshift({avatar_id:avatar,nickname:user.nickname});
  render();lastPoll=Date.now();
 }catch{}finally{polling=false;}
}
async function tick(){
 if(document.hidden)return;
 if(active)try{
  if(guest)await call("/api/park/guests",{action:"heartbeat"},guest.token);
  else if(token)await call("/park/avatar",{action:"heartbeat"});
 }catch{guest=null;active=false;avatar=null;user=null;save();}
 await poll();
}
save();restore().then(poll);setInterval(()=>{if(!document.hidden)poll();},6000);setInterval(tick,25000);
setInterval(()=>{if(!document.hidden&&messages.length)render();},8000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
})();


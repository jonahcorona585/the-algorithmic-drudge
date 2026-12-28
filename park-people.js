/* Opt-in public photo avatars for the MLK Park scene. */
(()=>{
 "use strict";
 const scene=document.querySelector(".street-scene"),api=(window.RADIO_COMMUNITY_API||"").replace(/\/$/,"");
 if(!scene||!api)return;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
 const style=make("style");
 style.textContent=[
  ".park-people{position:absolute;inset:0;z-index:4;pointer-events:none;overflow:hidden}",
  ".park-person{position:absolute;width:clamp(22px,3.2vw,48px);height:auto;aspect-ratio: .55;transform:translate(-50%,-100%);filter:drop-shadow(1px 3px 3px #000a)}",
  ".park-person svg{width:100%;height:100%;overflow:visible}.park-person.near .arms{transform-origin:20px 25px;transform:rotate(-12deg)}",
  ".park-person .park-face{position:absolute;left:29%;top:1%;width:42%;aspect-ratio:1;border-radius:50%;object-fit:cover;border:1px solid #dec08c;background:#333}",
  ".park-join{position:absolute;top:76px;right:12px;z-index:7;border:1px solid #bd9c60;background:#17191ded;color:#ffe1a1;border-radius:8px;padding:9px 12px;font:700 12px Arial}",
  ".park-dialog{max-width:min(430px,92vw);background:#15171b;color:#f8f0df;border:1px solid #856d43;border-radius:12px;padding:20px;z-index:30}",
  ".park-dialog::backdrop{background:#000a}.park-dialog button{margin:4px;padding:9px 13px}.park-dialog label{display:flex;gap:8px;align-items:start;margin:12px 0}.park-dialog p{font-size:14px}.park-dialog [hidden]{display:none!important}",
  "@media(max-width:760px){.park-join{top:4px;right:4px;font-size:10px;padding:5px 8px}}"
 ].join("");
 document.head.append(style);
 const layer=make("div");layer.className="park-people";layer.setAttribute("aria-hidden","true");scene.append(layer);
 const open=make("button","Join the park");open.type="button";open.className="park-join";scene.append(open);
 const dialog=make("dialog");dialog.className="park-dialog";
 const title=make("h2","Your park avatar"),info=make("p","Sign in with a social account to use your profile photo for a public walking avatar.");
 const providers=make("div"),consentLabel=make("label"),consent=make("input");consent.type="checkbox";
 consentLabel.append(consent,make("span","I agree to show my profile photo and display name publicly in the park."));
 const join=make("button","Enter park"),leave=make("button","Leave park"),remove=make("button","Remove photo"),logout=make("button","Sign out"),close=make("button","Close"),status=make("p");
 for(const b of [join,leave,remove,logout,close])b.type="button";
 status.setAttribute("role","status");
 dialog.append(title,info,providers,consentLabel,join,leave,remove,logout,status,close);document.body.append(dialog);
 let token="",user=null,active=false,people=new Map(),pollTimer=0,raf=0,lastFrame=0;
 try{token=sessionStorage.getItem("585-community-token")||"";}catch{}
 async function call(path,body){
  const headers={};if(token)headers.Authorization="Bearer "+token;
  if(body)headers["Content-Type"]="application/json";
  const r=await fetch(api+path,body?{method:"POST",headers,body:JSON.stringify(body)}:{headers});
  const data=await r.json();if(!r.ok)throw Error(data.error||"Park unavailable");return data;
 }
 function saveToken(t){token=t;try{if(t)sessionStorage.setItem("585-community-token",t);else sessionStorage.removeItem("585-community-token");}catch{}}
 function paint(){
  providers.hidden=!!user;consentLabel.hidden=join.hidden=!user||active;
  leave.hidden=!user||!active;remove.hidden=logout.hidden=!user;
  join.disabled=!consent.checked;
  info.textContent=user?"Signed in as "+user.nickname+". Your avatar is visible to other park visitors while you are in the park.":"Sign in with a social account to use your profile photo for a public walking avatar.";
  open.textContent=active?"Park avatar · on":"Join the park";
 }
 async function refreshUser(){
  if(!token){user=null;active=false;paint();return;}
  try{const d=await call("/auth/me");user=d.user;const s=await call("/park/status");active=s.active;}
  catch{saveToken("");user=null;active=false;}
  paint();
 }
 async function providersList(){
  providers.replaceChildren();
  try{
   const d=await call("/auth/providers");
   if(!d.providers?.length){providers.append(make("p","Social sign-in is not configured yet."));return;}
   for(const name of d.providers){
    const b=make("button","Continue with "+({google:"Google",facebook:"Facebook",x:"X"}[name]||name));b.type="button";
    b.onclick=()=>location.assign(api+"/auth/"+encodeURIComponent(name)+"/start");providers.append(b);
   }
  }catch{providers.append(make("p","Social sign-in is currently unavailable."));}
 }
 open.onclick=async()=>{status.textContent="";consent.checked=false;paint();dialog.showModal();if(!user)await providersList();};
 close.onclick=()=>dialog.close();consent.onchange=paint;
 async function action(action){
  status.textContent="Working…";
  try{
   await call("/park/avatar",{action,consent:action==="join"&&consent.checked});
   if(action==="join")active=true;
   if(action==="leave"||action==="remove")active=false;
   consent.checked=false;status.textContent=action==="remove"?"Park photo removed.":action==="leave"?"You left the park.":"Your avatar is in the park.";
   paint();await poll();
  }catch(e){status.textContent=e.message;}
 }
 join.onclick=()=>action("join");leave.onclick=()=>action("leave");remove.onclick=()=>action("remove");
 logout.onclick=async()=>{
  try{if(active)await call("/park/avatar",{action:"leave"});await call("/auth/logout",{});}catch{}
  saveToken("");user=null;active=false;consent.checked=false;status.textContent="Signed out.";paint();await providersList();
 };
 function sprite(a){
  const node=make("div");node.className="park-person";node.title=a.nickname;
  // Original illustrated body, with the consented photo used for the head.
  node.innerHTML='<svg viewBox="0 0 40 72" xmlns="http://www.w3.org/2000/svg"><ellipse cx="20" cy="69" rx="15" ry="3" fill="#101014" opacity=".6"/><g class="legs" stroke="#26364a" stroke-width="7" stroke-linecap="round"><path d="M16 43 L13 64"/><path d="M24 43 L27 64"/></g><path d="M9 65h9m6 0h9" stroke="#111" stroke-width="5" stroke-linecap="round"/><path d="M12 22 Q20 18 28 22 L29 44 Q20 49 11 44Z" fill="var(--shirt)"/><g class="arms" stroke="var(--shirt)" stroke-width="6" stroke-linecap="round"><path d="M12 25 L6 41"/><path d="M28 25 L34 41"/></g></svg>';
  node.style.setProperty("--shirt",["#b45b3c","#57788c","#b39755","#695b82","#53785b"][hash(a.avatar_id)%5]);
  const img=make("img");img.className="park-face";img.alt="";
  if(/^data:image\/(jpeg|png|webp);base64,/.test(a.photo))img.src=a.photo;
  node.append(img);return node;
 }
 function hash(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h;}
 function render(now){
  raf=0;if(document.hidden||!people.size)return;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const audio=document.getElementById("talent-audio"),beat=audio&&!audio.paused?audio.currentTime*2*Math.PI*2:0;
  const t=Date.now()/1000,positions=[];
  for(const [id,p] of people){
   const seed=hash(id),phase=(t/30+seed%100/100)*Math.PI*2;
   const x=52+39*(.5+.5*Math.sin(phase)),y=68+(seed%4)*3.1+Math.sin(phase*2)*.6;
   positions.push({p,x,y});
  }
  for(const q of positions){
   const near=positions.some(v=>v!==q&&Math.abs(v.x-q.x)<4&&Math.abs(v.y-q.y)<4);
   q.p.node.classList.toggle("near",near);
   q.p.node.style.left=q.x+"%";q.p.node.style.top=q.y+"%";
   const bob=reduced?0:Math.sin(beat||t*5)*1.2;
   q.p.node.style.transform="translate(-50%,calc(-100% + "+bob+"px)) rotate("+(reduced?0:Math.sin(t*5)*2+(near?3:0))+"deg)";
  }
  raf=requestAnimationFrame(render);
 }
 async function poll(){
  try{
   const d=await call("/park/avatars"),seen=new Set();
   for(const a of d.avatars||[]){
    seen.add(a.avatar_id);
    if(!people.has(a.avatar_id)){
     const node=sprite(a);layer.append(node);people.set(a.avatar_id,{node});
     call("/park/photo/"+a.avatar_id).then(d=>{const img=node.querySelector("img");if(/^data:image\/(jpeg|png|webp);base64,/.test(d.photo))img.src=d.photo;}).catch(()=>{});
    }
   }
   for(const [id,p] of people)if(!seen.has(id)){p.node.remove();people.delete(id);}
   if(!raf&&people.size&&!document.hidden)raf=requestAnimationFrame(render);
  }catch{}
 }
 async function tick(){
  if(document.hidden)return;
  if(active&&token){try{await call("/park/avatar",{action:"heartbeat"});}catch{}}
  await poll();
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
 (async()=>{
  const m=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
  if(m){
   history.replaceState(null,"",location.pathname+location.search);
   try{const d=await call("/auth/exchange",{code:m[1]});saveToken(d.token);}
   catch(e){status.textContent=e.message;dialog.showModal();}
  }
  await refreshUser();await poll();pollTimer=setInterval(tick,25000);
  if(m&&!dialog.open){consent.checked=false;paint();dialog.showModal();}
 })();
})();

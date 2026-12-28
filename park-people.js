/* Opt-in public photo avatars for the MLK Park scene. */
(()=>{
 "use strict";
 const scene=document.querySelector(".street-scene"),api="https://585-radio-api.jonahsanchez83.workers.dev";
 if(!scene||!api)return;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
 const style=make("style");
 style.textContent=[
  ".park-people{position:absolute;inset:0;z-index:4;pointer-events:none;overflow:hidden}",
  ".park-person{position:absolute;width:clamp(16px,2.1vw,34px);height:auto;aspect-ratio:.55;transform:translate(-50%,-100%);filter:drop-shadow(1px 3px 3px #000a)}",
  ".park-person svg{width:100%;height:100%;overflow:visible}",
  ".park-chat-bubble{position:absolute;left:50%;bottom:calc(100% + 5px);transform:translateX(-50%);width:max-content;max-width:min(260px,45vw);padding:6px 9px;border:1px solid #e6d7b7;border-radius:10px;background:rgba(19,22,27,.96);color:#fff5df;font:600 11px/1.25 system-ui,sans-serif;box-shadow:0 3px 12px #0009;overflow-wrap:anywhere;z-index:8;animation:park-bubble-in .22s ease-out both}",
  ".park-chat-bubble::after{content:\"\";position:absolute;bottom:-5px;left:calc(50% - 4px);width:8px;height:8px;background:#13161b;border-right:1px solid #e6d7b7;border-bottom:1px solid #e6d7b7;transform:rotate(45deg)}",
  "@keyframes park-bubble-in{from{opacity:0;transform:translate(-50%,5px) scale(.96)}to{opacity:1;transform:translate(-50%,0) scale(1)}}",
  ".park-person[data-bubble-side=right] .park-chat-bubble{left:auto;right:0;transform:none;animation:none}",
  ".park-person[data-bubble-side=right] .park-chat-bubble::after{left:auto;right:6px}",
  ".park-person .park-face{position:absolute;left:29%;top:1%;width:42%;aspect-ratio:1;border-radius:50%;object-fit:cover;border:1px solid #dec08c;background:#333}",
  ".park-join{position:absolute;top:76px;right:12px;z-index:7;border:1px solid #bd9c60;background:#17191ded;color:#ffe1a1;border-radius:8px;padding:9px 12px;font:700 12px Arial}",
  ".park-chat-panel{max-width:560px;margin:12px 0 0;border:1px solid #675b48;border-radius:9px;background:#0f1114;padding:10px}",
  ".park-chat-list{height:180px;overflow:auto;display:flex;flex-direction:column;gap:7px;padding:4px}",
  ".park-chat-row{font-size:13px;line-height:1.35;overflow-wrap:anywhere}.park-chat-row strong{color:#e9c37c}.park-chat-form{display:flex;gap:6px;margin-top:8px}.park-chat-form input{flex:1;min-width:0;background:#191b20;color:#fff;border:1px solid #57534d;border-radius:6px;padding:9px}.park-chat-form button{margin:0!important}.park-dialog .park-chat-panel[hidden]{display:none!important}",
  ".park-dialog{max-width:min(430px,92vw);background:#15171b;color:#f8f0df;border:1px solid #856d43;border-radius:12px;padding:20px;z-index:30}",
  ".park-dialog::backdrop{background:#000a}.park-dialog button{margin:4px;padding:9px 13px}.park-dialog label{display:flex;gap:8px;align-items:start;margin:12px 0}.park-dialog p{font-size:14px}.park-dialog [hidden]{display:none!important}",
  "@media(max-width:760px){.park-join{top:4px;right:4px;font-size:10px;padding:5px 8px}}"
 ].join("");
 document.head.append(style);
 const layer=make("div");layer.className="park-people";scene.append(layer);
 const open=make("button","Join the park");open.type="button";open.className="park-join";scene.append(open);
 const dialog=make("dialog");dialog.className="park-dialog";
 const title=make("h2","MLK Park live chat"),info=make("p","Sign in with a social account to create your saved park character. Your profile photo is used as its likeness.");
 const providers=make("div"),consentLabel=make("label"),consent=make("input");consent.type="checkbox";
 consentLabel.append(consent,make("span","I agree to show my profile photo and display name publicly in the park."));
 const join=make("button","Enter live chat and create character"),leave=make("button","Leave live chat"),remove=make("button","Remove character"),logout=make("button","Sign out"),close=make("button","Close"),status=make("p");
 const chatPanel=make("section");chatPanel.className="park-chat-panel";chatPanel.hidden=true;const chatTitle=make("h3","Live chat");const chatList=make("div");chatList.className="park-chat-list";chatList.setAttribute("aria-live","polite");const chatForm=make("form");chatForm.className="park-chat-form";const chatInput=make("input");chatInput.maxLength=320;chatInput.placeholder="Message the 585 Radio chat";chatInput.setAttribute("aria-label","Live chat message");chatInput.required=true;const chatSend=make("button","Send");chatSend.type="submit";chatForm.append(chatInput,chatSend);chatPanel.append(chatTitle,chatList,chatForm);
 for(const b of [join,leave,remove,logout,close])b.type="button";
 status.setAttribute("role","status");
 const guestForm=make("form"),guestName=make("input"),guestConsent=make("input"),guestLabel=make("label"),guestSubmit=make("button","Join as guest");
 guestName.placeholder="Display name";guestName.setAttribute("aria-label","Guest display name");guestName.maxLength=22;guestName.required=true;
 guestConsent.type="checkbox";guestConsent.required=true;guestLabel.append(guestConsent,make("span","Show my name and illustrated character publicly in the park."));
 guestSubmit.type="submit";guestForm.append(guestName,guestLabel,guestSubmit);
 const guestApi="https://585-radio-api.jonahsanchez83.workers.dev/api/park/guests";
 async function guestCall(action,extra={}){
  const r=await fetch(guestApi,{method:"POST",headers:{"Content-Type":"application/json",...(guest?{Authorization:"Bearer "+guest.token}:{})},body:JSON.stringify({action,...extra})});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Park unavailable");return d;
 }
 function applyGuest(g){guest=g;user={nickname:g.nickname};active=true;activeAvatarId=g.avatar_id;character={personality:"park visitor",ability:"stationary"};try{sessionStorage.setItem("585-park-guest",JSON.stringify(g));}catch{}paint();}
 guestForm.onsubmit=async e=>{e.preventDefault();guestSubmit.disabled=true;try{const g=await guestCall("join",{nickname:guestName.value,consent:guestConsent.checked});applyGuest(g);guestForm.reset();await poll();await loadChat();}catch(err){status.textContent=err.message;}finally{guestSubmit.disabled=false;}};
 dialog.append(title,info,providers,guestForm,consentLabel,join,leave,remove,logout,status,chatPanel,close);document.body.append(dialog);
 let guest=null,token="",user=null,active=false,activeAvatarId="",character=null,people=new Map(),pollTimer=0,chatBusy=false,lastChatKey="";
 try{token=sessionStorage.getItem("585-community-token")||"";}catch{}
 async function call(path,body){
  const headers={};if(token)headers.Authorization="Bearer "+token;
  if(body)headers["Content-Type"]="application/json";
  const r=await fetch(api+path,body?{method:"POST",headers,body:JSON.stringify(body)}:{headers});
  const data=await r.json();if(!r.ok)throw Error(data.error||"Park unavailable");return data;
 }
 function saveToken(t){token=t;try{if(t)sessionStorage.setItem("585-community-token",t);else sessionStorage.removeItem("585-community-token");}catch{}}
 function paint(){
  guestForm.hidden=!!user;providers.hidden=!!user;consentLabel.hidden=join.hidden=!user||active;
  leave.hidden=!user||!active;remove.hidden=logout.hidden=!user;chatPanel.hidden=false;chatForm.hidden=!user||!active;
  join.disabled=!consent.checked;
  info.textContent=guest?"Guest character active. Your messages appear above it in the park.":user?(character?"Saved character · "+character.personality+". Ability · "+character.ability+". Your profile photo is its likeness.":"Signed in as "+user.nickname+". Enter live chat and consent to create a saved park character from your profile photo."):"Sign in with a social account to create a saved park character from your profile photo.";
  open.textContent=active?"Park live chat · online":"Enter MLK Park live chat";
 }
 async function refreshUser(){
  if(!token){user=null;active=false;character=null;activeAvatarId="";paint();return;}
  try{const d=await call("/auth/me");user=d.user;const s=await call("/park/status");activeAvatarId=s.avatar_id||"";character=s.created?{personality:s.personality,ability:s.ability,appearance_seed:s.appearance_seed}:null;active=s.active;if(s.created&&!s.active){const joined=await call("/park/avatar",{action:"join",consent:true});activeAvatarId=joined.avatar_id||activeAvatarId;character=joined;active=true;}}
  catch{saveToken("");user=null;active=false;}
  paint();
 }
 async function providersList(){
  providers.replaceChildren();
  try{
   const d=await call("/auth/providers");
   if(!d.providers?.length){providers.append(make("p","Social sign-in is not configured yet. You can join as a guest below."));return;}
   for(const name of d.providers){
    const b=make("button","Continue with "+({google:"Google",facebook:"Facebook",x:"X"}[name]||name));b.type="button";
    b.onclick=()=>location.assign(api+"/auth/"+encodeURIComponent(name)+"/start");providers.append(b);
   }
  }catch{providers.append(make("p","Social sign-in is currently unavailable."));}
 }
 open.onclick=async()=>{status.textContent="";consent.checked=false;paint();dialog.showModal();await Promise.all([!user?providersList():Promise.resolve(),loadChat()]);};
 close.onclick=()=>dialog.close();consent.onchange=paint;
 async function action(action){
  status.textContent="Working…";
  if(guest&&(action==="leave"||action==="remove")){await endGuest();return;}
  try{
   await call("/park/avatar",{action,consent:action==="join"&&consent.checked});
   if(action==="join"){active=true;const s=await call("/park/status");activeAvatarId=s.avatar_id||activeAvatarId;character={personality:s.personality,ability:s.ability,appearance_seed:s.appearance_seed};}
   if(action==="leave"||action==="remove"){active=false;if(action==="remove"){activeAvatarId="";character=null;}}
   if(action==="join")await loadChat();
   consent.checked=false;status.textContent=action==="remove"?"Saved character removed.":action==="leave"?"You left live chat.":"Your saved character is now in MLK Park live chat.";
   paint();await poll();
  }catch(e){status.textContent=e.message;}
 }
 join.onclick=()=>action("join");leave.onclick=()=>action("leave");remove.onclick=()=>action("remove");
 const stationApi="https://585-radio-api.jonahsanchez83.workers.dev";
 async function loadChat(){
  if(!dialog.open||chatBusy)return;chatBusy=true;
  try{
   const r=await fetch(stationApi+"/api/radio/chat",{cache:"no-store"});if(!r.ok)throw Error("Live chat is unavailable.");
   const d=await r.json();const messages=d.messages||[],key=messages.map(m=>m.id+":"+m.message).join("|");if(key===lastChatKey&&chatList.childElementCount)return;const atBottom=chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight<35;lastChatKey=key;chatList.replaceChildren();
   if(!messages.length)chatList.append(make("p","No messages yet."));
   for(const m of messages){
    const row=make("div");row.className="park-chat-row";const name=make("strong",m.nickname+": ");row.append(name,document.createTextNode(m.message));chatList.append(row);
   }
   if(atBottom)chatList.scrollTop=chatList.scrollHeight;
  }catch(e){if(!chatList.childElementCount)chatList.append(make("p",e.message));}
  finally{chatBusy=false;}
 }
 chatForm.onsubmit=async e=>{
  e.preventDefault();const message=chatInput.value.trim();if(!message||!active||!activeAvatarId)return;
  chatSend.disabled=true;
  try{
   const r=await fetch(stationApi+"/api/radio/chat",{method:"POST",headers:{"Content-Type":"application/json",...(guest?{Authorization:"Bearer "+guest.token}:token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({nickname:user.nickname,message,visitor_id:activeAvatarId})});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Message could not be sent.");
   window.dispatchEvent(new CustomEvent("585:park-chat-sent",{detail:{avatarId:activeAvatarId,nickname:user.nickname,message,id:d.message?.id||d.id}}));
   chatInput.value="";status.textContent="Message sent. Your character will show it in the park.";await loadChat();
  }catch(err){status.textContent=err.message;}
  finally{chatSend.disabled=false;}
 };
 setInterval(()=>{if(dialog.open)loadChat();},6000);
 async function endGuest(){try{await guestCall("leave");}catch{}guest=null;user=null;active=false;character=null;activeAvatarId="";try{sessionStorage.removeItem("585-park-guest");}catch{}paint();await poll();}
 logout.onclick=async()=>{
  if(guest){await endGuest();return;}
  try{if(active)await call("/park/avatar",{action:"leave"});await call("/auth/logout",{});}catch{}
  saveToken("");user=null;active=false;activeAvatarId="";character=null;consent.checked=false;status.textContent="Signed out.";paint();await providersList();
 };
 function sprite(a){
  const node=make("div");node.className="park-person";node.title=a.nickname+" · "+(a.personality||"park visitor")+" · "+(a.ability||"");
  // Original illustrated body, with the consented photo used for the head.
  node.innerHTML='<svg viewBox="0 0 40 72" xmlns="http://www.w3.org/2000/svg"><ellipse cx="20" cy="69" rx="15" ry="3" fill="#101014" opacity=".6"/><g class="park-illustrated-head"><circle cx="20" cy="12" r="8" fill="#ac7855" stroke="#362a25" stroke-width="1.5"/><path d="M12 11 Q13 2 20 3 Q28 3 28 11 Q20 7 12 11" fill="#25262b"/><path d="M17 14h1m4 0h1" stroke="#33251e" stroke-width="1.5" stroke-linecap="round"/></g><g class="legs" stroke="#26364a" stroke-width="7" stroke-linecap="round"><path d="M16 43 L13 64"/><path d="M24 43 L27 64"/></g><path d="M9 65h9m6 0h9" stroke="#111" stroke-width="5" stroke-linecap="round"/><path d="M12 22 Q20 18 28 22 L29 44 Q20 49 11 44Z" fill="var(--shirt)"/><g class="arms" stroke="var(--shirt)" stroke-width="6" stroke-linecap="round"><path d="M12 25 L6 41"/><path d="M28 25 L34 41"/></g></svg>';
  node.dataset.avatarId=a.avatar_id;node.dataset.personality=a.personality||"listener";node.dataset.ability=a.ability||"follows the live beat";node.dataset.appearanceSeed=a.appearance_seed||a.avatar_id;
  node.style.setProperty("--shirt",["#b45b3c","#57788c","#b39755","#695b82","#53785b"][hash(a.appearance_seed||a.avatar_id)%5]);
  const img=make("img");img.className="park-face";img.alt="";
  if(/^data:image\/(jpeg|png|webp);base64,/.test(a.photo))img.src=a.photo;
  if(!a.guest)node.append(img);return node;
 }
 function hash(s){let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h;}
 function placePeople(){
  const slots=[[55,70],[69,72],[81,77],[92,81],[52,84],[68,86],[82,88],[6,98],[29,99],[59,99],[78,98],[94,97]];
  const ordered=[...people.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  ordered.forEach(([id,p],index)=>{
   const [left,top]=slots[index%slots.length];
   p.node.style.left=left+"%";p.node.style.top=top+"%";
   p.node.style.width="clamp(22px,2.1vw,34px)";
   p.node.dataset.bubbleSide=left>82?"right":left<14?"left":"center";
   p.node.dataset.placed="true";p.node.style.transform="translate(-50%,-100%)";
  });
 }
 async function poll(){
  try{
   const [g,s]=await Promise.allSettled([
    fetch(guestApi,{cache:"no-store"}).then(r=>r.ok?r.json():{avatars:[]}),
    api.startsWith("https://")?call("/park/avatars"):Promise.resolve({avatars:[]})
   ]);
   const d={avatars:[...(g.value?.avatars||[]).map(a=>({...a,guest:true})),...(s.value?.avatars||[])]},seen=new Set();
   for(const a of d.avatars||[]){
    seen.add(a.avatar_id);
    if(!people.has(a.avatar_id)){
     const node=sprite(a);layer.append(node);people.set(a.avatar_id,{node});
     if(!a.guest)call("/park/photo/"+a.avatar_id).then(d=>{const img=node.querySelector("img");if(/^data:image\/(jpeg|png|webp);base64,/.test(d.photo))img.src=d.photo;}).catch(()=>{});
    }else{
     const node=people.get(a.avatar_id).node;node.dataset.personality=a.personality||"listener";node.dataset.ability=a.ability||"follows the live beat";node.dataset.appearanceSeed=a.appearance_seed||a.avatar_id;
    }
   }
   for(const [id,p] of people)if(!seen.has(id)){p.node.remove();people.delete(id);}
   placePeople();
  }catch{}
 }
 async function tick(){
  if(document.hidden)return;
  if(guest){try{await guestCall("heartbeat");}catch{await endGuest();}}
  else if(active&&token){try{await call("/park/avatar",{action:"heartbeat"});}catch{}}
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
  await refreshUser();
  try{const saved=JSON.parse(sessionStorage.getItem("585-park-guest")||"null");if(saved?.token){guest=saved;await guestCall("heartbeat");applyGuest(saved);}}catch{guest=null;try{sessionStorage.removeItem("585-park-guest");}catch{}}
  await poll();pollTimer=setInterval(tick,25000);
  if(m&&!dialog.open){consent.checked=false;paint();dialog.showModal();}
 })();
})();

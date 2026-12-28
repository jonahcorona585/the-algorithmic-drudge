(()=>{
"use strict";
const scene=document.querySelector(".street-scene"),consoleEl=document.querySelector(".station-console");
if(!scene||!consoleEl)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const hash=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h;};
const layer=el("div","park-cast-layer");(scene.querySelector(".scene-world")||scene).append(layer);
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
slots.push({kind:"seat",x:1150,foot:700,h:72,art:3,f:"Mara"});
const mlkSlots=slots.map(s=>({...s}));
const ratios=[0,340/323,274/400,288/400,340/363,171/400,173/400,267/395,234/400];
const nodes=slots.map((s,i)=>{
 const n=el("div","park-cast-person");n.dataset.kind=s.kind;n.style.zIndex=String(s.kind==="rear"?20+i:s.kind==="dj"?12:5+i);
 const night=el("img","cast-night"),day=el("img","cast-day");for(const im of [night,day]){im.alt="";im.draggable=false;im.decoding="async";n.append(im);}
 const label=el("span","cast-name"),bubble=el("span","cast-bubble");bubble.hidden=true;const mic=el("span","cast-mic");mic.hidden=true;mic.title="Battle ready";mic.setAttribute("aria-label","Battle ready");mic.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a4 4 0 0 0-4 4v5a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4Zm-7 9a7 7 0 0 0 6 6.9V21h-3v2h8v-2h-3v-3.1A7 7 0 0 0 19 11h-2a5 5 0 0 1-10 0Z"/></svg>';n.append(mic,label,bubble);layer.append(n);
 return {n,night,day,label,bubble,owner:null};
});
const join=el("button","park-join","Enter MLK Park");join.type="button";
const dialog=el("dialog","park-dialog");document.body.append(dialog);
const heading=el("h2","","Join MLK Park"),description=el("p","","Choose a park name and join the scene."),providers=el("div","park-providers");
const status=el("p","park-status");status.setAttribute("role","status");
const close=el("button","park-close","Close");close.type="button";
const picker=el("fieldset","park-avatar-picker"),legend=el("legend","","Choose your avatar"),choices=el("div","park-avatar-choices");
picker.append(legend,choices);

const gender=el("select","park-gender-select");
gender.setAttribute("aria-label","Avatar style");
for(const [v,t] of [["all","All avatars"],["male","Male avatars"],["female","Female avatars"]]){
 const o=el("option","",t);o.value=v;gender.append(o);
}
picker.insertBefore(gender,choices);
const performers=[
 ["male",1,182/518,227/305],["male",2,222/529,354/309],
 ["female",1,229/520,235/326],["female",2,187/530,337/360]
];
for(let i=1;i<=4;i++){
 const [sex,look]=performers[i-1],label=el("label","park-avatar-option"),radio=el("input"),img=el("img"),caption=el("span","",sex[0].toUpperCase()+sex.slice(1)+" "+look);
 label.dataset.gender=sex;radio.type="radio";radio.name="park-appearance";radio.value=String(i);radio.checked=i===1;
 img.src="park-cast/performers/"+sex+"-"+look+"-stand.webp";img.alt="";img.loading="lazy";
 label.append(radio,img,caption);choices.append(label);
}
gender.onchange=()=>{
 for(const label of choices.children)label.hidden=gender.value!=="all"&&label.dataset.gender!==gender.value;
 const checked=choices.querySelector("input:checked");
 if(checked?.closest("label")?.hidden){const first=Array.from(choices.children).find(x=>!x.hidden);if(first)first.querySelector("input").checked=true;}
};
const selectedAppearance=()=>Number(picker.querySelector("input:checked")?.value||1);
dialog.append(heading,description,providers,picker,status,close);
const composer=el("form","park-composer"),who=el("span","park-composer-name"),input=el("input"),send=el("button","","Send"),leave=el("button","park-leave","Leave");
input.placeholder="Message the park";input.maxLength=320;input.required=true;input.setAttribute("aria-label","Message the park");send.type="submit";leave.type="button";
composer.append(who,input,send,leave);composer.hidden=true;
const presence=el("div","park-presence"),presenceLabel=el("span","park-presence-label","MLK Park chat");
presence.append(presenceLabel,join,composer);consoleEl.append(presence);
let guest=null,token="",user=null,avatar=null,active=false,visitors=[],messages=[],lastPoll=0,polling=false;
let savedGuest=null,currentSeed="",battleReady=false;
try{
 token=sessionStorage.getItem("585-community-token")||localStorage.getItem("585-community-token")||"";
 savedGuest=JSON.parse(localStorage.getItem("585-park-saved-guest")||"null");
 savedGuest=savedGuest||JSON.parse(sessionStorage.getItem("585-park-guest")||"null");
}catch{}
function save(){
 try{
  if(token){sessionStorage.setItem("585-community-token",token);localStorage.setItem("585-community-token",token);}
  else{sessionStorage.removeItem("585-community-token");localStorage.removeItem("585-community-token");}
  if(guest?.token){savedGuest={...guest,active};localStorage.setItem("585-park-saved-guest",JSON.stringify(savedGuest));}
  if(guest)sessionStorage.setItem("585-park-guest",JSON.stringify(guest));else sessionStorage.removeItem("585-park-guest");
  if(active&&avatar)sessionStorage.setItem("585-park-avatar-id",avatar);else sessionStorage.removeItem("585-park-avatar-id");
 }catch{}
 join.textContent=token?"Enter park":"Sign in to enter";join.hidden=active;composer.hidden=!active;composer.style.setProperty("display",active?"flex":"none","important");who.textContent=user?.nickname||guest?.nickname||"";
 window.dispatchEvent(new CustomEvent("585:park-identity"));
 }
async function call(path,body,bearer=token){
 const h={};if(bearer)h.Authorization="Bearer "+bearer;if(body)h["Content-Type"]="application/json";
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,...(body?{body:JSON.stringify(body)}:{}),cache:"no-store"});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Park unavailable.");return d;
}
function open(){
 status.textContent="";
 if(!token){window.dispatchEvent(new Event("585:account-open"));return;}
 const choice=/^style:([1-8])$/.exec(currentSeed||"");
 if(choice)picker.querySelector('input[value="'+((Number(choice[1])-1)%4+1)+'"]').checked=true;
 social.hidden=false;dialog.showModal();
}
join.onclick=open;close.onclick=()=>dialog.close();
window.addEventListener("585:open-park-chat",()=>{if(!active&&!dialog.open)open();else if(active)input.focus();});
async function acceptAccount(d){
 token=d.token;guest=null;active=false;avatar=null;user=null;
 try{
  user=(await call("/auth/me")).user;
  let st=await call("/park/status");
  if(savedGuest?.token&&savedGuest?.avatar_id){
   try{await call("/auth/adopt-guest",{avatar_id:savedGuest.avatar_id,guest_token:savedGuest.token});
    savedGuest=null;localStorage.removeItem("585-park-saved-guest");sessionStorage.removeItem("585-park-guest");st=await call("/park/status");
   }catch(e){window.dispatchEvent(new CustomEvent("585:account-warning",{detail:"Your old guest data could not be linked. It remains on this device."}));}
  }
  const j=await call("/park/avatar",{action:"join",consent:true,...(!st.created?{appearance:selectedAppearance()}: {})});
  avatar=j.avatar_id;currentSeed=j.appearance_seed;active=true;save();await reportVisit();await poll();
 }catch(e){save();throw e;}
}
async function restore(){
 try{
  const m=location.hash.match(/^#radio-login=([a-f0-9]{64})$/);
  if(m){history.replaceState(null,"",location.pathname+location.search);const d=await call("/auth/exchange",{code:m[1]},"");await acceptAccount(d);return;}
  if(token){
   user=(await call("/auth/me")).user;const st=await call("/park/status");currentSeed=st.appearance_seed||"";
   if(st.created&&st.active){const j=await call("/park/avatar",{action:"join",consent:true});avatar=j.avatar_id;currentSeed=j.appearance_seed;active=!!avatar;}
  }
 }catch{token="";active=false;avatar=null;user=null;}
 save();if(new URLSearchParams(location.search).has("joinPark")&&!active)open();
}
const social=el("div","park-social"),socialConsent=el("input"),socialLabel=el("label"),socialJoin=el("button","","Enter with saved account");
socialConsent.type="checkbox";socialLabel.append(socialConsent,el("span","","Show my name and character publicly in the park."));socialJoin.type="button";social.append(socialLabel,socialJoin);dialog.insertBefore(social,status);
socialJoin.onclick=async()=>{
 if(!socialConsent.checked){status.textContent="Please agree to show your character.";return;}
 try{const j=await call("/park/avatar",{action:"join",consent:true,appearance:selectedAppearance()});user=await call("/auth/me").then(d=>d.user);avatar=j.avatar_id;currentSeed=j.appearance_seed;active=!!avatar;save();dialog.close();await reportVisit();await poll();input.focus();}
 catch(err){status.textContent=err.message;}
};
leave.onclick=async()=>{
 try{if(token)await call("/park/avatar",{action:"leave"});}catch{}
 active=false;avatar=null;save();await poll();
};
async function signout(){
 try{if(active)await call("/park/avatar",{action:"leave"});if(token)await call("/auth/logout",{});}catch{}
 token="";guest=null;active=false;avatar=null;user=null;currentSeed="";battleReady=false;save();await poll();
}
window.__585ParkAccount={accept:acceptAccount,signout,token:()=>token,name:()=>user?.nickname||"",openPark:open};
composer.onsubmit=async e=>{
 e.preventDefault();const message=input.value.trim();if(!message||!active||!avatar)return;
 send.disabled=true;
 try{
  const d=await call("/api/radio/chat",{nickname:user.nickname,message,visitor_id:avatar},token);
  messages.unshift({id:d.id,park_avatar_id:avatar,nickname:user.nickname,message,created_at:d.created_at,role:"listener"});
  if(d.dj_reply)messages.unshift(d.dj_reply);input.value="";render();window.dispatchEvent(new Event("585:points-changed"));
  input.setCustomValidity("");
 }catch(err){input.setCustomValidity(err.message);input.reportValidity();}
 finally{send.disabled=false;}
};
input.oninput=()=>input.setCustomValidity("");
function geometry(n,s,kind,art,live,customRatio=0){
 let x=s.x,y=s.y,w=s.w,h=s.h;
 if(kind==="rear"||kind==="dj")x=s.x+s.w/2;
 if(live&&(kind==="rear"||kind==="dj")){
  if(kind==="dj"&&customRatio)h*=1.65;w=h*(customRatio||ratios[art]);x=s.x+s.w/2;
 }
 if(kind==="seat"){
  h=s.h*(customRatio?1:((art===5||art===6)?1.38:1));w=h*(customRatio||ratios[art]);y=s.foot-h;
 }
 n.style.left=(x/1671*100)+"%";n.style.top=(y/941*100)+"%";n.style.width=(w/1671*100)+"%";n.style.height=(h/941*100)+"%";
 n.classList.toggle("cast-live-dj",kind==="dj"&&live);
 }
function bubbleTick(){return Math.floor(Date.now()/(scene.clientWidth<600?5000:8000));}
function messagePage(message,turn=bubbleTick()){
 const limit=scene.clientWidth<600?65:160,words=String(message).split(/\s+/).flatMap(w=>w.match(new RegExp(".{1,"+limit+"}","gu"))||[]),pages=[];let page="";
 for(const word of words){if(page&&(page+" "+word).length>limit){pages.push(page);page=word;}else page+=(page?" ":"")+word;}
 if(page)pages.push(page);return pages[turn%Math.max(1,pages.length)]||"";
}
function render(){
 const recent=new Map();for(const m of messages.slice(0,20)){
  const id=m.park_avatar_id||m.visitor_id;if(id){if(!recent.has(id))recent.set(id,[]);recent.get(id).push(m);}
 }
 const sceneId=window.__585SceneId||"mlk";
 const assignment=new Map(),free=new Set(slots.map((_,i)=>i).slice(1));
 const list=visitors.filter(v=>(v.scene_id||"mlk")===sceneId);
 for(const v of list){
  const i=Number(v.scene_slot);
  if(i>=1&&i<slots.length&&free.has(i)){free.delete(i);assignment.set(i,v);}
 }
 // Older sessions without a placement appear only in the remaining MLK Park spots.
 for(const v of list.filter(v=>!v.scene_slot&&sceneId==="mlk")){
  if(!free.size)break;const start=1+hash(v.avatar_id)%(slots.length-1);
  const i=Array.from({length:slots.length},(_,j)=>(start+j)%slots.length).find(k=>free.has(k));
  if(i!=null){free.delete(i);assignment.set(i,v);}
 }
 nodes.forEach((p,i)=>{
  const slotBase=slots[i],v=assignment.get(i),live=!!v,motion=p.n.dataset.flexMotion||"";
  // A seated avatar stands on the floor before a purchased movement begins.
  const s=live&&motion&&slotBase.kind==="seat"?{...slotBase,kind:"rear",x:slotBase.x-slotBase.h*.36,y:slotBase.foot-slotBase.h*1.2,w:slotBase.h*.72,h:slotBase.h*1.2}:slotBase;
  p.n.dataset.kind=s.kind;p.n.dataset.slot=String(i);p.n.style.zIndex=String(s.kind==="rear"?20+i:s.kind==="dj"?12:5+i);
  let art=s.art,base="fallback-",name=s.f;
  if(live){
   name=v.nickname;
   const chosen=/^style:([1-8])$/.exec(v.appearance_seed||"");
   art=chosen?Number(chosen[1]):1+hash(v.avatar_id)%8;base="";
  }else if(s.kind==="seat"||art>6)base="";

  let posed=null,ratio=0;
  if(live){
   const scenePose=s.kind==="seat"?"seat":"stand";
   if(v.photo_avatar&&v.photo_views){
    const order=s.kind==="seat"?["seat-front","stand-front"]:s.kind==="rear"?["stand-back","stand-front"]:["stand-front"];
    const view=order.find(k=>v.photo_views[k])||Object.keys(v.photo_views)[0],photo=v.photo_views[view];
    if(photo)posed={url:api+"/api/radio/user-avatar?member="+encodeURIComponent(v.avatar_id)+"&view="+view+"&v="+photo.version,ratio:photo.width/photo.height};
   }
   if(!posed)posed=window.__585PrivateAvatar?.sprite(v.avatar_id,scenePose);
   if(!posed&&v.custom_variant){
    const dims={wheat:[[240,663],[368,508]],"winter-blue":[[243,709],[415,638]],"winter-red":[[245,713],[427,640]],"natural-blue":[[416,664],[447,616]],"natural-red":[[415,666],[450,670]],"warm-blue":[[231,664],[393,608]],"warm-red":[[239,673],[399,631]]};
    const pose=["stand","seat"].includes(v.custom_pose)?v.custom_pose:scenePose,d=dims[v.custom_variant]?.[pose==="seat"?1:0];
    if(d)posed={url:api+"/api/radio/park-avatar?member="+encodeURIComponent(v.avatar_id)+"&pose="+pose+"&v="+v.custom_version,ratio:d[0]/d[1]};
   }
   if(!posed&&art<=4){
    const [sex,look,sr,cr]=performers[art-1],pose=s.kind==="seat"?"seat":"stand";
    posed={url:"park-cast/performers/"+sex+"-"+look+"-"+pose+".webp",ratio:pose==="seat"?cr:sr};
   }
  }
  const id=String(art).padStart(2,"0");
  const night=posed?.url||(base?"park-cast/"+base+"night-"+id+".webp":"park-cast/night-"+id+".webp");
  const day=posed?.url||(base?"park-cast/"+base+"day-"+id+".webp":"park-cast/day-"+id+".webp");
  if(p.night.getAttribute("src")!==night){p.night.src=night;p.day.src=day;}
  p.n.classList.toggle("cast-posed",!!posed);
  for(const c of ["amber-frame","ice-frame","violet-frame","amber-bubble","ice-bubble","park-patron"])p.n.classList.toggle("reward-"+c,live&&[v.frame,v.bubble,v.badge].includes(c));
  p.n.querySelector(".cast-mic").hidden=!(live&&v.battle_ready);
  geometry(p.n,s,s.kind,art,live,posed?.ratio||0);p.label.textContent=name+(live&&v.badge==="park-patron"?" ◆":"");p.n.title=name;p.owner=v?.avatar_id||null;if(live)p.n.dataset.avatarId=v.avatar_id;else delete p.n.dataset.avatarId;
  const queue=live?recent.get(v.avatar_id)||[]:[];
  const m=queue.length?queue[bubbleTick()%queue.length]:null;
  p.bubble.hidden=!m;p.bubble.textContent=m?messagePage(m.message,Math.floor(bubbleTick()/Math.max(1,queue.length))):"";
  if(m){p.bubble.title=m.message;p.bubble.setAttribute("aria-label",name+": "+m.message);}
  p.n.classList.toggle("has-bubble",!!m);
 });
 updateOverflow(assignment);
 const dj=messages.find(m=>m.role==="dj");
 if(dj){djBubble.hidden=false;djBubble.textContent=messagePage(dj.message);djBubble.title=dj.message;djBubble.setAttribute("aria-label","DJ Rook: "+dj.message);}else djBubble.hidden=true;
 const speaking=nodes.filter(p=>!p.bubble.hidden);
 const limit=scene.clientWidth<600?3:6;
 // Rotate speakers when the scene cannot fit every message without overlap.
 if(speaking.length>limit){
  const start=(bubbleTick()*limit)%speaking.length,shown=new Set(Array.from({length:limit},(_,i)=>speaking[(start+i)%speaking.length]));
  for(const p of speaking)if(!shown.has(p)){p.bubble.hidden=true;p.n.classList.remove("has-bubble");}
 }
 requestAnimationFrame(layoutLabels);
}
// Locate the head in transparent character art so labels follow the artwork.
const headCache=new Map();
function headAnchor(img){
 const key=img.currentSrc||img.src;
 if(headCache.has(key))return headCache.get(key);
 if(!img.complete||!img.naturalWidth)return {x:.5,y:0};
 let result={x:.5,y:0};
 try{
  const c=document.createElement("canvas");c.width=80;c.height=120;
  const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,80,120);
  const data=ctx.getImageData(0,0,80,120).data;let first=-1,min=80,max=-1;
  for(let y=0;y<120;y++){
   let count=0,lo=80,hi=-1;
   for(let x=0;x<80;x++)if(data[(y*80+x)*4+3]>70){count++;lo=Math.min(lo,x);hi=Math.max(hi,x);}
   if(count<3)continue;
   if(first<0)first=y;if(y>first+8)break;
   min=Math.min(min,lo);max=Math.max(max,hi);
  }
  if(first>=0&&max>=min)result={x:(min+max+1)/160,y:first/120};
 }catch{/* Cross-origin artwork may not expose pixel data. */}
 headCache.set(key,result);return result;
}
function layoutLabels(){
 const bounds=scene.getBoundingClientRect();if(!bounds.width)return;
 const occupied=[];
 for(const p of nodes){
  const host=p.n.getBoundingClientRect(),image=p.night.getBoundingClientRect(),head=headAnchor(p.night);
  if(image.right<bounds.left||image.left>bounds.right||image.bottom<bounds.top||image.top>bounds.bottom){p.n.classList.add("cast-outside");continue;}
  p.n.classList.remove("cast-outside");
  const flipped=p.n.classList.contains("cast-live-dj"),hx=image.left+image.width*(flipped?1-head.x:head.x);
  const hy=image.top+image.height*head.y;
  p.n.style.setProperty("--label-x",(hx-(host.left+host.width/2))+"px");
  p.n.style.setProperty("--name-width",Math.max(24,Math.min(130,2*Math.min(hx-bounds.left,bounds.right-hx)-4))+"px");
  let up=host.top-hy;
  p.n.style.setProperty("--label-up",up+"px");
  let r=p.label.getBoundingClientRect();
  const overlaps=(a,b)=>a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
  // Keep the label centered over its own head even when nearby labels need a small vertical offset.
  while(occupied.some(o=>overlaps(r,o))&&r.top-r.height-2>=bounds.top){
   up+=r.height+2;p.n.style.setProperty("--label-up",up+"px");r=p.label.getBoundingClientRect();
  }
  if(r.top<bounds.top+1){up-=bounds.top+1-r.top;p.n.style.setProperty("--label-up",up+"px");r=p.label.getBoundingClientRect();}
  occupied.push(r);
 }
 layoutBubbles(bounds,occupied);
}
for(const p of nodes)for(const im of [p.night,p.day])im.addEventListener("load",()=>requestAnimationFrame(layoutLabels));
// Pack messages near their speakers, keeping a narrow gap between neighboring bubbles.
function layoutBubbles(bounds,labels){
 const gap=3,edge=3,placed=[],obstacles=labels.map(r=>({left:r.left-bounds.left,top:r.top-bounds.top,right:r.right-bounds.left,bottom:r.bottom-bounds.top}));
 const items=nodes.filter(p=>!p.bubble.hidden&&!p.n.classList.contains("cast-outside")).map(p=>({bubble:p.bubble,host:p.n,anchor:p.label}));
 if(!djBubble.hidden)items.push({bubble:djBubble,host:layer,anchor:nodes[0].label});
 items.sort((a,b)=>b.anchor.getBoundingClientRect().top-a.anchor.getBoundingClientRect().top);
 const W=bounds.width,H=bounds.height;
 scene.style.setProperty("--bubble-max",Math.min(230,W*.32)+"px");
 const collide=(a,b)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
 for(const {bubble,host,anchor} of items){
  const ar=anchor.getBoundingClientRect(),hr=host.getBoundingClientRect(),ax=(ar.left+ar.right)/2-bounds.left,ay=ar.top-bounds.top;
  bubble.style.left="0px";bubble.style.top="0px";bubble.style.bottom="auto";bubble.style.transform="none";
  const br=bubble.getBoundingClientRect(),w=Math.min(br.width,W-2*edge),h=br.height;
  if(!w||!h)continue;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const idealX=clamp(ax-w/2,edge,W-w-edge),idealY=clamp(ay-h-gap,edge,H-h-edge);
  const blocked=[...placed,...obstacles.map(r=>({x:r.left,y:r.top,w:r.right-r.left,h:r.bottom-r.top}))];
  const xs=[idealX,edge,W-w-edge],ys=[idealY,edge,H-h-edge];
  for(const r of blocked){xs.push(r.x-w-gap,r.x+r.w+gap);ys.push(r.y-h-gap,r.y+r.h+gap);}
  let best=null,score=Infinity;
  for(const xx of xs)for(const yy of ys){
   const x=clamp(xx,edge,W-w-edge),y=clamp(yy,edge,H-h-edge),r={x,y,w,h};
   if(blocked.some(b=>collide(r,b)))continue;
   const tail=clamp(ax,x+8,x+w-8),distance=Math.hypot(tail-ax,(y+h)-ay);
   const s=distance+Math.abs(x-idealX)*.12+(y+h>ay+gap?30:0);
   if(s<score){score=s;best=r;}
  }
  if(!best){bubble.hidden=true;host.classList.remove("has-bubble");continue;}
  bubble.style.left=(bounds.left+best.x-hr.left)+"px";
  bubble.style.top=(bounds.top+best.y-hr.top)+"px";
  bubble.style.setProperty("--tail-x",clamp(ax-best.x,8,w-8)+"px");
  placed.push(best);
 }
}

// Residents follow short, shared paths near their assigned spots. Paths stay on
// the same ground plane and avoid neighboring spots. Owners cannot steer them.
const motionPreference=matchMedia("(prefers-reduced-motion: reduce)");
const hashMotion=s=>{let n=2166136261;for(const c of String(s))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
const center=s=>s.kind==="seat"?s.x:s.x+s.w/2;
const floor=s=>s.kind==="seat"?s.foot:s.y+s.h;
const smooth=t=>t*t*(3-2*t);
let motionFrame=0,motionLast=0,motionLabels=0,inView=true;
function moveResidents(time=0){
 motionFrame=0;if(document.hidden||motionPreference.matches||!inView)return;
 if(time-motionLast<85){motionFrame=requestAnimationFrame(moveResidents);return;}motionLast=time;
 const world=scene.querySelector(".scene-world"),scale=(world?.getBoundingClientRect().width||scene.clientWidth)/1671;
 const now=Date.now()+(window.__585SceneClockOffset||0);
 for(let i=0;i<nodes.length;i++){
  const p=nodes[i],s=slots[i];if(!i||!s)continue;
  const mode=p.n.dataset.flexMotion||"",seed=hashMotion(p.owner||"resident:"+i),kind=p.n.dataset.kind;
  if(kind==="seat"){
   p.n.style.setProperty("--npc-x","0px");p.n.style.setProperty("--npc-y","0px");continue;
  }
  const x=center(s),foot=floor(s);let room=Math.min(x-12,1659-x,s.h*(mode==="scene-strut"?.24:.12));
  for(let j=1;j<slots.length;j++){
   if(j===i)continue;const other=slots[j],dy=Math.abs(foot-floor(other));
   if(dy<Math.max(s.h,other.h)*.24)room=Math.min(room,Math.max(0,(Math.abs(x-center(other))-(s.h+other.h)*.22)*.38));
  }
  room=Math.max(0,room);
  const period=mode==="scene-strut"?17000:mode==="scene-dance"?6500:55000+(seed%35000);
  const t=((now/period+(seed%1000)/1000)%1+1)%1;
  let progress=0,walking=false;
  if(t<.2)progress=-1;
  else if(t<.5){progress=-1+2*smooth((t-.2)/.3);walking=true;}
  else if(t<.7)progress=1;
  else{progress=1-2*smooth((t-.7)/.3);walking=true;}
  const stride=walking?Math.abs(Math.sin(now/(mode==="scene-strut"?165:260)))*Math.min(2.2,s.h*.009):0;
  const dance=mode==="scene-dance"?Math.sin(now/155)*Math.min(4,s.h*.018):0;
  p.n.style.setProperty("--npc-x",(progress*room*scale+dance*scale)+"px");
  p.n.style.setProperty("--npc-y",(-stride*scale)+"px");
  const lean=walking?Math.sin(now/260)*.65:0;
  p.n.style.setProperty("--npc-lean",lean+"deg");
 }
 if(time-motionLabels>700){motionLabels=time;layoutLabels();}
 motionFrame=requestAnimationFrame(moveResidents);
}
function startMotion(){
 if(motionPreference.matches||!inView){
  if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;
  for(const p of nodes){p.n.style.removeProperty("--npc-x");p.n.style.removeProperty("--npc-y");p.n.style.removeProperty("--npc-lean");}
 }else if(!motionFrame&&!document.hidden)motionFrame=requestAnimationFrame(moveResidents);
}
motionPreference.addEventListener?.("change",startMotion);
document.addEventListener("visibilitychange",startMotion);
if("IntersectionObserver" in window)new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;startMotion();}).observe(scene);
startMotion();

const cascade=el("aside","park-chat-cascade");cascade.setAttribute("aria-label","More recent park messages");scene.append(cascade);
const seenOverflow=new Set();
function updateOverflow(assignment){
 const assigned=new Set(Array.from(assignment.values(),v=>v.avatar_id));
 for(const m of [...messages].reverse()){
  const id=m.park_avatar_id||m.visitor_id,key=String(m.id);
  if(m.role==="dj"||assigned.has(id)||seenOverflow.has(key))continue;
  seenOverflow.add(key);
  const n=el("div","park-cascade-message"),name=el("strong","",m.nickname||"Listener"),text=el("span","",m.message);
  n.append(name,text);cascade.prepend(n);
  setTimeout(()=>n.remove(),18000);
  while(cascade.children.length>5)cascade.lastElementChild.remove();
 }
 if(seenOverflow.size>500){const a=Array.from(seenOverflow);for(const k of a.slice(0,250))seenOverflow.delete(k);}
}
window.addEventListener("585:scene-change",e=>{
 const next=window.__585SceneLayouts?.layout(e.detail.id)||mlkSlots;
 if(next.length!==slots.length)return;
 slots.splice(0,slots.length,...next.map(s=>({...s})));
 nodes.forEach((p,i)=>{const s=slots[i];p.n.dataset.kind=s.kind;p.n.style.zIndex=String(s.kind==="rear"?20+i:s.kind==="dj"?12:5+i);});
 presenceLabel.textContent=e.detail.name+" chat";join.textContent="Enter park";heading.textContent="Join "+e.detail.name;render();poll();
});
window.addEventListener("585:private-sprite",()=>render());
window.addEventListener("585:flex-motion",()=>render());
window.addEventListener("585:photo-changed",()=>poll());
window.addEventListener("resize",()=>requestAnimationFrame(layoutLabels));
let panFrame=0;window.addEventListener("585:scene-pan",()=>{if(!panFrame)panFrame=requestAnimationFrame(()=>{panFrame=0;layoutLabels();});});
window.__585FocusSlot=slot=>{const s=slots[Number(slot)];if(s)window.__585FocusWorld?.(s.kind==="seat"?s.x:s.x+s.w/2);};
const djBubble=el("span","park-dj-bubble");djBubble.hidden=true;layer.append(djBubble);
async function poll(){
 if(polling||document.hidden)return;polling=true;
 try{
  const currentScene=window.__585SceneId||"mlk";
  const [s,c]=await Promise.allSettled([call("/park/avatars?scene="+encodeURIComponent(currentScene),null,""),call("/api/radio/chat",null,"")]);
  if(currentScene!==(window.__585SceneId||"mlk"))return;
  visitors=s.value?.avatars||[];messages=(c.value?.messages||[]).slice().reverse().slice(0,20);

  render();lastPoll=Date.now();
 }catch{}finally{polling=false;}
}
async function tick(){
 if(document.hidden)return;
 if(active)try{
  if(token)await call("/park/avatar",{action:"heartbeat"});
 }catch{guest=null;active=false;avatar=null;user=null;save();}
 await poll();
}
function identity(){return active&&avatar?{avatar_id:avatar,token:guest?.token||token,nickname:user?.nickname||"",appearance_seed:currentSeed||guest?.appearance_seed||""}:null;}
window.__585ParkIdentity={get:identity,join:open};
window.__585ParkAccount.setBattle=async enabled=>{
 if(!token)throw Error("Sign in first.");
 const d=await call("/auth/battle-mode",{enabled});battleReady=d.enabled;await poll();return d.enabled;
};
window.__585ParkAccount.getBattle=async()=>{if(!token)return false;const d=await call("/auth/battle-mode");battleReady=d.enabled;return battleReady;};
async function reportVisit(){
 const i=identity();if(!i)return;
 try{await call("/api/radio/points/visit",{avatar_id:i.avatar_id},i.token);window.dispatchEvent(new Event("585:points-changed"));}catch{}
}
save();restore().then(async()=>{if(active)await reportVisit();await poll();});setInterval(()=>{if(!document.hidden)poll();},6000);setInterval(tick,25000);
setInterval(()=>{if(!document.hidden&&messages.length)render();},5000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});
})();



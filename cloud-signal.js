// Cloud projections use the same UTC-aligned 30-second slots for every listener.
(()=>{
 "use strict";
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/media-ads";
 const layer=document.createElement("div");layer.className="cloud-signal";layer.hidden=true;
 layer.innerHTML='<svg class="cloud-beam" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="585-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter><linearGradient id="585-beam" x1="1" y1="1" x2="0" y2="0"><stop stop-color="#ffe3a2" stop-opacity=".27"/><stop offset="1" stop-color="#dce9ff" stop-opacity=".04"/></linearGradient><radialGradient id="585-cloud"><stop stop-color="#c3cfe0" stop-opacity=".53"/><stop offset="1" stop-color="#9aaac3" stop-opacity=".12"/></radialGradient></defs><path d="M930 302 L572 87 Q680 49 820 73 L936 302Z" fill="url(#585-beam)" filter="url(#585-soft)"/><path transform="translate(-105 0)" d="M663 100 Q653 85 682 79 Q692 60 727 66 Q749 46 786 57 Q826 40 855 59 Q899 50 926 76 Q957 83 949 102 Q932 121 888 118 Q854 135 814 123 Q769 137 733 119 Q681 124 663 100Z" fill="url(#585-cloud)"/><circle cx="933" cy="301" r="3" fill="#ffe0a1"/></svg><a class="cloud-projection"><img alt=""><span class="cloud-copy"></span></a>';
 const link=layer.querySelector("a"),img=layer.querySelector("img"),copy=layer.querySelector(".cloud-copy");
 scene.append(layer);
 let ads=[],current="";
 function safe(raw){try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}}
 function update(){
  const now=Date.now(),slot=Math.floor(now/30000),position=slot%30,cycle=Math.floor(slot/30);
  const active=ads.filter(a=>Number(a.expires_at)>now);
  const ad=position===0?null:active.length?active[(cycle*29+position-1)%active.length]:undefined;
  const key=ad===null?"available":ad?.id||"";
  if(!key){layer.hidden=true;current="";return;}
  layer.hidden=false;
  if(key+":"+slot!==current){
   current=key+":"+slot;layer.classList.remove("cloud-changing");
   if(ad){
    const media=safe(ad.media_url);
    if(!media||!media.startsWith(api+"/file/")){layer.hidden=true;return;}
    img.src=media;img.hidden=false;copy.textContent=ad.sponsor;
    const dest=safe(ad.target_url);link.href=dest||"./?placement=cloud#advertise";
    if(dest){link.target="_blank";link.rel="noopener noreferrer sponsored";}else{link.removeAttribute("target");link.removeAttribute("rel");}
    link.setAttribute("aria-label","Sponsored cloud ad from "+ad.sponsor);
   }else{
    img.hidden=true;img.removeAttribute("src");copy.textContent="585 RADIO · Your ad here · $20 / 30 days";
    link.href="./?placement=cloud#advertise";link.removeAttribute("target");link.removeAttribute("rel");link.setAttribute("aria-label","Book a cloud signal ad for $20 per 30 days");
   }
   layer.style.setProperty("--slot-offset","-"+(now%30000)+"ms");
   void layer.offsetWidth;layer.classList.add("cloud-changing");
  }
 }
 async function refresh(){
  try{const r=await fetch(api,{cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();ads=(d.ads||[]).filter(a=>a.placement==="cloud"&&a.kind==="image").slice(0,29);}catch{}
  update();
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden){update();refresh();}});
 update();refresh();setInterval(update,500);setInterval(refresh,60000);
})();

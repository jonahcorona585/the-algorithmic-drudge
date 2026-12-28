import {selectCloudSlot} from "./cloud-schedule.mjs";
// Shared UTC-aligned timing keeps ad rotations consistent for all listeners.
(()=>{
 "use strict";
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/media-ads";
 const layer=document.createElement("div");layer.className="cloud-signal";layer.hidden=true;
 layer.innerHTML='<svg class="cloud-beam" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="585-soft" x="-35%" y="-35%" width="170%" height="170%"><feGaussianBlur stdDeviation="7"/></filter><filter id="585-cloud-texture" x="-20%" y="-40%" width="140%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".012 .045" numOctaves="2" seed="7" result="noise"><animate attributeName="baseFrequency" values=".012 .045;.018 .055;.012 .045" dur="10s" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="noise" scale="15" xChannelSelector="R" yChannelSelector="G"/></filter><linearGradient id="585-beam" x1="1" y1="1" x2="0" y2="0"><stop stop-color="#fff0c6" stop-opacity=".52"/><stop offset=".48" stop-color="#ffe4aa" stop-opacity=".2"/><stop offset="1" stop-color="#dce9ff" stop-opacity=".02"/></linearGradient><linearGradient id="585-core" x1="1" y1="1" x2="0" y2="0"><stop stop-color="#fff0c6" stop-opacity=".48"/><stop offset="1" stop-color="#fff0c6" stop-opacity=".01"/></linearGradient><radialGradient id="585-cloud"><stop stop-color="#d2dceb" stop-opacity=".72"/><stop offset=".55" stop-color="#aab8ca" stop-opacity=".4"/><stop offset="1" stop-color="#9aaac3" stop-opacity=".08"/></radialGradient><radialGradient id="585-lamp"><stop stop-color="#fff5d6"/><stop offset=".28" stop-color="#ffe0a1" stop-opacity=".65"/><stop offset="1" stop-color="#ffc35d" stop-opacity="0"/></radialGradient></defs><path class="signal-wide" d="M930 302 L520 71 Q685 27 842 60 L936 302Z" fill="url(#585-beam)" filter="url(#585-soft)"/><path class="signal-core" d="M930 302 L650 89 Q754 58 845 74 L934 302Z" fill="url(#585-core)"/><g class="signal-cloud" filter="url(#585-cloud-texture)"><path d="M525 103 Q504 82 534 70 Q544 43 585 55 Q610 27 652 44 Q696 23 730 44 Q774 25 806 47 Q850 39 872 64 Q913 67 906 91 Q901 113 864 117 Q842 139 801 125 Q762 147 721 128 Q680 144 650 122 Q604 142 579 117 Q541 126 525 103Z" fill="url(#585-cloud)"/><path d="M558 92 Q565 64 598 70 Q621 49 649 64 Q678 47 703 61 Q726 46 755 62 Q783 48 810 67 Q837 61 857 81 Q880 88 867 105 Q834 119 805 109 Q774 130 743 111 Q704 128 673 108 Q637 126 612 105 Q578 116 558 92Z" fill="url(#585-cloud)" opacity=".56"/></g><circle class="signal-lamp" cx="933" cy="301" r="19" fill="url(#585-lamp)"/><circle cx="933" cy="301" r="3.5" fill="#fff4cf"/></svg><a class="cloud-projection"><img alt=""><span class="cloud-copy"></span></a>';
 const link=layer.querySelector("a"),img=layer.querySelector("img"),copy=layer.querySelector(".cloud-copy");
 scene.append(layer);
 let ads=[],current="",displayUntil=0;
 function safe(raw){try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}}
 function update(){
  const now=Date.now(),segment=Math.floor(now/30000),picked=selectCloudSlot(ads,now);
  const ad=picked.kind==="paid"?picked.ad:null;
  const key=picked.kind==="available"?"available:"+segment:ad?(ad.id+":"+segment):"";
  // Once a signal starts, hold it for the complete 30 seconds even when
  // a visitor opens the page partway through a scheduled slot.
  if(current&&now<displayUntil)return;
  if(!key){layer.hidden=true;current="";return;}
  if(key===current&&!layer.hidden)return;
  layer.hidden=false;current=key;displayUntil=now+30000;
  layer.classList.remove("cloud-changing");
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
  void layer.offsetWidth;layer.classList.add("cloud-changing");
 }
 async function refresh(){
  try{const r=await fetch(api,{cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();ads=(d.ads||[]).filter(a=>a.placement==="cloud"&&a.kind==="image").slice(0,29);}catch{}
  update();
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden){update();refresh();}});
 update();refresh();setInterval(update,500);setInterval(refresh,60000);
})();

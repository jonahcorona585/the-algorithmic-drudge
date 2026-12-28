(() => {
"use strict";
const API="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/media-ads";
const EMAIL="585hiphop@gmail.com", CASH="https://cash.app/$TheJonahCorona";
const $=id=>document.getElementById(id), money=c=>"$"+(Number(c)/100).toFixed(2);
const kinds={cloud:{title:"Cloud signal ad",price:2000,term:"30 days · 30 seconds per 15 minutes",accept:"image/jpeg,image/png,image/webp",help:"JPG, PNG or WebP · up to 4 MB. High-contrast artwork works best."},image:{title:"Image ad",price:1000,term:"30-day placement",accept:"image/jpeg,image/png,image/webp",help:"JPG, PNG or WebP · up to 4 MB."},video:{title:"Video ad",price:5000,term:"30-day placement",accept:"video/mp4,.mp4",help:"Standard MP4 · maximum 30 seconds and 20 MB."},design:{title:"Custom image design",price:2500,term:"Custom creative request",help:"Describe the image you want designed. Placement is confirmed separately."}};
const safeUrl=raw=>{try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}};
async function api(path,options={}){const r=await fetch(API+path,{cache:"no-store",...options});let body;try{body=await r.json()}catch{throw Error("Ad service unavailable. Please try again.")}if(!r.ok)throw Error(body.error||"Ad service unavailable.");return body}
const set=(id,value)=>{const el=$(id);if(el)el.textContent=value};
const media=(kind,url,preview=false)=>{const el=document.createElement(kind==="video"?"video":"img");el.src=url;if(kind==="video"){el.playsInline=true;el.muted=true;el.controls=preview;el.preload="metadata";if(!preview){el.autoplay=true;el.loop=true;el.setAttribute("aria-label","Sponsored video, muted");}}else el.alt=preview?"Preview of uploaded advertisement":"Sponsored advertisement";return el};
let objectUrl;
function showMedia(container,kind,file){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;container.replaceChildren();if(file){objectUrl=URL.createObjectURL(file);container.append(media(kind,objectUrl,true));}else{const t=document.createElement("span");t.textContent=kind==="design"?"Your design brief will be reviewed":"Your creative appears here";container.append(t);}}
function receiptUrl(id,key){return new URL("radio-ad-review.html#"+id+":"+key,location.href).href;}
function setAnchor(el,href){el.href=href;el.hidden=false;}
const form=$("media-ad-form");
if(form){
 let kind="image",validDuration=true,ready=false;
 const file=form.elements.media,caption=form.elements.caption,sponsor=form.elements.sponsor;
 const preview=$("ad-preview-creative"),status=$("media-ad-status"),submit=$("ad-submit");
 const reveal=()=>{const studio=$("advertise");if(studio)studio.open=true};
 window.addEventListener("hashchange",()=>{if(location.hash==="#advertise")reveal()});if(location.hash==="#advertise")reveal();
 document.querySelectorAll('a[href="#advertise"]').forEach(a=>a.addEventListener("click",reveal));
 const select=value=>{
  kind=value;ready=false;validDuration=true;file.value="";$("ad-continue").hidden=true;submit.disabled=false;status.textContent="";
  const cfg=kinds[kind];document.querySelectorAll("[data-ad-kind]").forEach(b=>{const active=b.dataset.adKind===kind;b.classList.toggle("selected",active);b.setAttribute("aria-pressed",String(active))});
  set("media-form-title",kind==="design"?"Request a custom image":"Book a "+cfg.title.toLowerCase());set("media-file-help",cfg.help);set("ad-order-total",money(cfg.price));set("ad-order-term",cfg.term);
  $("media-file-label").hidden=kind==="design";file.required=kind!=="design";file.accept=cfg.accept||"";caption.placeholder=kind==="design"?"Describe your design, audience and preferred colors.":"Tell listeners what you are promoting.";showMedia(preview,kind,null);
 };
 document.querySelectorAll("[data-ad-kind]").forEach(b=>b.addEventListener("click",()=>select(b.dataset.adKind)));
 if(new URLSearchParams(location.search).get("placement")==="cloud"){select("cloud");reveal();}
 sponsor.addEventListener("input",()=>set("ad-preview-sponsor",sponsor.value||"Your business or artist"));
 caption.addEventListener("input",()=>set("ad-preview-caption",caption.value||"Your message"));
 file.addEventListener("change",()=>{
  const f=file.files[0];validDuration=kind!=="video";status.textContent="";
  if(!f){showMedia(preview,kind,null);return}
  if(f.size>(kind==="video"?20:4)*1024*1024){file.value="";showMedia(preview,kind,null);status.textContent=kinds[kind].help;return}
  showMedia(preview,kind,f);
  if(kind==="video"){const v=preview.querySelector("video");v.addEventListener("loadedmetadata",()=>{validDuration=Number.isFinite(v.duration)&&v.duration<=30;status.textContent=validDuration?"Video length: "+v.duration.toFixed(1)+" seconds.":"Video exceeds 30 seconds. Select a shorter file."},{once:true});v.addEventListener("error",()=>{validDuration=false;status.textContent="Unable to preview. Use a standard MP4."},{once:true});}
 });
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(ready)return;if(kind==="video"&&!validDuration){status.textContent="Select an MP4 with a confirmed duration of 30 seconds or less.";return}
  submit.disabled=true;status.textContent="Saving private request…";
  try{const fd=new FormData(form);fd.set("kind",kind);if(kind==="design")fd.delete("media");const result=await api("/submit",{method:"POST",body:fd});if(!result.id||!result.receipt_key)throw Error("No receipt returned.");
   ready=true;setAnchor($("ad-continue"),receiptUrl(result.id,result.receipt_key));status.textContent="Request saved. Continue to your private receipt, then submit payment for review. Nothing has been published."; 
  }catch(err){status.textContent=err.message;submit.disabled=false}
 });
}
// Rotate only approved assets in the platform's real poster frame.
const display=$("radio-poster-creative");
if(display){let list=[],index=0,timer,last="";
 const fallback=display.firstElementChild.cloneNode(true);
 function render(){clearTimeout(timer);list=list.filter(a=>Number(a.expires_at)>Date.now());if(!list.length){display.replaceChildren(fallback.cloneNode(true));last="";return}
  const ad=list[index++%list.length];if(!["image","video"].includes(ad.kind)||!safeUrl(ad.media_url)||!ad.media_url.startsWith(API+"/file/")){timer=setTimeout(render,3000);return}
  // Never start audio from a visual ad; the radio remains the only automatic audio.
  const node=media(ad.kind,ad.media_url,false);node.title=ad.sponsor+" — "+ad.caption;node.addEventListener("error",()=>{if(display.contains(node))render()},{once:true});display.replaceChildren(node);last=ad.id;
  const link=safeUrl(ad.target_url);if(link){const a=document.createElement("a");a.href=link;a.target="_blank";a.rel="noopener noreferrer sponsored";a.className="poster-destination";a.textContent=ad.sponsor+" ↗";display.append(a)}
  timer=setTimeout(render,ad.kind==="video"?Math.min(30,Math.max(5,Number(ad.duration_seconds)||30))*1000:18000);
 }
 async function refresh(){try{const r=await api("");list=Array.isArray(r.ads)?r.ads.filter(a=>a.placement!=="cloud"):[];if(!list.some(a=>a.id===last)||!last)render()}catch{if(!last)render()}}
 refresh();setInterval(refresh,60000);document.addEventListener("visibilitychange",()=>{const v=display.querySelector("video");if(document.hidden)v?.pause();else v?.play().catch(()=>{})});
}
// Existing connected Perch placement; retain the in-world empty poster if the
// provider fails. Independent of direct Stripe/Cash App ad requests.
const perch=$("perch-platform-ad");if(perch){const script=document.createElement("script");script.async=true;script.src="https://www.perchads.com/embed.js";script.setAttribute("data-space","ef3dyym9m8");const placeholder=perch.querySelector(".poster-house-link");const monitor=new MutationObserver(()=>{if(Array.from(perch.children).some(x=>x!==script&&x!==placeholder)){placeholder?.remove();monitor.disconnect();}});monitor.observe(perch,{childList:true});perch.append(script);}
// Photographic train-car compositing, 60-second cadence, rotating sponsor
// inventory. Stops are inspired by RTS Rochester bus stops, not a transit timetable.
const train=$("radio-train");
if(train){
 const stops=["RTS Transit Center","Portland & Clifford","Clinton & Goodman","Clinton & Upper Falls","Clinton & Central","Clinton & Norton","Clinton & Clifford","Portland & St. Anns","Clinton & Elmwood","Ridge & Perrin"];
 const screens=[$("train-ad-1"),$("train-ad-2")],fallbacks=screens.map(el=>el.firstElementChild.cloneNode(true));
 let approved=[],slot=0,cycle=-1,paused=false,freezeTime=0,started=performance.now(),holdRequested=false,held=false;
 const hold=document.createElement("button");hold.type="button";hold.className="cinema-hold";hold.textContent="Hold at platform";hold.setAttribute("aria-pressed","false");train.parentElement.append(hold);
 const motion=$("train-motion-toggle");
 function syncHold(){hold.textContent=held?"Dispatch train":holdRequested?"Cancel hold":"Hold at platform";hold.setAttribute("aria-pressed",String(held||holdRequested));}
 hold.onclick=()=>{
  if(held){
   const target=cycle*60000+51000,animation=train.getAnimations().find(a=>a.animationName==="cinema-route");
   if(animation)animation.currentTime=target;
   started=performance.now()-target;paused=false;held=false;holdRequested=false;train.style.animationPlayState="running";motion.textContent="Pause train motion";motion.setAttribute("aria-pressed","false");
  }else{holdRequested=!holdRequested;if(paused&&holdRequested){holdRequested=false;}}
  syncHold();
 };
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 function fillScreen(el,ad,fallback){
  el.replaceChildren();
  if(!ad||!["image","video"].includes(ad.kind)||!safeUrl(ad.media_url)||!ad.media_url.startsWith(API+"/file/")){el.append(fallback.cloneNode(true));return}
  const v=media(ad.kind,ad.media_url,false);v.autoplay=false;v.loop=false;v.title=ad.sponsor+" — "+ad.caption;
  v.addEventListener("error",()=>el.replaceChildren(fallback.cloneNode(true)),{once:true});el.append(v);
  const href=safeUrl(ad.target_url);if(href){const a=document.createElement("a");a.href=href;a.target="_blank";a.rel="noopener noreferrer sponsored";a.className="train-ad-link";a.textContent=ad.sponsor+" ↗";el.append(a);}
  else{v.setAttribute("aria-label","Sponsored: "+ad.sponsor);}
 }
 async function reloadAds(){try{const r=await api("");approved=Array.isArray(r.ads)?r.ads.filter(a=>a.placement!=="cloud"&&a.expires_at>Date.now()):[];if(cycle===0&&slot===0&&approved.length)showTrainAds()}catch{}}
 function showTrainAds(){const available=approved.filter(a=>a.expires_at>Date.now());screens.forEach((el,i)=>{const ad=available.length?available[(slot+i)%available.length]:null;fillScreen(el,ad,fallbacks[i])});if(available.length)slot+=2}
 function update(){const elapsed=paused?freezeTime:performance.now()-started;const number=Math.floor(elapsed/60000),sec=(elapsed%60000)/1000;
  if(number!==cycle){cycle=number;const dest=stops[number%stops.length];set("train-destination",dest);set("train-led",dest.toUpperCase());showTrainAds()}
  if(holdRequested&&!paused&&sec>=7.2&&sec<50){
   freezeTime=elapsed;paused=true;held=true;holdRequested=false;train.style.animationPlayState="paused";motion.textContent="Resume train motion";motion.setAttribute("aria-pressed","true");syncHold();
  }
  const phase=reduced?"At platform":sec<7?"Arriving":sec<51?"At platform":"Departing";set("train-phase",phase);
  for(const v of train.querySelectorAll("video")){if(phase==="At platform"&&!document.hidden){if(v.paused&&!v.ended)v.play().catch(()=>{})}else if(!v.paused)v.pause()}
 }
 $("train-motion-toggle").addEventListener("click",()=>{if(paused){started=performance.now()-freezeTime;paused=false;held=false;holdRequested=false;syncHold();train.style.animationPlayState="running";$("train-motion-toggle").textContent="Pause train motion"}else{freezeTime=performance.now()-started;paused=true;train.style.animationPlayState="paused";$("train-motion-toggle").textContent="Resume train motion"}$("train-motion-toggle").setAttribute("aria-pressed",String(paused))});
 if(reduced){train.classList.add("train-reduced");$("train-motion-toggle").hidden=true;hold.hidden=true}
 update();reloadAds();setInterval(reloadAds,60000);setInterval(update,350);document.addEventListener("visibilitychange",update);
}
const review=$("ad-review");
if(review){
 const match=location.hash.match(/^#([a-f\d-]{36}):([a-f\d]{64})$/i);
 if(!match){set("review-status","Open the private receipt link from your ad submission. Do not share it publicly.");return}
 const [,id,key]=match,headers={Authorization:"Bearer "+key};let data=null,method="stripe",previewURL;
 const get=path=>api(path+"/"+id,{headers}), post=(path,body)=>api(path+"/"+id,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body||{})});
 function emailBody(){
  const o=data.order,cfg=kinds[data.placement==="cloud"?"cloud":data.kind];
  return ["585 Radio private ad review request","Customer: "+data.sponsor,"Contact: "+data.contact,"Format: "+cfg.title,"Order: "+o.id,"Purpose: "+o.purpose,"Base payment: "+money(o.amount_cents)+" USD","Payment method: "+(method==="stripe"?"Stripe":"Cash App"),"Payment reference: "+o.reference,"Payment status: customer declaration only; verify actual receipt before approval.","Message / brief: "+data.caption,"Website: "+(data.target_url||"None"),"Private preview and order details: "+location.href,"Please review the creative and independently verify payment before confirming."].join("\n");
 }
 function paymentLink(){if(data.placement==="cloud")return "";const o=data.order,k=data.kind+(o.purpose==="renewal"?"_renewal":""),base=window.RADIO_STRIPE_LINKS?.[k];if(!base)return "";try{const u=new URL(base);if(u.protocol!=="https:"||u.hostname!=="buy.stripe.com")return "";u.searchParams.set("client_reference_id",o.reference);return u.href}catch{return ""}}
 function draw(){
  const o=data.order,cfg=kinds[data.placement==="cloud"?"cloud":data.kind];set("review-title",cfg.title+" · "+data.sponsor);set("review-sponsor",data.sponsor);set("review-contact",data.contact);set("review-message",data.caption);set("review-format",cfg.title);set("review-amount",money(o.amount_cents));set("review-reference",o.reference);set("review-order",o.id);set("review-state",data.state==="active"?"Approved / on air":data.state==="design_review"?"Design request approved":data.state==="rejected"?"Rejected":data.state==="expired"?"Expired":o.status==="claimed"?"Awaiting owner review":"Awaiting payment");
  set("review-expiry",data.expires_at?new Date(data.expires_at).toLocaleString():"Starts after approval");
  const pay=paymentLink();$("stripe-pay").hidden=!pay;if(!pay&&method==="stripe"){method="cashapp";const c=document.querySelector('input[name="pay-method"][value="cashapp"]');if(c)c.checked=true;}if(pay)$("stripe-pay").href=pay;$("cash-pay").href=CASH;
  const pending=["awaiting","claimed"].includes(o.status)&&!["expired","rejected"].includes(data.state);$("payment-section").hidden=!pending;$("renew-btn").hidden=data.state!=="active"||pending;
  if(!pending&&data.state==="active")set("renew-note","Extend your placement by 30 days for "+money(kinds[data.placement==="cloud"?"cloud":data.kind].price/2)+" before expiration.");
  else set("renew-note","");
  $("review-info").hidden=false;
  if(o.status==="claimed"){$("claim-paid").textContent="Resend review request"; $("paid-confirm").checked=true; }
  if(o.payment_method){method=o.payment_method;const radio=document.querySelector('input[name="pay-method"][value="'+method+'"]');if(radio)radio.checked=true}
 }
 async function load(){try{data=await get("/receipt");draw();if(data.asset_mime&&!previewURL){const r=await fetch(API+"/preview/"+id,{headers,cache:"no-store"});if(r.ok){previewURL=URL.createObjectURL(await r.blob());$("review-preview").replaceChildren(media(data.kind,previewURL,true));}}set("review-status","Private receipt loaded. Payment is verified by the station, not by this page.");}catch(e){set("review-status",e.message)}}
 document.querySelectorAll('input[name="pay-method"]').forEach(x=>x.addEventListener("change",()=>{if(x.checked)method=x.value}));
 $("claim-paid").addEventListener("click",async()=>{if(!data||!$("paid-confirm").checked){set("review-status","Confirm you actually sent the payment before requesting review.");return}if(method==="stripe"&&!paymentLink()){set("review-status","Stripe checkout is not available for this order.");return}
  $("claim-paid").disabled=true;try{const x=await post("/claim",{order_id:data.order.id,reference:data.order.reference,payment_method:method});data=x.ad;draw();const subject="585 Radio ad review — "+data.order.id;const body=emailBody();$("send-review").href="mailto:"+EMAIL+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);$("send-review").hidden=false;$("copy-review").hidden=false;$("copy-review").onclick=async()=>{try{await navigator.clipboard.writeText(subject+"\n\n"+body);set("review-status","Review message copied. Send it to "+EMAIL+".")}catch{set("review-status","Copy the details manually or use Send review email.")}};set("review-status","Payment declaration saved. Send the prepared email to notify the station. Nothing is approved yet.");
  }catch(e){set("review-status",e.message)}finally{$("claim-paid").disabled=false}
 });
 $("renew-btn").addEventListener("click",async()=>{try{await post("/renew");await load();$("paid-confirm").checked=false;$("claim-paid").textContent="Prepare payment review";$("send-review").hidden=true;$("copy-review").hidden=true}catch(e){set("review-status",e.message)}});
 $("copy-receipt").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.href);set("review-status","Private receipt link copied.")}catch{set("review-status","Copy the address from your browser.")}});
 load();
}
})();

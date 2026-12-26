/* Twenty-position advertising inventory: Perch lead banner plus configurable responsive slots. */
(function(){
 const cfg=window.AD_CONFIG||{};
 const validClient=/^ca-pub-\d{10,20}$/.test(cfg.adsenseClient||"");
 let adsenseLoaded=false;
 const noonansExpiresAt=Date.parse("2027-01-02T10:00:33-05:00");
 function isTalentPage(){return document.body.classList.contains("talent-page");}
 function noonansAd(){
  const a=document.createElement("div");a.className="noonans-house-ad";
  const eyebrow=document.createElement("span");eyebrow.className="noonans-eyebrow";eyebrow.textContent="LOCAL BUSINESS · FEATURED FOR 7 DAYS";
  const name=document.createElement("strong");name.className="noonans-name";name.textContent="NOONAN’S BAR & GRILL";
  const address=document.createElement("span");address.className="noonans-address";address.textContent="3170 Lake Ave · Rochester, NY";
  const link=document.createElement("a");link.href="https://www.google.com/maps/search/?api=1&query=Noonans+Bar+and+Grill+3170+Lake+Ave+Rochester+NY";link.target="_blank";link.rel="noopener noreferrer";link.textContent="FIND NOONAN’S";
  a.append(eyebrow,name,address,link);return a;
 }
 function unsoldAd(){
  return isTalentPage()&&Date.now()<noonansExpiresAt?noonansAd():houseAd();
 }
 function houseAd(){
  const a=document.createElement("div");a.className="ad-available";
  const label=document.createElement("span");label.className="ad-label";label.textContent="ADVERTISEMENT";
  const link=document.createElement("a");link.href="advertise.html";link.textContent="Local advertising space";
  a.append(label,link);return a;
 }
 function availableAd(){
  const a=document.createElement("div");a.className="ad-available";
  const label=document.createElement("span");label.className="ad-label";label.textContent="ADVERTISEMENT";
  const link=document.createElement("a");link.href="advertise.html";link.textContent="Advertising space available";
  a.append(label,link);return a;
 }
 function loadAdSense(){
  if(adsenseLoaded||!validClient)return;
  const s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";
  s.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(cfg.adsenseClient);
  document.head.appendChild(s);adsenseLoaded=true;
 }
 function renderPerch(){
  const host=document.getElementById("ad-top");if(!host)return;
  host.replaceChildren();
  const script=document.createElement("script");script.async=true;
  script.src="https://www.perchads.com/embed.js";script.setAttribute("data-space","ef3dyym9m8");
  const fallback=()=>{if(host.childElementCount<=1&&host.contains(script)){host.replaceChildren(unsoldAd());}};
  script.onerror=fallback;
  host.appendChild(script);
  window.setTimeout(fallback,5000);
 }
 function render(id,slot,compact=false){
  const host=document.getElementById(id);if(!host)return;
  host.replaceChildren();host.style.display="";
  const adSlot=(cfg.adsenseSlots||{})[slot];
  if(validClient&&/^\d{5,20}$/.test(adSlot||"")){
   loadAdSense();
   const ins=document.createElement("ins");ins.className="adsbygoogle";ins.style.display="block";
   ins.style.minHeight=compact?"64px":"90px";
   ins.setAttribute("data-ad-client",cfg.adsenseClient);ins.setAttribute("data-ad-slot",adSlot);
   ins.setAttribute("data-ad-format","auto");ins.setAttribute("data-full-width-responsive","true");
   host.appendChild(ins);
   try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}
   catch(e){host.replaceChildren(unsoldAd());}
  }else if(slot==="topBanner"||slot==="forecastBreak"||slot==="footer"){
   host.appendChild(unsoldAd());
  }else{
   /* Keep unsold inventory visible as a clearly labeled house ad instead of
      silently hiding it. This is promotional space, not paid advertiser fill. */
   host.appendChild(unsoldAd());
  }
 }
 function addPositions(root,selector,positions,start){
  const area=document.querySelector(root);if(!area)return start;
  const cards=Array.from(area.querySelectorAll(selector));
  positions.forEach(position=>{
   if(position>cards.length)return;
   const idNumber=start++,id="ad-feed-"+String(idNumber).padStart(2,"0");
   const wrap=document.createElement("div");wrap.id=id;wrap.className="ad-slot ad-feed";wrap.setAttribute("aria-label","Advertisement");
   cards[position-1].after(wrap);render(id,"feed"+String(idNumber).padStart(2,"0"),true);
  });
  return start;
 }
 window.renderAdSlot=render;
 window.renderNewsAds=function(){
  document.querySelectorAll(".ad-feed").forEach(x=>x.remove());
  n=addPositions("#forecasts",".news-card",[3,6,9,12,15],1);
  const method=document.querySelector(".method");
  if(method){const p=method.querySelector("p");if(p){const id="ad-feed-"+String(n).padStart(2,"0");const wrap=document.createElement("div");wrap.id=id;wrap.className="ad-slot ad-feed";p.after(wrap);render(id,"feed"+String(n).padStart(2,"0"),true);}}
 };
 document.addEventListener("DOMContentLoaded",function(){
  renderPerch();render("ad-mid","forecastBreak");render("ad-bottom","footer");render("ad-train-side","feed01",true);render("ad-graffiti-walk","feed02",true);render("ad-wall-poster","feed03",true);
  if(window.renderNewsAds)window.renderNewsAds();
  const untilExpiry=noonansExpiresAt-Date.now();
  if(untilExpiry>0)window.setTimeout(()=>document.querySelectorAll(".noonans-house-ad").forEach(ad=>ad.replaceWith(houseAd())),untilExpiry);
 });
})();
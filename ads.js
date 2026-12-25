/* Twenty-position advertising inventory: Perch lead banner plus configurable responsive slots. */
(function(){
 const cfg=window.AD_CONFIG||{};
 const validClient=/^ca-pub-\d{10,20}$/.test(cfg.adsenseClient||"");
 let adsenseLoaded=false;
 function houseAd(){
  const a=document.createElement("div");a.className="ad-unit ad-house";
  const copy=document.createElement("div");copy.className="ad-copy";
  const label=document.createElement("span");label.className="ad-label";label.textContent="ADVERTISEMENT";
  const title=document.createElement("strong");title.textContent="Reach readers following the next headline.";
  const desc=document.createElement("p");desc.textContent="Sponsor an independent news intelligence publication.";
  copy.append(label,title,desc);
  const link=document.createElement("a");link.className="ad-cta";link.href="advertise.html";link.textContent="ADVERTISE WITH US";
  a.append(copy,link);return a;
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
  script.src="https://www.perchads.com/embed.js";script.setAttribute("data-space","pftrhxh739");
  host.appendChild(script);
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
   catch(e){host.replaceChildren(compact?availableAd():houseAd());}
  }else if(slot==="topBanner"||slot==="forecastBreak"||slot==="footer"){
   host.appendChild(houseAd());
  }else{
   host.style.display="none";
  }
 }
 function place(container,selector,positions,start){
  const root=document.querySelector(container);if(!root)return start;
  const cards=Array.from(root.querySelectorAll(selector));
  positions.forEach((position)=>{
   if(position>cards.length)return;
   const number=start;start++;
   const wrap=document.createElement("div");wrap.id="ad-feed-"+String(number).padStart(2,"0");
   wrap.className="ad-slot ad-feed";wrap.setAttribute("aria-label","Advertisement");
   cards[position-1].after(wrap);render(wrap.id,"feed"+String(number).padStart(2,"0"),true);
  });
  return start;
 }
 window.renderAdSlot=render;
 window.renderNewsAds=function(){
  document.querySelectorAll(".ad-feed").forEach(x=>x.remove());
  let n=1;
  n=place("#forecasts",".forecast-card",[2,4,6],n);
  n=place("#lottery-games",".feature-card",[3,6,9],n);
  n=place("#horoscope-grid",".zodiac-card",[4,8,12],n);
  n=place("#rochester-forecasts",".forecast-card",[1,2,3,4,5,6],n);
  /* Two optional positions in the editorial explainer complete the 17 in-content slots. */
  const method=document.querySelector(".method");
  if(method){
   [1,2].forEach((i)=>{const ps=method.querySelectorAll("p");if(ps[i-1]){const id="ad-feed-"+String(n).padStart(2,"0");const wrap=document.createElement("div");wrap.id=id;wrap.className="ad-slot ad-feed";ps[i-1].after(wrap);render(id,"feed"+String(n).padStart(2,"0"),true);n++;}});
  }
 };
 document.addEventListener("DOMContentLoaded",function(){
  renderPerch();render("ad-mid","forecastBreak");render("ad-bottom","footer");
  if(window.renderNewsAds)window.renderNewsAds();
 });
})();
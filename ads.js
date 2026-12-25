/* The Grudge Report ad inventory. No third-party ads load until a publisher account is approved and configured. */
(function(){
 const cfg=window.AD_CONFIG||{};
 const validClient=/^ca-pub-\d{10,20}$/.test(cfg.adsenseClient||"");
 let adsenseLoaded=false;
 function houseAd(compact=false){
   const a=document.createElement("div");a.className="ad-unit ad-house"+(compact?" ad-house-compact":"");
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
 function render(id,slot,compact=false){
   const host=document.getElementById(id);if(!host)return;
   host.replaceChildren();
   const slots=cfg.adsenseSlots||{},adSlot=slots[slot];
   if(validClient&&/^\d{5,20}$/.test(adSlot||"")){
     loadAdSense();
     const ins=document.createElement("ins");ins.className="adsbygoogle";
     ins.style.display="block";ins.style.minHeight=compact?"64px":"90px";
     ins.setAttribute("data-ad-client",cfg.adsenseClient);ins.setAttribute("data-ad-slot",adSlot);
     ins.setAttribute("data-ad-format","auto");ins.setAttribute("data-full-width-responsive","true");
     host.appendChild(ins);
     try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}
     catch(e){host.replaceChildren(compact?availableAd():houseAd());}
   }else{
     host.appendChild((slot==="topBanner"||slot==="forecastBreak"||slot==="footer")?houseAd():availableAd());
   }
 }
 window.renderAdSlot=render;
 window.renderNewsAds=function(){
   const news=document.getElementById("news");if(!news)return;
   news.querySelectorAll(".ad-feed").forEach(x=>x.remove());
   const cards=Array.from(news.querySelectorAll(".news-card"));
   /* 17 in-feed placements after every fifth story; 3 fixed placements make 20 maximum. */
   let count=0;
   for(let i=5;i<=cards.length&&count<17;i+=5){
     count++;
     const wrap=document.createElement("div");wrap.id="ad-feed-"+String(count).padStart(2,"0");
     wrap.className="ad-slot ad-feed";wrap.setAttribute("aria-label","Advertisement");
     cards[i-1].after(wrap);
     render(wrap.id,"feed"+String(count).padStart(2,"0"),true);
   }
 };
 document.addEventListener("DOMContentLoaded",function(){
   render("ad-top","topBanner");
   render("ad-mid","forecastBreak");
   render("ad-bottom","footer");
 });
})();
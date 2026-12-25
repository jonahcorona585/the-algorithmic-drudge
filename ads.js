/* Advertising adapters. Configure IDs/URLs in ads-config.js; never put secret keys in this file. */
(function(){
 const cfg=window.AD_CONFIG||{};
 const validClient=/^ca-pub-\\d{10,20}$/.test(cfg.adsenseClient||"");
 let adsenseLoaded=false;
 function safeUrl(value){try{const u=new URL(value,location.href);return ["https:","http:"].includes(u.protocol)?u.href:"#"}catch{return "#"}}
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
 function loadAdSense(){
   if(adsenseLoaded||!validClient)return;
   const s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";
   s.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(cfg.adsenseClient);
   document.head.appendChild(s);adsenseLoaded=true;
 }
 function render(id,slot){
   const host=document.getElementById(id);if(!host)return;
   host.replaceChildren();
   const adSlot=(cfg.adsenseSlots||{})[slot];
   if(validClient&&/^\\d{5,20}$/.test(adSlot||"")){
     loadAdSense();const ins=document.createElement("ins");ins.className="adsbygoogle";
     ins.style.display="block";ins.style.minHeight=id==="ad-top"?"90px":"100px";
     ins.setAttribute("data-ad-client",cfg.adsenseClient);ins.setAttribute("data-ad-slot",adSlot);
     ins.setAttribute("data-ad-format","auto");ins.setAttribute("data-full-width-responsive","true");
     host.appendChild(ins);
     try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch(e){host.replaceChildren(houseAd());}
   }else host.appendChild(houseAd());
 }
 window.renderAdSlot=render;
 window.renderNewsAds=function(){
   const news=document.getElementById("news");if(!news)return;
   news.querySelectorAll(".ad-feed").forEach(x=>x.remove());
   const cards=Array.from(news.querySelectorAll(".news-card"));
   for(let i=6;i<cards.length;i+=6){
     const wrap=document.createElement("div");wrap.className="ad-slot ad-feed";
     wrap.setAttribute("aria-label","Advertisement");wrap.appendChild(houseAd());
     cards[i-1].after(wrap);
   }
 };
 document.addEventListener("DOMContentLoaded",function(){
   render("ad-top","leaderboard");render("ad-mid","midpage");render("ad-bottom","footer");
 });
})();

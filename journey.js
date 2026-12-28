(()=> {
 const main=document.querySelector("main"),hero=main?.querySelector(".hero"),hub=main?.querySelector(".transit-hub");
 if(!main||!hero||!hub)return;
 const posters=[hub.querySelector(".noonans-poster"),hub.querySelector("#radio-media-display"),hub.querySelector(".network-poster")];
 const stops=[
  {name:"Broad Street",file:"broad-street.webp",note:"Aqueduct district · Original street art"},
  {name:"Downtown",file:"downtown.webp",note:"The riverfront · Main Street"},
  {name:"East End",file:"east-end.webp",note:"The entertainment district"},
  {name:"High Falls",file:"high-falls.webp",note:"The Genesee riverfront"}
 ];
 const stage=document.createElement("section");stage.className="journey-stage";stage.setAttribute("aria-label","Interactive Rochester journey");
 hero.before(stage);
 const layers=stops.map(s=>{const el=document.createElement("div");el.className="journey-layer";el.style.backgroundImage="url('"+s.file+"')";el.setAttribute("aria-hidden","true");stage.append(el);return el;});
 const title=document.createElement("div");title.className="journey-title";
 title.innerHTML='<div class="journey-kicker">585 Radio · Rochester, NY</div><h1>Rochester<br>After Dark</h1><p>Underground hip-hop · Take the city route</p><div class="journey-quick"><a href="#chart">Street chart</a><a href="#chat">Listener chat</a><a href="#upload">Submit music</a></div>';
 stage.append(title);
 const signs=[null,...posters].map(p=>{const sign=document.createElement("div");sign.className="journey-sign";if(p)sign.append(p);else sign.innerHTML='<a class="journey-wall-link" href="#chart">585 RADIO<br>Street chart ↗</a>';stage.append(sign);return sign;});
 const bottom=document.createElement("div");bottom.className="journey-bottom";
 bottom.innerHTML='<div class="journey-location"><div class="journey-index"></div><h2></h2><div class="journey-caption"></div><div class="journey-caption">Cinematic interpretation of Rochester</div></div><div class="journey-actions"><button type="button" data-step="-1" aria-label="Previous stop">← Previous</button><button type="button" data-step="1" aria-label="Next stop">Next stop →</button><button type="button" class="journey-auto" aria-pressed="false">▶ Cruise</button><button type="button" class="journey-listen">▶ Listen</button></div>';
 stage.append(bottom);
 let index=0,timer=null,startX=null;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 function show(n){index=(n+stops.length)%stops.length;layers.forEach((l,i)=>l.classList.toggle("active",i===index));signs.forEach((s,i)=>s.hidden=i!==index);
  bottom.querySelector(".journey-index").textContent="City route · Stop 0"+(index+1)+" / 04";
  bottom.querySelector("h2").textContent=stops[index].name;bottom.querySelectorAll(".journey-caption")[0].textContent=stops[index].note;
 }
 const cruise=bottom.querySelector(".journey-auto");
 function stop(){clearInterval(timer);timer=null;cruise.textContent="▶ Cruise";cruise.setAttribute("aria-pressed","false");}
 cruise.onclick=()=>{if(timer){stop();return;}timer=setInterval(()=>show(index+1),18000);cruise.textContent="Ⅱ Pause route";cruise.setAttribute("aria-pressed","true");};
 bottom.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>{stop();show(index+Number(b.dataset.step));});
 bottom.querySelector(".journey-listen").onclick=()=>document.getElementById("listen")?.click();
 stage.addEventListener("touchstart",e=>{startX=e.changedTouches[0].clientX;},{passive:true});
 stage.addEventListener("touchend",e=>{if(startX===null)return;const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>65){stop();show(index+(dx<0?1:-1));}startX=null;},{passive:true});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
 reduced.addEventListener?.("change",()=>{if(reduced.matches)stop();});show(0);
 const old=document.getElementById("noonans-feature"),link=stage.querySelector(".noonans-poster a");
 if(old&&link&&typeof HTMLDialogElement!=="undefined"){
  const dialog=document.createElement("dialog");dialog.id=old.id;dialog.className=old.className;dialog.setAttribute("aria-label","Noonans Bar and Grill advertisement");dialog.innerHTML=old.innerHTML;old.replaceWith(dialog);
  const close=document.createElement("button");close.type="button";close.className="journey-close";close.textContent="Close ×";dialog.prepend(close);close.onclick=()=>dialog.close();
  link.addEventListener("click",e=>{e.preventDefault();dialog.showModal();});
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
 }
})();

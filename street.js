(()=> {
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 const cloudLayer=document.createElement("div");
 cloudLayer.className="street-cloud-drift";cloudLayer.setAttribute("aria-hidden","true");
 scene.append(cloudLayer);
 const waterfallLayer=document.createElement("div");
 waterfallLayer.className="street-waterfall-motion";waterfallLayer.setAttribute("aria-hidden","true");scene.append(waterfallLayer);
 // Only dim existing windows inside the skyline. Coordinates match the 1671 × 941 artwork.
 const ns="http://www.w3.org/2000/svg",cityLights=document.createElementNS(ns,"svg");
 cityLights.setAttribute("class","station-window-lights");cityLights.setAttribute("viewBox","0 0 1671 941");
 cityLights.setAttribute("aria-hidden","true");
 const buildings=[
  [755,372,72,67,8,8], [1060,440,52,39,7,7], [1173,425,45,69,7,8],
  [1377,471,113,53,9,9], [1514,460,102,49,9,9], [1628,467,28,42,7,8]
 ];
 let n=0;
 buildings.forEach(([x,y,w,h,dx,dy])=>{
  for(let yy=y;yy<y+h;yy+=dy)for(let xx=x;xx<x+w;xx+=dx){
   if((n++*17)%11>3)continue;
   const pane=document.createElementNS(ns,"rect");
   for(const [k,v] of Object.entries({x:xx,y:yy,width:2.5,height:3.5,rx:.3}))pane.setAttribute(k,String(v));
   pane.style.animationDelay=(-((n*7)%23))+"s";pane.style.animationDuration=(12+n%9)+"s";
   cityLights.append(pane);
  }
 });
 scene.append(cityLights);
 // Keep people and their surroundings fixed until separate, transparent performer assets are available.
 const adSlot=document.querySelector(".street-ad-slot");
 scene.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch")return;
  const r=scene.getBoundingClientRect();
  scene.style.setProperty("--pan-x",((e.clientX-r.left-r.width/2)/r.width*5).toFixed(1)+"px");
  scene.style.setProperty("--pan-y",((e.clientY-r.top-r.height/2)/r.height*3).toFixed(1)+"px");
 });
 scene.addEventListener("pointerleave",()=>{scene.style.setProperty("--pan-x","0px");scene.style.setProperty("--pan-y","0px");});
 const old=document.getElementById("noonans-feature");
 let dialog=null;
 if(old&&typeof HTMLDialogElement!=="undefined"){
  dialog=document.createElement("dialog");dialog.id=old.id;dialog.className=old.className;dialog.setAttribute("aria-label","Noonans Bar and Grill advertisement");dialog.innerHTML=old.innerHTML;old.replaceWith(dialog);
  const close=document.createElement("button");close.type="button";close.className="street-close";close.textContent="Close ×";dialog.prepend(close);close.onclick=()=>dialog.close();
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
 }
 function openAd(local){
  if(local&&dialog){dialog.showModal();return;}
  if(local&&old){old.scrollIntoView({behavior:"smooth"});return;}
  const form=document.getElementById("advertise");if(form){form.open=true;form.scrollIntoView({behavior:"smooth",block:"start"});}
 }
 document.querySelectorAll("[data-street-ad]").forEach(a=>a.onclick=e=>{e.preventDefault();openAd(a.dataset.streetAd==="local");});
 document.querySelector(".street-mobile-ad").onclick=()=>openAd(true);
 const chart=document.getElementById("chart"),wall=document.querySelector(".street-wall");
 if(chart&&wall&&typeof HTMLDialogElement!=="undefined"){
  const modal=document.createElement("dialog"),close=document.createElement("button");
  modal.className="street-chart-dialog";modal.setAttribute("aria-label","Street chart Top 5");
  close.type="button";close.className="street-close";close.textContent="Close ×";close.onclick=()=>modal.close();
  modal.append(close);document.body.append(modal);
  let placeholder=null;
  wall.onclick=e=>{e.preventDefault();if(modal.open)return;placeholder=document.createComment("street chart location");chart.before(placeholder);modal.append(chart);modal.showModal();};
  modal.addEventListener("close",()=>{if(placeholder){placeholder.replaceWith(chart);placeholder=null;}wall.focus();});
  modal.addEventListener("click",e=>{if(e.target===modal)modal.close();});
 }
 const play=document.querySelector(".street-play"),deck=document.querySelector(".street-deck"),audio=document.getElementById("talent-audio");
 play.onclick=()=>{
  if(audio?.muted&&!document.getElementById("pause-music")?.hidden){
   document.getElementById("unmute-station")?.click();
   audio.muted=false;sync();return;
  }
  document.getElementById("listen")?.click();
 };
 document.querySelector(".street-skip").onclick=()=>document.getElementById("next")?.click();
 const djToggle=document.getElementById("dj-toggle");if(djToggle)document.querySelector(".street-controls").append(djToggle);
 const vol=document.querySelector(".street-volume"),oldVol=document.getElementById("volume");
 if(oldVol){vol.value=oldVol.value;vol.oninput=()=>{oldVol.value=vol.value;oldVol.dispatchEvent(new Event("input",{bubbles:true}));};}
 function sync(){
  const playing=!document.getElementById("pause-music")?.hidden;
  deck.classList.toggle("is-playing",playing);
  play.textContent=playing&&audio?.muted?"🔊 Unmute":playing?"Ⅱ Pause":"▶ Listen";
  play.setAttribute("aria-pressed",String(playing));
  document.querySelector(".street-track").textContent=document.getElementById("now-playing")?.textContent||"585 Radio";
  document.querySelector(".street-state").textContent=document.getElementById("player-status")?.textContent||"Ready to listen";
 }
 const observer=new MutationObserver(sync);
 ["now-playing","player-status","pause-music"].forEach(id=>{const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});});
 audio?.addEventListener("playing",sync);audio?.addEventListener("pause",sync);audio?.addEventListener("volumechange",sync);
 sync();
})();


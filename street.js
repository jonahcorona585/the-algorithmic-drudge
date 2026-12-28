(()=> {
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 // Animate only the water inside its measured boundary in the artwork.
 const waterfallLayer=document.createElement("div");
 waterfallLayer.className="street-waterfall-motion";waterfallLayer.setAttribute("aria-hidden","true");scene.append(waterfallLayer);
 // Cover isolated red rooftop beacons with the adjacent night-sky tone.
 const ns="http://www.w3.org/2000/svg",skyFix=document.createElementNS(ns,"svg");
 skyFix.setAttribute("class","street-sky-fix");skyFix.setAttribute("viewBox","0 0 1671 941");skyFix.setAttribute("aria-hidden","true");
 for(const [x,y,r] of [[795,348,3.5],[897,360,2.6],[1073,419,3],[1196,406,3.3],[1626,375,2.5]]){
  const patch=document.createElementNS(ns,"circle");patch.setAttribute("cx",x);patch.setAttribute("cy",y);patch.setAttribute("r",r);skyFix.append(patch);
 }
 scene.append(skyFix);
 // Keep people and their surroundings fixed until separate, transparent performer assets are available.
 const adSlot=document.querySelector(".street-ad-slot");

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


(()=> {
 const scene=document.querySelector(".street-scene");
 if(!scene)return;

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
 const titleNode=document.querySelector(".street-track"),artistNode=document.createElement("div");
 artistNode.className="street-artist";artistNode.hidden=true;titleNode.after(artistNode);
 let directory=[];
 document.addEventListener("585-music-update",e=>{directory=Array.isArray(e.detail)?e.detail:[];sync();});
 function trackLabels(){
  const full=document.getElementById("now-playing")?.textContent||"585 Radio";
  const row=directory.find(t=>full===t.artist+" — "+t.title),divider=full.indexOf(" — ");
  if(row){titleNode.textContent=row.title;artistNode.textContent=row.artist;artistNode.hidden=false;}
  else if(divider>0){titleNode.textContent=full.slice(divider+3);artistNode.textContent=full.slice(0,divider);artistNode.hidden=false;}
  else{titleNode.textContent=full;artistNode.textContent="";artistNode.hidden=true;}
 }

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
  trackLabels();
  document.querySelector(".street-state").textContent=document.getElementById("player-status")?.textContent||"Ready to listen";
 }
 const observer=new MutationObserver(sync);
 ["now-playing","player-status","pause-music"].forEach(id=>{const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});});
 audio?.addEventListener("playing",sync);audio?.addEventListener("pause",sync);audio?.addEventListener("volumechange",sync);
 sync();
})();


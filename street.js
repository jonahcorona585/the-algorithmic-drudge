(()=> {
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 const frames=[...scene.querySelectorAll(".street-frame")],dots=[...scene.querySelectorAll(".street-route-dots button")];
 const names=["Downtown Rochester","Main Street","High Falls"];
 let current=0;
 const mobilePoster=scene.querySelector(".street-mobile-ad").innerHTML;
 const chatButton=scene.querySelector(".street-scene-chat"),adSlot=scene.querySelector(".street-ad-slot"),motion=scene.querySelector(".street-motion");
 let motionPaused=matchMedia("(prefers-reduced-motion: reduce)").matches;
 function setMotion(){scene.classList.toggle("motion-paused",motionPaused);motion.setAttribute("aria-pressed",String(motionPaused));motion.textContent=motionPaused?"Resume scene motion":"Pause scene motion";}
 motion.onclick=()=>{motionPaused=!motionPaused;setMotion();};setMotion();
 scene.addEventListener("pointermove",e=>{
  if(motionPaused||e.pointerType==="touch")return;
  const r=scene.getBoundingClientRect();
  scene.style.setProperty("--pan-x",((e.clientX-r.left-r.width/2)/r.width*8).toFixed(1)+"px");
  scene.style.setProperty("--pan-y",((e.clientY-r.top-r.height/2)/r.height*5).toFixed(1)+"px");
 });
 scene.addEventListener("pointerleave",()=>{scene.style.setProperty("--pan-x","0px");scene.style.setProperty("--pan-y","0px");});
 function show(n){
  current=(n+frames.length)%frames.length;
  frames.forEach((f,i)=>{f.classList.toggle("active",i===current);f.inert=i!==current;f.setAttribute("aria-hidden",String(i!==current));});
  dots.forEach((d,i)=>d.setAttribute("aria-current",String(i===current)));
  scene.querySelector(".street-stop").textContent=names[current];
  scene.querySelector(".street-stop-count").textContent="Stop "+String(current+1).padStart(2,"0")+" / "+String(frames.length).padStart(2,"0");
  const image=frames[current].querySelector(".street-canvas>img");
  if(image)document.body.style.setProperty("--roc-route-image",'url("'+image.getAttribute("src")+'")');
  adSlot.hidden=current!==0;
  const mobile=scene.querySelector(".street-mobile-ad");
  mobile.hidden=current===0&&!matchMedia("(max-width:760px)").matches;
  if(current!==0) mobile.textContent="Advertise here ↗"; else mobile.innerHTML=mobilePoster;
 }
 scene.querySelector("[data-prev]").onclick=()=>show(current-1);
 scene.querySelector("[data-next]").onclick=()=>show(current+1);
 dots.forEach((d,i)=>d.onclick=()=>show(i));
 let touch=null;
 scene.addEventListener("touchstart",e=>{touch=e.changedTouches[0].clientX;},{passive:true});
 scene.addEventListener("touchend",e=>{if(touch===null)return;const dx=e.changedTouches[0].clientX-touch;if(Math.abs(dx)>75)show(current+(dx<0?1:-1));touch=null;},{passive:true});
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
 scene.querySelectorAll("[data-street-ad]").forEach(a=>a.onclick=e=>{e.preventDefault();openAd(a.dataset.streetAd==="local");});
 scene.querySelector(".street-mobile-ad").onclick=()=>openAd(current===0);
 const chat=document.getElementById("chat");
 if(chat){
  const chatStyle=document.createElement("style");
  chatStyle.textContent=`
   .street-chat-window{position:absolute!important;z-index:6;top:clamp(112px,15vh,155px)!important;right:clamp(18px,5vw,76px)!important;left:auto!important;bottom:auto!important;width:min(310px,31vw)!important;height:clamp(250px,34vh,330px);overflow:hidden;display:flex;flex-direction:column;background:#0b0e13ed!important;border:1px solid #d5a348!important;border-radius:5px!important;padding:14px!important;box-shadow:0 12px 34px #0009}
   .street-chat-window>.tag,.street-chat-window>h2,.street-chat-window>.radio-chat-help,.street-chat-window>.ask-box,.street-chat-window>.community-note{display:none!important}
   .street-chat-window .chatbar{flex:none;gap:8px;font-size:10px;min-height:16px}
   .street-chat-window #radio-chat-status{font-size:10px;letter-spacing:.03em}
   .street-chat-window #radio-chat-online{font-size:9px;white-space:nowrap}
   .street-chat-window #radio-chat-messages{flex:1;min-height:90px;height:auto;margin:8px 0;padding:8px;background:#06080bbd;border:1px solid #343536;border-radius:4px;font-size:12px}
   .street-chat-window .radio-chat-form{flex:none;display:grid;grid-template-columns:minmax(68px,.72fr) minmax(0,1.6fr) auto;gap:6px;align-items:center;margin:0}
   .street-chat-window .radio-chat-form label{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
   .street-chat-window .radio-chat-form input{min-width:0;margin:0;padding:9px 8px;font-size:12px}
   .street-chat-window .radio-chat-form button{margin:0;padding:10px 11px;font-size:11px}
   .street-chat-window #radio-chat-messages>*{margin:0 0 6px}
   .street-scene-chat{display:none!important}
   @media(max-width:760px){.street-chat-window{top:142px!important;left:14px!important;right:14px!important;width:auto!important;height:230px;padding:11px!important}.street-chat-window #radio-chat-messages{min-height:80px}.street-chat-window .radio-chat-form{grid-template-columns:minmax(72px,.7fr) minmax(0,1.8fr) auto}.street-chat-window .radio-chat-form input{padding:9px 7px}.street-chat-window .radio-chat-form button{padding:10px 12px}}
   @media(max-width:360px){.street-chat-window{height:220px}.street-chat-window .radio-chat-form{grid-template-columns:1fr 1.6fr}.street-chat-window .radio-chat-form button{grid-column:1/-1;padding:8px}}
  `;
  document.head.append(chatStyle);
  chat.classList.add("street-chat-window");
  const sceneChat=scene.querySelector(".street-scene-chat");
  if(sceneChat)sceneChat.remove();
  scene.append(chat);
 }

 const chart=document.getElementById("chart"),wall=scene.querySelector(".street-wall");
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
 const play=scene.querySelector(".street-play"),deck=scene.querySelector(".street-deck"),audio=document.getElementById("talent-audio");
 play.onclick=()=>{
  if(audio?.muted&&!document.getElementById("pause-music")?.hidden){
   document.getElementById("unmute-station")?.click();
   audio.muted=false;sync();return;
  }
  document.getElementById("listen")?.click();
 };
 scene.querySelector(".street-skip").onclick=()=>document.getElementById("next")?.click();
 const vol=scene.querySelector(".street-volume"),oldVol=document.getElementById("volume");
 if(oldVol){vol.value=oldVol.value;vol.oninput=()=>{oldVol.value=vol.value;oldVol.dispatchEvent(new Event("input",{bubbles:true}));};}
 function sync(){
  const playing=!document.getElementById("pause-music")?.hidden;
  deck.classList.toggle("is-playing",playing);
  play.textContent=playing&&audio?.muted?"🔊 Unmute":playing?"Ⅱ Pause":"▶ Listen";
  play.setAttribute("aria-pressed",String(playing));
  scene.querySelector(".street-track").textContent=document.getElementById("now-playing")?.textContent||"585 Radio";
  scene.querySelector(".street-state").textContent=document.getElementById("player-status")?.textContent||"Ready to listen";
 }
 const observer=new MutationObserver(sync);
 ["now-playing","player-status","pause-music"].forEach(id=>{const el=document.getElementById(id);if(el)observer.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});});
 audio?.addEventListener("playing",sync);audio?.addEventListener("pause",sync);audio?.addEventListener("volumechange",sync);
 const mobileAd=scene.querySelector(".street-mobile-ad");
 const media=matchMedia("(max-width:760px)");
 function syncAd(){const local=scene.querySelector(".street-poster.local");if(local)local.tabIndex=media.matches?-1:0;if(current===0)mobileAd.hidden=!media.matches;}
 media.addEventListener("change",syncAd);
 dots.forEach(d=>d.addEventListener("click",syncAd));
 scene.querySelector("[data-prev]").addEventListener("click",syncAd);
 scene.querySelector("[data-next]").addEventListener("click",syncAd);
 show(0);syncAd();sync();
})();


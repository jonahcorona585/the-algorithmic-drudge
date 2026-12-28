(()=> {
 const scene=document.querySelector(".street-scene");
 if(!scene)return;
 const mobilePoster=scene.querySelector(".street-mobile-ad").innerHTML;
 const cloudLayer=document.createElement("div");
 cloudLayer.className="street-cloud-drift";cloudLayer.setAttribute("aria-hidden","true");
 scene.insertBefore(cloudLayer,scene.querySelector(".street-intro")||scene.firstChild);
 const waterfallLayer=document.createElement("div");
 waterfallLayer.className="street-waterfall-motion";waterfallLayer.setAttribute("aria-hidden","true");scene.append(waterfallLayer);
 const cityLights=document.createElement("div");
 cityLights.className="street-building-lights";cityLights.setAttribute("aria-hidden","true");
 const windowPositions=[[4,54],[10,45],[16,60],[24,40],[31,35],[38,24],[45,43],[52,17],[59,32],[67,48],[74,29],[82,40],[90,53],[28,67],[42,60],[56,55],[71,65],[85,67],[14,70],[49,75],[62,76],[77,76]];
 windowPositions.forEach(([x,y],i)=>{const light=document.createElement("i");light.style.left=x+"%";light.style.top=y+"%";light.style.animationDelay=(-((i*7)%19))+"s";light.style.animationDuration=(8+(i%5)*2)+"s";cityLights.append(light);});
 scene.append(cityLights);
 const performerLayer=document.createElement("div");
 performerLayer.className="street-performer-motion";performerLayer.setAttribute("aria-hidden","true");
 const djMotion=document.createElement("i");djMotion.className="street-actor street-actor-dj";
 const rapperMotion=document.createElement("i");rapperMotion.className="street-actor street-actor-rapper";
 performerLayer.append(djMotion,rapperMotion);scene.append(performerLayer);
 const adSlot=scene.querySelector(".street-ad-slot");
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
 scene.querySelectorAll("[data-street-ad]").forEach(a=>a.onclick=e=>{e.preventDefault();openAd(a.dataset.streetAd==="local");});
 scene.querySelector(".street-mobile-ad").onclick=()=>openAd(true);
 const chat=document.getElementById("chat");
 if(chat){
  const chatStyle=document.createElement("style");
  chatStyle.textContent=`
   .street-chat-window{position:absolute!important;z-index:6;top:clamp(112px,15vh,155px)!important;right:clamp(18px,5vw,76px)!important;left:auto!important;bottom:auto!important;width:min(360px,34vw)!important;height:clamp(420px,52vh,480px);overflow:hidden;display:flex;flex-direction:column;background:#0b0e13ed!important;border:1px solid #d5a348!important;border-radius:5px!important;padding:14px!important;box-shadow:0 12px 34px #0009}
   .street-chat-window>.tag,.street-chat-window>h2,.street-chat-window>.radio-chat-help,.street-chat-window>.ask-box,.street-chat-window>.community-note{display:none!important}
   .street-chat-window .chatbar{flex:none;gap:8px;font-size:10px;min-height:16px}
   .street-chat-window #radio-chat-status{font-size:10px;letter-spacing:.03em}
   .street-chat-window #radio-chat-online{font-size:9px;white-space:nowrap}
   .street-chat-window #radio-chat-messages{flex:1;min-height:280px;height:auto;margin:8px 0;padding:8px;background:#06080bbd;border:1px solid #343536;border-radius:4px;font-size:12px}
   .street-chat-window .radio-chat-form{flex:none;display:grid;grid-template-columns:minmax(68px,.72fr) minmax(0,1.6fr) auto;gap:6px;align-items:center;margin:0}
   .street-chat-window .radio-chat-form label{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
   .street-chat-window .radio-chat-form input{min-width:0;margin:0;padding:9px 8px;font-size:12px}
   .street-chat-window .radio-chat-form button{margin:0;padding:10px 11px;font-size:11px}
   .street-chat-window #radio-chat-messages>*{margin:0 0 6px}.street-chat-window .radio-chat-line{display:block;margin:0 0 5px;padding:0 0 4px;border-bottom:1px solid #282d33;font-size:11px;line-height:1.25}.street-chat-window .radio-chat-line strong,.street-chat-window .radio-dj-badge{color:#f4bf4c}.street-chat-window .radio-chat-line p{margin:2px 0 0;font:inherit;overflow-wrap:anywhere}.street-chat-window .radio-chat-time{font-size:9px;color:#9ca3ad}.street-chat-window .radio-chat-play{margin-top:4px!important;padding:6px 8px!important;font-size:10px!important}
   .street-scene-chat{display:none!important}
   @media(max-width:760px){.street-chat-window{top:142px!important;left:14px!important;right:14px!important;width:auto!important;height:300px;padding:11px!important}.street-chat-window #radio-chat-messages{min-height:150px.street-chat-window .radio-chat-form{grid-template-columns:minmax(72px,.7fr) minmax(0,1.8fr) auto}.street-chat-window .radio-chat-form input{padding:9px 7px}.street-chat-window .radio-chat-form button{padding:10px 12px}}
   @media(max-width:360px){.street-chat-window{height:285px}.street-chat-window .radio-chat-form{grid-template-columns:minmax(0,1fr) auto}.street-chat-window #radio-chat-name{grid-column:1/-1}.street-chat-window #radio-chat-message{grid-column:1}.street-chat-window .radio-chat-form button{grid-column:2;grid-row:2;padding:8px}}@media(orientation:portrait) and (max-width:760px){body#top>header{height:auto!important;min-height:96px!important;padding:calc(7px + env(safe-area-inset-top)) max(12px,env(safe-area-inset-left)) 7px!important;display:grid!important;grid-template-columns:1fr auto!important;grid-template-rows:auto auto!important;gap:6px!important}body#top>header .logo{grid-column:1;grid-row:1}body#top>header .radio-actions{grid-column:1/-1;grid-row:2;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:4px!important;width:min(100%,420px);margin:0 auto!important}body#top>header .radio-action{min-height:32px!important;height:32px!important;padding:0 7px!important;font-size:9px!important;letter-spacing:.035em!important}.street-scene{height:clamp(760px,100svh,920px)!important;min-height:760px!important}.street-intro{top:112px!important;left:16px!important;right:16px!important;max-width:none!important}.street-chat-window{top:260px!important;left:14px!important;right:14px!important;height:300px!important}.street-chat-window #radio-chat-messages{min-height:145px!important;margin:6px 0!important;padding:7px!important}.street-chat-window .radio-chat-form{grid-template-columns:minmax(0,1fr) auto!important;grid-template-rows:auto auto!important;gap:5px!important}.street-chat-window #radio-chat-name{grid-column:1/-1!important;width:100%!important}.street-chat-window #radio-chat-message{grid-column:1!important;width:100%!important}.street-chat-window #radio-chat-send{grid-column:2!important;grid-row:2!important;min-height:42px!important;padding:0 12px!important}.street-chat-window .radio-chat-form input{min-height:42px!important;padding:8px!important}.street-deck{bottom:max(12px,env(safe-area-inset-bottom))!important}body#top #dj-toggle{right:max(12px,env(safe-area-inset-right))!important;bottom:max(190px,calc(175px + env(safe-area-inset-bottom)))!important}}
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
 sync();
})();


(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/private-avatar";
const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n;};
const presence=document.querySelector(".park-presence");if(!presence)return;
const button=el("button","My custom avatar");button.type="button";button.className="radio-small-action";presence.append(button);
const dialog=el("dialog");dialog.className="park-dialog radio-avatar-dialog";document.body.append(dialog);
const title=el("h2","My custom avatar"),note=el("p","Your chosen character can appear to everyone in the park. Only your account can change it. Your original photo stays private.");
const claim=el("form"),code=el("input"),unlock=el("button","Unlock avatar");
code.type="password";code.placeholder="Private claim code";code.autocomplete="off";code.required=true;code.maxLength=64;unlock.type="submit";claim.append(code,unlock);
const settings=el("form"),outfit=el("select"),pose=el("select"),visibility=el("select"),save=el("button","Save preferences"),status=el("p"),close=el("button","Close"),preview=el("img");
status.setAttribute("role","status");close.type="button";save.type="submit";preview.className="radio-avatar-preview";preview.alt="Private avatar preview";preview.hidden=true;
for(const [v,t] of [["auto","Automatic Rochester weather"],["wheat","Wheat Timberland + Giants"],["winter","Winter streetwear"],["natural","Cool-weather streetwear"],["warm","Warm-weather streetwear"]]){const o=el("option",t);o.value=v;outfit.append(o);}
for(const [v,t] of [["auto","Fit the scene spot"],["stand","Standing"],["seat","Seated"]]){const o=el("option",t);o.value=v;pose.append(o);}
for(const [v,t] of [["public","Visible in park"],["private","Only me"]]){const o=el("option",t);o.value=v;visibility.append(o);}
const ol=el("label","Outfit"),pl=el("label","Pose"),vl=el("label","Visibility");ol.append(outfit);pl.append(pose);vl.append(visibility);settings.append(ol,pl,vl,save);settings.hidden=true;
dialog.append(title,note,preview,claim,settings,status,close);
let member=null,prefs=null,urls={},variant="",generation=0,pending=false,seed="",initialCode="",published="";
const h=()=>{const m=window.__585ParkIdentity?.get();return m||null;};
async function request(body,extra=""){
 const m=h();if(!m)throw Error("Join the park first.");
 const headers={Authorization:"Bearer "+m.token};if(body)headers["Content-Type"]="application/json";
 const r=await fetch(api+(body?"":"?member="+encodeURIComponent(m.avatar_id)+extra),{method:body?"POST":"GET",headers,cache:"no-store",...(body?{body:JSON.stringify({...body,avatar_id:m.avatar_id})}:{})});
 if(!r.ok){const d=await r.json().catch(()=>({}));const e=Error(d.error||"Avatar unavailable");e.status=r.status;throw e;}
 return extra?r.blob():r.json();
}
function weatherOutfit(){
 const w=window.__585ParkWeather,t=Number(w?.temperature);
 if(w&&Number.isFinite(t))return t<=48?"wheat":t<65?"natural":"warm";
 const month=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"numeric"}).format(new Date()));
 return month>=11||month<=3?"wheat":month>=6&&month<=8?"warm":"natural";
}
function selectVariant(){
 const climate=prefs?.outfit==="auto"?weatherOutfit():prefs?.outfit;
 if(!climate)return "";
 if(climate!==seed.split(":")[0]){
  const bit=crypto.getRandomValues(new Uint32Array(1))[0]%2?"blue":"red";seed=climate+":"+bit;
 }
 return climate==="wheat"?"wheat":climate+"-"+seed.split(":")[1];
}
function clearUrls(){for(const v of Object.values(urls))URL.revokeObjectURL(v.url);urls={};variant="";preview.removeAttribute("src");preview.hidden=true;}
function notify(){window.dispatchEvent(new Event("585:private-sprite"));}
async function refreshSprites(){
 if(!prefs||!h())return;
 const v=selectVariant();
 if(v!==published){try{await request({action:"publish",variant:v});published=v;}catch(e){status.textContent=e.message;}}
 if(v===variant&&urls.stand&&urls.seat)return;
 const g=++generation;clearUrls();variant=v;
 try{
  const blobs=await Promise.all(["stand","seat"].map(async p=>{
   const blob=await request(null,"&variant="+encodeURIComponent(v+"-"+p)),url=URL.createObjectURL(blob);
   const img=new Image();await new Promise((res,rej)=>{const timer=setTimeout(()=>rej(Error("Avatar image timed out")),12000);img.onload=()=>{clearTimeout(timer);res();};img.onerror=()=>{clearTimeout(timer);rej(Error("Avatar image could not be loaded"));};img.src=url;});
   return [p,{url,ratio:img.naturalWidth/img.naturalHeight}];
  }));
  if(g!==generation){blobs.forEach(([,x])=>URL.revokeObjectURL(x.url));return;}
  urls=Object.fromEntries(blobs);preview.src=urls[prefs.pose==="seat"?"seat":"stand"].url;preview.hidden=false;notify();
 }catch(e){if(g===generation){status.textContent=e.message;notify();}}
}
async function sync(){
 const m=h();if(!m){member=null;prefs=null;++generation;clearUrls();notify();return;}
 if(member===m.avatar_id&&prefs)return;
 member=m.avatar_id;prefs=null;published="";++generation;clearUrls();
 try{const d=await request();prefs=d.settings;fill();await refreshSprites();}catch(e){if(e.status!==404)status.textContent=e.message;fill();}
}
function fill(){
 claim.hidden=!!prefs;settings.hidden=!prefs;
 if(prefs){outfit.value=prefs.outfit;pose.value=prefs.pose;visibility.value=prefs.visibility||"public";}
}
function open(){
 if(!h()){pending=true;window.__585ParkIdentity?.join();return;}
 status.textContent="";fill();if(initialCode&&!prefs){code.value=initialCode;}dialog.showModal();sync();
}
button.onclick=open;close.onclick=()=>dialog.close();
claim.onsubmit=async e=>{
 e.preventDefault();unlock.disabled=true;
 try{const d=await request({action:"claim",code:code.value.trim().toLowerCase()});prefs=d.settings;initialCode="";code.value="";fill();status.textContent="Private avatar unlocked.";await refreshSprites();}
 catch(err){status.textContent=err.message;}finally{unlock.disabled=false;}
};
settings.onsubmit=async e=>{
 e.preventDefault();save.disabled=true;
 try{const d=await request({action:"settings",settings:{outfit:outfit.value,pose:pose.value,visibility:visibility.value}});prefs=d.settings;seed="";published="";status.textContent="Preferences saved.";await refreshSprites();notify();}
 catch(err){status.textContent=err.message;}finally{save.disabled=false;}
};
window.addEventListener("585:park-identity",()=>{sync();if(pending&&h()){pending=false;open();}});
window.addEventListener("585:weather",()=>refreshSprites());
setInterval(()=>{if(!document.hidden)refreshSprites();},60000);
const match=location.hash.match(/^#private-avatar=([a-f0-9]{64})$/);
if(match){initialCode=match[1];history.replaceState(null,"",location.pathname+location.search+"#rotation");}
window.__585PrivateAvatar={sprite:(id,p)=>{
 if(!prefs||id!==h()?.avatar_id)return null;
 const chosen=prefs.pose==="auto"?p:prefs.pose;return urls[chosen]||null;
}};
sync().then(()=>{if(initialCode)open();});
})();


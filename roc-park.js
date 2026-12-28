(()=>{
"use strict";
const scene=document.querySelector(".street-scene");
if(!scene)return;
const W=1671,H=941,TAU=Math.PI*2;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const canvas=document.createElement("canvas");
canvas.className="park-canvas";canvas.width=matchMedia("(max-width:760px)").matches?960:1440;canvas.height=Math.round(canvas.width*H/W);
canvas.setAttribute("role","img");canvas.setAttribute("aria-label","MLK Park at night with the resident DJ, live chat visitors and Rochester skyline");
scene.append(canvas);
const ctx=canvas.getContext("2d",{alpha:false});
const buffers=[0,1].map(()=>{const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;return c;});
const layers=buffers.map(c=>c.getContext("2d",{alpha:false}));
const load=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});
let images=null,weather=null,weatherAt=0,visible=true,raf=0,last=0,lastDay=-1;
function solarLight(date){
 // Solar elevation at Rochester, including the seasonal change in day length.
 const rad=Math.PI/180,year=date.getUTCFullYear(),start=Date.UTC(year,0,1);
 const day=(Date.UTC(year,date.getUTCMonth(),date.getUTCDate())-start)/86400000+1;
 const hour=date.getUTCHours()+date.getUTCMinutes()/60;
 const g=TAU/365*(day-1+(hour-12)/24);
 const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
 const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
 const ha=(hour*60+eq+4*(-77.61))/4-180,lat=43.15*rad;
 const elevation=Math.asin(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(ha*rad))/rad;
 const x=Math.max(0,Math.min(1,(elevation+8)/24));return x*x*(3-2*x);
}
let windowMasks=[],activeScene="mlk",sceneVersion=0;
function makeWindowMasks(base){
 const scratch=document.createElement("canvas");scratch.width=950;scratch.height=205;
 const c=scratch.getContext("2d",{willReadFrequently:true});c.drawImage(base,730,330,950,205,0,0,950,205);
 const pixels=c.getImageData(0,0,950,205).data;
 const buildings=[[752,370,82,72],[873,395,46,62],[1058,434,58,48],[1170,423,54,72],[1372,465,113,70],[1500,466,115,65]];
 windowMasks=Array.from({length:5},()=>{let x=document.createElement("canvas");x.width=950;x.height=205;return x;});
 const out=windowMasks.map(m=>m.getContext("2d").createImageData(950,205));
 for(let y=0;y<205;y++)for(let x=0;x<950;x++){
  const X=x+730,Y=y+330;
  if(!buildings.some(([a,b,w,h])=>X>=a&&X<a+w&&Y>=b&&Y<b+h))continue;
  const i=(y*950+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  if(r<100||g<58||r<g||b>g*.88)continue;
  const group=Math.abs(Math.floor(X/7)*17+Math.floor(Y/8)*31)%5;
  out[group].data[i]=18;out[group].data[i+1]=20;out[group].data[i+2]=23;
  out[group].data[i+3]=Math.min(210,(r-75)*1.3);
 }
 windowMasks.forEach((m,i)=>m.getContext("2d").putImageData(out[i],0,0));
}
function paintScene(c,base,t,night){
 c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
 c.drawImage(base,0,0,W,H);
 if(night&&activeScene==="subway"){c.fillStyle="rgba(13,20,34,.46)";c.fillRect(0,0,W,H);}
 if(night&&activeScene==="mlk"){
  windowMasks.forEach((m,i)=>{
   const dim=Math.pow((1+Math.cos(TAU*t*(i%3+1)+i*1.73))/2,12);
   c.globalAlpha=dim*.72;c.drawImage(m,730,330);
  });c.globalAlpha=1;
 }
 if(weather?.kind==="fog"){c.fillStyle="rgba(165,180,190,.12)";c.fillRect(0,0,W,H);}
 if(!reduced.matches&&(weather?.kind==="rain"||weather?.kind==="snow")){
  const snow=weather.kind==="snow",wind=weather.wind;
  c.strokeStyle="rgba(192,214,228,.30)";c.fillStyle="rgba(235,242,248,.60)";c.lineWidth=1.2;
  for(let i=0;i<95;i++){
   const cycles=snow?1:9;
   const y=((i*89.37+t*H*cycles)%H+H)%H;
   const x=((i*137.51+t*W*(wind>12?2:wind>3?1:0)*weather.direction+Math.sin(TAU*t+i)*8)%W+W)%W;
   if(snow){c.beginPath();c.arc(x,y,1.3+(i%3)*.45,0,TAU);c.fill();}
   else{c.beginPath();c.moveTo(x,y);c.lineTo(x+3+wind*.2,y+10);c.stroke();}
  }
 }
}
function draw(now=0){
 raf=0;if(!images||!visible||document.hidden)return;
 if(last&&now-last<40&&!reduced.matches){schedule();return;}last=now;
 const t=((now/1000)%30)/30,day=solarLight(new Date());
 if(Math.abs(day-lastDay)>.002){scene.style.setProperty("--park-daylight",day.toFixed(3));lastDay=day;}
 if(day<.999)paintScene(layers[0],images[0],t,true);
 if(day>.001)paintScene(layers[1],images[1],t,false);
 ctx.globalAlpha=1;
 if(day<.999)ctx.drawImage(buffers[0],0,0);
 if(day>.001){ctx.globalAlpha=day;ctx.drawImage(buffers[1],0,0);ctx.globalAlpha=1;}
 if(!reduced.matches)schedule();
}
function schedule(){if(!raf&&images&&visible&&!document.hidden)raf=requestAnimationFrame(draw);}
Promise.all(["park-cast/scene-night.webp","park-cast/scene-day.webp"].map(load)).then(a=>{
 images=a;makeWindowMasks(a[0]);scene.classList.add("park-active");schedule();
}).catch(()=>{scene.classList.remove("park-active");});

window.addEventListener("585:scene-load",async e=>{
 const id=e.detail.id,v=++sceneVersion;
 const base=id==="mlk"?"park-cast/scene-":"park-cast/scenes/"+id+"-";
 try{
  const a=await Promise.all((id==="subway"?["park-cast/scenes/subway-day.webp","park-cast/scenes/subway-day.webp"]:[base+"night.webp",base+"day.webp"]).map(load));
  if(v!==sceneVersion)return;
  images=a;activeScene=id;if(id==="mlk")makeWindowMasks(a[0]);
  canvas.setAttribute("aria-label",e.detail.name+" with live chat visitors");
  scene.setAttribute("aria-label",e.detail.name+" radio scene");
  window.dispatchEvent(new CustomEvent("585:scene-change",{detail:e.detail}));schedule();
 }catch{/* Keep the current scene if either asset fails. */}
});
if("IntersectionObserver" in window)new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible)schedule();}).observe(scene);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();});
reduced.addEventListener?.("change",schedule);
setInterval(schedule,60000);
async function updateWeather(){
 try{
  const get=async url=>{const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),10000);try{const r=await fetch(url,{signal:ac.signal});if(!r.ok)throw Error();return await r.json();}finally{clearTimeout(timer);}};
  const point=await get("https://api.weather.gov/points/43.154,-77.612");
  const url=point.properties.forecastHourly;if(!/^https:\/\/api\.weather\.gov\//.test(url))throw Error();
  const p=(await get(url)).properties.periods[0],s=String(p.shortForecast).toLowerCase();
  weather={temperature:p.temperatureUnit==="C"?p.temperature*9/5+32:p.temperature,kind:/snow|flurr|sleet|ice pellet/.test(s)?"snow":/rain|shower|thunder/.test(s)?"rain":/fog|mist/.test(s)?"fog":"clear",wind:Math.min(20,parseFloat(p.windSpeed)||0),direction:/W/.test(p.windDirection)?1:/E/.test(p.windDirection)?-1:0};
  window.__585ParkWeather=weather;window.dispatchEvent(new Event("585:weather"));weatherAt=Date.now();schedule();
 }catch{if(Date.now()-weatherAt>7200000)weather=null;}
}
updateWeather();setInterval(updateWeather,1800000);
})();
(()=>{
"use strict";
const media=matchMedia("all"),wideNav=matchMedia("(min-width: 761px) and (pointer: fine), (min-width: 951px)");
const main=document.querySelector("body#top>main");if(!main)return;
const tabs=[["rotation","Rotation"],["upload","Upload"],["battles","Battles"],["live","Streams"],["ads","Ads"]];
let shell=null,nav=null,places=[],buttons=[],active="rotation";
function select(id,changeHash=true){
 if(!shell||!tabs.some(t=>t[0]===id))return;
 active=id;
 for(const {id:key,wrap} of places)wrap.hidden=key!==id;
 buttons.forEach(b=>{const on=b.dataset.tab===id;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
 const ad=shell.querySelector(".mobile-ads-view iframe");if(id==="ads"&&ad&&!ad.src)ad.src="advertise.html?v=mobile";
 const battle=shell.querySelector(".mobile-battles-view iframe");if(id==="battles"&&battle&&!battle.src)battle.src="battle-arena.html?v=3";
 shell.scrollTop=0;
 if(changeHash&&id!=="ads")history.replaceState(null,"","#"+id);
}
function mount(){
 if(shell)return;
 shell=document.createElement("div");shell.className="mobile-radio-panel";
 nav=document.createElement("nav");nav.className="mobile-radio-nav";nav.setAttribute("aria-label","Radio sections");nav.setAttribute("role","tablist");
 for(const [id,title] of tabs){
  const wrap=document.createElement("div");wrap.id="mobile-panel-"+id;wrap.setAttribute("role","tabpanel");wrap.setAttribute("aria-labelledby","mobile-tab-"+id);wrap.hidden=true;
  const node=document.getElementById(id),marker=document.createComment("restore "+id);
  if(node){node.before(marker);wrap.append(node);places.push({id,wrap,node,marker});}
  else if(id==="battles"){
   wrap.className="mobile-battles-view";const f=document.createElement("iframe");f.title="Battle rap arena";wrap.append(f);places.push({id,wrap});
  }else if(id==="ads"){
   wrap.className="mobile-ads-view";const f=document.createElement("iframe");f.title="Local ads and listings";wrap.append(f);places.push({id,wrap});
   f.addEventListener("load",()=>{try{f.contentDocument.querySelectorAll('a[href="./"]').forEach(a=>a.addEventListener("click",e=>{e.preventDefault();select("rotation");}));}catch{}});
  }else continue;
  shell.append(wrap);
  const b=document.createElement("button");b.type="button";b.id="mobile-tab-"+id;b.dataset.tab=id;b.textContent=title;b.setAttribute("role","tab");b.setAttribute("aria-controls",wrap.id);
  b.onclick=()=>select(id);nav.append(b);buttons.push(b);
 }
 nav.addEventListener("keydown",e=>{
  if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
  e.preventDefault();const i=buttons.findIndex(b=>b.dataset.tab===active),n=e.key==="Home"?0:e.key==="End"?buttons.length-1:(i+(e.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length;
  select(buttons[n].dataset.tab);buttons[n].focus();
 });
 main.append(shell);
 function placeNav(){if(!shell||!nav)return;if(wideNav.matches)shell.prepend(nav);else document.body.append(nav);}
 placeNav();
 const hash=location.hash.slice(1);select(tabs.some(t=>t[0]===hash)?hash:"rotation",false);
}
function unmount(){
 if(!shell)return;
 for(const p of places)if(p.node&&p.marker.parentNode)p.marker.replaceWith(p.node);
 shell.remove();nav.remove();shell=nav=null;places=[];buttons=[];
}
function update(){if(media.matches)mount();else unmount();}
media.addEventListener?.("change",update);
wideNav.addEventListener?.("change",()=>{if(shell&&nav){if(wideNav.matches)shell.prepend(nav);else document.body.append(nav);}});
window.addEventListener("hashchange",()=>{if(shell)select(location.hash.slice(1)==="chart"?"rotation":location.hash.slice(1),false);});
update();
})();




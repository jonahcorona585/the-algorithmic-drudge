(()=>{
"use strict";
// Analyze the same public audio used by the player without changing its output.
// A short envelope drives the performance. It is an estimate from the mixed
// recording and cannot identify lyrics or individual phonemes.
function createPerformanceSync(audio){
 let source="",analysis=null,controller=null,version=0;
 const step=.02,host=new URL(window.TALENT_CONFIG?.apiBase||location.origin,location.href).origin;
 const clamp=x=>Math.max(0,Math.min(1,x));
 function cancel(){
  version++;controller?.abort();controller=null;analysis=null;source="";
 }
 async function prepare(){
  const src=audio.currentSrc||audio.src;
  if(!src||src===source)return;
  cancel();source=src;const token=version;
  let url;try{url=new URL(src,location.href);}catch{return;}
  if(![host,location.origin].includes(url.origin)||!/^https?:$/.test(url.protocol))return;
  controller=new AbortController();
  try{
   const res=await fetch(url.href,{signal:controller.signal,credentials:"omit"});
   if(!res.ok||Number(res.headers.get("Content-Length"))>24*1024*1024)throw Error("Audio too large");
   const bytes=await res.arrayBuffer();if(bytes.byteLength>24*1024*1024||token!==version)throw Error("Audio unavailable");
   const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   if(!Offline)throw Error("Audio analysis unavailable");
   const decoder=new Offline(1,1,44100);
   const decoded=await decoder.decodeAudioData(bytes);
   if(token!==version||decoded.duration>600)return;
   const samples=decoded.getChannelData(0),rate=decoded.sampleRate,stride=Math.max(1,Math.round(rate/11025));
   const sr=rate/stride,frames=Math.ceil(decoded.duration/step),voice=new Float32Array(frames),onset=new Float32Array(frames);
   const lpVoice=1-Math.exp(-2*Math.PI*3500/sr),lpHigh=1-Math.exp(-2*Math.PI*300/sr),lpBass=1-Math.exp(-2*Math.PI*150/sr);
   let hi=0,low=0,bass=0,previous=0;
   for(let f=0;f<frames;f++){
    const start=Math.floor(f*step*rate),end=Math.min(samples.length,Math.floor((f+1)*step*rate));
    let energy=0,beat=0,n=0;
    for(let i=start;i<end;i+=stride){
     const x=samples[i];hi+=lpHigh*(x-hi);low+=lpVoice*(x-low);bass+=lpBass*(x-bass);
     const v=low-hi;energy+=v*v;beat+=bass*bass;n++;
    }
    voice[f]=Math.sqrt(energy/Math.max(1,n));
    const b=Math.sqrt(beat/Math.max(1,n));onset[f]=Math.max(0,b-previous);previous=b;
    if(f&&f%250===0)await new Promise(resolve=>setTimeout(resolve,0));
    if(token!==version)return;
   }
   const sorted=Array.from(voice).sort((a,b)=>a-b),floor=sorted[Math.floor(sorted.length*.25)]||0,ceiling=sorted[Math.floor(sorted.length*.92)]||.01;
   for(let i=0;i<voice.length;i++)voice[i]=clamp((voice[i]-floor)/Math.max(.0001,ceiling-floor));
   // Estimate tempo and phase from bass transients. Use the player's clock
   // after seeking or pausing, so motion never drifts from the recording.
   const limit=Math.min(frames,4500);let lagBest=25,best=-Infinity;
   for(let lag=15;lag<=50;lag++){
    let score=0;for(let i=lag;i<limit;i++)score+=onset[i]*onset[i-lag];
    score/=Math.max(1,limit-lag);
    score*=1-.08*Math.abs(lag-25)/25;
    if(score>best){best=score;lagBest=lag;}
   }
   let real=0,imag=0;
   for(let i=0;i<limit;i++){const a=2*Math.PI*i/lagBest;real+=onset[i]*Math.cos(a);imag+=onset[i]*Math.sin(a);}
   const phase=Math.atan2(imag,real)/(2*Math.PI);
   if(token===version)analysis={voice,period:lagBest*step,phase};
  }catch{/* Playback stays native even if analysis is unavailable. */}
 }
 audio?.addEventListener("playing",prepare);
 audio?.addEventListener("emptied",cancel);
 audio?.addEventListener("loadstart",()=>{if((audio.currentSrc||audio.src)!==source)cancel();});
 if(audio&&!audio.paused)prepare();
 return function read(){
  if(!audio||audio.paused||audio.ended||audio.seeking)return {sway:0,nod:0,mouth:0};
  const time=audio.currentTime||0,period=analysis?.period||.5,phase=2*Math.PI*(time/period-(analysis?.phase||0));
  let mouth=0;
  if(analysis){
   const i=Math.min(analysis.voice.length-1,Math.max(0,Math.floor(time/step)));
   mouth=(analysis.voice[Math.max(0,i-1)]+2*analysis.voice[i]+analysis.voice[Math.min(analysis.voice.length-1,i+1)])/4;
  }
  return {sway:Math.sin(phase)*(.018+.018*mouth),nod:Math.sin(phase+.7)*.025,mouth};
 };
}

const musicElement=document.getElementById("talent-audio");
const musicSync=createPerformanceSync(musicElement);
const voiceSources=(window.__585ParkAudio||[]).map(audio=>({audio,read:createPerformanceSync(audio)}));
function performanceSync(){
 const voice=voiceSources.find(s=>!s.audio.paused&&!s.audio.ended&&s.audio.readyState>=2);
 if(voice)return {...voice.read(),speaker:"dj"};
 // Speech synthesis has no PCM output exposed to the page. Approximate its
 // mouth motion only while the browser is actively speaking.
 if(window.speechSynthesis?.speaking&&!window.speechSynthesis?.paused){
  const t=performance.now()/1000;
  return {sway:0,nod:Math.sin(t*7)*.018,mouth:(1+Math.sin(t*23))*.35,speaker:"dj"};
 }
 return {...musicSync(),speaker:musicElement&&!musicElement.paused&&!musicElement.ended?"rapper":"idle"};
}
const scene=document.querySelector(".street-scene");
if(!scene)return;
const W=1671,H=941,TAU=Math.PI*2;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
const canvas=document.createElement("canvas");
canvas.className="park-canvas";canvas.width=matchMedia("(max-width:760px)").matches?960:1440;canvas.height=Math.round(canvas.width*H/W);
canvas.setAttribute("role","img");canvas.setAttribute("aria-label","MLK Park performance scene with the original rapper, DJ and Rochester skyline");
scene.append(canvas);
const ctx=canvas.getContext("2d",{alpha:false});
const buffers=[0,1].map(()=>{const c=document.createElement("canvas");c.width=canvas.width;c.height=canvas.height;return c;});
const layers=buffers.map(c=>c.getContext("2d",{alpha:false}));
const load=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});
let images=null,weather=null,weatherAt=0,visible=true,raf=0,last=0;
const body=new Path2D("M594 491 Q600 465 620 456 Q647 452 664 474 L671 492 L668 505 L679 514 L693 518 L709 527 L728 536 Q734 540 730 545 L717 541 L701 536 L695 539 L698 553 L709 571 Q731 602 727 625 Q724 638 708 641 L704 679 L700 718 L692 757 L687 779 L694 816 L700 857 L697 902 L691 941 L660 941 L655 891 L643 846 L633 894 L626 941 L570 941 L560 927 L553 905 L550 879 L554 839 L557 800 L557 780 L545 770 L535 747 L531 714 L526 685 L519 651 L515 620 Q515 584 532 552 L556 529 L578 512 L590 505 Z");
const erase=new Path2D(body);
erase.addPath(new Path2D("M688 518 L735 525 L738 560 L735 623 L718 655 L706 730 L702 800 L710 941 L682 941 L673 780 L688 630 Z"));
erase.addPath(new Path2D("M596 476 L672 469 L681 500 L562 532 L528 565 L510 620 L527 727 L548 777 L535 780 L514 748 L505 665 L508 605 L524 551 L558 520 Z"));
const djHead=new Path2D("M278 539 Q278 515 290 505 Q301 497 315 503 L330 510 Q344 512 352 527 L359 542 L362 553 L358 563 L353 573 L345 583 L341 596 L326 601 L309 598 L294 594 L281 602 L271 603 L272 575 Z");
const sky=new Path2D("M760 0 H1671 V345 L1400 395 L1200 402 L1080 410 L950 345 L850 330 L760 320 Z");
// The photograph is partitioned into fixed scenery and tightly masked people.
function clipped(c,path,fn){c.save();c.clip(path);fn();c.restore();}
function drawPeople(c,base,plate,motion){
 clipped(c,erase,()=>c.drawImage(plate,0,0,W,H));
 c.save();
 // A small waist pivot gives the rapper a natural performance sway.
 c.translate(629,779);c.rotate(motion.speaker==="rapper"?motion.sway:0);c.translate(-629,-779);
 clipped(c,body,()=>{
  c.drawImage(base,0,0,W,H);
  // The mic covers most of the lips. Move only the visible jaw texture.
  if(motion.speaker==="rapper"&&motion.mouth>0){
   c.save();c.beginPath();c.ellipse(648,542,7,5,0,0,TAU);c.clip();
   c.drawImage(base,640,536,17,13,640,536,17,13+motion.mouth*2.4);c.restore();
  }
 });c.restore();
 // The DJ nods at the neck. The decks and wall remain fixed.
 clipped(c,djHead,()=>c.drawImage(plate,0,0,W,H));
 c.save();c.translate(329,594);c.rotate(motion.nod);c.translate(-329,-594);
 clipped(c,djHead,()=>{
  c.drawImage(base,0,0,W,H);
  if(motion.speaker==="dj"&&motion.mouth>0){
   c.save();c.beginPath();c.ellipse(341,557,5,4,0,0,TAU);c.clip();
   c.drawImage(base,335,552,13,10,335,552,13,10+motion.mouth*2);c.restore();
  }
 });c.restore();
}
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
let windowMasks=[];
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
function paintScene(c,base,plate,t,night,motion){
 c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
 c.drawImage(base,0,0,W,H);
 if(!reduced.matches)drawPeople(c,base,plate,motion);
 if(night){
  windowMasks.forEach((m,i)=>{
   const dim=Math.pow((1+Math.cos(TAU*t*(i%3+1)+i*1.73))/2,12);
   c.globalAlpha=dim*.72;c.drawImage(m,730,330);
  });c.globalAlpha=1;
 }
 // Sky movement is clipped above the skyline, with no displacement of people.
 if(!reduced.matches){
  clipped(c,sky,()=>{
   const shift=Math.sin(TAU*t)*3;
   c.drawImage(base,-4+shift,0,W+8,H);
  });
 }
 // The waterfall remains part of the fixed original artwork.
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
 const t=((now/1000)%30)/30,day=solarLight(new Date()),motion=performanceSync();
 if(day<.999)paintScene(layers[0],images[0],images[1],t,true,motion);
 if(day>.001)paintScene(layers[1],images[2],images[3],t,false,motion);
 ctx.globalAlpha=1;
 if(day<.999)ctx.drawImage(buffers[0],0,0);
 if(day>.001){ctx.globalAlpha=day;ctx.drawImage(buffers[1],0,0);ctx.globalAlpha=1;}
 if(!reduced.matches)schedule();
}
function schedule(){if(!raf&&images&&visible&&!document.hidden)raf=requestAnimationFrame(draw);}
Promise.all(["night-rochester.webp","park-clean.webp","park-day.webp","park-day-clean.webp"].map(load)).then(a=>{
 images=a;makeWindowMasks(a[0]);scene.classList.add("park-active");schedule();
}).catch(()=>{scene.classList.remove("park-active");});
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
  weather={kind:/snow|flurr|sleet|ice pellet/.test(s)?"snow":/rain|shower|thunder/.test(s)?"rain":/fog|mist/.test(s)?"fog":"clear",wind:Math.min(20,parseFloat(p.windSpeed)||0),direction:/W/.test(p.windDirection)?1:/E/.test(p.windDirection)?-1:0};
  weatherAt=Date.now();schedule();
 }catch{if(Date.now()-weatherAt>7200000)weather=null;}
}
updateWeather();setInterval(updateWeather,1800000);
})();
(()=>{
"use strict";
const media=matchMedia("(max-width:760px), (max-width:950px) and (pointer:coarse)");
const main=document.querySelector("body#top>main");if(!main)return;
const tabs=[["rotation","Rotation"],["chart","Top 5"],["upload","Upload"],["live","Streams"],["ads","Ads"]];
let shell=null,nav=null,places=[],buttons=[],active="rotation";
function select(id,changeHash=true){
 if(!shell||!tabs.some(t=>t[0]===id))return;
 active=id;
 for(const {id:key,wrap} of places)wrap.hidden=key!==id;
 buttons.forEach(b=>{const on=b.dataset.tab===id;b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
 const ad=shell.querySelector("iframe");if(id==="ads"&&ad&&!ad.src)ad.src="advertise.html?v=mobile";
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
  else if(id==="ads"){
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
 main.append(shell);document.body.append(nav);
 const hash=location.hash.slice(1);select(tabs.some(t=>t[0]===hash)?hash:"rotation",false);
}
function unmount(){
 if(!shell)return;
 for(const p of places)if(p.node&&p.marker.parentNode)p.marker.replaceWith(p.node);
 shell.remove();nav.remove();shell=nav=null;places=[];buttons=[];
}
function update(){if(media.matches)mount();else unmount();}
media.addEventListener?.("change",update);
window.addEventListener("hashchange",()=>{if(shell)select(location.hash.slice(1),false);});
update();
})();

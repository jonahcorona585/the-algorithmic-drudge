(()=>{
"use strict";
const names=["Brown workwear","Green puffer","Navy hoodie","Burgundy locs","Charcoal curls","Tan bucket hat"];
const scene=document.querySelector(".street-scene"),form=document.getElementById("upload-form");
if(!scene||!form)return;
const picker=document.createElement("fieldset");picker.className="park-picker";
picker.innerHTML='<legend>Park performer</legend><p>Choose the fictional performer who will appear with your track in the MLK Park scene.</p><div class="park-choices"></div><button type="button" class="park-preview">Preview in park</button>';
const choices=picker.querySelector(".park-choices");
names.forEach((name,i)=>{
 const label=document.createElement("label");label.className="park-choice";
 const input=document.createElement("input");input.type="radio";input.name="performer";input.value=String(i+1);input.checked=i===0;
 const portrait=document.createElement("span");portrait.className="park-portrait";portrait.style.backgroundPosition=(i*20)+"% center";portrait.setAttribute("aria-hidden","true");
 const caption=document.createElement("span");caption.textContent=name;
 label.append(portrait,caption,input);choices.append(label);
});
form.querySelector(".consent-line").before(picker);
const canvas=document.createElement("canvas");canvas.width=1671;canvas.height=941;canvas.className="park-canvas";canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Animated MLK Park performance scene");scene.append(canvas);
const status=document.createElement("div");status.className="park-status";status.hidden=true;
const label=document.createElement("span"),stop=document.createElement("button");stop.type="button";stop.textContent="End preview";status.append(label,stop);scene.after(status);
const ctx=canvas.getContext("2d",{alpha:false});
const load=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});
let assets=null,loading=null,selected=0,preview=0,playing=0,weather=null,weatherTime=0,frame=0,last=0,visible=true,failed=false;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
function loadAssets(){
 if(!loading)loading=Promise.all([load("night-rochester.webp"),load("park-clean.webp"),load("park-performers.webp")]).then(a=>{assets=a;return a}).catch(()=>{failed=true;label.textContent="Park scene unavailable. The original artwork is shown.";scene.classList.remove("park-active");});
 return loading;
}
function getPerformer(track){const m=String(track?.genre||"").match(/~rp:([1-6])$/);return m?Number(m[1]):0;}
function activate(){
 selected=preview||playing;
 status.hidden=false;stop.hidden=!preview;
 label.textContent=(names[selected-1]||"Original performer")+" · MLK Park"+(preview?" · Preview":"");
 loadAssets().then(()=>{if(assets){scene.classList.add("park-active");schedule();}});
}
picker.querySelector(".park-preview").onclick=()=>{preview=Number(new FormData(form).get("performer"))||1;activate();scene.scrollIntoView({behavior:reduced.matches?"auto":"smooth",block:"center"});};
stop.onclick=()=>{preview=0;activate();};
function applyState(s){playing=s?.phase==="playing"?getPerformer(s.current):0;activate();}
window.addEventListener("585-park-track",e=>applyState(e.detail));
applyState(window.parkTrackState);
// A tight mask replaces only the original foreground performer. The rest of
// the photograph is always drawn from the original artwork.
const person=new Path2D("M 595 481 Q 596 457 623 455 Q 653 454 670 475 L 674 501 Q 681 507 691 513 L 726 527 Q 736 535 730 543 L 711 539 L 708 559 Q 721 578 724 606 Q 738 646 723 662 L 713 668 L 710 723 L 705 757 L 700 778 L 701 826 L 695 888 L 691 941 L 659 941 L 655 880 L 645 843 L 638 894 L 627 941 L 571 941 L 561 926 L 552 891 L 555 833 L 556 784 L 541 773 L 535 748 L 531 716 L 526 687 L 519 652 L 515 619 Q 514 581 531 551 L 555 527 L 580 508 L 590 505 Z");
const erase=new Path2D(person);
erase.addPath(new Path2D("M 690 520 L 744 523 L 748 565 L 741 628 L 733 674 L 720 747 L 713 814 L 706 941 L 685 941 L 680 765 L 690 590 Z"));
erase.addPath(new Path2D("M 595 473 L 678 469 L 685 505 L 575 519 L 540 555 L 518 610 L 531 723 L 550 773 L 536 779 L 516 748 L 503 661 L 505 608 L 524 553 L 562 520 Z"));
const djHead=new Path2D("M278 539 Q278 515 290 505 Q301 497 315 503 L330 510 Q344 512 352 527 L359 542 L362 553 L358 563 L353 573 L345 583 L341 596 L326 601 L309 598 L294 594 L281 602 L271 603 L272 575 Z");
const water=new Path2D("M1144 547 L1178 545 L1240 548 L1300 546 L1360 544 L1355 569 L1345 584 L1315 589 L1151 587 Z");
const sky=new Path2D("M760 0 H1671 V345 L1400 395 L1200 402 L1080 414 L950 345 L850 330 L760 320 Z");
const skyFix=[[795,348,3.5],[897,360,2.6],[1073,419,3],[1196,406,3.3],[1626,375,2.5]];
function clock(){
 const h=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"numeric",hourCycle:"h23"}).format(new Date()));
 return h;
}
function weatherKind(p){
 const s=String(p?.shortForecast||"").toLowerCase();
 return /snow|flurr|sleet|ice pellet/.test(s)?"snow":/rain|shower|thunder/.test(s)?"rain":/fog|mist/.test(s)?"fog":/cloud|overcast/.test(s)?"cloudy":"clear";
}
async function weatherUpdate(){
 try{
  const r=await fetch("https://api.weather.gov/points/43.154,-77.612");if(!r.ok)throw Error();
  const url=(await r.json()).properties.forecastHourly;
  if(!/^https:\/\/api\.weather\.gov\//.test(url))throw Error();
  const f=await fetch(url);if(!f.ok)throw Error();
  const p=(await f.json()).properties.periods[0];if(!p)throw Error();
  weather={kind:weatherKind(p),wind:parseFloat(p.windSpeed)||0};weatherTime=Date.now();
 }catch{if(Date.now()-weatherTime>7200000)weather=null;}
}
weatherUpdate();setInterval(weatherUpdate,1800000);
function paint(ms){
 frame=0;if(!assets||!visible||document.hidden)return;
 if(last&&ms-last<33&&!reduced.matches){schedule();return;}last=ms;
 const t=ms/1000,[base,plate,sheet]=assets,h=clock(),day=h>=7&&h<18,dusk=(h>=18&&h<21)||(h>=5&&h<7);
 ctx.clearRect(0,0,1671,941);ctx.drawImage(base,0,0,1671,941);
 // Clean plate and character are separately composited. Clip includes the
 // old silhouette and a small margin, keeping the surrounding park fixed.
 if(selected){ctx.save();ctx.clip(erase);ctx.drawImage(plate,0,0,1671,941);ctx.restore();}
 // The DJ's head moves at the neck. Equipment and wall stay fixed.
 if(!reduced.matches){
  ctx.save();ctx.clip(djHead);ctx.drawImage(plate,0,0,1671,941);ctx.restore();
  ctx.save();ctx.translate(329,594);ctx.rotate(Math.sin(t*1.8)*.012);ctx.translate(-329,-594);
  ctx.clip(djHead);ctx.drawImage(base,0,0,1671,941);ctx.restore();
  const drift=Math.sin(t/45)*2;
  ctx.save();ctx.clip(sky);ctx.drawImage(base,-3+drift,0,1677,941);ctx.restore();
 }
 ctx.save();ctx.clip(water);
 if(!reduced.matches){
  const offset=(t*15)%12;
  for(let i=0;i<36;i++){
   const x=1145+i*6.1,y=546+((offset+i*7)%44);
   ctx.strokeStyle="rgba(224,239,242,.16)";ctx.lineWidth=1.2;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+2,y+7);ctx.stroke();
  }
 }
 ctx.restore();
 const motion=reduced.matches?0:Math.sin(t*2.2);
 const col=selected-1,sw=362,sh=724;
 if(selected){ctx.save();ctx.translate(627+motion*1.5,940+Math.sin(t*4.4)*(reduced.matches?0:1));
 ctx.rotate(motion*.005);
 ctx.drawImage(sheet,col*sw,0,sw,sh,-133,-490,250,500);ctx.restore();}
 // Light changes apply to the whole scene without shifting any scenery.
 if(day||dusk){
  ctx.fillStyle=day?"rgba(138,172,207,.13)":"rgba(229,137,73,.085)";
  ctx.fillRect(0,0,1671,941);
 }
 if(weather?.kind==="fog"){ctx.fillStyle="rgba(160,175,185,.13)";ctx.fillRect(0,0,1671,941);}
 if(!reduced.matches&&weather&&(weather.kind==="rain"||weather.kind==="snow")){
  const snow=weather.kind==="snow",wind=Math.min(18,weather.wind)*.65;
  ctx.strokeStyle="rgba(192,214,228,.28)";ctx.fillStyle="rgba(229,237,245,.58)";ctx.lineWidth=1.1;
  for(let i=0;i<100;i++){
   const x=((i*137.51+t*(snow?wind+4:wind+25))%1730+1730)%1730-30;
   const y=(i*89.37+t*(snow?32:360))%960-10;
   if(snow){ctx.beginPath();ctx.arc(x,y,1.4+(i%3)*.45,0,Math.PI*2);ctx.fill();}
   else{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+3,y+11);ctx.stroke();}
  }
 }
 // Keep red rooftop beacons in the underlying photograph from reading as
 // floating particles in the sky.
 ctx.fillStyle="#10151b";for(const [x,y,r] of skyFix){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
 const kind=weather?.kind||"weather unavailable";
 label.textContent=(names[selected-1]||"Original performer")+" · MLK Park · "+(day?"Day":dusk?"Dusk / dawn":"Night")+" · "+kind+(preview?" · Preview":"");
 if(!reduced.matches)schedule();
}
function schedule(){if(!frame&&assets&&visible&&!document.hidden)frame=requestAnimationFrame(paint);}
if("IntersectionObserver" in window){new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)schedule();}).observe(scene);}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();});
reduced.addEventListener?.("change",schedule);
activate();
setInterval(schedule,60000);
})();

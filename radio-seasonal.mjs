// Seasonal styling for the radio scene. Dates follow Rochester's time zone.
const dayMs=86400000;
const eastern=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric",day:"numeric"});
export function easternDay(date){
 const p=Object.fromEntries(eastern.formatToParts(date).map(v=>[v.type,Number(v.value)]));
 return Date.UTC(p.year,p.month-1,p.day);
}
const nth=(y,m,w,n)=>{const first=Date.UTC(y,m-1,1);return first+((w-new Date(first).getUTCDay()+7)%7+7*(n-1))*dayMs;};
const last=(y,m,w)=>{const end=Date.UTC(y,m,0);return end-((new Date(end).getUTCDay()-w+7)%7)*dayMs;};
function easter(y){
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 return Date.UTC(y,Math.floor((h+l-7*m+114)/31)-1,(h+l-7*m+114)%31+1);
}
export function nextHoliday(date=new Date()){
 const today=easternDay(date),year=new Date(today).getUTCFullYear(),events=[];
 for(const y of [year,year+1]){
  const add=(day,key,label,color,secondary,motif)=>events.push({day,key,label,color,secondary,motif});
  add(Date.UTC(y,0,1),"new-year","New Year’s Day","#eac679","#a8caff","fireworks");
  add(nth(y,1,1,3),"mlk","Martin Luther King Jr. Day","#dfbd7b","#e4e1d8","tribute");
  add(Date.UTC(y,1,14),"valentines","Valentine’s Day","#e990aa","#ffd5db","hearts");
  add(nth(y,2,1,3),"presidents","Presidents’ Day","#b5c8f1","#dfc184","stars");
  add(Date.UTC(y,2,17),"st-patricks","St. Patrick’s Day","#83c99c","#dfc184","spring");
  add(easter(y),"easter","Easter","#d4b8ec","#a5d8c1","spring");
  add(last(y,5,1),"memorial","Memorial Day","#d5c8ae","#9bb6db","tribute");
  add(Date.UTC(y,5,19),"juneteenth","Juneteenth","#e7b654","#d96955","stars");
  add(Date.UTC(y,6,4),"independence","Independence Day","#e99b87","#9dbcf4","fireworks");
  add(nth(y,9,1,1),"labor","Labor Day","#e0b781","#a9c5dd","stars");
  add(Date.UTC(y,9,31),"halloween","Halloween","#ec9a50","#c0a0e5","harvest");
  add(Date.UTC(y,10,11),"veterans","Veterans Day","#d5c8ae","#9bb6db","tribute");
  add(nth(y,11,4,4),"thanksgiving","Thanksgiving","#dda66c","#c4a06e","harvest");
  add(Date.UTC(y,11,25),"christmas","Christmas","#d69b75","#8bbb9c","stars");
 }
 return events.filter(e=>e.day>=today).sort((a,b)=>a.day-b.day)[0];
}
function mount(){
 const scene=document.querySelector(".street-scene");if(!scene)return;
 const sky=document.createElement("div");sky.className="radio-season-sky";sky.setAttribute("aria-hidden","true");
 const badge=document.createElement("div");badge.className="radio-season-badge";
 scene.append(sky,badge);
 const ns="http://www.w3.org/2000/svg";
 function svg(tag,attrs){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
 function decorate(theme){
  const art=svg("svg",{viewBox:"0 0 600 200",preserveAspectRatio:"xMidYMid meet"});
  if(theme.motif==="fireworks"){
   for(const [cx,cy,r] of [[145,75,46],[355,61,48],[475,112,30]]){
    const group=svg("g",{class:"season-burst",transform:"translate("+cx+" "+cy+")"});
    for(let i=0;i<24;i++){
     const a=i*Math.PI/12,inner=r*.25,outer=r*(i%2 ? .82 : 1);
     group.append(svg("line",{x1:Math.cos(a)*inner,y1:Math.sin(a)*inner,x2:Math.cos(a)*outer,y2:Math.sin(a)*outer,stroke:i%3?"var(--season-color)":"var(--season-secondary)","stroke-width":1.6,"stroke-linecap":"round"}));
    }
    art.append(group);
   }
  }else{
   for(let i=0;i<16;i++){
    const x=24+(i*83)%555,y=18+(i*37)%146,r=2+(i%3);
    if(theme.motif==="hearts"){
     art.append(svg("path",{d:"M "+x+" "+(y+r)+" q "+(-2*r)+" "+(-2*r)+" 0 "+(-r)+" q "+(2*r)+" "+(-r)+" 0 "+r,fill:"var(--season-color)",opacity:".65"}));
    }else if(theme.motif==="spring"||theme.motif==="harvest"){
     art.append(svg("ellipse",{cx:x,cy:y,rx:r*1.5,ry:r*.7,transform:"rotate(35 "+x+" "+y+")",fill:"var(--season-color)",opacity:".6"}));
    }else{
     art.append(svg("path",{d:"M "+x+" "+(y-r*2)+" l "+(r*.5)+" "+(r*1.5)+" l "+(r*1.5)+" "+(r*.5)+" l "+(-r*1.5)+" "+(r*.5)+" l "+(-r*.5)+" "+(r*1.5)+" l "+(-r*.5)+" "+(-r*1.5)+" l "+(-r*1.5)+" "+(-r*.5)+" l "+(r*1.5)+" "+(-r*.5)+" Z",fill:"var(--season-color)",opacity:theme.motif==="tribute"?".35":".65"}));
    }
   }
  }
  sky.replaceChildren(art);
 }
 let current="";
 function update(){
  const t=nextHoliday();if(!t||current===t.key)return;current=t.key;
  scene.dataset.season=t.key;scene.dataset.seasonMotif=t.motif;
  scene.style.setProperty("--season-color",t.color);scene.style.setProperty("--season-secondary",t.secondary);
  badge.textContent=t.label+" · "+new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"short",day:"numeric"}).format(new Date(t.day));
  decorate(t);
 }
 update();setInterval(update,60000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)update();});
}
if(typeof document!=="undefined")mount();

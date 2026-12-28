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
 const next=events.filter(e=>e.day>=today).sort((a,b)=>a.day-b.day)[0];
 return next.key==="new-year"&&today<next.day?{...next,label:"New Year’s Eve",day:next.day-dayMs}:next;
}
function mount(){
 const scene=document.querySelector(".street-scene");if(!scene)return;
 const badge=document.createElement("div");badge.className="radio-season-badge";scene.append(badge);
 let current="";
 function update(){
  const t=nextHoliday();if(!t)return;
  const key=t.key+":"+t.label;if(current===key)return;current=key;
  scene.dataset.season=t.key;scene.style.setProperty("--season-color",t.color);scene.style.setProperty("--season-secondary",t.secondary);
  badge.textContent=t.label+" · "+new Intl.DateTimeFormat("en-US",{timeZone:"UTC",month:"short",day:"numeric"}).format(new Date(t.day));
 }
 update();setInterval(update,60000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)update();});
}
if(typeof document!=="undefined")mount();

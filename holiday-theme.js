/* Automatic U.S. holiday themes with reusable, credited Wikimedia GIF artwork. */
(function(){
 const now=new Date(),y=now.getFullYear();
 const scheduleMidnightRefresh=()=>{const next=new Date();next.setHours(24,0,2,0);window.setTimeout(()=>window.location.reload(),Math.max(1000,next.getTime()-Date.now()));};
 scheduleMidnightRefresh();
 const day=(date)=>new Date(date.getFullYear(),date.getMonth(),date.getDate());
 const nth=(year,month,weekday,n)=>{const first=new Date(year,month-1,1).getDay();return new Date(year,month-1,1+((weekday-first+7)%7)+(n-1)*7);};
 const last=(year,month,weekday)=>{const d=new Date(year,month,0),dayNo=d.getDate();return new Date(year,month-1,dayNo-((d.getDay()-weekday+7)%7));};
 const easter=(year)=>{const a=year%19,b=Math.floor(year/100),c=year%100,e=Math.floor(b/4),f=b%4,g=Math.floor((b+8)/25),h=(19*a+b-e-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*f+2*i-h-k)%7,n=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*n+114)/31),date=(h+l-7*n+114)%31+1;return new Date(year,month-1,date);};
 const events=[];
 const add=(year,month,date,key,label,lead=0,span=1)=>{const event=new Date(year,month-1,date);const startDate=new Date(event);startDate.setDate(startDate.getDate()-lead);const endDate=new Date(event);endDate.setDate(endDate.getDate()+span-1);events.push({key,label,start:startDate,end:endDate});};
 for(const year of [y,y+1]){
  add(year,12,31,"new-year","NEW YEAR’S EVE COUNTDOWN",0,3);
  add(year,1,nth(year,1,1,3).getDate(),"memorial","MARTIN LUTHER KING JR. DAY",7);
  add(year,2,nth(year,2,1,3).getDate(),"memorial","PRESIDENTS’ DAY",7);
  add(year,2,14,"valentines","VALENTINE’S DAY",7);
  add(year,3,17,"st-patricks","ST. PATRICK’S DAY",7);
  const eas=easter(year);add(year,eas.getMonth()+1,eas.getDate(),"easter","EASTER",7,2);
  add(year,5,last(year,5,1).getDate(),"memorial","MEMORIAL DAY",7);
  add(year,6,19,"independence","JUNETEENTH",7);
  add(year,7,4,"independence","INDEPENDENCE DAY",7);
  add(year,9,nth(year,9,1,1).getDate(),"labor","LABOR DAY",7);
  add(year,10,31,"halloween","HALLOWEEN",14);
  add(year,11,11,"memorial","VETERANS DAY",7);
  add(year,11,nth(year,11,4,4).getDate(),"thanksgiving","THANKSGIVING",10);
  add(year,12,25,"christmas","CHRISTMAS",14,1);
 }
 events.sort((a,b)=>a.start-b.start);
 const today=day(now);
 const holiday=events.find(event=>event.end>=today);
 const holidayArtwork={
  "christmas":{file:"Christmas_snow_animation.gif",page:"https://commons.wikimedia.org/wiki/File:Christmas_snow_animation.gif",credit:"Oxana59 · CC0"},
  "new-year":{file:"Happy_New_Year%21.gif",page:"https://commons.wikimedia.org/wiki/File:Happy_New_Year%21.gif",credit:"BFlores (WMF) · CC0"},
  "valentines":{file:"Beating_Heart.gif",page:"https://commons.wikimedia.org/wiki/File:Beating_Heart.gif",credit:"Mraid123 · CC BY-SA 4.0"},
  "st-patricks":{file:"Clover.gif",page:"https://commons.wikimedia.org/wiki/File:Clover.gif",credit:"Bautsch · CC0"},
  "easter":{file:"EasterCat.gif",page:"https://commons.wikimedia.org/wiki/File:EasterCat.gif",credit:"MarkBaluk · CC BY-SA 3.0"},
  "memorial":{file:"Flag-america-usa-12.gif",page:"https://commons.wikimedia.org/wiki/File:Flag-america-usa-12.gif",credit:"Michael N Gichuri · CC0"},
  "independence":{file:"Fogos_de_artif%C3%ADcio_-_Ano_novo_de_2024_em_Belford_Roxo_01-01-2024.gif",page:"https://commons.wikimedia.org/wiki/File:Fogos_de_artif%C3%ADcio_-_Ano_novo_de_2024_em_Belford_Roxo_01-01-2024.gif",credit:"Vitorperrut555 · CC BY 4.0"},
  "labor":{file:"Flag-america-usa-12.gif",page:"https://commons.wikimedia.org/wiki/File:Flag-america-usa-12.gif",credit:"Michael N Gichuri · CC0"},
  "halloween":{file:"Absurdopedia-pumpkin.gif",page:"https://commons.wikimedia.org/wiki/File:Absurdopedia-pumpkin.gif",credit:"Тэйтанка-птекила · CC BY-SA 3.0"},
  "thanksgiving":{file:"President_Bill_Clinton_pardons_the_Thanksgiving_Turkey.gif",page:"https://commons.wikimedia.org/wiki/File:President_Bill_Clinton_pardons_the_Thanksgiving_Turkey.gif",credit:"U.S. National Archives · public domain"}
 };
 if(!holiday)return;
 document.body.classList.add("holiday-theme","holiday-"+holiday.key);
 const scene=document.querySelector("#article-holiday-scene");
 if(scene){
  scene.replaceChildren();
  const motifs={
   "christmas":["🎁","❄️","🔔","🕯️","🌟"],
   "new-year":["✨","🎆","🥂","🎇","⭐"],
   "valentines":["💗","🌹","💞","💝","💕"],
   "st-patricks":["☘️","🍀","🌈","✨","☘️"],
   "easter":["🐣","🌷","🥚","🦋","🌼"],
   "memorial":["🇺🇸","⭐","🕊️","🌟","🇺🇸"],
   "independence":["🎆","🇺🇸","✨","🎇","⭐"],
   "labor":["🇺🇸","⭐","🛠️","✨","🇺🇸"],
   "halloween":["🎃","🦇","👻","🕸️","🕯️"],
   "thanksgiving":["🍂","🦃","🌾","🍁","🥧"]
  };
  const sceneItems=motifs[holiday.key]||["✨","🌟","🎉","🌟","✨"];
  const glow=document.createElement("span");glow.className="scene-glow";scene.appendChild(glow);
  sceneItems.forEach((symbol,index)=>{
   const motif=document.createElement("span");motif.className="scene-motif";motif.textContent=symbol;
   motif.style.setProperty("--float-time",(3.2+(index%3)*.8)+"s");
   motif.style.setProperty("--float-delay",(-index*.55)+"s");
   scene.appendChild(motif);
  });
  const caption=document.createElement("span");caption.className="scene-caption";
  caption.append(document.createTextNode(holiday.label));
  const sub=document.createElement("small");sub.textContent="585 NEWS · SEASONAL EDITION";caption.appendChild(sub);
  scene.appendChild(caption);scene.classList.add("active");
 }
 let decor=document.querySelector("#holiday-decor");
 if(!decor){const tagline=document.querySelector(".masthead .tagline");if(tagline){decor=document.createElement("div");decor.id="holiday-decor";decor.className="holiday-decor";decor.setAttribute("aria-label","Seasonal holiday theme");tagline.after(decor);}}
 if(decor){
  decor.classList.add("active");
  const frame=document.createElement("div");frame.className="holiday-art-frame";
  const img=document.createElement("img");img.className="holiday-art";
  const art=holidayArtwork[holiday.key];
  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  img.src=reducedMotion?"assets/holidays/"+holiday.key+".svg":"https://commons.wikimedia.org/wiki/Special:FilePath/"+art.file;
  img.alt=holiday.label+" animated holiday image";
  img.width=1200;img.height=260;img.decoding="async";img.fetchPriority="high";
  img.onerror=()=>{img.onerror=null;img.src="assets/holidays/"+holiday.key+".svg";img.alt=holiday.label+" original holiday artwork";frame.classList.add("holiday-art-fallback");};
  const greeting=document.createElement("span");greeting.className="holiday-greeting";greeting.textContent=holiday.label;
  const credit=document.createElement("a");credit.className="holiday-art-credit";credit.href=art.page;credit.target="_blank";credit.rel="noopener noreferrer";credit.textContent="IMAGE: "+art.credit+" · WIKIMEDIA COMMONS";
  if(holiday.key==="new-year"){
   const countdown=document.createElement("div");
   countdown.className="times-square-countdown";
   countdown.setAttribute("role","timer");
   countdown.setAttribute("aria-live","off");
   const heading=document.createElement("strong");
   heading.className="times-square-countdown-title";
   heading.textContent="BALL DROPS IN";
   const digits=document.createElement("div");
   digits.className="times-square-countdown-digits";
   const targetLabel=document.createElement("small");
   targetLabel.className="times-square-countdown-target";
   countdown.append(heading,digits,targetLabel);
   const renderCountdown=()=>{
    const current=Date.now();
    const currentYear=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric"}).format(new Date(current)));
    let targetYear=currentYear;
    let target=Date.UTC(targetYear,0,1,5,0,0);
    if(current>=target){targetYear+=1;target=Date.UTC(targetYear,0,1,5,0,0);}
    let remaining=Math.max(0,target-current);
    const days=Math.floor(remaining/86400000);remaining%=86400000;
    const hours=Math.floor(remaining/3600000);remaining%=3600000;
    const minutes=Math.floor(remaining/60000);remaining%=60000;
    const seconds=Math.floor(remaining/1000);
    const unit=(value,label)=>'<span><b>'+String(value).padStart(2,"0")+'</b><small>'+label+'</small></span>';
    digits.innerHTML=unit(days,"DAYS")+unit(hours,"HRS")+unit(minutes,"MIN")+unit(seconds,"SEC");
    targetLabel.textContent="JANUARY 1, "+targetYear+" · 12:00 AM EASTERN";
   };
   renderCountdown();
   window.setInterval(renderCountdown,1000);
   frame.classList.add("new-year-countdown-banner");
   const bannerEyebrow=document.createElement("span");
   bannerEyebrow.className="new-year-banner-eyebrow";
   bannerEyebrow.textContent="ROCHESTER · NEW YORK · TIMES SQUARE";
   const bannerTitle=document.createElement("strong");
   bannerTitle.className="new-year-banner-title";
   bannerTitle.textContent="NEW YEAR’S EVE";
   const bannerYear=document.createElement("span");
   bannerYear.className="new-year-banner-year";
   bannerYear.textContent="2027";
   const cameraWall=document.createElement("section");
   cameraWall.className="nye-camera-wall";
   cameraWall.setAttribute("aria-label","Live Rochester camera feeds");
   const cameraHeading=document.createElement("div");
   cameraHeading.className="nye-camera-heading";
   cameraHeading.textContent="LIVE AROUND ROCHESTER";
   cameraWall.appendChild(cameraHeading);
   const cameras=[
    {name:"MAIN ST · UNIVERSITY / INNER LOOP",embed:"https://livetrafficcam.com/embed/cam/6352429-main-st-at-university-inner-loop/",source:"https://livetrafficcam.com/cam/6352429-main-st-at-university-inner-loop/"},
    {name:"ST. PAUL ST · INNER LOOP",embed:"https://livetrafficcam.com/embed/cam/6351248-st-paul-st-at-inner-loop/",source:"https://livetrafficcam.com/cam/6351248-st-paul-st-at-inner-loop/"},
    {name:"WEST MAIN ST · SOUTH PLYMOUTH",embed:"https://livetrafficcam.com/embed/cam/6352433-west-main-st-at-south-plymouth-ave/",source:"https://livetrafficcam.com/cam/6352433-west-main-st-at-south-plymouth-ave/"},
    {name:"SOUTH AVE · BROAD ST",embed:"https://livetrafficcam.com/embed/cam/6352444-south-ave-at-broad-st/",source:"https://livetrafficcam.com/cam/6352444-south-ave-at-broad-st/"}
   ];
   cameras.forEach(camera=>{
    const tile=document.createElement("article");tile.className="nye-camera-tile";
    const title=document.createElement("div");title.className="nye-camera-label";title.textContent=camera.name;
    const frameBox=document.createElement("div");frameBox.className="nye-camera-frame";
    const iframe=document.createElement("iframe");iframe.src=camera.embed;iframe.title=camera.name+" live camera";iframe.loading="eager";iframe.referrerPolicy="strict-origin-when-cross-origin";iframe.allow="autoplay; fullscreen; picture-in-picture; encrypted-media";iframe.setAttribute("allowfullscreen","");
    frameBox.appendChild(iframe);
    const link=document.createElement("a");link.href=camera.source;link.target="_blank";link.rel="noopener noreferrer";link.textContent="OPEN LIVE CAMERA ↗";
    tile.append(title,frameBox,link);cameraWall.appendChild(tile);
   });
   frame.append(bannerEyebrow,bannerTitle,bannerYear,cameraWall,countdown,credit);
  }else{
   frame.append(img,greeting,credit);
  }
  decor.replaceChildren(frame);
 }
 if(holiday.key==="christmas"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
  const layer=document.createElement("div");layer.className="snow-layer";layer.setAttribute("aria-hidden","true");
  for(let j=0;j<30;j++){const flake=document.createElement("span");flake.className="snowflake";flake.textContent=j%4===0?"❄":"·";flake.style.setProperty("--x",((j*37)%100)+"%");flake.style.setProperty("--size",(8+(j%5)*3)+"px");flake.style.setProperty("--opacity",String(.25+(j%5)*.12));flake.style.setProperty("--duration",(10+(j%9)*2)+"s");flake.style.setProperty("--delay",(-j%13)+"s");flake.style.setProperty("--drift",((j%2?1:-1)*(10+(j%6)*9))+"px");layer.appendChild(flake);}
  document.body.appendChild(layer);
 }
 if(holiday.key==="new-year"){
  const target=document.querySelector("#nye-main-feature");
  const banner=decor&&decor.querySelector(".holiday-art-frame");
  if(target&&banner){
   target.hidden=false;
   target.appendChild(banner);
   target.classList.add("active");
   decor.classList.remove("active");
   decor.replaceChildren();
  }
 }
 document.documentElement.dataset.holiday=holiday.key;
})();
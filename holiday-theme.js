/* Automatic U.S. holiday themes with reusable, credited Wikimedia GIF artwork. */
(function(){
 const now=new Date(),y=now.getFullYear(),m=now.getMonth()+1,d=now.getDate();
 const nth=(month,weekday,n)=>{const first=new Date(y,month-1,1).getDay();return 1+(weekday-first+7)%7+(n-1)*7;};
 const last=(month,weekday)=>{const day=new Date(y,month,0).getDate();return day-((new Date(y,month-1,day).getDay()-weekday+7)%7);};
 const a=y%19,b=Math.floor(y/100),c=y%100,e=Math.floor(b/4),f=b%4,g=Math.floor((b+8)/25),h=(19*a+b-e-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*f+2*i-h-k)%7,n=Math.floor((a+11*h+22*l)/451);
 const em=Math.floor((h+l-7*n+114)/31),ed=(h+l-7*n+114)%31+1;
 const easterDiff=Math.round((new Date(y,m-1,d)-new Date(y,em-1,ed))/86400000);
 const holidayArtwork={
  "christmas":{file:"Christmas_snow_animation.gif",page:"https://commons.wikimedia.org/wiki/File:Christmas_snow_animation.gif",credit:"Oxana59 · CC0"},
  "new-year":{file:"Happy_New_Year%21.gif",page:"https://commons.wikimedia.org/wiki/File:Happy_New_Year%21.gif",credit:"BFlores (WMF) · CC0"},
  "valentines":{file:"%EC%82%AC%EB%9E%91.gif",page:"https://commons.wikimedia.org/wiki/File:%EC%82%AC%EB%9E%91.gif",credit:"sarang=사랑 · Public domain"},
  "st-patricks":{file:"Ireland_flag.gif",page:"https://commons.wikimedia.org/wiki/File:Ireland_flag.gif",credit:"DehMadLad1 · CC BY-SA 3.0"},
  "easter":{file:"EasterCat.gif",page:"https://commons.wikimedia.org/wiki/File:EasterCat.gif",credit:"MarkBaluk · CC BY-SA 3.0"},
  "memorial":{file:"Animated-Flag-USA.gif",page:"https://commons.wikimedia.org/wiki/File:Animated-Flag-USA.gif",credit:"Dave Johnston · reuse permitted"},
  "independence":{file:"Fogos_de_artif%C3%ADcio_-_Ano_novo_de_2024_em_Belford_Roxo_01-01-2024.gif",page:"https://commons.wikimedia.org/wiki/File:Fogos_de_artif%C3%ADcio_-_Ano_novo_de_2024_em_Belford_Roxo_01-01-2024.gif",credit:"Vitorperrut555 · CC BY 4.0"},
  "labor":{file:"Animated-Flag-USA.gif",page:"https://commons.wikimedia.org/wiki/File:Animated-Flag-USA.gif",credit:"Dave Johnston · reuse permitted"},
  "halloween":{file:"Absurdopedia-pumpkin.gif",page:"https://commons.wikimedia.org/wiki/File:Absurdopedia-pumpkin.gif",credit:"Тэйтанка-птекила · CC BY-SA 3.0"},
  "thanksgiving":{file:"President_Bill_Clinton_pardons_the_Thanksgiving_Turkey.gif",page:"https://commons.wikimedia.org/wiki/File:President_Bill_Clinton_pardons_the_Thanksgiving_Turkey.gif",credit:"U.S. National Archives · public domain"}
 };
 let holiday=null;
 if((m===12&&d>=31)||(m===1&&d<=2))holiday={key:"new-year",label:"HAPPY NEW YEAR"};
 else if(m===2&&d>=12&&d<=15)holiday={key:"valentines",label:"HAPPY VALENTINE’S DAY"};
 else if(m===3&&d>=15&&d<=18)holiday={key:"st-patricks",label:"HAPPY ST. PATRICK’S DAY"};
 else if(Math.abs(easterDiff)<=1)holiday={key:"easter",label:"HAPPY EASTER"};
 else if(m===5&&d>=last(5,1)-1&&d<=last(5,1))holiday={key:"memorial",label:"MEMORIAL DAY"};
 else if(m===7&&d>=3&&d<=5)holiday={key:"independence",label:"HAPPY INDEPENDENCE DAY"};
 else if(m===9&&d>=nth(9,1,1)-1&&d<=nth(9,1,1)+1)holiday={key:"labor",label:"LABOR DAY"};
 else if(m===10&&d>=25)holiday={key:"halloween",label:"HAPPY HALLOWEEN"};
 else if(m===11&&d>=nth(11,4,4)-1&&d<=nth(11,4,4)+2)holiday={key:"thanksgiving",label:"HAPPY THANKSGIVING"};
 else if(m===12&&d<=26)holiday={key:"christmas",label:"MERRY CHRISTMAS"};
 if(!holiday)return;
 document.body.classList.add("holiday-theme","holiday-"+holiday.key);
 const decor=document.querySelector("#holiday-decor");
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
  frame.append(img,greeting,credit);decor.replaceChildren(frame);
 }
 if(holiday.key==="christmas"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
  const layer=document.createElement("div");layer.className="snow-layer";layer.setAttribute("aria-hidden","true");
  for(let j=0;j<30;j++){const flake=document.createElement("span");flake.className="snowflake";flake.textContent=j%4===0?"❄":"·";flake.style.setProperty("--x",((j*37)%100)+"%");flake.style.setProperty("--size",(8+(j%5)*3)+"px");flake.style.setProperty("--opacity",String(.25+(j%5)*.12));flake.style.setProperty("--duration",(10+(j%9)*2)+"s");flake.style.setProperty("--delay",(-j%13)+"s");flake.style.setProperty("--drift",((j%2?1:-1)*(10+(j%6)*9))+"px");layer.appendChild(flake);}
  document.body.appendChild(layer);
 }
 document.documentElement.dataset.holiday=holiday.key;
})();
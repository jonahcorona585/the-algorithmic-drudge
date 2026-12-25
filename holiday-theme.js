/* Automatic U.S. holiday styling. Local browser calendar; decorative only. */
(function(){
 const now=new Date(),y=now.getFullYear(),m=now.getMonth()+1,d=now.getDate(),dow=now.getDay();
 const nth=(month,weekday,n)=>{const first=new Date(y,month-1,1).getDay();return 1+(weekday-first+7)%7+(n-1)*7;};
 const last=(month,weekday)=>{const day=new Date(y,month,0).getDate();return day-((new Date(y,month-1,day).getDay()-weekday+7)%7);};
 const a=y%19,b=Math.floor(y/100),c=y%100,e=Math.floor(b/4),f=b%4,g=Math.floor((b+8)/25),h=(19*a+b-e-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*f+2*i-h-k)%7,n=Math.floor((a+11*h+22*l)/451);
 const em=Math.floor((h+l-7*n+114)/31),ed=(h+l-7*n+114)%31+1;
 const easterDiff=Math.round((new Date(y,m-1,d)-new Date(y,em-1,ed))/86400000);
 let holiday=null;
 if((m===12&&d>=31)||(m===1&&d<=2))holiday={key:"new-year",label:"HAPPY NEW YEAR",icons:["✨","🎆","🥂"]};
 else if(m===2&&d>=12&&d<=15)holiday={key:"valentines",label:"HAPPY VALENTINE’S DAY",icons:["💗","💐","💌"]};
 else if(m===3&&d>=15&&d<=18)holiday={key:"st-patricks",label:"HAPPY ST. PATRICK’S DAY",icons:["☘️","🍀","🌈"]};
 else if(Math.abs(easterDiff)<=1)holiday={key:"easter",label:"HAPPY EASTER",icons:["🐣","🌷","🥚"]};
 else if(m===5&&d>=last(5,1)-1&&d<=last(5,1))holiday={key:"memorial",label:"MEMORIAL DAY",icons:["🇺🇸","⭐","🇺🇸"]};
 else if(m===7&&d>=3&&d<=5)holiday={key:"independence",label:"HAPPY INDEPENDENCE DAY",icons:["🇺🇸","🎆","⭐"]};
 else if(m===9&&d>=nth(9,1,1)-1&&d<=nth(9,1,1)+1)holiday={key:"labor",label:"LABOR DAY",icons:["🇺🇸","⚙️","⭐"]};
 else if(m===10&&d>=25)holiday={key:"halloween",label:"HAPPY HALLOWEEN",icons:["🎃","🦇","🕸️"]};
 else if(m===11&&d>=nth(11,4,4)-1&&d<=nth(11,4,4)+2)holiday={key:"thanksgiving",label:"HAPPY THANKSGIVING",icons:["🦃","🍂","🌽"]};
 else if(m===12&&d<=26)holiday={key:"christmas",label:"MERRY CHRISTMAS",icons:["🎄","🎁","🎄"]};
 if(!holiday)return;
 document.body.classList.add("holiday-theme","holiday-"+holiday.key);
 const decor=document.querySelector("#holiday-decor");
 if(decor){
  decor.classList.add("active");
  decor.innerHTML=holiday.key==="christmas"
   ?'<span class="holiday-icon">🎄</span><span class="holiday-wreath">🎀</span><span class="holiday-greeting">MERRY CHRISTMAS</span><span class="holiday-wreath">🎀</span><span class="holiday-icon">🎄</span>'
   :holiday.icons.map((v,j)=>'<span class="holiday-icon">'+v+'</span>'+(j===0?'<span class="holiday-greeting">'+holiday.label+'</span>':"")).join("");
 }
 if(holiday.key==="christmas"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
  const layer=document.createElement("div");layer.className="snow-layer";layer.setAttribute("aria-hidden","true");
  for(let j=0;j<30;j++){const flake=document.createElement("span");flake.className="snowflake";flake.textContent=j%4===0?"❄":"·";flake.style.setProperty("--x",((j*37)%100)+"%");flake.style.setProperty("--size",(8+(j%5)*3)+"px");flake.style.setProperty("--opacity",String(.25+(j%5)*.12));flake.style.setProperty("--duration",(10+(j%9)*2)+"s");flake.style.setProperty("--delay",(-j%13)+"s");flake.style.setProperty("--drift",((j%2?1:-1)*(10+(j%6)*9))+"px");layer.appendChild(flake);}
  document.body.appendChild(layer);
 }
 document.documentElement.dataset.holiday=holiday.key;
})();
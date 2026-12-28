(()=> {
 const bus=document.querySelector(".scene-bus"),hold=document.getElementById("bus-hold"),next=document.getElementById("bus-next"),status=document.getElementById("bus-status"),sign=document.querySelector(".bus-destination");
 if(!bus||!hold||!next)return;
 const routes=[["22","LAKE","Lake"],["1","ST PAUL","St. Paul"],["2","N CLINTON","North Clinton"],["10","PARK","Park"],["23","AIRPORT","West Ave / Airport"]];
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 let index=0,held=false,lastPhase="";
 function route(){const [number,display]=routes[index];sign.textContent=number+" "+display;lastPhase="";update();}
 function update(){
  const anim=bus.getAnimations().find(a=>a.animationName==="bus-arrival"),sec=Number(anim?.currentTime||0)/1000%60;
  const phase=reduced.matches?"At bay":held?"Held at bay":sec<9?"Arriving":sec<46.2?"At bay":"Departing";
  if(phase!==lastPhase){lastPhase=phase;status.textContent="Route "+routes[index][0]+" · "+routes[index][2]+" · "+phase;}
 }
 function advance(){index=(index+1)%routes.length;route();}
 bus.addEventListener("animationiteration",advance);
 hold.addEventListener("click",()=>{held=!held;bus.style.animationPlayState=held?"paused":"running";hold.textContent=held?"Release bus":"Hold bus";hold.setAttribute("aria-pressed",String(held));update();});
 next.addEventListener("click",()=>{advance();const a=bus.getAnimations().find(x=>x.animationName==="bus-arrival");if(a)a.currentTime=held?10000:0;});
 function motion(){hold.hidden=reduced.matches;if(reduced.matches){held=false;bus.style.animationPlayState="running";}update();}
 reduced.addEventListener?.("change",motion);route();motion();
 setInterval(()=>{if(!document.hidden)update();},1000);
})();
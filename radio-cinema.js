/* Decorative doors follow the same clock as the train's motion. */
(()=> {
 const train=document.getElementById("radio-train");if(!train)return;
 const doors=[{x:.071,y:.285,w:.085,h:.435},{x:.457,y:.285,w:.086,h:.435},{x:.836,y:.285,w:.085,h:.435}];
 for(const d of doors){
  const box=document.createElement("div");box.className="cinema-door";box.setAttribute("aria-hidden","true");
  Object.assign(box.style,{left:d.x*100+"%",top:d.y*100+"%",width:d.w*100+"%",height:d.h*100+"%"});
  for(const side of ["left","right"]){
   const panel=document.createElement("div");panel.className="cinema-door-panel "+side;
   const x=d.x+(side==="right"?d.w/2:0),w=d.w/2;
   panel.style.backgroundSize=(100/w)+"% "+(100/d.h)+"%";
   panel.style.backgroundPosition=(100*x/(1-w))+"% "+(100*d.y/(1-d.h))+"%";
   box.append(panel);
  }
  train.append(box);
 }
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 function updateDoors(){
  const animation=train.getAnimations().find(a=>a.animationName==="cinema-route");
  const ms=Number(animation?.currentTime??0)%60000;
  train.classList.toggle("cinema-doors-open",!reduced.matches&&ms>=8000&&ms<48000);
 }
 updateDoors();setInterval(updateDoors,160);
})();

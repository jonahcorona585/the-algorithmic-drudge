/* Optional Google Places integration. No requests are made without an explicitly configured key. */
(()=> {
 const box=document.getElementById("noonans-photos");
 if(!box)return;
 const key=document.querySelector('meta[name="noonans-places-key"]')?.content||"";
 const maps="https://www.google.com/maps/search/?api=1&query=Noonans+Bar+and+Grill+3170+Lake+Ave+Rochester+NY";
 if(!key)return;
 const image=box.querySelector("img"),credit=box.querySelector(".photo-credit"),source=box.querySelector(".photo-source"),toggle=box.querySelector(".photo-toggle"),next=box.querySelector(".photo-next");
 let photos=[],index=-1,timer=null,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches,hover=false,focused=false;
 function stop(){clearInterval(timer);timer=null;}
 function schedule(){stop();toggle.textContent=playing?"Pause":"Play";toggle.setAttribute("aria-label",playing?"Pause photo rotation":"Play photo rotation");if(playing&&!hover&&!focused&&!document.hidden&&photos.length>1)timer=setInterval(advance,6500);}
 function advance(){
  if(!photos.length)return;
  index=photos.length===1?0:(index+1+Math.floor(Math.random()*(photos.length-1)))%photos.length;
  const p=photos[index];image.src=p.getURI({maxWidth:640,maxHeight:420});image.alt="Noonans Bar and Grill, Rochester, photo "+(index+1);
  credit.replaceChildren();
  for(const a of p.authorAttributions||[]){
   const el=document.createElement(a.uri?"a":"span");el.textContent=a.displayName||"Photo contributor";
   if(a.uri){el.href=a.uri;el.target="_blank";el.rel="noopener noreferrer";}credit.append(el," ");
  }
  source.href=p.googleMapsURI||maps;
  const poster=document.querySelector(".noonans-poster .poster-house-link");
  if(poster){poster.style.backgroundImage='linear-gradient(#10201b66,#10201bcc),url('+JSON.stringify(image.src)+')';poster.style.backgroundSize="cover";poster.style.backgroundPosition="center";}
 }
 toggle.onclick=()=>{playing=!playing;schedule();};
 next.onclick=()=>{advance();schedule();};
 box.addEventListener("mouseenter",()=>{hover=true;stop();});
 box.addEventListener("mouseleave",()=>{hover=false;schedule();});
 box.addEventListener("focusin",()=>{focused=true;stop();});
 box.addEventListener("focusout",e=>{if(!box.contains(e.relatedTarget)){focused=false;schedule();}});
 document.addEventListener("visibilitychange",schedule);
 window.initNoonansPlaces=async()=>{
  try{
   const {Place}=await google.maps.importLibrary("places");
   const {places}=await Place.searchByText({textQuery:"Noonans Bar and Grill 3170 Lake Ave Rochester NY",fields:["displayName","formattedAddress","photos"],maxResultCount:5});
   const place=places.find(p=>/noonans/i.test(p.displayName||"")&&/3170\s+Lake\s+(Ave|Avenue)/i.test(p.formattedAddress||"")&&/Rochester/i.test(p.formattedAddress||""));
   photos=place?.photos||[];if(!photos.length)return;
   box.hidden=false;advance();schedule();
   if(photos.length<2){toggle.hidden=true;next.hidden=true;}
  }catch(e){console.warn("Noonans photos unavailable",e);}
 };
 const script=document.createElement("script");script.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(key)+"&v=weekly&loading=async&callback=initNoonansPlaces";script.async=true;document.head.append(script);
})();

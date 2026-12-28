(()=> {
 const root=document.getElementById("noonans-feature");
 if(!root)return;
 const image=root.querySelector(".noonans-viewer img"),caption=root.querySelector(".noonans-viewer figcaption"),next=root.querySelector(".noonans-next"),toggle=root.querySelector(".noonans-toggle");
 const artwork=[
  {src:"noonans-night.webp",caption:"Illustrative bar artwork"},
  {src:"noonans-food.webp",caption:"Illustrative food artwork"}
 ];
 const maps="https://www.google.com/maps/search/?api=1&query=Noonans+Bar+and+Grill+3170+Lake+Ave+Rochester+NY";
 let slides=artwork,index=0,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches,timer;
 function show(){
  const slide=slides[index];image.src=slide.src;image.alt=slide.alt||slide.caption;
  caption.replaceChildren(document.createTextNode(slide.caption));
  if(slide.credit){const a=document.createElement("a");a.href=slide.credit.uri||maps;a.target="_blank";a.rel="noopener noreferrer";a.textContent=" "+slide.credit.name;caption.append(a);}
  root.querySelector(".noonans-count").textContent=(index+1)+" / "+slides.length;
 }
 function advance(){if(slides.length>1){index=(index+1+Math.floor(Math.random()*(slides.length-1)))%slides.length;show();}}
 function schedule(){clearInterval(timer);toggle.textContent=playing?"Pause":"Play";toggle.setAttribute("aria-label",playing?"Pause photo rotation":"Play photo rotation");if(playing&&!document.hidden&&slides.length>1)timer=setInterval(()=>{if(root.open)advance();},6500);}
 next.onclick=()=>{advance();schedule();};toggle.onclick=()=>{playing=!playing;schedule();};
 document.addEventListener("visibilitychange",schedule);show();schedule();
 const key=document.querySelector('meta[name="noonans-places-key"]')?.content;
 if(!key)return;
 window.initNoonansPlaces=async()=>{
  try{
   const {Place}=await google.maps.importLibrary("places");
   const {places}=await Place.searchByText({textQuery:"Noonans Bar and Grill 3170 Lake Ave Rochester NY",fields:["displayName","formattedAddress","photos"],maxResultCount:5});
   const place=places.find(p=>/noonans/i.test(p.displayName||"")&&/3170\s+Lake\s+(Ave|Avenue)/i.test(p.formattedAddress||"")&&/Rochester/i.test(p.formattedAddress||""));
   if(!place?.photos?.length)return;
   slides=place.photos.map(p=>({src:p.getURI({maxWidth:1000,maxHeight:650}),caption:"Google Maps venue photo",credit:{name:(p.authorAttributions||[]).map(a=>a.displayName).join(", ")||"Google Maps",uri:p.authorAttributions?.[0]?.uri||maps}}));
   index=0;show();schedule();
  }catch(e){console.warn("Venue photos unavailable",e);}
 };
 const script=document.createElement("script");script.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(key)+"&v=weekly&loading=async&callback=initNoonansPlaces";script.async=true;document.head.append(script);
})();

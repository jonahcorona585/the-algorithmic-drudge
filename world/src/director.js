import {inPolygon,segmentDistance} from "./camera-views.js";
// The director follows fictional simulation residents only.
export function safeCameraPoint(x,z,y,buildings,margin=.4){
 return !buildings.some(b=>{
  if(y>b.base+b.h+.5)return false;
  const [x0,x1,z0,z1]=b.bounds;
  if(x<x0-margin||x>x1+margin||z<z0-margin||z>z1+margin)return false;
  return inPolygon(x,z,b.poly)||b.poly.some((p,i)=>segmentDistance(x,z,p,b.poly[(i+1)%b.poly.length])<margin);
 });
}
export function directorOffset(at,yaw,buildings,terrain,shot=0,distance=5.5){
 const angles=[-.65,.72,-1.65,1.65,2.5,0],base=angles[shot%angles.length];
 for(const turn of [0,.7,-.7,1.4,-1.4,Math.PI]){
  const a=yaw+base+turn;
  for(const d of [distance,distance*.78,distance*.53,1.5]){
   const x=at.x+Math.sin(a)*d,z=at.z+Math.cos(a)*d,y=Math.max(at.y+2.2,terrain.height(x,z)+1.8);
   let clear=true;
   for(let t=.2;t<=1.01;t+=.2){
    const xx=at.x+(x-at.x)*t,zz=at.z+(z-at.z)*t,yy=at.y+1.5+(y-at.y-1.5)*t;
    if(!safeCameraPoint(xx,zz,yy,buildings)){clear=false;break;}
   }
   if(clear)return [x,y,z];
  }
 }
 return [at.x,at.y+2.5,at.z];
}
export function nextResident(residents,previous,random=Math.random){
 const choices=residents.filter(p=>p!==previous);
 return choices.length?choices[Math.min(choices.length-1,Math.floor(random()*choices.length))]:residents[0]||null;
}

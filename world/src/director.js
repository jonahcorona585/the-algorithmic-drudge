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

// Check the whole eye-to-player corridor. Camera positions alone can be clear
// while a facade stands between the viewer and the player.
export function followPathClear(at,eye,buildings,terrain){
 const [x,y,z]=eye,tx=at.x,ty=at.y+1.05,tz=at.z;
 const minX=Math.min(tx,x)-.2,maxX=Math.max(tx,x)+.2;
 const minZ=Math.min(tz,z)-.2,maxZ=Math.max(tz,z)+.2;
 const nearby=buildings.filter(b=>{
  const [x0,x1,z0,z1]=b.bounds;
  return x1>=minX&&x0<=maxX&&z1>=minZ&&z0<=maxZ;
 });
 const steps=Math.max(3,Math.ceil(Math.hypot(x-tx,z-tz)/.22));
 for(let i=1;i<=steps;i++){
  const t=i/steps,px=tx+(x-tx)*t,py=ty+(y-ty)*t,pz=tz+(z-tz)*t;
  if(py<terrain.height(px,pz)+.22)return false;
  if(nearby.some(b=>{
   const [x0,x1,z0,z1]=b.bounds,m=.18;
   if(py>b.base+b.h+.15||px<x0-m||px>x1+m||pz<z0-m||pz>z1+m)return false;
   return inPolygon(px,pz,b.poly)||b.poly.some((p,j)=>segmentDistance(px,pz,p,b.poly[(j+1)%b.poly.length])<m);
  }))return false;
 }
 return true;
}
export function followOffset(at,yaw,buildings,terrain){
 for(const d of [3.6,2.8,2.1,1.5,1.05])
 for(const turn of [0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI])
 for(const height of [1.8,1.4,2.35]){
  const a=yaw-.65+turn,x=at.x+Math.sin(a)*d,z=at.z+Math.cos(a)*d;
  const eye=[x,Math.max(at.y+height,terrain.height(x,z)+.8),z];
  if(followPathClear(at,eye,buildings,terrain))return eye;
 }
 return [at.x,at.y+1.65,at.z];
}

import {inPolygon,segmentDistance} from "./camera-views.js";
// Spatial index shared by route planning and the rendered city.
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function crosses(a,b,c,d){
 const p=cross(a,b,c),q=cross(a,b,d),r=cross(c,d,a),s=cross(c,d,b);
 return p*q<0&&r*s<0;
}
function nearSegments(a,b,c,d,r){
 return crosses(a,b,c,d)||segmentDistance(a[0],a[1],c,d)<=r||segmentDistance(b[0],b[1],c,d)<=r||
  segmentDistance(c[0],c[1],a,b)<=r||segmentDistance(d[0],d[1],a,b)<=r;
}
export function makeWorldCollision(data,terrain,trees=[],props=[]){
 const cell=32,grid=new Map(),key=(x,z)=>x+":"+z;
 function insert(item,b){
  for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[1]/cell);x++)
   for(let z=Math.floor(b[2]/cell);z<=Math.floor(b[3]/cell);z++){
    const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item);
   }
 }
 function polygon(poly,water=false){
  if(poly.length<3)return;
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
  insert({poly,water},[Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)]);
 }
 for(const [p] of data.buildings)polygon(p);
 for(const [kind,p] of data.areas)if(kind==="water")polygon(p,true);
 for(const [x,z,r=.36] of [...trees,...props]){
  insert({x,z,r},[x-r,x+r,z-r,z+r]);
 }
 function clear(a,b,r=.75){
  const A=[a.x,a.z],B=[b.x,b.z],visited=new Set();
  for(let x=Math.floor((Math.min(a.x,b.x)-r)/cell);x<=Math.floor((Math.max(a.x,b.x)+r)/cell);x++)
   for(let z=Math.floor((Math.min(a.z,b.z)-r)/cell);z<=Math.floor((Math.max(a.z,b.z)+r)/cell);z++){
    for(const o of grid.get(key(x,z))||[]){
     if(visited.has(o))continue;visited.add(o);
     if(o.water){
      // Only mapped elevated bridge decks can cross water.
      if([a,b].every(p=>Number.isFinite(p.y)&&p.y-terrain.height(p.x,p.z)>.39))continue;
     }
     if(o.poly){
      if(inPolygon(a.x,a.z,o.poly)||inPolygon(b.x,b.z,o.poly))return false;
      for(let i=0;i<o.poly.length;i++)if(nearSegments(A,B,o.poly[i],o.poly[(i+1)%o.poly.length],r))return false;
     }else if(segmentDistance(o.x,o.z,A,B)<=r+o.r)return false;
    }
   }
  return true;
 }
 return {clear};
}

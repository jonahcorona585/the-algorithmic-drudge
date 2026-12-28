// USGS elevation in meters relative to the local 150 m datum.
export function createTerrain(data){
 const [x0,x1,z0,z1]=data.bounds,w=data.width,h=data.height,a=data.decimeters;
 function height(x,z){
  const u=Math.max(0,Math.min(w-1,(x-x0)/(x1-x0)*(w-1))),v=Math.max(0,Math.min(h-1,(z-z0)/(z1-z0)*(h-1)));
  const i=Math.min(w-2,Math.floor(u)),j=Math.min(h-2,Math.floor(v)),s=u-i,t=v-j,k=j*w+i;
  // Match the two triangles used by the terrain mesh exactly.
  return (s+t<=1 ? a[k]*(1-s-t)+a[k+1]*s+a[k+w]*t
                    : a[k+w+1]*(s+t-1)+a[k+w]*(1-s)+a[k+1]*(1-t))/10;
 }
 return {height,bounds:data.bounds,width:w,rows:h};
}
export const flatTerrain={height:()=>0,bounds:[-610,610,-715,715],width:97,rows:113};
export function roadProfile(pts,bridge,terrain=flatTerrain){
 const lengths=[0];for(let i=1;i<pts.length;i++)lengths.push(lengths[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 const total=lengths.at(-1)||1,first=terrain.height(pts[0][0],pts[0][1]),last=terrain.height(pts.at(-1)[0],pts.at(-1)[1]);
 return (x,z,segment,t)=>{
  const ground=terrain.height(x,z);
  if(!bridge)return ground;
  const k=Math.max(0,Math.min(1,(lengths[segment]+t*(lengths[segment+1]-lengths[segment]))/total));
  return Math.max(ground,first*(1-k)+last*k+.38*Math.sin(Math.PI*k));
 };
}

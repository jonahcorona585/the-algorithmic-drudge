// Camera presets use world meters. Bearings are measured clockwise from north.
export const cameraViews=[
 {id:"skyline",group:"Skyline",label:"Downtown skyline · southeast",landmark:"downtown",angle:135,distance:235,elevation:145,height:14},
 {id:"skyline-nw",group:"Skyline",label:"Downtown skyline · northwest",landmark:"downtown",angle:315,distance:230,elevation:120,height:17},
 {id:"river",group:"River & parks",label:"Genesee River · riverbank",landmark:"river",angle:110,distance:75,elevation:7,height:2},
 {id:"river-bridge",group:"River & parks",label:"Genesee River · elevated view",landmark:"river",angle:205,distance:110,elevation:48,height:2},
 {id:"highfalls",group:"River & parks",label:"High Falls · overlook",landmark:"highfalls",angle:225,distance:78,elevation:19,height:5},
 {id:"mlk",group:"River & parks",label:"MLK Park · ground view",landmark:"mlk",angle:160,distance:44,elevation:3,height:2},
 {id:"cityhall",group:"Landmarks",label:"City Hall · street view",landmark:"cityhall",building:"Rochester City Hall",angle:125,distance:62,elevation:5,height:9},
 {id:"times",group:"Landmarks",label:"Times Square · street view",landmark:"times",building:"Times Square Building",angle:155,distance:68,elevation:7,height:18},
 {id:"sibley",group:"Landmarks",label:"Sibley Square · street view",landmark:"sibley",building:"Sibley Square",angle:225,distance:65,elevation:6,height:17},
 {id:"metropolitan",group:"Landmarks",label:"The Metropolitan · street view",landmark:"downtown",building:"The Metropolitan",angle:195,distance:92,elevation:8,height:38},
 {id:"legacy",group:"Landmarks",label:"Legacy Tower · street view",landmark:"legacy",building:"Legacy Tower",angle:240,distance:85,elevation:8,height:31},
 {id:"xerox",group:"Landmarks",label:"Xerox Tower · street view",landmark:"xerox",building:"Xerox Tower",angle:215,distance:120,elevation:9,height:56},
 {id:"convention",group:"Landmarks",label:"Riverside Convention Center",landmark:"river",point:[189,82],angle:270,distance:58,elevation:7,height:6}
];
export function inPolygon(x,z,p){
 let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }return inside;
}
export function segmentDistance(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}
function centroid(p){return [p.reduce((s,a)=>s+a[0],0)/p.length,p.reduce((s,a)=>s+a[1],0)/p.length];}
function cross(a,b,c,d){
 const ux=b[0]-a[0],uz=b[1]-a[1],vx=d[0]-c[0],vz=d[1]-c[1],den=ux*vz-uz*vx;
 if(Math.abs(den)<1e-8)return null;
 const t=((c[0]-a[0])*vz-(c[1]-a[1])*vx)/den,s=((c[0]-a[0])*uz-(c[1]-a[1])*ux)/den;
 return t>=0&&t<=1&&s>=0&&s<=1?t:null;
}
export function prepareCameraMap(data,terrain){
 return (data?.buildings||[]).map(([poly,h,,name])=>{
  const c=centroid(poly);return {poly,h,name,c,base:terrain.height(...c),
   bounds:[Math.min(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[0])),Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[1]))]};
 });
}
export function resolveCamera(view,landmarks,buildings,terrain){
 const l=landmarks[view.landmark],named=buildings.find(b=>b.name===view.building&&view.building);
 const target=view.point||named?.c||[(l.lon+77.6115)*111320*Math.cos(43.1565*Math.PI/180),(43.1565-l.lat)*110540];
 const ty=terrain.height(...target)+(view.height||2);
 let best=null;
 for(const da of [0,18,-18,36,-36,60,-60,90,-90,150,180])
 for(const factor of [1,.78,1.25,1.55])
 for(const lift of [0,12,30,65]){
  const a=(view.angle+da)*Math.PI/180,d=view.distance*factor,x=target[0]+Math.sin(a)*d,z=target[1]-Math.cos(a)*d;
  const y=terrain.height(x,z)+view.elevation+lift;
  let blocked=0,invalid=false;
  for(const b of buildings){
   const [x0,x1,z0,z1]=b.bounds;
   if(x>=x0-1&&x<=x1+1&&z>=z0-1&&z<=z1+1){
    if(y<b.base+b.h+1&&(inPolygon(x,z,b.poly)||b.poly.some((p,i)=>segmentDistance(x,z,p,b.poly[(i+1)%b.poly.length])<1))){invalid=true;break;}
   }
   if(b===named)continue;
   if(Math.max(x,target[0])<x0||Math.min(x,target[0])>x1||Math.max(z,target[1])<z0||Math.min(z,target[1])>z1)continue;
   for(let i=0;i<b.poly.length;i++){
    const t=cross([x,z],target,b.poly[i],b.poly[(i+1)%b.poly.length]);
    if(t!==null&&t>.01&&t<.97&&y+(ty-y)*t<b.base+b.h+.6){blocked++;break;}
   }
  }
  if(invalid)continue;
  if((view.elevation<25)&&(x< -620||x>620||z< -715||z>715))continue;
  let terrainBlocked=0;for(let j=1;j<8;j++){const t=j/8,xx=x+(target[0]-x)*t,zz=z+(target[1]-z)*t;if(y+(ty-y)*t<terrain.height(xx,zz)+.3)terrainBlocked++;}
  const score=blocked*1000+terrainBlocked*250+Math.abs(da)*.7+Math.abs(factor-1)*30+lift*.55;
  if(!best||score<best.score)best={score,eye:[x,y,z],target:[target[0],ty,target[1]]};
 }
 return best||{eye:[target[0]+view.distance,ty+view.elevation,target[1]+view.distance],target:[target[0],ty,target[1]]};
}

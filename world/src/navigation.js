import {flatTerrain,roadProfile} from "./terrain.js";
// Navigation follows mapped pedestrian paths and the sidewalks of walkable streets.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const smooth=x=>x*x*(3-2*x);
export function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h;}
export function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const foot=new Set(["footway","path","pedestrian","steps","cycleway"]);
const noWalk=new Set(["primary_link","secondary_link","busway"]);
export function makeGraph(roads,terrain=flatTerrain,collision=null){
 const nodes=[], shared=new Map();
 function add(x,z,y=terrain.height(x,z)+.20){const n={x,y,z,links:[]};nodes.push(n);return nodes.length-1;}
 function link(a,b){if(a===b)return;const A=nodes[a],B=nodes[b],d=Math.hypot(A.x-B.x,A.z-B.z);if(d<.08||collision&&!collision.clear(A,B))return;A.links.push([b,d]);B.links.push([a,d]);}
 for(const [wayId,[type,width,pts,bridge]] of roads.entries()){
  if(noWalk.has(type)||pts.length<2)continue;
  const profile=roadProfile(pts,bridge,terrain);
  const isFoot=foot.has(type), sides=isFoot?[0]:[-1,1];
  for(const side of sides){
   let prev=-1;
   for(let i=0;i<pts.length;i++){
    const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    let dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
    const off=side*(width/2+1.05);
    const x=p[0]-dz/len*off,z=p[1]+dx/len*off;
    if(Math.abs(x)>608||Math.abs(z)>713){prev=-1;continue;}
    const id=add(x,z,profile(x,z,Math.min(i,pts.length-2),i===pts.length-1?1:0)+.33);
    if(prev>=0){
     const A=nodes[prev],B=nodes[id],count=Math.ceil(Math.hypot(B.x-A.x,B.z-A.z)/5);
     let last=prev;
     for(let j=1;j<count;j++){
      const t=j/count,next=add(A.x+(B.x-A.x)*t,A.z+(B.z-A.z)*t,A.y+(B.y-A.y)*t);link(last,next);last=next;
     }
     link(last,id);
    }
    prev=id;
    // Connect paths and street corners at the same mapped junction.
    if(!shared.has(p[2]))shared.set(p[2],[]);
    shared.get(p[2]).push({id,side,type,wayId,degree:i===0||i===pts.length-1?1:2});
   }
  }
 }
 for(const group of shared.values()){
  const ways=new Map();for(const g of group)ways.set(g.wayId,g.degree);
  const junction=[...ways.values()].reduce((a,b)=>a+b,0)>=3;
  for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
   const a=group[i],b=group[j];
   const A=nodes[a.id],B=nodes[b.id];
   if(a.wayId===b.wayId)continue;
   const d=Math.hypot(A.x-B.x,A.z-B.z);
   if(d<(junction||foot.has(a.type)||foot.has(b.type)?17:4.5))link(a.id,b.id);
  }
 }
 // Ignore isolated fragments when selecting a starting point.
 const seen=new Set();
 for(let i=0;i<nodes.length;i++){
  if(seen.has(i))continue;
  const stack=[i],component=[];let length=0;seen.add(i);
  while(stack.length){
   const n=stack.pop();component.push(n);
   for(const [j,d] of nodes[n].links){length+=d/2;if(!seen.has(j)){seen.add(j);stack.push(j);}}
  }
  for(const n of component)nodes[n].componentLength=length;
 }
 nodes.collision=collision;return nodes;
}
export function routeNear(graph,x,z,seed){
 const rng=random(seed);
 const near=[];
 for(let i=0;i<graph.length;i++){
  const n=graph[i];if(!n.links.length||n.componentLength<40)continue;
  const d=Math.hypot(n.x-x,n.z-z);
  if(near.length>=8&&d>=near[near.length-1][1])continue;
  near.push([i,d]);near.sort((a,b)=>a[1]-b[1]);if(near.length>8)near.pop();
 }
 if(!near.length)return [];
 let current=near[Math.min(near.length-1,Math.floor(rng()*Math.min(8,near.length)))][0];
 const path=[current];let distance=0;
 for(let step=0;step<160&&distance<48+rng()*25;step++){
  let links=graph[current].links.filter(([n,d])=>d>.08&&n!==path[path.length-2]);
  if(!links.length)links=graph[current].links.filter(([,d])=>d>.08);
  if(!links.length)break;
  if(path.length>1&&links.length>1){
   const a=graph[path[path.length-2]],b=graph[current],dx=b.x-a.x,dz=b.z-a.z;
   // Prefer continuing along the pavement over doubling back at junctions.
   links=links.map(l=>[l,Math.max(.05,1+(dx*(graph[l[0]].x-b.x)+dz*(graph[l[0]].z-b.z))/((Math.hypot(dx,dz)*l[1])||1))**2]);
   const sum=links.reduce((n,v)=>n+v[1],0);let pick=rng()*sum,chosen=links[0][0];
   for(const [l,w] of links){pick-=w;if(pick<=0){chosen=l;break;}}
   const [next,d]=chosen;path.push(next);current=next;distance+=d;
  }else{
   const [next,d]=links[Math.floor(rng()*links.length)];path.push(next);current=next;distance+=d;
  }
 }
 // Out and back, with a smooth stop at each end.
 // Round mapped corners before measuring distance so the body can turn continuously.
 const raw=path.map(i=>({x:graph[i].x,y:graph[i].y,z:graph[i].z})),out=[raw[0]];
 for(let i=1;i<raw.length-1;i++){
  const a=raw[i-1],b=raw[i],c=raw[i+1],la=Math.hypot(b.x-a.x,b.z-a.z),lb=Math.hypot(c.x-b.x,c.z-b.z);
  if(la<.03||lb<.03)continue;
  const dot=((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(la*lb);
  if(dot>.995||dot<-.92){out.push(b);continue;}
  const r=Math.min(1.5,la*.32,lb*.32);
  const A={x:b.x+(a.x-b.x)*r/la,y:b.y+(a.y-b.y)*r/la,z:b.z+(a.z-b.z)*r/la},B={x:b.x+(c.x-b.x)*r/lb,y:b.y+(c.y-b.y)*r/lb,z:b.z+(c.z-b.z)*r/lb};
  out.push(A);
  for(let j=1;j<=4;j++){const t=j/4,u=1-t;out.push({x:u*u*A.x+2*u*t*b.x+t*t*B.x,y:u*u*A.y+2*u*t*b.y+t*t*B.y,z:u*u*A.z+2*u*t*b.z+t*t*B.z});}
 }
 if(raw.length>1)out.push(raw[raw.length-1]);
 // Corner smoothing must not cut through a building, trunk or water edge.
 const rounded=graph.collision&&out.some((p,i)=>i>0&&!graph.collision.clear(out[i-1],p))?raw:out;
 const points=rounded.concat(rounded.slice(0,-1).reverse());
 const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
 return {points,lengths,total:lengths[lengths.length-1]||0};
}
export function sampleRoute(route,d){
 if(!route?.total)return {x:route?.points?.[0]?.x||0,z:route?.points?.[0]?.z||0,yaw:0};
 d=((d%route.total)+route.total)%route.total;
 const {points:p,lengths:l}=route;let lo=0,hi=l.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(l[m]<=d)lo=m;else hi=m;}
 const a=p[lo],b=p[hi],len=l[hi]-l[lo]||1,t=(d-l[lo])/len;
 let yaw=Math.atan2(b.x-a.x,b.z-a.z);
 // Blend heading over the approach and departure at mapped corners.
 const blend=(from,to,k)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*k;
 const span=Math.min(1.35,len*.42);
 if(d-l[lo]<span){
  const prev=lo>0?p[lo-1]:p[p.length-2],angle=Math.atan2(a.x-prev.x,a.z-prev.z);
  const delta=Math.atan2(Math.sin(yaw-angle),Math.cos(yaw-angle));
  if(Math.abs(delta)<2.75)yaw=blend(angle,yaw,.5+.5*smooth((d-l[lo])/span));
 }else if(l[hi]-d<span){
  const next=hi<p.length-1?p[hi+1]:p[1],angle=Math.atan2(next.x-b.x,next.z-b.z);
  const delta=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw));
  if(Math.abs(delta)<2.75)yaw=blend(yaw,angle,.5*smooth(1-(l[hi]-d)/span));
 }
 return {x:a.x+(b.x-a.x)*t,y:(a.y||0)+((b.y||0)-(a.y||0))*t,z:a.z+(b.z-a.z)*t,yaw};
}
export const WALK_STRIDE=1.30;
export function gaitFoot(distance,offset,stride=WALK_STRIDE,stance=.56){
 const cycle=Math.floor(distance/stride+offset),phase=distance/stride+offset-cycle;
 const start=(cycle-offset)*stride+stance*stride*.5;
 if(phase<stance)return {from:start,to:start,t:0,lift:0,phase};
 const t=(phase-stance)/(1-stance);
 return {from:start,to:start+stride,t:smooth(t),lift:Math.sin(Math.PI*t)*.13,phase};
}
// Distance is integrated with a short acceleration ramp at either end of each walk.
export function simulationAt(route,clock,seed){
 if(!route?.total)return {d:0,speed:0,turn:null};
 const half=route.total/2,velocity=1.22+(seed%19)*.009,ramp=.72,turnTime=1.05;
 const walkTime=half/velocity+ramp,legTime=turnTime+walkTime;
 let t=((clock+(seed%17000)/1000)%(2*legTime)+2*legTime)%(2*legTime);
 const leg=t>=legTime?1:0;t%=legTime;
 if(t<turnTime){
  const d=leg?half:0;
  const pointYaw=(v)=>{
   const total=route.total,q=((v%total)+total)%total,l=route.lengths,p=route.points;
   let i=1;while(i<l.length-1&&l[i]<q)i++;
   return Math.atan2(p[i].x-p[i-1].x,p[i].z-p[i-1].z);
  };
  const a=pointYaw(d-.05),b=pointYaw(d+.05);
  return {d,speed:0,turn:{yaw:a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*smooth(t/turnTime),phase:t/turnTime}};
 }
 t=Math.min(walkTime,t-turnTime);
 const integral=u=>u*u*u-.5*u*u*u*u;
 let dist,speed;
 if(t<ramp){const u=t/ramp;dist=ramp*integral(u);speed=smooth(u);}
 else if(t>walkTime-ramp){const u=(walkTime-t)/ramp;dist=(walkTime-ramp)-ramp*integral(u);speed=smooth(u);}
 else{dist=t-ramp/2;speed=1;}
 const progress=Math.max(0,Math.min(half,dist/(walkTime-ramp)*half));
 return {d:leg?half+progress:progress,speed,turn:null};
}

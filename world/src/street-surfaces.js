import * as T from "three";
import {groundMaterial} from "./materials.js";
// Raised sidewalks and their curbs follow the same road elevation profiles as
// navigation. Interrupt them at intersections and lower the approaches.
export function streetSurfaces(streets,terrain,maps){
 const group=new T.Group(),grid=new Map(),cell=24;
 const key=(x,z)=>Math.floor(x/cell)+":"+Math.floor(z/cell);
 const segments=[];
 streets.forEach(([type,w,pts,bridge],id)=>{
  if(pts.length<2)return;
  const lengths=[0];for(let i=1;i<pts.length;i++)lengths.push(lengths[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const total=lengths.at(-1)||1,first=terrain.height(...pts[0].slice(0,2)),last=terrain.height(...pts.at(-1).slice(0,2));
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   if(len<.1||len>500)continue;
   const seg={id,a,b,dx,dz,len,w,bridge,start:lengths[i-1],total,first,last};segments.push(seg);
   const m=w/2+4;
   for(let x=Math.floor((Math.min(a[0],b[0])-m)/cell);x<=Math.floor((Math.max(a[0],b[0])+m)/cell);x++)
    for(let z=Math.floor((Math.min(a[1],b[1])-m)/cell);z<=Math.floor((Math.max(a[1],b[1])+m)/cell);z++){
     const k=x+":"+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(seg);
    }
  }
 });
 function otherDistance(x,z,id){
  let d=Infinity;
  for(const s of grid.get(key(x,z))||[]){
   if(s.id===id)continue;
   const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
   d=Math.min(d,Math.hypot(x-s.a[0]-s.dx*t,z-s.a[1]-s.dz*t)-s.w/2);
  }return d;
 }
 const chunks=new Map(),tile=90;
 function chunk(x,z){
  const k=Math.floor(x/tile)+":"+Math.floor(z/tile);
  if(!chunks.has(k))chunks.set(k,{center:[(Math.floor(x/tile)+.5)*tile,(Math.floor(z/tile)+.5)*tile],
   top:{p:[],uv:[],idx:[]},curb:{p:[],uv:[],idx:[]},gutter:{p:[],uv:[],idx:[]}});
  return chunks.get(k);
 }
 function quad(bucket,verts,uv){
  const k=bucket.p.length/3;verts.forEach(v=>bucket.p.push(...v));uv.forEach(v=>bucket.uv.push(...v));
  bucket.idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 for(const s of segments){
  const nx=-s.dz/s.len,nz=s.dx/s.len,count=Math.ceil(s.len/4);
  function point(t,off,extra){
   const x=s.a[0]+s.dx*t+nx*off,z=s.a[1]+s.dz*t+nz*off;
   let y=terrain.height(x,z);
   if(s.bridge){const k=(s.start+t*s.len)/s.total;y=Math.max(y,s.first*(1-k)+s.last*k+.38*Math.sin(Math.PI*k));}
   return [x,y+extra,z];
  }
  for(const side of [-1,1])for(let j=0;j<count;j++){
   const a=j/count,b=(j+1)/count,t=(a+b)/2,inner=side*s.w/2;
   const mid=point(t,inner+side*.9,0),d=otherDistance(mid[0],mid[2],s.id);
   if(d<.45)continue;
   const surfaces=chunk(mid[0],mid[2]);
   function rise(u){
    const p=point(u,inner+side*.9,0),distance=otherDistance(p[0],p[2],s.id);
    const f=Math.max(0,Math.min(1,(distance-.45)/2.6));return .17+.16*f*f*(3-2*f);
   }
   const ya=rise(a),yb=rise(b),u=s.start+a*s.len,v=s.start+b*s.len;
   const ai=point(a,inner,ya),bi=point(b,inner,yb),ao=point(a,inner+side*2.1,ya),bo=point(b,inner+side*2.1,yb);
   quad(surfaces.top,[ai,bi,bo,ao],[[u,0],[v,0],[v,2.1],[u,2.1]]);
   quad(surfaces.curb,[point(a,inner,.16),point(b,inner,.16),bi,ai],[[u,0],[v,0],[v,yb-.16],[u,ya-.16]]);
   quad(surfaces.gutter,[point(a,inner-side*.22,.165),point(b,inner-side*.22,.165),point(b,inner,.165),point(a,inner,.165)],[[u,0],[v,0],[v,.22],[u,.22]]);
  }
 }
 const materials={};
 for(const name of ["top","curb","gutter"]){
  const m=new T.MeshStandardMaterial({color:name==="top"?0x898780:name==="curb"?0x77756e:0x62625d,roughness:.94,side:T.DoubleSide});
  groundMaterial(m,maps,"paving",true);materials[name]=m;
 }
 for(const c of chunks.values()){
  const part=new T.Group();part.userData.center=c.center;
  for(const name of ["top","curb","gutter"]){
   const b=c[name],g=new T.BufferGeometry();
   g.setAttribute("position",new T.Float32BufferAttribute(b.p,3));
   g.setAttribute("paveUv",new T.Float32BufferAttribute(b.uv,2));g.setIndex(b.idx);g.computeVertexNormals();
   part.add(new T.Mesh(g,materials[name]));
  }
  group.add(part);
 }
 group.userData.update=eye=>{
  if(!eye)return;
  for(const part of group.children){
   const [x,z]=part.userData.center;part.visible=Math.hypot(eye.x-x,eye.z-z)<220&&eye.y<160;
  }
 };
 return group;
}

import * as T from "three";
import {propMaterial} from "./materials.js";
import {hash,random} from "./navigation.js";
import {flatTerrain} from "./terrain.js";
const color=c=>new T.Color(c);
function inst(geometry,material,items){
 const m=new T.InstancedMesh(geometry,material,items.length),d=new T.Object3D();
 items.forEach(([x,y,z,sx,sy,sz,angle=0,c],i)=>{
  d.position.set(x,y,z);d.scale.set(sx,sy,sz);d.rotation.set(0,angle,0);d.updateMatrix();m.setMatrixAt(i,d.matrix);if(c!=null)m.setColorAt(i,color(c));
 });m.instanceMatrix.needsUpdate=true;return m;
}
function contains(p,x,z){
 let b=false;for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],c=p[j];if((a[1]>z)!==(c[1]>z)&&x<(c[0]-a[0])*(z-a[1])/(c[1]-a[1])+a[0])b=!b;
 }return b;
}
export function addDetails(group,data,night,terrain=flatTerrain,maps){
 const boxes=[],poles=[],lamps=[],wood=[],doors=[],rng=random(58522),grid=new Map();
 const cell=35,key=(x,z)=>Math.floor(x/cell)+":"+Math.floor(z/cell);
 const obstacles=[...data.buildings.map(([p])=>p),...data.areas.filter(([k])=>k==="water").map(([,p])=>p)];
 for(const p of obstacles){
  const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]);
  for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)
   for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++){
    const k=x+":"+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
   }
 }
 const free=(x,z)=>!(grid.get(key(x,z))||[]).some(p=>contains(p,x,z));
 for(const [p,h,type,name] of data.buildings){
  if(p.length<3)continue;
  const cx0=p.reduce((s,a)=>s+a[0],0)/p.length,cz0=p.reduce((s,a)=>s+a[1],0)/p.length,base=terrain.height(cx0,cz0);
  let area=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];area+=a[0]*b[1]-b[0]*a[1];}
  let longest=null;
  for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   if(len<1||len>250)continue;
   const yaw=Math.atan2(dx,dz),mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2;
   boxes.push([mx,base-terrain.height(mx,mz)+h+.16,mz,.19,.32,len+.12,yaw,0x53504b]);
   if(!longest||len>longest.len)longest={a,b,dx,dz,len,mx,mz};
  }
  if(!longest)continue;
  const {dx,dz,len,mx,mz}=longest,sg=area>0?1:-1,nx=sg*dz/len,nz=-sg*dx/len;
  const yaw=Math.atan2(nx,nz);
  if(len>4&&h>3){
   doors.push([mx+nx*.04,1.2,mz+nz*.04,1.65,2.2,.09,yaw,0x293b43]);
   boxes.push([mx+nx*.09,2.4,mz+nz*.09,2.1,.15,.24,yaw,0x9a8974]);
   boxes.push([mx+nx*.11,1.2,mz+nz*.11,.045,2.2,.08,yaw,0x958b7e]);
  }
  if(h>8&&len>10){
   const cx=p.reduce((s,a)=>s+a[0],0)/p.length,cz=p.reduce((s,a)=>s+a[1],0)/p.length;
   if(contains(p,cx,cz)){
    boxes.push([cx,base-terrain.height(cx,cz)+h+.55,cz,2.7,1.05,3.4,0,0x626362]);
    if(h>25)boxes.push([cx+2.2,base-terrain.height(cx+2.2,cz)+h+.4,cz,1.1,.75,1.8,0,0x777570]);
   }
  }
  if((type==="retail"||type==="commercial")&&len>8&&rng()<.55){
   boxes.push([mx+nx*.65,2.7,mz+nz*.65,3.5,.20,1.4,yaw,[0x684135,0x48534e,0x555364][Math.floor(rng()*3)]]);
  }
 }
 for(const [type,w,pts,bridge] of data.roads){
  if(!["primary","secondary","tertiary","residential"].includes(type))continue;
  let next=12+rng()*26,run=0;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   if(len<.05||len>500)continue;
   const nx=-dz/len,nz=dx/len,yaw=Math.atan2(dx,dz);
   while(next<run+len){
    const t=(next-run)/len,side=rng()<.5?-1:1,off=side*(w/2+1.65);
    const x=a[0]+dx*t+nx*off,z=a[1]+dz*t+nz*off;
    if(Math.abs(x)<600&&Math.abs(z)<700&&free(x,z)){
     poles.push([x,2.55,z,.085,5.1,.085,0,0x434b50]);
     const lx=x-nx*side*.65,lz=z-nz*side*.65;
     boxes.push([(x+lx)/2,5.05,(z+lz)/2,.10,.11,1.4,Math.atan2(lx-x,lz-z),0x434b50]);
     lamps.push([lx,5.02,lz,.36,.12,.67,Math.atan2(nx,nz)]);
    }
    next+=type==="primary"?33+rng()*10:48+rng()*16;
   }
   run+=len;
  }
 }
 // Mark the approaches to mapped street junctions with zebra crossings.
 const junctions=new Map(),streetTypes=new Set(["primary","secondary","tertiary","residential"]);
 for(const [type,w,pts] of data.roads){
  if(!streetTypes.has(type))continue;
  for(let i=1;i<pts.length-1;i++){
   const p=pts[i];if(!junctions.has(p[2]))junctions.set(p[2],[]);
   junctions.get(p[2]).push({p,prev:pts[i-1],next:pts[i+1],w,type});
  }
 }
 for(const branches of junctions.values()){
  if(branches.length<2)continue;
  const r=branches.find(b=>b.type==="primary"||b.type==="secondary")||branches[0];
  const dx=r.next[0]-r.p[0],dz=r.next[1]-r.p[1],len=Math.hypot(dx,dz);
  if(len<8||len>120)continue;
  const ux=dx/len,uz=dz/len,yaw=Math.atan2(ux,uz),cross=Math.max(...branches.map(b=>b.w))/2+2.5;
  for(let j=-Math.floor(r.w/1.15/2);j<=Math.floor(r.w/1.15/2);j++){
   const x=r.p[0]+ux*cross+uz*j*1.15,z=r.p[1]+uz*cross-ux*j*1.15;
   if(free(x,z))boxes.push([x,.106,z,.46,.018,2.8,yaw,0xb8b6a9]);
  }
 }
 // Benches and bollards inside mapped public green spaces.
 for(const [kind,p] of data.areas){
  if(kind!=="green")continue;
  const xs=p.map(a=>a[0]),zs=p.map(a=>a[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  for(let i=0;i<Math.min(12,(x1-x0)*(z1-z0)/400);i++){
   const x=x0+rng()*(x1-x0),z=z0+rng()*(z1-z0),a=rng()*Math.PI;
   if(!contains(p,x,z)||!free(x,z))continue;
   const ux=Math.cos(a),uz=-Math.sin(a);
   for(const side of [-.62,.62])boxes.push([x+ux*side,.24,z+uz*side,.08,.48,.44,a,0x3a4245]);
   for(let j=0;j<3;j++)wood.push([x+Math.sin(a)*(j-1)*.16,.49,z+Math.cos(a)*(j-1)*.16,1.65,.07,.12,a,0x78634a]);
   wood.push([x-Math.sin(a)*.23,.74,z-Math.cos(a)*.23,1.65,.32,.07,a,0x78634a]);
  }
 }
 const grounded=items=>items.map(([x,y,z,...rest])=>[x,y+terrain.height(x,z),z,...rest]);
 const standard=new T.MeshStandardMaterial({color:0xffffff,roughness:.9});
 group.add(inst(new T.BoxGeometry(1,1,1),standard,grounded(boxes)),inst(new T.CylinderGeometry(1,1,1,7),propMaterial(maps,"metal",{roughness:.58,metalness:.35}),grounded(poles)),
  inst(new T.BoxGeometry(1,1,1),propMaterial(maps,"wood"),grounded(wood)),inst(new T.BoxGeometry(1,1,1),propMaterial(maps,"metal",{roughness:.48,metalness:.25}),grounded(doors)));
 const lm=new T.MeshStandardMaterial({color:0xe2d0a2,emissive:0xffc675,emissiveIntensity:0});
 const lights=inst(new T.BoxGeometry(1,1,1),lm,grounded(lamps));group.add(lights);
 const update=()=>{lm.emissiveIntensity=night.value*1.6;};
 // Poles and benches use the same coordinates as their rendered geometry.
 update.obstacles=[...poles.map(([x,,z])=>[x,z,.13]),
  ...wood.map(([x,,z,sx,,sz])=>[x,z,Math.max(sx,sz)/2])];
 return update;
}

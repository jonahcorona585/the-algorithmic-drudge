import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {hash,random} from "./navigation.js";
import {facadeStyle} from "./building-style.js";
// Instanced trim provides real silhouettes and shadows at street distance.
// The bay grid is identical to the facade shader's grid.
export function facadeRelief(buildings,terrain,photos,maps){
 const group=new T.Group(),chunks=new Map(),tile=90;
 function box(x,y,z,w,h,d){const g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);return g;}
 const geometry=mergeGeometries([
  box(-.475,0,0,.05,1,.10),box(.475,0,0,.05,1,.10),
  box(0,.475,0,1,.05,.10),box(0,-.475,0,1,.05,.10),
  box(0,-.51,.04,1.13,.075,.24)
 ]);
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.78,metalness:.08});
 const dummy=new T.Object3D();
 for(const [poly,h,type,name] of buildings){
  if(poly.length<3||h<3.4||photos[name])continue;
  const cx=poly.reduce((s,p)=>s+p[0],0)/poly.length,cz=poly.reduce((s,p)=>s+p[1],0)/poly.length;
  const base=terrain.height(cx,cz),rng=random(hash(name||poly[0].join(",")));
  const style=Math.floor(facadeStyle(type,rng)),glass=style>=2;
  const bayWidth=glass?3.30:2.55,lo=glass?[.075,.13]:[.21,.24],hi=glass?[.925,.89]:[.78,.79];
  let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-b[0]*a[1];}
  const sign=area>0?1:-1;
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   if(len<2.8||len>250)continue;
   const nx=sign*dz/len,nz=-sign*dx/len,yaw=Math.atan2(nx,nz),bays=Math.max(1,Math.floor(len/bayWidth));
   const width=len/bays*(hi[0]-lo[0]),height=3.18*(hi[1]-lo[1]);
   for(let floor=0;floor<Math.min(5,Math.ceil(h/3.18));floor++){
    const y=base+(floor+(lo[1]+hi[1])/2)*3.18;
    if(y+height/2>base+h-.15)continue;
    for(let bay=0;bay<bays;bay++){
     const t=(bay+(lo[0]+hi[0])/2)/bays;
     const x=a[0]+dx*t+nx*.065,z=a[1]+dz*t+nz*.065;
     if(y-height/2<terrain.height(x,z)+.25)continue;
     const key=Math.floor(x/tile)+":"+Math.floor(z/tile);
     if(!chunks.has(key))chunks.set(key,[]);
     chunks.get(key).push([x,y,z,width,height,yaw,glass?0x606b70:style===1?0x8d8170:0x776650]);
    }
   }
  }
 }
 for(const [key,items] of chunks){
  const [ix,iz]=key.split(":").map(Number),mesh=new T.InstancedMesh(geometry,mat,items.length);
  items.forEach(([x,y,z,w,h,yaw,c],i)=>{
   dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,1);dummy.updateMatrix();
   mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c));
  });
  mesh.computeBoundingSphere();group.add(mesh);mesh.userData.center=[(ix+.5)*tile,(iz+.5)*tile];
 }
 return {group,update(eye){
  if(!eye)return;
  for(const m of group.children){
   const [x,z]=m.userData.center;m.visible=Math.hypot(eye.x-x,eye.z-z)<170&&eye.y<130;
  }
 }};
}

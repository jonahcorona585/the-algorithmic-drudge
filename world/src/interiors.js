import * as T from "three";
import {groundMaterial,propMaterial,cityMaterials} from "./materials.js";

function polygon(points,y,material){
 if(points.length<3)return null;
 const tri=T.ShapeUtils.triangulateShape(points.map(p=>new T.Vector2(...p)),[]);
 const g=new T.BufferGeometry(),p=[];
 for(const [x,z] of points)p.push(x,y,z);
 g.setIndex(tri.flatMap(([a,b,c])=>[c,b,a]));
 g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
 return new T.Mesh(g,material);
}
export function createInterior(data,outline,terrain){
 const group=new T.Group(),maps=cityMaterials(),levels=new T.Group();group.add(levels);group.visible=false;
 const [cx,cz]=data.anchor,base=terrain.height(cx,cz);
 const floorMat=groundMaterial(new T.MeshStandardMaterial({color:0xa49a87,roughness:.85,side:T.DoubleSide}),maps,"paving");
 const hallMat=groundMaterial(new T.MeshStandardMaterial({color:0x897d68,roughness:.8,side:T.DoubleSide}),maps,"paving");
 const wallMat=propMaterial(maps,"concrete",{color:0xc3b9a6,roughness:.87});
 const trimMat=propMaterial(maps,"metal",{color:0x736a5b,roughness:.52,metalness:.2});
 const byLevel=new Map();
 for(const level of data.levels){
  const layer=new T.Group(),y=base+.24+level*3.45,segments=[],seen=new Set();
  const floor=polygon(outline,y,floorMat);if(floor)layer.add(floor);
  const addSegment=(a,b,height=2.65)=>{
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.3)return;
   const key=[a.map(v=>v.toFixed(1)).join(","),b.map(v=>v.toFixed(1)).join(",")].sort().join("|");
   if(seen.has(key))return;seen.add(key);segments.push({a,b,len,height});
  };
  for(let i=0;i<outline.length;i++)addSegment(outline[i],outline[(i+1)%outline.length],.85);
  for(const f of data.features.filter(f=>f.levels.includes(level))){
   if(f.kind==="area"||f.kind==="corridor"){
    const m=polygon(f.points,y+.025,hallMat);if(m)layer.add(m);
   }
   if(f.kind==="room"){
    // Room boundaries are inferred partitions. Leave a doorway in the longest edge.
    const edges=f.points.map((a,i)=>[a,f.points[(i+1)%f.points.length]]);
    const longest=edges.reduce((m,e,i)=>Math.hypot(e[1][0]-e[0][0],e[1][1]-e[0][1])>
     Math.hypot(edges[m][1][0]-edges[m][0][0],edges[m][1][1]-edges[m][0][1])?i:m,0);
    edges.forEach(([a,b],i)=>{
     const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
     if(i===longest&&len>2.4){
      const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],d=.6/len;
      addSegment(a,at(.5-d));addSegment(at(.5+d),b);
     }else addSegment(a,b);
    });
   }else if(f.kind==="wall")for(let i=1;i<f.points.length;i++)addSegment(f.points[i-1],f.points[i]);
  }
  const wall=new T.InstancedMesh(new T.BoxGeometry(1,1,1),wallMat,segments.length);
  const trim=new T.InstancedMesh(new T.BoxGeometry(1,1,1),trimMat,segments.length);
  const o=new T.Object3D();
  segments.forEach(({a,b,len,height},i)=>{
   const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
   o.rotation.set(0,yaw,0);o.position.set(x,y+height/2,z);o.scale.set(.13,height,len);o.updateMatrix();wall.setMatrixAt(i,o.matrix);
   o.position.y=y+.09;o.scale.set(.16,.13,len);o.updateMatrix();trim.setMatrixAt(i,o.matrix);
  });
  layer.add(wall,trim);layer.visible=false;levels.add(layer);byLevel.set(level,layer);
 }
 function show(level){for(const [n,l] of byLevel)l.visible=n===level;group.visible=byLevel.has(level);}
 function hide(){group.visible=false;}
 return {group,show,hide,center:[cx,base,cz],outline};
}

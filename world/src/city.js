import * as T from "three";
import {addDetails} from "./city-detail.js";
import {hash,random,sampleRoute} from "./navigation.js";
const V=(x,y,z)=>new T.Vector3(x,y,z);
const col=n=>new T.Color(n);
const palettes={
 yes:[0x74685e,0x827465,0x605b55,0x785947,0x696c6d],
 commercial:[0x666e73,0x796b5f,0x52636b],office:[0x566570,0x65727a],
 residential:[0x796352,0x705647],apartments:[0x827264,0x6b6257],church:[0x8c8070],
 parking:[0x767672],hotel:[0x75675c],retail:[0x786458]
};
function surface(polys,color,y){
 const p=[],idx=[];
 for(const poly of polys){
  if(poly.length<3)continue;
  const v=poly.map(([x,z])=>new T.Vector2(x,z)),tri=T.ShapeUtils.triangulateShape(v,[]);
  const base=p.length/3;for(const [x,z] of poly)p.push(x,y,z);
  for(const t of tri)idx.push(base+t[2],base+t[1],base+t[0]);
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
 return new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.92,side:T.DoubleSide}));
}
function ribbons(lines,color,y,extra=0){
 const pos=[],idx=[];
 for(const [,width,pts] of lines){
  for(let i=1;i<pts.length;i++){
   const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz);
   if(l<.05||l>1000)continue;
   const w=(width+extra)/2,nx=-dz/l*w,nz=dx/l*w,k=pos.length/3;
   pos.push(ax+nx,y,az+nz,ax-nx,y,az-nz,bx+nx,y,bz+nz,bx-nx,y,bz-nz);
   idx.push(k,k+2,k+1,k+1,k+2,k+3);
  }
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
 return new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.96,side:T.DoubleSide}));
}
function buildings(data,night){
 const p=[],n=[],c=[];
 const tri=(a,b,d,normal,color)=>{for(const v of [a,b,d]){p.push(...v);n.push(...normal);c.push(color.r,color.g,color.b);}};
 for(const [poly,h,type,name] of data){
  if(poly.length<3)continue;
  const rng=random(hash(name||poly[0].join(","))),pal=palettes[type]||palettes.yes;
  const color=col(pal[Math.floor(rng()*pal.length)]),roof=color.clone().multiplyScalar(.72);
  let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-b[0]*a[1];}
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.03)continue;
   const sign=area>0?1:-1,normal=[sign*dz/len,0,-sign*dx/len];
   const A=[a[0],.10,a[1]],B=[b[0],.10,b[1]],C=[b[0],h,b[1]],D=[a[0],h,a[1]];
   tri(A,B,C,normal,color);tri(A,C,D,normal,color);
  }
  const pts=poly.map(([x,z])=>new T.Vector2(x,z));
  for(const [a,b,d] of T.ShapeUtils.triangulateShape(pts,[])){
   const v=i=>[poly[i][0],h,poly[i][1]];
   tri(v(d),v(b),v(a),[0,1,0],roof);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(n,3));g.setAttribute("color",new T.Float32BufferAttribute(c,3));
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
 m.onBeforeCompile=sh=>{
  sh.uniforms.uNight=night;
  sh.vertexShader="varying vec3 vCityP; varying vec3 vCityN;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vCityP=position; vCityN=normal;");
  sh.fragmentShader="uniform float uNight; varying vec3 vCityP; varying vec3 vCityN;\n"+sh.fragmentShader.replace("#include <color_fragment>",[
   "#include <color_fragment>",
   "float wall=1.0-step(0.5,abs(vCityN.y));",
   "vec2 tangent=normalize(vec2(vCityN.z,-vCityN.x)+vec2(0.00001));",
   "float u=dot(vCityP.xz,tangent); vec2 cell=vec2(u/2.65,vCityP.y/3.15);",
   "vec2 f=fract(cell); float pane=smoothstep(.16,.21,f.x)*(1.0-smoothstep(.73,.78,f.x))*smoothstep(.23,.28,f.y)*(1.0-smoothstep(.76,.81,f.y))*wall;",
   "float rnd=fract(sin(dot(floor(cell),vec2(17.31,47.17)))*43758.54);",
   "float brickRow=floor(vCityP.y/.23); vec2 brick=fract(vec2(u/.48+mod(brickRow,2.0)*.5,vCityP.y/.23));",
   "float mortar=(1.0-smoothstep(.025,.07,brick.x))+(1.0-smoothstep(.035,.09,brick.y));",
   "float nearBrick=(1.0-smoothstep(12.0,32.0,length(vViewPosition)))*wall;",
   "diffuseColor.rgb*=1.0-.11*min(1.0,mortar)*nearBrick;",
   "float sill=(smoothstep(.15,.19,f.y)-smoothstep(.22,.26,f.y))*wall;",
   "diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.23,sill);",
   "vec3 glass=mix(vec3(.035,.052,.065),vec3(.14,.19,.22),rnd*.65);",
   "diffuseColor.rgb=mix(diffuseColor.rgb,glass,pane*.88);",
   "totalEmissiveRadiance+=vec3(1.0,.60,.25)*pane*uNight*step(.70,rnd)*.7;"
  ].join("\n"));
 };
 // Emissive is declared in the standard fragment shader before the color chunk.
 m.customProgramCacheKey=()=> "rochester-facade-1";
 return new T.Mesh(g,m);
}
function inside(x,z,poly){
 let on=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])on=!on;
 }return on;
}
function instances(geo,material,items){
 const o=new T.InstancedMesh(geo,material,items.length),dummy=new T.Object3D();
 items.forEach(([x,y,z,sx,sy,sz,rot=0,color],i)=>{
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.y=rot;dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);if(color!=null)o.setColorAt(i,col(color));
 });o.instanceMatrix.needsUpdate=true;return o;
}
export function createCity(data){
 const group=new T.Group(),night={value:0},time={value:0};
 const ground=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshStandardMaterial({color:0x696961,roughness:1}));
 ground.rotation.x=-Math.PI/2;group.add(ground);
 ground.material.onBeforeCompile=sh=>{
  sh.vertexShader="varying vec3 vGround;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vGround=(modelMatrix*vec4(position,1.0)).xyz;");
  sh.fragmentShader="varying vec3 vGround;\n"+sh.fragmentShader.replace("#include <color_fragment>",[
   "#include <color_fragment>",
   "float grain=fract(sin(dot(floor(vGround.xz*8.0),vec2(12.9898,78.233)))*43758.5453);",
   "float fade=1.0-smoothstep(16.0,45.0,length(vViewPosition));",
   "diffuseColor.rgb*=.94+.10*grain*fade;"
  ].join("\n"));
 };
 const by=k=>data.areas.filter(a=>a[0]===k).map(a=>a[1]);
 group.add(surface(by("green"),0x57664a,.025),surface(by("parking"),0x56575a,.028));
 const water=surface(by("water"),0x28535e,.04);
 water.material=new T.MeshPhongMaterial({color:0x315762,shininess:35,side:T.DoubleSide});
 water.material.onBeforeCompile=sh=>{
  sh.uniforms.uTime=time;
  sh.vertexShader="varying vec3 vWater;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vWater=position;");
  sh.fragmentShader="uniform float uTime; varying vec3 vWater;\n"+sh.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n float ripple=sin(vWater.x*.21+vWater.z*.37+uTime*.7)*sin(vWater.z*.45-uTime*.4)+.35*sin(vWater.z*.83+vWater.x*.13+uTime); diffuseColor.rgb*=.98+.045*ripple;");
 };
 group.add(water);
 // Project building footprints onto the ground in the direction of the sun.
 const shadows=[];
 function hull(points){
  const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const half=q=>{const r=[];for(const a of q){while(r.length>1&&cross(r[r.length-2],r[r.length-1],a)<=0)r.pop();r.push(a);}return r;};
  const a=half(p),b=half(p.slice().reverse());return a.slice(0,-1).concat(b.slice(0,-1));
 }
 for(const [p,h] of data.buildings){
  if(p.length<3)continue;
  shadows.push(hull(p.concat(p.map(([x,z])=>[x+h*.514,z-h*.286]))));
 }
 const shade=surface(shadows,0x1c2025,.128);
 shade.material=new T.MeshBasicMaterial({color:0x1c2025,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
 group.add(shade);
 const foot=new Set(["footway","path","pedestrian","steps","cycleway"]);
 const streets=data.roads.filter(r=>!foot.has(r[0])),paths=data.roads.filter(r=>foot.has(r[0]));
 group.add(ribbons(streets,0x909088,.055,4.2),ribbons(streets,0x41464a,.08),ribbons(paths,0x959286,.115));
 group.add(buildings(data.buildings,night));
 const marks=[];
 for(const [type,w,pts] of streets){
  if(!["primary","secondary","tertiary"].includes(type))continue;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<4||len>200)continue;
   const yaw=Math.atan2(dx,dz);
   for(let d=3;d<len-2;d+=8)marks.push([a[0]+dx*d/len,.092,a[1]+dz*d/len,.11,.015,2.5,yaw]);
  }
 }
 group.add(instances(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0xb5aa79}),marks));
 const trees=[...data.trees],rng=random(585);
 for(const poly of by("green")){
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  for(let i=0;i<Math.min(60,(maxX-minX)*(maxZ-minZ)/100);i++){
   const x=minX+rng()*(maxX-minX),z=minZ+rng()*(maxZ-minZ);
   if(inside(x,z,poly)&&!data.buildings.some(([p])=>inside(x,z,p)))trees.push([x,z]);
  }
 }
 const trunks=[],crowns=[];
 for(const [x,z] of trees.slice(0,550)){
  const s=.72+rng()*.65;trunks.push([x,1.4*s,z,.16*s,2.8*s,.16*s]);
  crowns.push([x,3.6*s,z,1.7*s,2.2*s,1.7*s,rng()*6.28,[0x455c3d,0x526746,0x596649][Math.floor(rng()*3)]]);
 }
 group.add(instances(new T.CylinderGeometry(1,1,1,7),new T.MeshStandardMaterial({color:0x5b4937}),trunks));
 group.add(instances(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:0xffffff,flatShading:true}),crowns));
 // Traffic uses mapped street centerlines and fades at the ends of each route.
 const drives=streets.filter(r=>["primary","secondary","tertiary","residential"].includes(r[0])).map(r=>{
  const pts=r[2].map(([x,z])=>({x,z})),lengths=[0];
  for(let i=1;i<pts.length;i++)lengths.push(lengths[i-1]+Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z));
  return {points:pts,lengths,total:lengths[lengths.length-1]};
 }).filter(r=>r.total>85&&r.total<550);
 const cars=[],carColors=[0x626975,0x5d3e35,0x3d5465,0x8d8b80,0x3d424a];
 for(let i=0;i<32&&drives.length;i++){
  const route=drives[Math.floor(rng()*drives.length)],car=new T.Group(),color=carColors[i%carColors.length];
  const body=new T.Mesh(new T.BoxGeometry(1.7,.55,3.6),new T.MeshStandardMaterial({color,roughness:.45}));body.position.y=.58;car.add(body);
  const cab=new T.Mesh(new T.BoxGeometry(1.45,.58,1.75),new T.MeshStandardMaterial({color:0x293940,roughness:.3}));cab.position.set(0,1.08,-.12);car.add(cab);
  cars.push({car,route,offset:rng()*route.total,speed:3+rng()*3,side:i%2?1:-1});group.add(car);
 }
 const detailLight=addDetails(group,data,night);
 function animate(t){
  detailLight();
  time.value=t;shade.material.opacity=.16*(1-night.value);for(const c of cars){
   const d=(t*c.speed+c.offset)%c.route.total,a=sampleRoute(c.route,d),yaw=a.yaw;
   c.car.position.set(a.x+Math.cos(yaw)*c.side*1.8,.10,a.z-Math.sin(yaw)*c.side*1.8);
   c.car.rotation.y=yaw;const fade=Math.min(1,d/5,(c.route.total-d)/5);c.car.scale.setScalar(Math.max(.001,fade));
  }
 }
 return {group,night,animate};
}

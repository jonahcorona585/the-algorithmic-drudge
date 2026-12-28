import * as T from "three";
import {cityMaterials,groundMaterial,facadeMaterial,propMaterial} from "./materials.js";
import {addDetails} from "./city-detail.js";
import {addPhotoFacades} from "./photo-facades.js";
import {flatTerrain,roadProfile} from "./terrain.js";
import {hash,random,sampleRoute} from "./navigation.js";
const V=(x,y,z)=>new T.Vector3(x,y,z);
const col=n=>new T.Color(n);
const palettes={
 yes:[0x74685e,0x827465,0x605b55,0x785947,0x696c6d],
 commercial:[0x666e73,0x796b5f,0x52636b],office:[0x566570,0x65727a],
 residential:[0x796352,0x705647],apartments:[0x827264,0x6b6257],church:[0x8c8070],
 parking:[0x767672],hotel:[0x75675c],retail:[0x786458]
};
function surface(polys,color,y,terrain=flatTerrain){
 const p=[],idx=[];
 function triangle(a,b,c,depth=0){
  const edges=[[a,b,c],[b,c,a],[c,a,b]].sort((u,v)=>Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])-Math.hypot(u[0][0]-u[1][0],u[0][1]-u[1][1]));
  const [u,v,w]=edges[0],length=Math.hypot(u[0]-v[0],u[1]-v[1]);
  if(length>4&&depth<18){
   const m=[(u[0]+v[0])/2,(u[1]+v[1])/2];triangle(u,m,w,depth+1);triangle(m,v,w,depth+1);return;
  }
  const k=p.length/3;for(const [x,z] of [a,b,c])p.push(x,terrain.height(x,z)+y,z);idx.push(k,k+1,k+2);
 }
 for(const poly of polys){
  if(poly.length<3)continue;
  const v=poly.map(([x,z])=>new T.Vector2(x,z));
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(v,[]))triangle(poly[c],poly[b],poly[a]);
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
 return new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.92,side:T.DoubleSide}));
}
function ribbons(lines,color,y,extra=0,terrain=flatTerrain,maps,kind="asphalt"){
 const pos=[],idx=[],uv=[];
 for(const [,width,pts,bridge] of lines){
  let along=0;
  const profile=roadProfile(pts,bridge,terrain);
  for(let i=1;i<pts.length;i++){
   const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz);
   if(l<.05||l>1000)continue;
   const w=(width+extra)/2,nx=-dz/l*w,nz=dx/l*w,count=Math.ceil(l/4);
   for(let j=0;j<count;j++){
    const k=pos.length/3;
    for(const t of [j/count,(j+1)/count]){
     const x=ax+dx*t,z=az+dz*t;
     for(const side of [1,-1]){const xx=x+nx*side,zz=z+nz*side;pos.push(xx,profile(xx,zz,i-1,t)+y,zz);uv.push(along+t*l,side*w); }
    }
    idx.push(k,k+2,k+1,k+1,k+2,k+3);
   }
   along+=l;
  }
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
 g.setAttribute("paveUv",new T.Float32BufferAttribute(uv,2));
 const material=new T.MeshStandardMaterial({color,roughness:.96,side:T.DoubleSide});
 groundMaterial(material,maps,kind,true);
 return new T.Mesh(g,material);
}
function terrainMesh(terrain,waterAreas,maps){
 const [x0,x1,z0,z1]=terrain.bounds;
 const axis=(a,b,n)=>[...Array.from({length:8},(_,i)=>a-(8-i)*115),...Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1)),...Array.from({length:8},(_,i)=>b+(i+1)*115)];
 const xs=axis(x0,x1,terrain.width),zs=axis(z0,z1,terrain.rows),p=[],idx=[];
 for(const z of zs)for(const x of xs)p.push(x,terrain.height(x,z),z);
 for(let j=0;j<zs.length-1;j++)for(let i=0;i<xs.length-1;i++){
  const k=j*xs.length+i;idx.push(k,k+xs.length,k+1,k+1,k+xs.length,k+xs.length+1);
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
 const m=new T.MeshStandardMaterial({color:0x77756d,roughness:1});groundMaterial(m,maps,"earth");
 // Cut the river out of the ground, so sloped elevation cannot poke through water.
 const mask=document.createElement("canvas");mask.width=mask.height=1024;
 const ctx=mask.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,1024,1024);ctx.fillStyle="black";
 for(const poly of waterAreas){
  ctx.beginPath();poly.forEach(([x,z],i)=>ctx[i?"lineTo":"moveTo"]((x-x0)/(x1-x0)*1024,(z-z0)/(z1-z0)*1024));ctx.closePath();ctx.fill();
 }
 const tex=new T.CanvasTexture(mask);tex.flipY=false;tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;
 const compile=m.onBeforeCompile;
 m.onBeforeCompile=sh=>{
  compile(sh);sh.uniforms.landMask={value:tex};
  sh.fragmentShader="uniform sampler2D landMask;\n"+sh.fragmentShader.replace("#include <color_fragment>",
   "#include <color_fragment>\n vec2 landUV=(vPave.xz-vec2("+x0.toFixed(1)+","+z0.toFixed(1)+"))/vec2("+ (x1-x0).toFixed(1)+","+ (z1-z0).toFixed(1)+"); if(all(greaterThanEqual(landUV,vec2(0.0)))&&all(lessThanEqual(landUV,vec2(1.0)))&&texture2D(landMask,landUV).r<.5)discard;");
 };
 m.customProgramCacheKey=()=>"rochester-land-mask";
 return new T.Mesh(g,m);
}
function buildings(data,night,terrain,maps){
 const p=[],n=[],c=[],bases=[],facades=[];let base=0,style=0;
 const tri=(a,b,d,normal,color,uv=[[0,0,0],[0,0,0],[0,0,0]])=>{[a,b,d].forEach((v,i)=>{p.push(...v);n.push(...normal);c.push(color.r,color.g,color.b);bases.push(base);facades.push(...uv[i],style);});};
 for(const [poly,h,type,name] of data){
  if(poly.length<3)continue;
  const rng=random(hash(name||poly[0].join(","))),pal=palettes[type]||palettes.yes;
  const cx=poly.reduce((s,p)=>s+p[0],0)/poly.length,cz=poly.reduce((s,p)=>s+p[1],0)/poly.length;
  base=terrain.height(cx,cz);
  const modern=type==="office"||type==="commercial";
  const stone=type==="church"||type==="parking";
  style=(modern&&rng()<.76?2:stone?1:rng()<.30?1:0)+rng()*.90;
  const color=col(pal[Math.floor(rng()*pal.length)]),roof=color.clone().multiplyScalar(.72);
  let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-b[0]*a[1];}
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.03)continue;
   const sign=area>0?1:-1,normal=[sign*dz/len,0,-sign*dx/len];
   const A=[a[0],terrain.height(...a)-.15,a[1]],B=[b[0],terrain.height(...b)-.15,b[1]],C=[b[0],base+h,b[1]],D=[a[0],base+h,a[1]];
   tri(A,B,C,normal,color,[[0,A[1]-base,len],[len,B[1]-base,len],[len,h,len]]);
   tri(A,C,D,normal,color,[[0,A[1]-base,len],[len,h,len],[0,h,len]]);
  }
  const pts=poly.map(([x,z])=>new T.Vector2(x,z));
  for(const [a,b,d] of T.ShapeUtils.triangulateShape(pts,[])){
   const v=i=>[poly[i][0],base+h,poly[i][1]];
   tri(v(d),v(b),v(a),[0,1,0],roof);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute("cityFacade",new T.Float32BufferAttribute(facades,4));
 g.setAttribute("cityBase",new T.Float32BufferAttribute(bases,1));g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(n,3));g.setAttribute("color",new T.Float32BufferAttribute(c,3));
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
 facadeMaterial(m,maps,night);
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
export function createCity(data,terrain=flatTerrain,photos={}){
 const group=new T.Group(),night={value:0},time={value:0},maps=cityMaterials();
 const ground=terrainMesh(terrain,data.areas.filter(a=>a[0]==="water").map(a=>a[1]),maps);group.add(ground);
 const by=k=>data.areas.filter(a=>a[0]===k).map(a=>a[1]);
 const green=surface(by("green"),0x596c47,.07,terrain),parking=surface(by("parking"),0x56575a,.08,terrain);
 green.material=groundMaterial(green.material,maps,"grass");parking.material=groundMaterial(parking.material,maps,"parking");group.add(green,parking);
 const water=surface(by("water"),0x28535e,.10,terrain);
 water.material=new T.MeshPhongMaterial({color:0x315762,shininess:35,side:T.DoubleSide});
 water.material.onBeforeCompile=sh=>{
  sh.uniforms.uTime=time;sh.uniforms.uNight=night;sh.uniforms.riverNormal={value:maps.water};
  sh.vertexShader="varying vec3 vWater;\n"+sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vWater=position;");
  sh.fragmentShader="uniform float uTime;uniform float uNight;uniform sampler2D riverNormal;varying vec3 vWater;\n"+sh.fragmentShader
   .replace("#include <color_fragment>",`#include <color_fragment>
    vec2 p=vWater.xz;
    vec2 n1=texture2D(riverNormal,p/8.0+vec2(uTime*.009,uTime*.004)).xy*2.0-1.0;
    vec2 n2=texture2D(riverNormal,mat2(.8,-.6,.6,.8)*p/13.0-vec2(uTime*.004,uTime*.006)).xy*2.0-1.0;
    vec2 slope=n1*.72+n2*.48;
    vec3 wn=normalize(vec3(slope.x,1.0,slope.y));
    vec3 eye=normalize(cameraPosition-vWater);
    float fres=pow(1.0-clamp(dot(wn,eye),0.0,1.0),3.0);
    float grain=clamp(.5+dot(slope,vec2(.5,.5)),0.0,1.0);
    vec3 sky=mix(vec3(.20,.28,.34),vec3(.035,.055,.09),uNight);
    diffuseColor.rgb=mix(diffuseColor.rgb*mix(.78,1.12,grain),sky,fres*.68);
   `).replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\n normal=normalize(mat3(viewMatrix)*wn);");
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
 const shade=surface(shadows,0x1c2025,.19,terrain);
 shade.material=new T.MeshBasicMaterial({color:0x1c2025,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
 group.add(shade);
 const foot=new Set(["footway","path","pedestrian","steps","cycleway"]);
 const streets=data.roads.filter(r=>!foot.has(r[0])),paths=data.roads.filter(r=>foot.has(r[0]));
 const asphalt=ribbons(streets,0x41464a,.16,0,terrain,maps,"asphalt");
 const dryColor=asphalt.material.color.clone();
 function setWeather(w){
  const wet=!!w&&/(RA|DZ|SN|PL|FZ)/.test(w.phenomena||"");
  asphalt.material.roughness=wet?.30:.96;
  asphalt.material.color.copy(dryColor).multiplyScalar(wet?.72:1);
 }
 group.add(ribbons(streets,0x909088,.13,4.2,terrain,maps,"paving"),asphalt,ribbons(paths,0x959286,.20,0,terrain,maps,"paving"));
 const interiorIndex=data.buildings.findIndex(([p])=>inside(189.1,81.5,p));
 const shell=interiorIndex<0?null:buildings([data.buildings[interiorIndex]],night,terrain,maps);
 group.add(buildings(data.buildings.filter((_,i)=>i!==interiorIndex),night,terrain,maps));
 if(shell)group.add(shell);
 const marks=[];
 for(const [type,w,pts,bridge] of streets){
  const profile=roadProfile(pts,bridge,terrain);
  if(!["primary","secondary","tertiary"].includes(type))continue;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<4||len>200)continue;
   const yaw=Math.atan2(dx,dz);
   for(let d=3;d<len-2;d+=8){const x=a[0]+dx*d/len,z=a[1]+dz*d/len;marks.push([x,profile(x,z,i-1,d/len)+.178,z,.11,.015,2.5,yaw]);}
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
 const trunks=[],crowns=[],tips=[],litter=[],branches=[];
 for(const [x,z] of trees.slice(0,550)){
  const size=.72+rng()*.65,y=terrain.height(x,z),turn=rng()*Math.PI*2;
  trunks.push([x,y+1.4*size,z,.16*size,2.8*size,.16*size,turn]);
  const tint=[0x526b42,0x66794a,0x566b40,0x718153][Math.floor(rng()*4)];
  crowns.push([x,y+3.8*size,z,1.13*size,1.65*size,1.13*size,turn,tint]);
  for(let j=0;j<6;j++){
   const a=turn+j*Math.PI/3,r=(.85+rng()*.38)*size;
   const xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r,yy=y+(3.15+rng()*1.08)*size;
   tips.push([xx,yy,zz,(.56+rng()*.30)*size,(.7+rng()*.48)*size,(.56+rng()*.30)*size,a,tint]);
   branches.push([[x,y+2.0*size,z],[xx,yy,zz],.07*size]);
  }
  if(rng()<.55)for(let j=0;j<3;j++){
   const a=rng()*6.28,r=(.4+rng()*1.3)*size,xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r;
   litter.push([xx,terrain.height(xx,zz)+.105,zz,.25+rng()*.4,.025,.23+rng()*.35,a,0x85704e]);
  }
 }
 group.add(instances(new T.CylinderGeometry(1,1,1,8),propMaterial(maps,"bark"),trunks));
 group.add(instances(new T.IcosahedronGeometry(1,1),propMaterial(maps,"grass",{roughness:1}),crowns));
 group.add(instances(new T.IcosahedronGeometry(1,0),propMaterial(maps,"grass",{roughness:1,flatShading:true}),tips));
 group.add(instances(new T.IcosahedronGeometry(1,0),propMaterial(maps,"leaves",{roughness:1}),litter));
 const branchMesh=new T.InstancedMesh(new T.CylinderGeometry(.48,1,1,6),propMaterial(maps,"bark"),branches.length);
 const temp=new T.Object3D(),up=new T.Vector3(0,1,0);
 branches.forEach(([a,b,r],i)=>{
  const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p);
  temp.position.copy(p).addScaledVector(d,.5);temp.quaternion.setFromUnitVectors(up,d.clone().normalize());
  temp.scale.set(r,d.length(),r);temp.updateMatrix();branchMesh.setMatrixAt(i,temp.matrix);
 });
 group.add(branchMesh);
 // Traffic uses mapped street centerlines and fades at the ends of each route.
 const drives=streets.filter(r=>["primary","secondary","tertiary","residential"].includes(r[0])).map(r=>{
  const profile=roadProfile(r[2],r[3],terrain);
  const pts=r[2].map(([x,z],i)=>({x,z,y:profile(x,z,Math.min(i,r[2].length-2),i===r[2].length-1?1:0)})),lengths=[0];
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
 const detailLight=addDetails(group,data,night,terrain,maps);
 const photoLight=addPhotoFacades(group,data.buildings,photos,terrain,night);
 function animate(t){
  detailLight();photoLight();
  time.value=t;shade.material.opacity=.16*(1-night.value);for(const c of cars){
   const d=(t*c.speed+c.offset)%c.route.total,a=sampleRoute(c.route,d),yaw=a.yaw;
   c.car.position.set(a.x+Math.cos(yaw)*c.side*1.8,(a.y||0)+.16,a.z-Math.sin(yaw)*c.side*1.8);
   c.car.rotation.y=yaw;const fade=Math.min(1,d/5,(c.route.total-d)/5);c.car.scale.setScalar(Math.max(.001,fade));
  }
 }
 return {group,night,animate,setWeather,setInterior(active){if(shell)shell.visible=!active;}};
}

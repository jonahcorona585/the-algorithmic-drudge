import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {random} from "./navigation.js";
import {propMaterial} from "./materials.js";

export function foliageSeason(month){
 return month===12||month<=2?"winter":month<=4?"spring":month>=10?"fall":"summer";
}
function treeTemplate(seed,evergreen,sparse){
 const r=random(seed),wood=[],positions=[],colors=[],uv=[],flex=[],indices=[];
 const up=new T.Vector3(0,1,0),V=(x,y,z)=>new T.Vector3(x,y,z);
 function branch(a,b,r0,r1){
  const d=b.clone().sub(a),g=new T.CylinderGeometry(r1,r0,d.length(),6,1);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.clone().normalize()));
  g.translate(...a.clone().addScaledVector(d,.5).toArray());wood.push(g);
 }
 function leaf(base,dir,length,width,tint){
  const d=dir.clone().normalize(),side=new T.Vector3().crossVectors(d,V(r()-.5,.6,r()-.5)).normalize();
  const normal=new T.Vector3().crossVectors(side,d).normalize();
  const verts=[
   [base,0,0],[base.clone().addScaledVector(d,length*.45).addScaledVector(side,-width),0,.45],
   [base.clone().addScaledVector(d,length*.48).addScaledVector(normal,width*.24),.5,.48],
   [base.clone().addScaledVector(d,length*.45).addScaledVector(side,width),1,.45],
   [base.clone().addScaledVector(d,length),.5,1]
  ],k=positions.length/3;
  for(const [p,u,v] of verts){positions.push(...p.toArray());colors.push(tint.r,tint.g,tint.b);uv.push(u,v);flex.push(v*v);}
  indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3);
 }
 const trunkTop=V((r()-.5)*.24,evergreen?5.5:4.9,(r()-.5)*.24);
 branch(V(0,0,0),trunkTop,.18,.035);
 const tips=[];
 if(evergreen){
  for(let layer=0;layer<6;layer++){
   const y=1.45+layer*.69,rad=(6-layer)*.25;
   for(let j=0;j<5;j++){
    const a=j*1.256+layer*.77,base=V(0,y,0),end=V(Math.cos(a)*rad,y+.25,Math.sin(a)*rad);
    branch(base,end,.042*(1-layer*.1),.009);tips.push([base,end]);
   }
  }
 }else{
  for(let j=0;j<9;j++){
   const a=j*2.399+r()*.27,y=2.0+j*.28,rad=(1.65-j*.064)*(.85+r()*.3);
   const base=V(0,y,0),fork=V(Math.cos(a)*rad*.65,y+.64,Math.sin(a)*rad*.65);
   branch(base,fork,.080-j*.004,.031);
   for(const sign of [-1,1]){
    const b=a+sign*(.38+r()*.23),end=V(fork.x+Math.cos(b)*rad*.62,fork.y+.58+r()*.3,fork.z+Math.sin(b)*rad*.62);
    branch(fork,end,.031,.010);tips.push([fork,end]);
    const twig=end.clone().add(V(Math.cos(b+.9)*.28,.27,Math.sin(b+.9)*.28));
    branch(end,twig,.012,.004);
   }
  }
 }
 for(const [a,b] of tips){
  const count=sparse?2:evergreen?13:17;
  for(let j=0;j<count;j++){
   const t=.42+r()*.62,base=a.clone().lerp(b,t);
   const angle=r()*Math.PI*2,dir=V(Math.cos(angle),evergreen?.22:(r()-.35)*1.1,Math.sin(angle));
   const tint=new T.Color().setRGB(.65+r()*.32,.71+r()*.27,.58+r()*.31);
   leaf(base,dir,evergreen?.28+r()*.18:.13+r()*.12,evergreen?.035:.055+r()*.036,tint);
  }
 }
 const foliage=new T.BufferGeometry();
 foliage.setIndex(indices);foliage.setAttribute("position",new T.Float32BufferAttribute(positions,3));
 foliage.setAttribute("color",new T.Float32BufferAttribute(colors,3));foliage.setAttribute("leafUv",new T.Float32BufferAttribute(uv,2));
 foliage.setAttribute("leafFlex",new T.Float32BufferAttribute(flex,1));foliage.computeVertexNormals();
 return {wood:mergeGeometries(wood),foliage};
}
export function createVegetation(trees,terrain,maps,month){
 const group=new T.Group(),clock={value:0},season=foliageSeason(month);
 const leafMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.86});
 leafMat.onBeforeCompile=sh=>{
  sh.uniforms.windTime=clock;
  sh.vertexShader="uniform float windTime;attribute float leafFlex;attribute vec2 leafUv;varying vec2 vLeaf;\n"+
   sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vLeaf=leafUv;float gust=sin(windTime*1.65+position.x*3.1+position.z*2.4+instanceMatrix[3].x*.07); transformed.x+=leafFlex*gust*.032;transformed.y+=leafFlex*sin(windTime*2.1+position.z*4.0)*.014;");
  sh.fragmentShader="varying vec2 vLeaf;\n"+sh.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\n float vein=1.0-smoothstep(.012,.05,abs(vLeaf.x-.5));diffuseColor.rgb*=1.0+vein*.09;");
 };
 leafMat.customProgramCacheKey=()=>"downtown-leaves-wind-v1";
 const bark=propMaterial(maps,"barkAlt",{roughness:.95}),rng=random(585934),dummy=new T.Object3D();
 const buckets=Array.from({length:6},()=>[]);
 const palette=season==="winter"?[0x765b3e,0x87714e]:season==="fall"?[0x9a652e,0xa38c44,0x85643b]:season==="spring"?[0x6d873f,0x758c50]:[0x526b38,0x60773d,0x6c8049];
 for(const [x,z] of trees){
  const evergreen=rng()<.16,variant=evergreen?3+Math.floor(rng()*3):Math.floor(rng()*3);
  const scale=.75+rng()*.6,angle=rng()*Math.PI*2;
  const tint=evergreen?0x395f47:palette[Math.floor(rng()*palette.length)];
  buckets[variant].push({x,z,y:terrain.height(x,z),scale,angle,tint,evergreen});
 }
 buckets.forEach((items,i)=>{
  if(!items.length)return;
  const evergreen=i>=3,template=treeTemplate(751+i*97,evergreen,season==="winter"&&!evergreen);
  const trunks=new T.InstancedMesh(template.wood,bark,items.length),leaves=new T.InstancedMesh(template.foliage,leafMat,items.length);
  items.forEach((v,j)=>{
   dummy.position.set(v.x,v.y,v.z);dummy.rotation.set(0,v.angle,0);dummy.scale.setScalar(v.scale);dummy.updateMatrix();
   trunks.setMatrixAt(j,dummy.matrix);leaves.setMatrixAt(j,dummy.matrix);leaves.setColorAt(j,new T.Color(v.tint));
  });
  group.add(trunks,leaves);
 });
 return {group,update(t){clock.value=t;}};
}

// The renderer and collision map must use the very same tree positions.
export function worldTrees(data){
 const inside=(x,z,p)=>{let on=false;for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])on=!on;
 }return on;};
 const trees=[...data.trees],rng=random(585);
 for(const [kind,poly] of data.areas){
  if(kind!=="green")continue;
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
  for(let i=0;i<Math.min(60,(x1-x0)*(z1-z0)/100);i++){
   const x=x0+rng()*(x1-x0),z=z0+rng()*(z1-z0);
   if(inside(x,z,poly)&&!data.buildings.some(([p])=>inside(x,z,p)))trees.push([x,z]);
  }
 }
 return trees.slice(0,550);
}

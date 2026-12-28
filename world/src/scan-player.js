import * as T from "three";
import {makePlayer} from "./player.js";
import {loadStaticScan} from "./scan-data.js";
import {personalGuide} from "./personal-guide.js";
// Joint guides use the source model’s Z-up coordinates. Other scans are reference only.
export const scanGuides={
 "jonah-original":personalGuide,
 "HSR0015-Body-023":{center:[.10,-.055], joints:{
  pelvis:[.10,-.035,.90],torso:[.09,-.02,1.08],head:[.07,0,1.48],
  upperL:[-.06,-.025,1.40],lowerL:[-.07,.015,1.18],handL:[-.07,.04,.96],
  upperR:[.22,-.065,1.40],lowerR:[.25,-.07,1.18],handR:[.25,-.08,.96],
  thighL:[.015,-.005,.88],shinL:[-.03,-.13,.47],footL:[-.04,-.25,.09],toeL:[-.04,-.13,.035],
  thighR:[.18,-.06,.88],shinR:[.20,-.06,.47],footR:[.16,-.025,.09],toeR:[.16,.10,.035]}},
 "HSR0042-Body-018":{center:[.04,0], joints:{
  pelvis:[.04,.015,.96],torso:[.04,.02,1.16],head:[.05,-.03,1.57],
  upperL:[-.16,.02,1.48],lowerL:[-.17,.08,1.22],handL:[.01,.16,1.03],
  upperR:[.25,.02,1.48],lowerR:[.26,.08,1.22],handR:[.08,.16,1.03],
  thighL:[-.08,-.02,.94],shinL:[-.11,-.04,.50],footL:[-.16,-.04,.10],toeL:[-.16,.09,.035],
  thighR:[.16,-.02,.94],shinR:[.17,-.05,.50],footR:[.23,-.03,.10],toeR:[.23,.10,.035]}}
};
const parent={pelvis:null,torso:"pelvis",head:"torso",
 upperL:"torso",lowerL:"upperL",upperR:"torso",lowerR:"upperR",
 thighL:"pelvis",shinL:"thighL",footL:"shinL",thighR:"pelvis",shinR:"thighR",footR:"shinR"};
const names=Object.keys(parent);
const ends={pelvis:"torso",torso:"head",head:null,upperL:"lowerL",lowerL:"handL",
 upperR:"lowerR",lowerR:"handR",thighL:"shinL",shinL:"footL",footL:"toeL",
 thighR:"shinR",shinR:"footR",footR:"toeR"};
const cache=new Map();
function segmentDistanceSquared(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy+(p.z-a.z)*dz)/(dx*dx+dy*dy+dz*dz||1)));
 return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2+(p.z-a.z-t*dz)**2;
}
export function loadScan(id){
 if(cache.has(id))return cache.get(id);
 const promise=(async()=>{
  const guide=scanGuides[id];if(!guide)throw Error("No animation guide for "+id);
  const raw=await loadStaticScan(id),positions=raw.geometry.attributes.position.array,n=positions.length/3;
  const scale=raw.scale;
  const uv=raw.geometry.attributes.uv.array,indices=raw.geometry.index.array;
  const joints={};for(const [key,[x,y,z]] of Object.entries(guide.joints)){
   joints[key]=new T.Vector3(guide.center[0]-x,z,y-guide.center[1]).multiplyScalar(scale);
  }
  const pos=positions,skinIndex=new Uint16Array(n*4),weight=new Float32Array(n*4);
  const p=new T.Vector3(),segments=names.map(name=>{
   const a=joints[name],b=ends[name]?joints[ends[name]]:a.clone().add(new T.Vector3(0,.20,0));
   return [a,b];
  });
  for(let i=0;i<n;i++){
   p.fromArray(pos,i*3);
   const scores=segments.map(([a,b],j)=>{
    let d=segmentDistanceSquared(p,a,b);
    // Restrict limbs to their own side below the pelvis.
    const side=names[j].endsWith("L")?1:names[j].endsWith("R")?-1:0;
    if(side&&p.y<1.02&&p.x*side<-.015)d+=.18;
    return [j,1/Math.pow(d+.0025,2.7)];
   }).sort((a,b)=>b[1]-a[1]).slice(0,4);
   const sum=scores.reduce((s,x)=>s+x[1],0);
   scores.forEach(([j,w],k)=>{skinIndex[i*4+k]=j;weight[i*4+k]=w/sum;});
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(pos,3));g.setAttribute("uv",new T.BufferAttribute(uv,2));
  g.setAttribute("skinIndex",new T.BufferAttribute(skinIndex,4));g.setAttribute("skinWeight",new T.BufferAttribute(weight,4));
  g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();
  return {geometry:g,texture:raw.texture,joints,personal:!!guide.personal};
 })();
 cache.set(id,promise);return promise;
}
export function scanMesh(template){
 const material=new T.MeshStandardMaterial({map:template.texture,roughness:.88,side:T.DoubleSide,
  alphaTest:template.personal ? .46 : 0,color:template.personal?0xe6e6e6:0xffffff});
 // The illustration already contains lighting. A small baked-light contribution
 // keeps its face and clothing readable under the city's changing sun.
 if(template.personal){material.emissive.setHex(0xffffff);material.emissiveMap=template.texture;material.emissiveIntensity=.25;}
 const mesh=new T.SkinnedMesh(template.geometry,material);
 const bones=names.map(n=>{const b=new T.Bone();b.name=n;return b;});
 names.forEach((n,i)=>{
  const p=parent[n];bones[i].position.copy(template.joints[n]);
  if(p){bones[i].position.sub(template.joints[p]);bones[names.indexOf(p)].add(bones[i]);}
  else mesh.add(bones[i]);
 });
 mesh.bind(new T.Skeleton(bones));mesh.frustumCulled=false;
 return {mesh,bones};
}
// Drive scan joints with the same capture-informed procedural rig used for
// navigation. The scans keep their original clothing and shape.
export function makeScanPlayer(id,profile,template){
 const driver=makePlayer(id,null,profile),root=driver.root;
 for(const child of root.children)child.visible=false;
 const {mesh,bones}=scanMesh(template);root.add(mesh);
 const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x101720,transparent:true,opacity:.24,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.scale.set(.38,.29,1);shadow.position.y=.025;root.add(shadow);
 // Reference pose removes the procedural rig's standing knee bend before
 // applying its motion to the captured scan.
 const reference={points:[{x:0,y:0,z:0},{x:0,y:0,z:100},{x:0,y:0,z:0}],lengths:[0,100,200],total:200};
 driver.update(reference,40,1,0,null,"",0);
 const neutral=driver.poseRotations(),inverse={};
 for(const [k,q] of Object.entries(neutral))inverse[k]=q.clone().invert();
 const delta=new T.Quaternion(),invParent=new T.Quaternion(),local=new T.Quaternion();
 function update(...args){
  driver.update(...args);const pose=driver.poseRotations(),deltas={};
  names.forEach((n,i)=>{
   const channel=n==="pelvis"?null:n;
   const d=channel&&pose[channel]?delta.copy(pose[channel]).multiply(inverse[channel]):delta.identity();
   deltas[n]=d.clone();
   if(parent[n])local.copy(deltas[parent[n]]).invert().multiply(d);
   else local.copy(d);
   bones[i].quaternion.copy(local);
  });
 }
 return {root,update,equip:()=>{},dispose(){shadow.geometry.dispose();shadow.material.dispose();mesh.material.dispose();mesh.skeleton.dispose();driver.dispose();}};
}

// Preserve the authorized appearance if the depth mesh fails to download.
export async function makePersonalFallback(id,profile){
 const texture=await new T.TextureLoader().loadAsync(new URL("scene-cast/jonah-stand.webp",document.baseURI).href);
 texture.colorSpace=T.SRGBColorSpace;
 const driver=makePlayer(id,null,profile),root=driver.root;
 for(const child of root.children)child.visible=false;
 const plane=new T.Mesh(new T.PlaneGeometry(1.76*240/663,1.76),
  new T.MeshBasicMaterial({map:texture,alphaTest:.46,side:T.DoubleSide}));
 plane.position.y=.88;root.add(plane);
 return {root,update:driver.update,equip:()=>{},dispose(){
  plane.geometry.dispose();plane.material.dispose();texture.dispose();driver.dispose();
 }};
}

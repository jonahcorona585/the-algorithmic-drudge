import * as T from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {loadStaticScan} from "./scan-data.js";
import {loadScan,makeScanPlayer,scanGuides} from "./scan-player.js";
const viewport=document.querySelector("#viewer"),list=document.querySelector("#scans"),motion=document.querySelector("#motion"),status=document.querySelector("#status");
const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
renderer.outputColorSpace=T.SRGBColorSpace;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));viewport.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x17212b);
const camera=new T.PerspectiveCamera(38,1,.1,50);camera.position.set(0,1.15,3.6);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.88,0);controls.enableDamping=true;controls.minDistance=1.3;controls.maxDistance=7;
scene.add(new T.HemisphereLight(0xe5efff,0x74685e,2.1));
const light=new T.DirectionalLight(0xffe8c7,2.3);light.position.set(3,5,4);scene.add(light);
const floor=new T.Mesh(new T.CircleGeometry(2,48),new T.MeshStandardMaterial({color:0x29313a,roughness:1}));floor.rotation.x=-Math.PI/2;scene.add(floor);
let current=null,sequence=0,animated=false,playing=false,start=0,driver=null;
function clear(){
 if(current){scene.remove(current);if(driver)driver.dispose();else current.material.dispose();}
 current=null;driver=null;animated=false;
}
async function show(id,animate=false){
 const seq=++sequence;status.textContent="Loading scan…";motion.disabled=true;
 try{
  const can=!!scanGuides[id];let object,rig=null;
  if(animate&&can){
   const template=await loadScan(id);if(seq!==sequence)return;
   const profile={seed:23,skin:0x996a50,shirt:0x535b48,pants:0x324e68,shoe:0x353638,build:1,height:1,body:"average"};
   rig=makeScanPlayer(id,profile,template);object=rig.root;
  }else{
   const t=await loadStaticScan(id);if(seq!==sequence)return;
   object=new T.Mesh(t.geometry,new T.MeshStandardMaterial({map:t.texture,side:T.DoubleSide,roughness:.88}));
  }
  clear();current=object;driver=rig;animated=!!rig;scene.add(object);start=performance.now();motion.disabled=!can;
  motion.textContent=animated?"Show original scan":"Preview captured motion";
  status.textContent=can?(animated?"Retargeted motion preview":"Original scan · motion preview available"):"Original scan · reference only";
 }catch(e){status.textContent=e.message;motion.disabled=false;}
}
motion.onclick=()=>show(list.value,!animated);list.onchange=()=>show(list.value);
fetch("human-library/manifest.json").then(r=>r.json()).then(d=>{
 for(const s of d.scans){const o=document.createElement("option");o.value=s.id;o.textContent=s.id;list.append(o);}
 show(list.value);
}).catch(()=>status.textContent="Library unavailable");
new ResizeObserver(()=>{const w=viewport.clientWidth,h=viewport.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}).observe(viewport);
const route={points:[{x:0,y:0,z:0},{x:0,y:0,z:8},{x:0,y:0,z:0}],lengths:[0,8,16],total:16};
function frame(t){
 if(animated&&driver){
  const clock=(t-start)/1000;driver.update(route,clock*1.25,.033,1,null,"",clock);
  current.position.set(0,0,0);current.rotation.set(0,0,0);
 }
 controls.update();renderer.render(scene,camera);requestAnimationFrame(frame);
}requestAnimationFrame(frame);

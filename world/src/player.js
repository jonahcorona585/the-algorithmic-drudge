import * as T from "three";
import {gaitFoot,sampleRoute,hash,random} from "./navigation.js";
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), down=V(0,-1,0);
const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.88});
const ball=new T.SphereGeometry(1,16,12);
const tube=new T.CylinderGeometry(1,1,1,12);
function mesh(parent,g,m,x,y,z,sx=1,sy=1,sz=1){
 const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o;
}
function group(parent){const g=new T.Group();parent.add(g);return g;}
function sphere(p,m,x,y,z,a,b,c){return mesh(p,ball,m,x,y,z,a,b,c);}
function segment(p,m,y,len,r1,r2,depth=1){
 const g=new T.CylinderGeometry(r1,r2,len,14);return mesh(p,g,m,0,y,0,1,1,depth);
}
function colorsFor(image,id){
 const r=random(hash(id)),fallback={skin:0x966a50,shirt:[0x454b58,0x6b4d3b,0x35464e,0x604746][Math.floor(r()*4)],pants:0x303d50,shoe:0x443d38,hair:0x28221f,face:null};
 if(!image)return fallback;
 try{
  const c=document.createElement("canvas");c.width=160;c.height=360;
  const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0,160,360);
  const pix=ctx.getImageData(0,0,160,360).data;
  let minX=160,minY=360,maxX=0,maxY=0;
  for(let y=0;y<360;y++)for(let x=0;x<160;x++)if(pix[(y*160+x)*4+3]>80){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  if(maxY-minY<80||maxX-minX<15)return fallback;
  const sample=(top,bottom)=>{
   let rs=[],gs=[],bs=[];
   for(let y=Math.floor(minY+(maxY-minY)*top);y<minY+(maxY-minY)*bottom;y++)for(let x=minX;x<=maxX;x++){
    const i=(y*160+x)*4;if(pix[i+3]>110){rs.push(pix[i]);gs.push(pix[i+1]);bs.push(pix[i+2]);}
   }
   if(!rs.length)return null;
   const med=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
   return (med(rs)<<16)|(med(gs)<<8)|med(bs);
  };
  fallback.skin=sample(.08,.16)||fallback.skin;fallback.shirt=sample(.24,.46)||fallback.shirt;
  fallback.pants=sample(.53,.79)||fallback.pants;fallback.shoe=sample(.91,.99)||fallback.shoe;
  fallback.hair=sample(.01,.065)||fallback.hair;
  // Wrap the uploaded face onto the curved head. The rear remains modeled geometry.
  const atlas=document.createElement("canvas");atlas.width=512;atlas.height=256;
  const ac=atlas.getContext("2d");ac.fillStyle="#"+fallback.skin.toString(16).padStart(6,"0");ac.fillRect(0,0,512,256);
  const face=document.createElement("canvas");face.width=96;face.height=128;
  const fc=face.getContext("2d"),w=maxX-minX,h=maxY-minY;
  fc.drawImage(c,minX+w*.2,minY+h*.025,w*.6,h*.17,0,0,96,128);
  fc.globalCompositeOperation="destination-in";
  const grad=fc.createRadialGradient(48,64,32,48,64,76);grad.addColorStop(0,"white");grad.addColorStop(1,"transparent");
  fc.fillStyle=grad;fc.fillRect(0,0,96,128);ac.drawImage(face,91,46,74,155);
  const tex=new T.CanvasTexture(atlas);tex.colorSpace=T.SRGBColorSpace;fallback.face=tex;
  return fallback;
 }catch{return fallback;}
}
export function makePlayer(id,image){
 const c=colorsFor(image,id),root=new T.Group();
 const soleMat=mat(0x28282a);
 const skin=mat(c.skin),cloth=mat(c.shirt),denim=mat(c.pants),shoe=mat(c.shoe),hair=mat(c.hair);
 const torso=group(root);torso.position.y=.88;
 sphere(torso,denim,0,.015,0,.165,.13,.12);
 segment(torso,cloth,.255,.43,.205,.15,.62);
 sphere(torso,cloth,0,.45,0,.215,.095,.13);
 // The garment has a collar, hem and a subtle front seam.
 sphere(torso,cloth,0,.48,-.075,.14,.09,.095);
 const trim=mat(new T.Color(c.shirt).multiplyScalar(.72));
 const hem=mesh(torso,new T.TorusGeometry(.151,.012,8,24),trim,0,.053,0,1,1,.66);hem.rotation.x=Math.PI/2;
 mesh(torso,new T.BoxGeometry(.009,.32,.008),trim,0,.26,.125);
 for(const side of [-1,1]){
  const pocket=mesh(torso,new T.BoxGeometry(.065,.065,.012),trim,side*.09,.19,.105);
  pocket.rotation.z=side*.13;
 }
 segment(torso,skin,.52,.11,.065,.07);
 const head=group(torso);head.position.y=.56;
 const headMat=c.face?new T.MeshStandardMaterial({map:c.face,roughness:.9}):skin;
 sphere(head,headMat,0,.135,.005,.114,.151,.115);
 sphere(head,skin,-.113,.13,0,.025,.042,.028);sphere(head,skin,.113,.13,0,.025,.042,.028);
 sphere(head,skin,0,.12,.112,.026,.034,.034);
 const eyes=mat(0x26211f);
 for(const s of [-1,1])sphere(head,eyes,s*.043,.151,.107,.017,.009,.009);
 sphere(head,hair,0,.231,-.021,.117,.070,.112);
 sphere(head,hair,0,.165,-.079,.105,.089,.052);
 const lip=mat(0x705049);
 sphere(head,lip,0,.087,.106,.032,.006,.009);
 for(const side of [-1,1]){
  const brow=sphere(head,hair,side*.045,.175,.105,.028,.007,.008);brow.rotation.z=side*.09;
 }
 const arms=[];
 for(const s of [-1,1]){
  const shoulder=group(torso);shoulder.position.set(s*.188,.433,0);
  sphere(shoulder,cloth,0,-.015,0,.081,.083,.081);
  segment(shoulder,cloth,-.155,.28,.075,.057);
  const elbow=group(shoulder);elbow.position.y=-.295;
  sphere(elbow,cloth,0,0,0,.058,.059,.058);
  segment(elbow,cloth,-.125,.24,.058,.042);
  sphere(elbow,skin,0,-.264,0,.041,.065,.033);
  sphere(elbow,skin,-s*.032,-.250,.012,.018,.033,.018);
  arms.push({s,shoulder,elbow});
 }
 const legs=[];
 for(const s of [-1,1]){
  const thigh=group(root),shin=group(root),foot=group(root);
  segment(thigh,denim,-.215,.43,.094,.072);
  sphere(shin,denim,0,0,0,.074,.074,.074);
  segment(shin,denim,-.215,.43,.071,.05);
  sphere(foot,shoe,0,-.022,.062,.063,.052,.137);
  const sole=mesh(foot,new T.SphereGeometry(1,16,8),soleMat,0,-.059,.06,.065,.023,.14);
  legs.push({s,thigh,shin,foot});
 }
 const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x101720,transparent:true,opacity:.24,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.scale.set(.37,.28,1);root.add(shadow);
 const accessories=group(torso),handGear=group(arms[1].elbow),gold=new T.MeshStandardMaterial({color:0xe6ae37,metalness:.7,roughness:.28}),dark=mat(0x15191e);
 let accessoryKey="";
 function equip(keys){
  const key=keys.slice().sort().join("|");if(key===accessoryKey)return;accessoryKey=key;
  while(accessories.children.length)accessories.remove(accessories.children[0]);
  while(handGear.children.length)handGear.remove(handGear.children[0]);
  if(keys.includes("gold-chain")){
   const chain=mesh(accessories,new T.TorusGeometry(.125,.014,8,32),gold,0,.46,.015,1,1,.9);
   chain.rotation.x=Math.PI/2; sphere(accessories,gold,0,.345,.123,.038,.048,.018);
  }
  if(keys.includes("crown")){
   const crown=mesh(accessories,new T.CylinderGeometry(.108,.10,.085,10),gold,0,.757,0);
   for(let i=0;i<8;i++){const a=i*Math.PI/4;sphere(accessories,gold,Math.sin(a)*.094,.812,Math.cos(a)*.094,.014,.034,.014);}
  }
  if(keys.includes("shades"))for(const s of [-1,1])sphere(accessories,dark,s*.046,.704,.11,.044,.025,.018);
  if(keys.includes("mic-flourish")||keys.includes("battle")){
   const hand=handGear;mesh(hand,tube,dark,0,-.32,.045,.022,.14,.022);
   sphere(hand,gold,0,-.39,.045,.044,.052,.044);
  }
  if(keys.includes("cash-fan"))for(let i=0;i<3;i++){
   const note=mesh(accessories,new T.BoxGeometry(.085,.14,.009),mat(0x7caa74),-.25+i*.024,.20,.10);
   note.rotation.z=(i-1)*.3;
  }
 }
 const q=new T.Quaternion(),axis=new T.Vector3(),hip=V(),ankle=V(),dir=V(),pole=V(),knee=V(),upper=V(),lower=V();
 let lastYaw=0,initialized=false;
 function update(route,dist,seconds,activity=1,turn=null,effect="",clock=0){
  const at=sampleRoute(route,dist);
  if(turn)at.yaw=turn.yaw;
  if(!initialized){lastYaw=at.yaw;initialized=true;}
  const diff=Math.atan2(Math.sin(at.yaw-lastYaw),Math.cos(at.yaw-lastYaw));
  lastYaw+=diff*Math.min(1,seconds*14);
  root.position.set(at.x,.15,at.z);root.rotation.y=lastYaw;
  const phase=dist/1.20*Math.PI*2;
  const bob=(.016*Math.cos(2*phase)-.005)*activity;
  const pelvis=.848+bob,shift=-.022*Math.sin(phase)*activity;
  torso.position.set(shift,pelvis,0);
  torso.rotation.set(.065*activity+.012*Math.sin(clock*1.5),
   -.13*Math.cos(phase-.25)*activity,.045*Math.sin(phase)*activity);
  head.rotation.set(.025*Math.sin(phase*2)*activity+.012*Math.sin(clock*1.5),
   .16*Math.sin(clock*.43)+.055*Math.sin(dist*.37),.018*Math.cos(phase)*activity);
  for(const {s,shoulder,elbow} of arms){
   shoulder.rotation.x=-s*.53*Math.cos(phase-.25)*activity-.045+(effect==="scene-dance"?s*.45*Math.sin(clock*7):0);
   shoulder.rotation.z=s*(.10+(effect==="scene-dance"?.22:0));
   elbow.rotation.x=-.35-.15*(1-s*Math.cos(phase-.25))*activity;
  }
  for(let j=0;j<2;j++){
   const {s,thigh,shin,foot}=legs[j],f=gaitFoot(dist,j*.5);
   const a=sampleRoute(route,f.from),b=sampleRoute(route,f.to);
   const fx=(a.x+Math.cos(a.yaw)*s*.105)*(1-f.t)+(b.x+Math.cos(b.yaw)*s*.105)*f.t;
   const fz=(a.z-Math.sin(a.yaw)*s*.105)*(1-f.t)+(b.z-Math.sin(b.yaw)*s*.105)*f.t;
   const dx=fx-at.x,dz=fz-at.z,cy=Math.cos(lastYaw),sy=Math.sin(lastYaw);
   hip.set(s*.098+shift,pelvis,0);
   ankle.set(dx*cy-dz*sy,.083+f.lift,dx*sy+dz*cy);
   if(turn){
    const step=Math.sin(turn.phase*Math.PI*4+j*Math.PI);
    ankle.set(s*.105,.083+Math.max(0,step)*Math.sin(turn.phase*Math.PI)*.055,s*Math.sin(turn.phase*Math.PI*4)*.025);
   }
   const roll=f.phase<.62?(-.17+.43*f.phase/.62):(.26-.43*((f.phase-.62)/.38));
   const pitch=turn?0:roll*activity;
   ankle.y+=Math.max(0,Math.sin(pitch)*.18,-Math.sin(pitch)*.075);
   dir.subVectors(ankle,hip);const len=Math.max(.01,Math.min(.859,dir.length()));dir.normalize();
   const along=(.43*.43-.43*.43+len*len)/(2*len);
   const height=Math.sqrt(Math.max(0,.43*.43-along*along));
   pole.set(0,0,1).addScaledVector(dir,-dir.z).normalize();
   knee.copy(hip).addScaledVector(dir,along).addScaledVector(pole,height);
   thigh.position.copy(hip);upper.subVectors(knee,hip).normalize();thigh.quaternion.setFromUnitVectors(down,upper);
   shin.position.copy(knee);lower.subVectors(ankle,knee).normalize();shin.quaternion.setFromUnitVectors(down,lower);
   foot.position.copy(ankle);foot.rotation.set(pitch,Math.atan2(Math.sin(a.yaw-lastYaw)*(1-f.t)+Math.sin(b.yaw-lastYaw)*f.t,Math.cos(a.yaw-lastYaw)*(1-f.t)+Math.cos(b.yaw-lastYaw)*f.t),0);
  }
  shadow.position.y=.015;
 }
 return {root,update,equip,dispose(){root.traverse(o=>{if(o.isMesh){if(o.material?.map)o.material.map.dispose();o.material?.dispose();}});}};
}

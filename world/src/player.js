import * as T from "three";
import {gaitFoot,sampleRoute,hash,random,WALK_STRIDE} from "./navigation.js";
import {characterMaterial} from "./character-materials.js";
import {capturedArms,usesPhone} from "./mocap.js";
import {walkingPitch,turnBlend} from "./personal-gait.js";
import {personalTorso,personalHead,personalArm,personalBoot,personalTrouserLeg,personalFabric} from "./personal-body.js";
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
 const r=random(hash(id)),fallback={skin:0x966a50,shirt:[0x454b58,0x6b4d3b,0x35464e,0x604746][Math.floor(r()*4)],pants:0x303d50,shoe:0x443d38,};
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
  return fallback;
 }catch{return fallback;}
}
// Only cropped clothing pixels are used. The head and the source photo are
// never attached to the model or sent to the renderer as textures.
function fabricTexture(image,top,bottom,left=0,right=1){
 if(!image)return null;
 try{
  const src=document.createElement("canvas");src.width=160;src.height=360;
  const c=src.getContext("2d",{willReadFrequently:true});c.drawImage(image,0,0,160,360);
  const data=c.getImageData(0,0,160,360).data;let x0=160,x1=0,y0=360,y1=0,transparent=0;
  for(let y=0;y<360;y++)for(let x=0;x<160;x++){
   if(data[(y*160+x)*4+3]>100){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
   else transparent++;
  }
  if(y1-y0<100||x1-x0<18||transparent<1200)return null;
  const w=x1-x0,h=y1-y0,cut=document.createElement("canvas");cut.width=cut.height=256;
  const ctx=cut.getContext("2d");
  ctx.drawImage(src,x0+w*left,y0+h*top,w*(right-left),h*(bottom-top),0,0,256,256);
  ctx.globalCompositeOperation="destination-in";
  const fade=ctx.createLinearGradient(0,0,256,0);
  fade.addColorStop(0,"transparent");fade.addColorStop(.13,"white");fade.addColorStop(.87,"white");fade.addColorStop(1,"transparent");
  ctx.fillStyle=fade;ctx.fillRect(0,0,256,256);
  const vertical=ctx.createLinearGradient(0,0,0,256);
  vertical.addColorStop(0,"transparent");vertical.addColorStop(.06,"white");vertical.addColorStop(.94,"white");vertical.addColorStop(1,"transparent");
  ctx.fillStyle=vertical;ctx.fillRect(0,0,256,256);
  const tex=new T.CanvasTexture(cut);tex.colorSpace=T.SRGBColorSpace;return tex;
 }catch{return null;}
}
function fabricPanel(parent,texture,y0,y1,r0,r1,depth,spread){
 if(!texture)return;
 const p=[],uv=[],idx=[],steps=16;
 for(let j=0;j<=4;j++)for(let i=0;i<=steps;i++){
  const v=j/4,u=i/steps,a=(u*2-1)*spread,r=r0+(r1-r0)*v;
  p.push(Math.sin(a)*r,y0+(y1-y0)*v,Math.cos(a)*r*depth);uv.push(u,v);
  if(j<4&&i<steps){const k=j*(steps+1)+i;idx.push(k,k+1,k+steps+1,k+1,k+steps+2,k+steps+1);}
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 parent.add(new T.Mesh(g,new T.MeshStandardMaterial({map:texture,transparent:true,depthWrite:false,roughness:1,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1})));
}
export function makePlayer(id,image,npc=null){
 const c=npc||colorsFor(image,id),root=new T.Group();
 if(npc?.height)root.scale.setScalar(npc.height);
 const soleMat=mat(0x28282a),trim=mat(new T.Color(c.shirt).multiplyScalar(.72));
 const personal=!!npc?.personal;
 const skin=characterMaterial(c.skin,"skin"),cloth=personal?personalFabric(c.shirt,"hoodie"):characterMaterial(c.shirt,"fabric"),
  denim=personal?personalFabric(c.pants,"denim"):characterMaterial(c.pants,"denim"),shoe=characterMaterial(c.shoe,"leather");
 const torso=group(root);torso.position.y=.88;if(npc)torso.scale.x=npc.build;
 if(personal)personalTorso(torso,{cloth,denim});
 else{
 const shirtPhoto=fabricTexture(image,.25,.46,.22,.78);
 fabricPanel(torso,shirtPhoto,.09,.43,.161,.207,.62,1.08);
 sphere(torso,denim,0,.015,0,.165,.13,.12);
 segment(torso,cloth,.255,.43,.205,.15,.62);
 sphere(torso,cloth,0,.45,0,.215,.095,.13);
 // The garment has a collar, hem and a subtle front seam.
 sphere(torso,cloth,0,.48,-.075,.14,.09,.095);
 const hem=mesh(torso,new T.TorusGeometry(.151,.012,8,24),trim,0,.053,0,1,1,.66);hem.rotation.x=Math.PI/2;
 mesh(torso,new T.BoxGeometry(.009,.32,.008),trim,0,.26,.125);
 for(const side of [-1,1]){
  const pocket=mesh(torso,new T.BoxGeometry(.065,.065,.012),trim,side*.09,.19,.105);
  pocket.rotation.z=side*.13;
 }
 }
 segment(torso,skin,.52,.11,.065,.07);
 const head=group(torso);head.position.y=.56;
 const headMat=skin;
 if(!personal)sphere(head,headMat,0,.135,.005,.114,.151,.115);
 if(personal){personalHead(head,{skin,cloth});}
 else if(npc&&!npc.mask){
  // Individually varied fictional faces and hair, built in the same 3D rig.
  const hair=mat(npc.hair),eyeWhite=mat(0xd9c9b5),iris=mat(0x29201b);
  for(const s of [-1,1]){
   sphere(head,skin,s*.112,.128,0,.024,.042,.022);
   sphere(head,eyeWhite,s*.040,.151,.108,.021,.009,.009);
   sphere(head,iris,s*.040,.151,.116,.008,.008,.005);
   const brow=sphere(head,hair,s*.043,.173,.106,.028,.006,.008);brow.rotation.z=-s*.10;
  }
  sphere(head,skin,0,.126,.118,.020,.036,.025);
  sphere(head,mat(new T.Color(c.skin).multiplyScalar(.64)),0,.080,.105,.029,.005,.008);
  sphere(head,hair,0,.231,-.012,.119,.071,.118);
  if(npc.hairStyle===1||npc.hairStyle===3){
   sphere(head,hair,0,.155,-.088,.106,npc.hairStyle===3?.15:.09,.066);
  }
  if(npc.hairStyle===2){
   for(let j=0;j<7;j++){const a=j*Math.PI*2/7;
    sphere(head,hair,Math.sin(a)*.074,.251,Math.cos(a)*.073-.01,.050,.048,.050);}
  }
  if(npc.cap){
   sphere(head,cloth,0,.247,-.008,.125,.065,.126);
   sphere(head,cloth,0,.225,.107,.095,.012,.091);
  }
  if(npc.glasses){
   const frames=mat(0x252629);
   for(const s of [-1,1]){
    const ring=mesh(head,new T.TorusGeometry(.026,.003,5,14),frames,s*.042,.152,.119,1,.70,1);
   }
   mesh(head,new T.BoxGeometry(.025,.004,.004),frames,0,.152,.121);
  }
  if(npc.coat===1){
   sphere(torso,cloth,0,.47,-.082,.15,.10,.095);
   for(const s of [-1,1])mesh(torso,new T.BoxGeometry(.012,.10,.009),trim,s*.063,.40,.13);
  }
  if(npc.coat===2){
   const collar=mesh(torso,new T.TorusGeometry(.072,.013,6,18),trim,0,.50,0);
   collar.rotation.x=Math.PI/2;
  }
 }else{
  // Account players retain the opaque privacy mask.
  const eyes=mat(0x25211d);
  for(const s of [-1,1])sphere(head,eyes,s*.043,.151,.107,.015,.007,.009);
  const weave=document.createElement("canvas");weave.width=128;weave.height=128;
  const wc=weave.getContext("2d");wc.fillStyle="#292c32";wc.fillRect(0,0,128,128);
  for(let x=0;x<128;x+=4){wc.fillStyle=x%8?"#24272d":"#33363c";wc.fillRect(x,0,1,128);}
  const clothTex=new T.CanvasTexture(weave);clothTex.colorSpace=T.SRGBColorSpace;clothTex.wrapS=clothTex.wrapT=T.RepeatWrapping;clothTex.repeat.set(3,2);
  const aperture=document.createElement("canvas");aperture.width=512;aperture.height=256;
  const ac=aperture.getContext("2d");ac.fillStyle="white";ac.fillRect(0,0,512,256);
  ac.fillStyle="black";ac.beginPath();ac.ellipse(128,113,46,14,0,0,Math.PI*2);ac.fill();
  const alpha=new T.CanvasTexture(aperture);
  const mask=new T.MeshStandardMaterial({map:clothTex,alphaMap:alpha,alphaTest:.5,roughness:1,side:T.DoubleSide});
  sphere(head,mask,0,.135,.005,.123,.16,.126);
  segment(torso,mat(0x292c32),.535,.11,.077,.079);
 }
 if(npc?.giants&&!personal){
  const hat=mat(0xb6915a),stitch=mat(0x263e62);
  sphere(head,hat,0,.247,-.008,.125,.067,.126);
  sphere(head,hat,0,.225,.107,.095,.012,.091);
  // Embroidered NY mark on the wheat cap.
  for(const [x,y,angle] of [[-.024,.252,0],[-.007,.252,0],[-.015,.252,.55],[.011,.262,-.55],[.025,.262,.55],[.018,.241,0]]){
   const m=mesh(head,new T.BoxGeometry(.004,.022,.004),stitch,x,y,.113);m.rotation.z=angle;
  }
 }
 const arms=[];
 for(const s of [-1,1]){
  const shoulder=group(torso);shoulder.position.set(s*.188,.433,0);
  const elbow=group(shoulder);elbow.position.y=-.295;
  if(personal)personalArm(shoulder,elbow,s,{cloth,skin});
  else{
  sphere(shoulder,cloth,0,-.015,0,.081,.083,.081);
  segment(shoulder,cloth,-.155,.28,.075,.057);
  sphere(elbow,cloth,0,0,0,.058,.059,.058);
  segment(elbow,cloth,-.125,.24,.058,.042);
  sphere(elbow,skin,0,-.264,0,.041,.065,.033);
  sphere(elbow,skin,-s*.032,-.250,.012,.018,.033,.018);
  }
  arms.push({s,shoulder,elbow});
 }
 const legs=[];
 for(const s of [-1,1]){
  const thigh=group(root),shin=group(root),foot=group(root);
  let deform=null;
  if(personal){personalBoot(foot,{shoe});deform=personalTrouserLeg(root,denim,s);}
  else{
  segment(thigh,denim,-.215,.43,.094,.072);
  sphere(shin,denim,0,0,0,.074,.074,.074);
  segment(shin,denim,-.215,.43,.071,.05);
  sphere(foot,shoe,0,-.022,.062,.063,.052,.137);
  const sole=mesh(foot,new T.SphereGeometry(1,16,8),soleMat,0,-.059,.06,.065,.023,.14);
  const pantsPhoto=fabricTexture(image,.54,.80,s<0?.20:.52,s<0?.48:.80);
  fabricPanel(thigh,pantsPhoto,-.39,-.025,.076,.096,1,1.0);
  fabricPanel(shin,pantsPhoto,-.39,-.025,.054,.073,1,1.0);
  }
  legs.push({s,thigh,shin,foot,deform});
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
 const motionUpper=V(),motionLower=V(),motionQ=new T.Quaternion(),elbowQ=new T.Quaternion(),inverse=new T.Quaternion();
 // Snapshot root-relative joint rotations for retargeting scanned meshes.
 function poseRotations(){
  const result={},mul=(...qs)=>qs.reduce((q,v)=>q.multiply(v),new T.Quaternion());
  result.torso=torso.quaternion.clone();result.head=mul(torso.quaternion,head.quaternion);
  for(const {s,shoulder,elbow} of arms){
   const side=s>0?"L":"R";
   result["upper"+side]=mul(torso.quaternion,shoulder.quaternion);
   result["lower"+side]=mul(torso.quaternion,shoulder.quaternion,elbow.quaternion);
  }
  for(const {s,thigh,shin,foot} of legs){
   const side=s>0?"L":"R";
   result["thigh"+side]=thigh.quaternion.clone();
   result["shin"+side]=shin.quaternion.clone();
   result["foot"+side]=foot.quaternion.clone();
  }
  return result;
 }
 let lastYaw=0,initialized=false;
 function update(route,dist,seconds,activity=1,turn=null,effect="",clock=0){
  const at=sampleRoute(route,dist);
  if(turn)at.yaw=turn.yaw;
  if(!initialized){lastYaw=at.yaw;initialized=true;}
  const diff=Math.atan2(Math.sin(at.yaw-lastYaw),Math.cos(at.yaw-lastYaw));
  lastYaw+=diff*Math.min(1,seconds*14);
  root.position.set(at.x,at.y??.20,at.z);root.rotation.y=lastYaw;
  const stride=personal?1.22:WALK_STRIDE,phase=dist/stride*Math.PI*2;
  const bob=(personal?-.012*Math.cos(2*(phase-.19)):.016*Math.cos(2*phase)-.005)*activity;
  const pelvis=(personal ? .935 : .860)+bob,shift=-.019*Math.sin(phase)*activity;
  torso.position.set(shift,pelvis,0);
  torso.rotation.set(.065*activity+.012*Math.sin(clock*1.5),
   -.13*Math.cos(phase-.25)*activity,.045*Math.sin(phase)*activity);
  head.rotation.set(.025*Math.sin(phase*2)*activity+.012*Math.sin(clock*1.5),
   (.16+(npc?.temperament||0)*.035)*Math.sin(clock*.43)+.055*Math.sin(dist*.37),.018*Math.cos(phase)*activity);
  for(const {s,shoulder,elbow} of arms){
   shoulder.rotation.x=-s*.53*Math.cos(phase-.25)*activity-.045+(effect==="scene-dance"?s*.45*Math.sin(clock*7):0);
   shoulder.rotation.z=s*(.10+(effect==="scene-dance"?.22:0));
   if(npc&&activity<.12&&npc.temperament===1){
    shoulder.rotation.x+=s*.18*Math.sin(clock*1.8);
    shoulder.rotation.z+=s*.12*(.5+.5*Math.sin(clock*1.4));
   }
   elbow.rotation.set(-.35-.15*(1-s*Math.cos(phase-.25))*activity,0,0);
   if(npc&&!effect){
    // Blend captured idle gestures into the procedural walking rig during pauses.
    capturedArms(npc.seed,dist/stride,clock+(npc.seed%17),activity,s,motionUpper,motionLower);
    motionQ.setFromUnitVectors(down,motionUpper);
    const blend=.88;
    shoulder.quaternion.slerp(motionQ,blend);
    inverse.copy(shoulder.quaternion).invert();motionLower.applyQuaternion(inverse);
    elbowQ.setFromUnitVectors(down,motionLower);
    elbow.quaternion.slerp(elbowQ,blend);
   }
  }
  for(let j=0;j<2;j++){
   const {s,thigh,shin,foot,deform}=legs[j],f=gaitFoot(dist,j*.5,stride);
   const a=sampleRoute(route,f.from),b=sampleRoute(route,f.to);
   const fx=(a.x+Math.cos(a.yaw)*s*.105)*(1-f.t)+(b.x+Math.cos(b.yaw)*s*.105)*f.t;
   const fz=(a.z-Math.sin(a.yaw)*s*.105)*(1-f.t)+(b.z-Math.sin(b.yaw)*s*.105)*f.t;
   const dx=fx-at.x,dz=fz-at.z,cy=Math.cos(lastYaw),sy=Math.sin(lastYaw);
   hip.set(s*.098+shift,pelvis+(personal?s*.010*Math.sin(phase)*activity:0),0);
   ankle.set(dx*cy-dz*sy,.083+f.lift*(personal?activity:1)+(a.y||0)*(1-f.t)+(b.y||0)*f.t-(at.y||0),dx*sy+dz*cy);
   if(turn){
    const step=Math.sin(turn.phase*Math.PI*4+j*Math.PI);
    const turnFoot=new T.Vector3(s*.105,.083+Math.max(0,step)*Math.sin(turn.phase*Math.PI)*.055,s*Math.sin(turn.phase*Math.PI*4)*.025);
    if(personal)ankle.lerp(turnFoot,turnBlend(turn.phase));else ankle.copy(turnFoot);
   }
   const roll=personal?walkingPitch(f.phase):
    (f.phase<.62?(-.17+.43*f.phase/.62):(.26-.43*((f.phase-.62)/.38)));
   const pitch=turn?0:roll*activity;
   ankle.y+=Math.max(0,Math.sin(pitch)*(personal ? .193 : .18),-Math.sin(pitch)*(personal ? .079 : .075));
   const routeFootYaw=Math.atan2(Math.sin(a.yaw-lastYaw)*(1-f.t)+Math.sin(b.yaw-lastYaw)*f.t,Math.cos(a.yaw-lastYaw)*(1-f.t)+Math.cos(b.yaw-lastYaw)*f.t);
   const turnYaw=turn&&personal?s*.10*Math.sin(turn.phase*Math.PI*2):0;
   const footYaw=turn&&personal?routeFootYaw+Math.atan2(Math.sin(turnYaw-routeFootYaw),Math.cos(turnYaw-routeFootYaw))*turnBlend(turn.phase):routeFootYaw;
   if(personal&&!turn){
    const contact=pitch>=0 ? .193 : -.079,advance=contact*(1-Math.cos(pitch))+.082*Math.sin(pitch);
    ankle.x+=Math.sin(footYaw)*advance;ankle.z+=Math.cos(footYaw)*advance;
   }
   const bone=personal ? .46 : .43;
   dir.subVectors(ankle,hip);const len=Math.max(.01,Math.min(bone*2-.001,dir.length()));dir.normalize();
   const along=len*.5;
   const height=Math.sqrt(Math.max(0,bone*bone-along*along));
   pole.set(0,0,1).addScaledVector(dir,-dir.z).normalize();
   knee.copy(hip).addScaledVector(dir,along).addScaledVector(pole,height);
   thigh.position.copy(hip);upper.subVectors(knee,hip).normalize();thigh.quaternion.setFromUnitVectors(down,upper);
   shin.position.copy(knee);lower.subVectors(ankle,knee).normalize();shin.quaternion.setFromUnitVectors(down,lower);
   if(deform)deform(hip,knee,ankle);
   foot.position.copy(ankle);foot.rotation.set(pitch,footYaw,0);
  }
  shadow.position.y=.015;
 }
 return {root,update,equip,poseRotations,dispose(){root.traverse(o=>{if(o.isMesh){if(o.material?.map&&!o.material.map.userData.sharedCharacter)o.material.map.dispose();o.material?.dispose();}});}};
}

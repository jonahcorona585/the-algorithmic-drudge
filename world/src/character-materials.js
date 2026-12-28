import * as T from "three";
const sets=["denim_fabric_06","fabric_leather_01","fabric_pattern_05"];
let maps,skinNormal;
function sharedTexture(t){
 t.userData.sharedCharacter=true;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2,2);t.anisotropy=2;return t;
}
function library(){
 if(maps)return maps;
 const loader=new T.TextureLoader();maps={};
 for(const name of sets){
  maps[name]={};
  for(const ch of ["color","normal"]){
   const t=sharedTexture(loader.load(new URL("character-materials/"+name+"-"+ch+".webp",document.baseURI).href));
   t.colorSpace=ch==="color"?T.SRGBColorSpace:T.NoColorSpace;maps[name][ch]=t;
  }
 }
 return maps;
}
function skinDetail(){
 if(skinNormal)return skinNormal;
 // Periodic micro-surface variation, with no photographic face data.
 const size=128,data=new Uint8Array(size*size*4),waves=[];
 let seed=3129;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<20;i++)waves.push([Math.floor(random()*41)-20,Math.floor(random()*41)-20,random()*Math.PI*2,.025+random()*.025]);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let dx=0,dy=0;
  for(const [a,b,p,k] of waves){
   const s=Math.cos(2*Math.PI*(a*x+b*y)/size+p)*k/Math.max(1,Math.hypot(a,b));dx+=a*s;dy+=b*s;
  }
  const len=Math.hypot(dx,dy,1),i=(y*size+x)*4;
  data[i]=Math.round(127.5*(1-dx/len));data[i+1]=Math.round(127.5*(1-dy/len));data[i+2]=Math.round(127.5*(1+1/len));data[i+3]=255;
 }
 skinNormal=sharedTexture(new T.DataTexture(data,size,size,T.RGBAFormat));skinNormal.needsUpdate=true;return skinNormal;
}
export function characterMaterial(color,kind){
 const material=new T.MeshStandardMaterial({color,roughness:kind==="skin"?.72:kind==="leather"?.62:.9});
 if(kind==="skin"){material.normalMap=skinDetail();material.normalScale.set(.09,.09);return material;}
 const name=kind==="denim"?sets[0]:kind==="leather"?sets[1]:sets[2],m=library()[name];
 material.map=m.color;material.normalMap=m.normal;
 const strength=kind==="leather"?.15:kind==="denim"?.24:.18;
 material.normalScale.set(strength,strength);return material;
}

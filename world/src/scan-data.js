import * as T from "three";
const cache=new Map();
export function loadStaticScan(id){
 if(cache.has(id))return cache.get(id);
 const p=(async()=>{
  const base=new URL((id==="jonah-original"?"player-assets/":"human-library/")+id,document.baseURI);
  const response=await fetch(base.href+".mesh");if(!response.ok)throw Error("Scan unavailable");
  const buf=await response.arrayBuffer(),v=new DataView(buf);
  if(v.getUint32(0,true)!==0x314d5348)throw Error("Invalid scan");
  const n=v.getUint32(4,true),count=v.getUint32(8,true);
  const pos=new Float32Array(buf,12,n*3),uv=new Float32Array(buf,12+n*12,n*2),idx=new Uint32Array(buf,12+n*20,count);
  let top=0;for(let i=1;i<n;i++)top=Math.max(top,pos[i*3+1]);
  const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(Float32Array.from(pos,x=>x*1.76/top),3));
  g.setAttribute("uv",new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();
  const texture=await new T.TextureLoader().loadAsync(base.href+".webp");texture.colorSpace=T.SRGBColorSpace;
  texture.userData.sharedCharacter=true;texture.anisotropy=2;
  return {geometry:g,texture,scale:1.76/top};
 })();cache.set(id,p);return p;
}

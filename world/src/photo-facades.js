import * as T from "three";
// Each index names a specific edge of the OSM footprint, ordered from the
// photographer's viewpoint. Crops are licensed in downtown-photos/CREDITS.md.
const placements={
 "The Metropolitan":[[2,3], [43.155605,-77.605598]],
 "Xerox Tower":[[0], [43.154694,-77.605537]],
 "Legacy Tower":[[0], [43.154602,-77.611817]],
 "Times Square Building":[[5,7], [43.154361,-77.611795]],
 "Sibley Square":[[6,7], [43.1564317,-77.6067281]],
 "Rochester City Hall":[[8,3], [43.156491,-77.615106]]
};
export function addPhotoFacades(group,buildings,photos,terrain,night){
 const loader=new T.TextureLoader(),materials=[];
 for(const [poly,h,,name] of buildings){
  const entry=photos[name],plan=placements[name];if(!entry||!plan||poly.length<3)continue;
  const [edges,[lat,lon]]=plan;
  const cx=(lon+77.6115)*111320*Math.cos(43.1565*Math.PI/180),cz=(43.1565-lat)*110540;
  const mx=poly.reduce((s,p)=>s+p[0],0)/poly.length,mz=poly.reduce((s,p)=>s+p[1],0)/poly.length;
  const rx=-(mz-cz),rz=mx-cx,base=terrain.height(mx,mz);
  let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-b[0]*a[1];}
  const sign=area>0?1:-1;
  const faces=edges.filter(i=>i<poly.length).map(i=>{
   const a=poly[i],b=poly[(i+1)%poly.length];return {a,b,screen:((a[0]+b[0])*rx+(a[1]+b[1])*rz)/2};
  }).sort((a,b)=>a.screen-b.screen);
  faces.forEach(({a,b},i)=>{
   const photo=entry[faces.length===1?"front":i===0?"left":"right"];if(!photo)return;
   const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<2)return;
   const nx=sign*dz/len,nz=-sign*dx/len;
   const left=(dx*rx+dz*rz)>0?a:b,right=left===a?b:a;
   const off=.045,y0=base+h*photo.bottom,y1=base+h*photo.top;
   const v=(p,y)=>[p[0]+nx*off,y,p[1]+nz*off];
   const geo=new T.BufferGeometry();
   geo.setAttribute("position",new T.Float32BufferAttribute([...v(left,y0),...v(right,y0),...v(right,y1),...v(left,y1)],3));
   geo.setAttribute("uv",new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();
   const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.92,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
   const mesh=new T.Mesh(geo,material);mesh.visible=false;group.add(mesh);materials.push(material);
   const url=new URL("downtown-photos/"+photo.file,document.baseURI).href;
   loader.load(url,tex=>{tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;material.map=tex;material.needsUpdate=true;mesh.visible=true;},undefined,()=>{});
  });
 }
 return ()=>{for(const m of materials)m.color.setScalar(1-.68*night.value);};
}

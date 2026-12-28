import * as T from "three";
// A volumetric reconstruction of the authorized standing artwork. The photo
// contributes a softly blended face and chest mark. All limbs are real meshes.
const V=(x,y,z)=>new T.Vector3(x,y,z);
const sphere=new T.SphereGeometry(1,24,18);
function put(parent,geometry,material){const o=new T.Mesh(geometry,material);parent.add(o);return o;}
function oval(p,m,x,y,z,a,b,c){const o=put(p,sphere,m);o.position.set(x,y,z);o.scale.set(a,b,c);return o;}
function line(p,points,r,m){
 const curve=new T.CatmullRomCurve3(points.map(a=>V(...a)));
 return put(p,new T.TubeGeometry(curve,Math.max(8,points.length*3),r,6,false),m);
}
const basic=c=>new T.MeshStandardMaterial({color:c,roughness:.88});
// Rings are [height, half-width, half-depth, forward offset]. Small, smooth
// radial variations represent folds while retaining a coherent silhouette.
function ringPoint(r,a,fold=0){
 const [y,rx,rz,cz=0]=r;
 const k=1+fold*(Math.sin(a*5+y*38)*.65+Math.sin(a*9-y*23)*.35);
 return [Math.sin(a)*rx*k,y,cz+Math.cos(a)*rz*k];
}
function loft(parent,rings,material,fold=0){
 const pos=[],uv=[],idx=[],N=36;
 rings.forEach((r,j)=>{
  for(let i=0;i<=N;i++){
   const a=(i/N*2-1)*Math.PI;pos.push(...ringPoint(r,a,fold));uv.push(i/N,j/(rings.length-1));
   if(j&&i){const k=j*(N+1)+i;idx.push(k-N-2,k-N-1,k,k-N-2,k,k-1);}
  }
 });
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
 g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 return put(parent,g,material);
}
function sampleRing(rings,y){
 let i=1;while(i<rings.length-1&&rings[i][0]<y)i++;
 const a=rings[i-1],b=rings[i],t=Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
 return Array.from({length:4},(_,j)=>(a[j]||0)+((b[j]||0)-(a[j]||0))*t);
}
function patch(parent,rings,y0,y1,angle,material,nose=false){
 const p=[],uv=[],idx=[],N=32,M=24;
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
  const u=i/N,v=j/M,y=y0+(y1-y0)*v,a=(u*2-1)*angle,r=sampleRing(rings,y);
  const q=ringPoint(r,a);q[0]*=1.018;q[2]+=.0028;
  if(nose)q[2]+=.017*Math.exp(-Math.pow(a/.21,2)-Math.pow((y-.115)/.038,2));
  p.push(...q);uv.push(u,v);
  if(j&&i){const k=j*(N+1)+i;idx.push(k-N-2,k-N-1,k,k-N-2,k,k-1);}
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));
 g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const o=put(parent,g,material);o.renderOrder=2;return o;
}
let decals;
function originalDecals(){
 if(decals)return decals;
 decals=new Promise(resolve=>{
  const image=new Image();
  image.onload=()=>{
   function crop(box){
    const c=document.createElement("canvas");c.width=c.height=256;const ctx=c.getContext("2d");
    ctx.drawImage(image,...box,0,0,256,256);
    ctx.globalCompositeOperation="destination-in";
    for(const vertical of [false,true]){
     const grad=ctx.createLinearGradient(0,0,vertical?0:256,vertical?256:0);
     grad.addColorStop(0,"transparent");grad.addColorStop(.09,"white");
     grad.addColorStop(.91,"white");grad.addColorStop(1,"transparent");
     ctx.fillStyle=grad;ctx.fillRect(0,0,256,256);
    }
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.userData.sharedCharacter=true;return t;
   }
   const scaleX=image.width/240,scaleY=image.height/663;
   const rect=(x,y,w,h)=>[x*scaleX,y*scaleY,w*scaleX,h*scaleY];
   resolve({face:crop(rect(91,31,65,64)),chest:crop(rect(90,141,112,65)),cap:crop(rect(107,1,35,27))});
  };
  image.onerror=()=>resolve(null);
  image.src=new URL("scene-cast/jonah-stand.webp",document.baseURI).href;
 });
 return decals;
}
function decalMaterial(t){
 return new T.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:.94,
  emissive:0xffffff,emissiveMap:t,emissiveIntensity:.13,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
}
export function personalTorso(torso,{cloth,denim}){
 const seam=basic(0x855521),cord=basic(0xc5a579);
 const rings=[[-.055,.152,.108,0],[.015,.164,.116,0],[.07,.163,.121,0],[.16,.178,.13,0],
  [.27,.195,.136,-.004],[.36,.209,.133,-.006],[.42,.192,.119,-.007],[.48,.105,.091,-.006],[.50,.082,.078,-.006]];
 oval(torso,denim,0,.00,0,.159,.12,.112);
 loft(torso,rings,cloth,.016);
 // Ribbed bottom band, pouch and open folded hood.
 loft(torso,[[-.06,.152,.109,0],[-.045,.158,.114,0],[.006,.164,.12,0],[.025,.163,.119,0]],cloth,.025);
 oval(torso,cloth,0,.453,-.091,.145,.105,.085);
 const collar=put(torso,new T.TorusGeometry(.083,.025,10,36),cloth);
 collar.rotation.x=Math.PI/2;collar.position.set(0,.496,-.008);collar.scale.z=.85;
 for(const s of [-1,1]){
  line(torso,[[s*.046,.49,.076],[s*.052,.43,.125],[s*.057,.34,.138],[s*.061,.29,.14]],.0035,cord);
  oval(torso,seam,s*.061,.288,.14,.0045,.010,.0045);
 }
 // A sewn kangaroo pocket follows the garment surface.
 oval(torso,cloth,0,.105,.113,.105,.069,.025);
 for(const s of [-1,1])line(torso,[[s*.075,.151,.13],[s*.097,.123,.132],[s*.105,.086,.127]],.0028,seam);
 originalDecals().then(d=>{if(d)patch(torso,rings,.22,.405,.82,decalMaterial(d.chest));});
}
export function personalHead(head,{skin,cloth}){
 const hair=basic(0x30231d),hat=basic(0xb48648),edge=basic(0x74542c);
 const rings=[[.008,.041,.054,.012],[.027,.063,.078,.009],[.057,.082,.094,.002],
  [.091,.094,.102,0],[.128,.105,.106,0],[.165,.105,.106,-.001],
  [.196,.103,.102,-.005],[.23,.092,.092,-.009],[.251,.055,.065,-.012],[.26,.009,.01,-.013]];
 loft(head,rings,skin);
 for(const s of [-1,1]){
  oval(head,skin,s*.103,.119,-.005,.022,.037,.019);
  oval(head,skin,s*.116,.121,.004,.008,.022,.010);
 }
 oval(head,hair,0,.207,-.04,.103,.063,.082);
 oval(head,hair,0,.044,.064,.052,.019,.030);
 oval(head,skin,0,.111,.105,.020,.030,.026);
 // Cap crown, seam, and slightly downturned brim.
 loft(head,[[.195,.109,.107,-.008],[.205,.113,.110,-.009],[.238,.109,.104,-.012],
  [.266,.085,.084,-.014],[.282,.045,.051,-.015],[.286,.004,.008,-.015]],hat,.008);
 const brim=oval(head,hat,0,.195,.103,.104,.011,.096);brim.rotation.x=.09;
 line(head,[[-.104,.202,.005],[-.074,.202,.080],[0,.201,.107],[.074,.202,.08],[.104,.202,.005]],.0025,edge);
 oval(head,hat,0,.286,-.015,.012,.006,.012);
 originalDecals().then(d=>{
  if(!d)return;
  patch(head,rings,.029,.195,1.05,decalMaterial(d.face),true);
  // The cap mark sits on the crown and follows its curvature.
  const capRings=[[.195,.109,.107,-.008],[.205,.113,.110,-.009],[.238,.109,.104,-.012],[.266,.085,.084,-.014]];
  patch(head,capRings,.211,.258,.29,decalMaterial(d.cap));
 });
}
export function personalArm(shoulder,elbow,s,{cloth,skin}){
 oval(shoulder,cloth,0,-.025,0,.078,.077,.078);
 const rib=basic(0x8f5d2a);
 loft(shoulder,[[-.30,.052,.052,0],[-.27,.056,.057,0],[-.22,.063,.063,0],
  [-.16,.071,.071,0],[-.09,.078,.078,0],[-.035,.082,.08,0],[.025,.059,.065,0]],cloth,.035);
 oval(elbow,cloth,0,0,0,.054,.055,.055);
 loft(elbow,[[-.245,.035,.038,0],[-.226,.042,.044,0],[-.19,.045,.047,0],[-.14,.052,.052,0],
  [-.08,.055,.055,0],[-.025,.055,.055,0],[0,.050,.05,0]],cloth,.04);
 loft(elbow,[[-.25,.035,.037,0],[-.242,.039,.040,0],[-.218,.042,.043,0]],rib,.02);
 oval(elbow,skin,0,-.276,.004,.032,.052,.022);
 const lengths=[.032,.044,.047,.039];
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.014,tip=oval(elbow,skin,x,-.306-lengths[i]*.35,.007,.0078,lengths[i]*.62,.009);
  tip.rotation.x=-.13;
 }
 const thumb=oval(elbow,skin,-s*.029,-.278,.015,.010,.034,.011);thumb.rotation.z=-s*.32;
}
// Continuous trouser surfaces bend through the knee. The cloth is regenerated
// from the IK joints so there are no separate knee balls or disconnected cuffs.
export function personalTrouserLeg(root,denim,side){
 const N=32,M=40,positions=new Float32Array((M+1)*(N+1)*3),uv=[],colors=[],indices=[];
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
  uv.push(i/N,j/M);
  const t=j/M,angle=(i/N*2-1)*Math.PI,front=Math.max(0,Math.cos(angle));
  const fade=front*(.20*Math.exp(-Math.pow((t-.42)/.18,2))+.08*Math.exp(-Math.pow((t-.73)/.16,2)));
  colors.push(1+fade,1+fade*.91,1+fade*.76);
  if(i&&j){const k=j*(N+1)+i;indices.push(k-N-2,k,k-N-1,k-N-2,k-1,k);}
 }
 const g=new T.BufferGeometry();
 g.setAttribute("position",new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("color",new T.Float32BufferAttribute(colors,3));g.setIndex(indices);
 const legMaterial=denim.clone();legMaterial.vertexColors=true;
 const mesh=put(root,g,legMaterial);mesh.frustumCulled=false;
 const seamG=new T.BufferGeometry(),seamPos=new Float32Array((M+1)*2*3),seamIdx=[];
 seamG.setAttribute("position",new T.BufferAttribute(seamPos,3).setUsage(T.DynamicDrawUsage));
 for(let j=0;j<M;j++){const k=j*2;seamIdx.push(k,k+1,k+2,k+1,k+3,k+2);}
 seamG.setIndex(seamIdx);
 const seam=put(root,seamG,new T.MeshStandardMaterial({color:0x617387,roughness:.95,side:T.DoubleSide}));
 seam.frustumCulled=false;
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 const a=v(),b=v(),c=v(),d=v(),center=v(),tangent=v(),right=v(),front=v(),p=v();
 const radii=[[0,.042,.060],[.14,.087,.100],[.32,.080,.091],[.48,.072,.078],
  [.55,.070,.077],[.68,.067,.079],[.80,.059,.065],[.91,.061,.067],[1,.060,.062]];
 function update(hip,knee,ankle){
  // Hermite interpolation has a shared tangent at the knee.
  const upper=knee.clone().sub(hip),lower=ankle.clone().sub(knee);
  const middle=upper.clone().normalize().add(lower.clone().normalize()).normalize()
   .multiplyScalar((upper.length()+lower.length())*.5);
  const start=hip.clone().addScaledVector(upper,.12),end=ankle.clone().add(v(0,.018,0));
  for(let j=0;j<=M;j++){
   const t=j/M,first=t<.5,u=first?t*2:(t-.5)*2;
   const p0=first?start:knee,p1=first?knee:end;
   const m0=first?upper:middle.clone().multiplyScalar(.5);
   const m1=first?middle.clone().multiplyScalar(.5):lower;
   const u2=u*u,u3=u2*u;
   center.copy(p0).multiplyScalar(2*u3-3*u2+1).addScaledVector(m0,u3-2*u2+u)
    .addScaledVector(p1,-2*u3+3*u2).addScaledVector(m1,u3-u2);
   tangent.copy(p0).multiplyScalar(6*u2-6*u).addScaledVector(m0,3*u2-4*u+1)
    .addScaledVector(p1,-6*u2+6*u).addScaledVector(m1,3*u2-2*u).normalize();
   right.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
   front.crossVectors(tangent,right).normalize();
   let k=1;while(k<radii.length-1&&radii[k][0]<t)k++;
   const r0=radii[k-1],r1=radii[k],f=(t-r0[0])/(r1[0]-r0[0]);
   const rx=r0[1]+(r1[1]-r0[1])*f,rz=r0[2]+(r1[2]-r0[2])*f;
   function surface(angle){
    // Compression at the bent knee and stacked denim above the boot.
    const kneeFold=Math.exp(-Math.pow((t-.51)/.12,2))*.047*Math.sin(t*100+Math.cos(angle)*2);
    const cuffFold=Math.exp(-Math.pow((t-.92)/.10,2))*.085*Math.sin(t*120+Math.sin(angle)*2);
    const ripple=1+kneeFold+cuffFold;
    return p.copy(center).addScaledVector(right,Math.sin(angle)*rx*ripple)
      .addScaledVector(front,Math.cos(angle)*rz*ripple);
   }
   for(let i=0;i<=N;i++){
    const q=surface((i/N*2-1)*Math.PI);q.toArray(positions,(j*(N+1)+i)*3);
   }
   for(let i=0;i<2;i++){
    const q=surface(side*Math.PI/2+(i?1:-1)*.021);q.addScaledVector(right,side*.0015);
    q.toArray(seamPos,(j*2+i)*3);
   }
  }
  g.attributes.position.needsUpdate=true;g.computeVertexNormals();
  seamG.attributes.position.needsUpdate=true;seamG.computeVertexNormals();
 }
 return update;
}
export function personalBoot(foot,{shoe}){
 const rubber=basic(0x463a2b),lace=basic(0x80613a),welt=basic(0xa57b42);
 // Boot cross-sections run heel to toe, with a flat outsole.
 function bootSurface(material,sections){
  const p=[],uv=[],idx=[],N=20;
  sections.forEach(([z,w,top,bottom],j)=>{
   for(let i=0;i<=N;i++){
    const a=i/N*Math.PI*2,si=Math.sin(a),co=Math.cos(a);
    p.push(si*w,bottom+(top-bottom)*Math.max(0,(co+1)/2),z);uv.push(i/N,j/(sections.length-1));
    if(i&&j){const k=j*(N+1)+i;idx.push(k-N-2,k,k-N-1,k-N-2,k-1,k);}
   }
  });
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  return put(foot,g,material);
 }
 bootSurface(shoe,[[-.077,.018,.01,-.056],[-.062,.052,.052,-.058],[-.025,.058,.061,-.058],
  [.025,.062,.042,-.058],[.07,.066,.013,-.058],[.13,.066,-.002,-.058],[.175,.044,-.012,-.058],[.19,.013,-.026,-.055]]);
 bootSurface(rubber,[[-.079,.018,-.054,-.080],[-.062,.055,-.052,-.082],[0,.063,-.052,-.082],
  [.075,.069,-.052,-.082],[.143,.065,-.052,-.082],[.181,.040,-.052,-.080],[.193,.012,-.055,-.075]]);
 oval(foot,shoe,0,.006,-.019,.057,.061,.053);
 for(let i=0;i<4;i++){
  const z=.025+i*.022,y=.042-i*.012;
  line(foot,[[-.032,y-.006,z],[0,y+.002,z+.004],[.032,y-.006,z]],.0023,lace);
 }
 for(const s of [-1,1])line(foot,[[s*.047,-.041,-.056],[s*.061,-.041,.025],[s*.064,-.045,.108],[s*.034,-.047,.173]],.002,welt);
}

// Fine, repeatable woven yarns preserve the chosen garment colors at distance.
const fabricMaps=new Map();
export function personalFabric(color,kind){
 if(!fabricMaps.has(kind)){
  const n=256,albedo=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4);
  const tau=Math.PI*2,denim=kind==="denim";
  function height(x,y){
   const a=tau*x/4,b=tau*y/4;
   return denim?Math.cos(a+b)*.30+Math.cos(a)*.12:Math.cos(a)*Math.cos(b)*.28;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=(y*n+x)*4,h=height(x,y),grain=Math.sin(x*127.1+y*311.7)*43758.5453;
   const g=grain-Math.floor(grain),c=Math.max(0,Math.min(255,239+h*17+(g-.5)*9));
   albedo.set([c,c,c,255],i);
   const dx=(height(x+1,y)-height(x-1,y))*.5,dy=(height(x,y+1)-height(x,y-1))*.5;
   const l=Math.hypot(dx,dy,1);
   normal.set([Math.round(127.5-127.5*dx/l),Math.round(127.5-127.5*dy/l),Math.round(127.5+127.5/l),255],i);
  }
  function tex(data,srgb){
   const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.userData.sharedCharacter=true;t.wrapS=t.wrapT=T.RepeatWrapping;
   t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.generateMipmaps=true;
   t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=2;t.needsUpdate=true;return t;
  }
  fabricMaps.set(kind,[tex(albedo,true),tex(normal,false)]);
 }
 const [map,normalMap]=fabricMaps.get(kind);
 return new T.MeshStandardMaterial({color,map,normalMap,normalScale:new T.Vector2(.28,.28),roughness:.92});
}

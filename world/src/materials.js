import * as T from "three";

// Photogrammetry-based CC0 materials from Poly Haven. Coordinates are in meters.
const files={
 asphalt:"asphalt_02", asphaltAlt:"asphalt_04", paving:"concrete_pavement_02",
 brick:"brick_wall_02", concrete:"concrete", grass:"leafy_grass",
 bark:"bark_brown_02", wood:"wood_planks_grey", metal:"blue_metal_plate", leaves:"forest_leaves_03",
 worn:"worn_asphalt", wornBrick:"worn_brick_wall", plaza:"concrete_pavement_03",
 litter:"forest_leaves_04", barkAlt:"bark_platanus", dormant:"withered_grass", oldMetal:"metal_plate_02"
};
const basis=`
mat3 cityTangentFrame(vec3 p,vec3 n,vec2 uv){
 vec3 q0=dFdx(p),q1=dFdy(p);
 vec2 s0=dFdx(uv),s1=dFdy(uv);
 vec3 a=cross(q1,n),b=cross(n,q0);
 vec3 t=a*s0.x+b*s1.x,bt=a*s0.y+b*s1.y;
 float d=max(dot(t,t),dot(bt,bt));
 float k=d>0.0?inversesqrt(d):0.0;
 return mat3(t*k,bt*k,n);
}
`;
let library;
export function cityMaterials(){
 if(library)return library;
 const loader=new T.TextureLoader();
 const maps={};
 for(const [kind,file] of Object.entries(files)){
  maps[kind]={};
  for(const channel of ["color","normal","roughness"]){
   const tex=loader.load(new URL("downtown-materials/"+file+"-"+channel+".webp",document.baseURI).href);
   tex.wrapS=tex.wrapT=T.RepeatWrapping;
   tex.colorSpace=channel==="color"?T.SRGBColorSpace:T.NoColorSpace;
   tex.anisotropy=4;
   maps[kind][channel==="roughness"?"rough":channel]=tex;
  }
 }
 const grime=loader.load(new URL("downtown-materials/glass-grime.webp",document.baseURI).href);
 grime.wrapS=grime.wrapT=T.RepeatWrapping;grime.colorSpace=T.NoColorSpace;maps.grime=grime;
 const water=loader.load(new URL("downtown-materials/water-normal.webp",document.baseURI).href);
 water.wrapS=water.wrapT=T.RepeatWrapping;water.colorSpace=T.NoColorSpace;maps.water=water;
 library=maps;return maps;
}
function bind(sh,maps,k,alt){
 sh.uniforms.cityColor={value:maps[k].color};sh.uniforms.cityNormal={value:maps[k].normal};
 sh.uniforms.cityAlt={value:maps[alt||k].color};
}
const uniforms="uniform sampler2D cityColor;uniform sampler2D cityNormal;uniform sampler2D cityAlt;\n";
function normalChunk(strength){
 return `\n #include <normal_fragment_maps>
 normal=normalize(cityTangentFrame(-vViewPosition,normal,matUv)*normalize(vec3(matN.xy*${strength},matN.z)));
 `;
}
export function groundMaterial(material,maps,kind="earth",ribbon=false){
 const settings={
  asphalt:["asphalt","asphaltAlt",7.5,0.85],
  paving:["paving","concrete",3.6,0.65],
  parking:["asphaltAlt","asphalt",8.5,0.75],
  grass:["grass","grass",3.1,0.8],
  earth:["asphaltAlt","concrete",12.0,0.65]
 };
 const [key,alt,scale,strength]=settings[kind]||settings.earth;
 const detail=({asphalt:"worn",parking:"worn",paving:"plaza",grass:"dormant"})[kind]||key;
 const wet={value:0};material.userData.wet=wet;
 material.onBeforeCompile=sh=>{
  bind(sh,maps,key,alt);
  sh.uniforms.detailColor={value:maps[detail].color};sh.uniforms.detailNormal={value:maps[detail].normal};
  sh.uniforms.cityRough={value:maps[key].rough};sh.uniforms.detailRough={value:maps[detail].rough};sh.uniforms.uWet=wet;
  sh.vertexShader="varying vec3 vPave;"+(ribbon?"attribute vec2 paveUv;varying vec2 vRibbon;":"")+"\n"+
   sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vPave=position;"+(ribbon?"vRibbon=paveUv;":""));
  const coord=ribbon?"vRibbon":"vPave.xz";
  sh.fragmentShader=uniforms+"uniform sampler2D detailColor,detailNormal,cityRough,detailRough;uniform float uWet;varying vec3 vPave;"+(ribbon?"varying vec2 vRibbon;":"")+"\n"+basis+sh.fragmentShader
   .replace("#include <color_fragment>",`#include <color_fragment>
 vec2 matUv=${coord}/${scale.toFixed(2)};
 vec3 baseTex=texture2D(cityColor,matUv).rgb;
 vec2 rotated=mat2(.80,-.60,.60,.80)*vPave.xz;
 float broad=texture2D(cityAlt,rotated/37.0+vec2(.21,.63)).g;
 float stain=smoothstep(.025,.23,broad);
 float patchNoise=texture2D(cityAlt,rotated/21.0+vec2(.18,.44)).g;
 float wear=smoothstep(.09,.23,patchNoise)*${kind==="grass"?"0.85":kind==="paving"?"0.38":"0.65"};
 vec2 detailUv=mat2(.94,-.342,.342,.94)*matUv*.83+vec2(.27,.41);
 baseTex=mix(baseTex,texture2D(detailColor,detailUv).rgb,wear);
 vec3 matN=mix(texture2D(cityNormal,matUv).xyz,texture2D(detailNormal,detailUv).xyz,wear)*2.0-1.0;
 float damp=uWet*smoothstep(.36,.65,texture2D(cityAlt,rotated/19.0).r);
 ${kind==="grass"?
 `diffuseColor.rgb=mix(diffuseColor.rgb,baseTex*mix(vec3(.78,.86,.69),vec3(.95,.87,.70),wear),.86)*mix(.70,1.24,stain);`:
 `vec3 texGain=clamp(baseTex/vec3(.18),vec3(.36),vec3(1.95));
 diffuseColor.rgb*=mix(vec3(1.0),texGain,.78)*mix(.78,1.16,stain);`}
 ${kind==="paving"&&ribbon?`float joint=abs(fract(vRibbon.x/1.65+.5)-.5);
 float jw=max(fwidth(vRibbon.x/1.65),.002);
 float seam=1.0-smoothstep(.005,.012+jw,joint);
 diffuseColor.rgb*=1.0-.28*seam;`:""}
 `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 float grainR=mix(texture2D(cityRough,matUv).r,texture2D(detailRough,detailUv).r,wear);
 roughnessFactor=mix(roughnessFactor*mix(.72,1.08,grainR),.24,damp*.85);
 `).replace("#include <normal_fragment_maps>",normalChunk(strength));
 };
 material.customProgramCacheKey=()=> "city-ground-"+kind+"-"+ribbon;
 return material;
}
export function facadeMaterial(material,maps,night){
 material.onBeforeCompile=sh=>{
  bind(sh,maps,"brick","concrete");
  sh.uniforms.cityGrime={value:maps.grime};
  sh.uniforms.wornColor={value:maps.wornBrick.color};sh.uniforms.wornNormal={value:maps.wornBrick.normal};
  sh.uniforms.brickRough={value:maps.brick.rough};
  sh.uniforms.cityConcrete={value:maps.concrete.color};
  sh.uniforms.cityConcreteNormal={value:maps.concrete.normal};
  sh.uniforms.uNight=night;
  sh.vertexShader="attribute vec4 cityFacade;varying vec4 vFacade;varying vec3 vCityP;varying vec3 vCityN;\n"+
   sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vFacade=cityFacade;vCityP=position;vCityN=normal;");
  sh.fragmentShader=uniforms+"uniform sampler2D wornColor,wornNormal,brickRough;uniform sampler2D cityGrime;uniform sampler2D cityConcrete;uniform sampler2D cityConcreteNormal;uniform float uNight;varying vec4 vFacade;varying vec3 vCityP;varying vec3 vCityN;\n"+basis+sh.fragmentShader
   .replace("#include <color_fragment>",`#include <color_fragment>
 float wall=1.0-step(.5,abs(vCityN.y));
 float style=floor(vFacade.w),seed=fract(vFacade.w)*37.0;
 float brick=wall*(1.0-step(.5,style));
 vec2 wallUv=vec2(vFacade.x,vFacade.y);
 vec2 matUv=mix(vCityP.xz/6.0,wallUv/mix(5.0,2.7,brick),wall);
 float age=step(.66,fract(seed*.713))*brick*.70;
 vec3 masonry=mix(texture2D(cityColor,matUv).rgb,texture2D(wornColor,matUv*1.13).rgb,age);
 vec3 concrete=texture2D(cityConcrete,matUv).rgb;
 vec3 brickN=mix(texture2D(cityNormal,matUv).xyz,texture2D(wornNormal,matUv*1.13).xyz,age);
 vec3 matN=mix(texture2D(cityConcreteNormal,matUv).xyz,brickN,brick)*2.0-1.0;
 vec3 tex=mix(concrete,masonry,brick);
 vec3 gain=clamp(tex/vec3(.18),vec3(.35),vec3(1.95));
 diffuseColor.rgb*=mix(vec3(1.0),gain,.75);
 float height=max(0.0,vFacade.y);
 float bayWidth=mix(2.55,3.30,step(1.5,style));
 float bays=max(1.0,floor(vFacade.z/bayWidth));
 vec2 cell=vec2(vFacade.x/max(vFacade.z,.01)*bays,height/3.18);
 vec2 f=fract(cell),aa=max(fwidth(cell),vec2(.004));
 float glassStyle=step(1.5,style);
 vec2 lo=mix(vec2(.21,.24),vec2(.075,.13),glassStyle);
 vec2 hi=mix(vec2(.78,.79),vec2(.925,.89),glassStyle);
 float frame=smoothstep(lo.x-aa.x,lo.x+aa.x,f.x)*(1.0-smoothstep(hi.x-aa.x,hi.x+aa.x,f.x))
  *smoothstep(lo.y-aa.y,lo.y+aa.y,f.y)*(1.0-smoothstep(hi.y-aa.y,hi.y+aa.y,f.y))*wall*step(2.8,vFacade.z);
 float rnd=fract(sin(dot(floor(cell)+vec2(seed,seed*.47),vec2(17.31,47.17)))*43758.54);
 float rim=frame;
 float inset=smoothstep(lo.x+.035-aa.x,lo.x+.035+aa.x,f.x)*(1.0-smoothstep(hi.x-.035-aa.x,hi.x-.035+aa.x,f.x))
  *smoothstep(lo.y+.035-aa.y,lo.y+.035+aa.y,f.y)*(1.0-smoothstep(hi.y-.035-aa.y,hi.y-.035+aa.y,f.y))*wall*step(2.8,vFacade.z);
 float sill=(smoothstep(lo.y-.045-aa.y,lo.y-.045+aa.y,f.y)-smoothstep(lo.y-aa.y,lo.y+aa.y,f.y))*wall;
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.32,sill);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.039,.033),rim);
 vec3 eye=normalize(cameraPosition-vCityP);
 vec3 refl=reflect(-eye,normalize(vCityN));
 float fresnel=pow(1.0-clamp(dot(eye,normalize(vCityN)),0.0,1.0),3.0);
 float grime=texture2D(cityGrime,wallUv/2.4+vec2(seed*.13,0.0)).r;
 float horizon=smoothstep(-.06,.22,refl.y);
 vec3 reflectedSky=mix(vec3(.050,.065,.079),vec3(.23,.32,.40)*(1.0-uNight*.78),horizon);
 vec3 glass=mix(vec3(.022,.032,.039),reflectedSky,clamp(.42+fresnel*.50+f.y*.12,0.0,1.0));
 glass*=mix(.92,1.09,grime);
 float divider=1.0-smoothstep(.009,.022+aa.x,abs(f.x-.5));
 glass=mix(glass,vec3(.075,.068,.056),divider*.48);
 diffuseColor.rgb=mix(diffuseColor.rgb,glass,inset);
 totalEmissiveRadiance+=vec3(1.0,.60,.25)*inset*uNight*step(.72,rnd)*.52;
 matN.xy*=mix(.65,.9,brick)*(1.0-inset*.88);
 `).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor*mix(.72,1.1,texture2D(brickRough,matUv).r),.22+grime*.18,inset);`)
    .replace("#include <normal_fragment_maps>",normalChunk("1.0"));
 };
 material.customProgramCacheKey=()=> "city-facades-photo-v2";
 return material;
}

// Shared maps for small instanced props. Tint is supplied by instance colors.
export function propMaterial(maps,key,options={}){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.85,map:maps[key].color,normalMap:maps[key].normal,
  roughnessMap:maps[key].rough,normalScale:new T.Vector2(.65,.65),...options});
 m.onBeforeCompile=sh=>{
  sh.fragmentShader=sh.fragmentShader.replace("#include <map_fragment>","#ifdef USE_MAP\n vec3 sampleColor=texture2D(map,vMapUv).rgb; vec3 gain=clamp(sampleColor/vec3(.18),vec3(.40),vec3(1.85)); diffuseColor.rgb*=mix(vec3(1.0),gain,.80);\n#endif");
 };
 m.customProgramCacheKey=()=>"city-prop-"+key;return m;
}

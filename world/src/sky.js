import * as T from "three";
import {random,smooth} from "./navigation.js";
// One small, tileable noise texture for a distant cloud layer.
export function createSky(){
 const size=128,bytes=new Uint8Array(size*size*4),rng=random(58579),layers=[];
 for(const n of [4,8,16,32]){
  const grid=Array.from({length:n*n},()=>rng());layers.push({n,grid});
 }
 function noise(layer,x,y){
  const {n,grid}=layer,xx=x*n,yy=y*n,ix=Math.floor(xx),iy=Math.floor(yy),u=smooth(xx-ix),v=smooth(yy-iy);
  const a=(i,j)=>grid[((j+n)%n)*n+(i+n)%n];
  return (a(ix,iy)*(1-u)+a(ix+1,iy)*u)*(1-v)+(a(ix,iy+1)*(1-u)+a(ix+1,iy+1)*u)*v;
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let value=0,weight=0;layers.forEach((l,i)=>{const w=1/2**i;value+=noise(l,x/size,y/size)*w;weight+=w;});
  const i=(y*size+x)*4,c=Math.round(255*value/weight);bytes.set([c,c,c,255],i);
 }
 const tex=new T.DataTexture(bytes,size,size,T.RGBAFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;
 const uniforms={noiseMap:{value:tex},clock:{value:0},cover:{value:.45},day:{value:1},
  horizon:{value:new T.Color()},zenith:{value:new T.Color()}};
 const material=new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,depthTest:false,
  vertexShader:`
   varying vec3 direction;
   void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
  `,fragmentShader:`
   uniform sampler2D noiseMap;
   uniform float clock,cover,day;
   uniform vec3 horizon,zenith;
   varying vec3 direction;
   void main(){
    vec3 d=normalize(direction);
    vec3 color=mix(horizon,zenith,smoothstep(0.0,0.85,max(d.y,0.0)));
    vec2 uv=d.xz/(max(d.y,0.04)+0.16)*0.19+vec2(clock*0.0007,clock*0.00025);
    float n=texture2D(noiseMap,uv).r*0.72+texture2D(noiseMap,uv*2.03+vec2(0.31,0.17)).r*0.28;
    float clouds=smoothstep(0.68-cover*0.35,0.82-cover*0.30,n)*smoothstep(0.015,0.20,d.y);
    vec3 cloudColor=mix(vec3(0.07,0.09,0.13),vec3(0.71,0.74,0.76),day);
    color=mix(color,cloudColor,clouds*0.72);
    gl_FragColor=vec4(color,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `});
 const mesh=new T.Mesh(new T.SphereGeometry(1400,24,12),material);
 mesh.frustumCulled=false;mesh.renderOrder=-100;
 function update(camera,t,day,weather){
  mesh.position.copy(camera.position);uniforms.clock.value=t;uniforms.day.value=day;
  uniforms.cover.value=({CLR:0,SKC:0,FEW:.18,SCT:.43,BKN:.76,OVC:1,VV:1})[weather?.cover]??.45;
  uniforms.horizon.value.set(0x172438).lerp(new T.Color(0x8297a7),day);
  uniforms.zenith.value.set(0x101b30).lerp(new T.Color(0x557b9c),day);
 }
 return {mesh,update};
}

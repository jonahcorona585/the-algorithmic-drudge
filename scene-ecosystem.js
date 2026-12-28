(()=>{
"use strict";
// All coordinates are in the scene's 1671 x 941 perspective plane.
const names={mlk:"MLK Park",highfalls:"High Falls",market:"Rochester Public Market",ontario:"Ontario Beach Park",genesee:"Genesee Riverway",kodak:"Kodak Park",subway:"Rochester Subway"};
const floorPoints=[[590,841],[765,861],[955,884],[1165,907],[1410,928],[655,934],[910,938],[1220,940]];
const seating={
 mlk:[[974,676],[1130,700],[1330,730],[1530,760]],
 highfalls:[[1000,685],[1180,710],[1370,741],[1540,772]],
 genesee:[[1020,735],[1190,760],[1380,790],[1540,823]],
 ontario:[[1010,773],[1190,800],[1370,834],[1540,864]],
 kodak:[[1000,748],[1170,774],[1360,800],[1530,828]]
};
const openPoints=[[805,746],[1060,770],[1310,795],[1540,820],[560,806],[760,863],[1050,901],[1420,937],[590,925],[900,938],[1210,940],[1600,940]];
function standing(x,foot){
 const h=Math.max(72,Math.min(350,(foot-505)*.79)),w=h*.72;
 return {kind:"rear",x:x-w/2,y:foot-h,w,h};
}
function layout(id,seatSlots=new Set()){
 if(!names[id])return null;
 const points=seating[id]?floorPoints:openPoints;
 const list=points.map(([x,y])=>standing(x,y));
 const fallback=[[745,916],[1015,926],[1320,937],[1560,940]];
 for(let j=0;j<4;j++){
  const point=seating[id]?.[j];
  if(point&&seatSlots.has(j+9)){
   const [x,foot]=point;list.push({kind:"seat",x,foot,h:Math.max(55,(foot-505)*.62)});
  }else if(!seating[id]){const [x,y]=openPoints[j+8];list.push(standing(x,y));}
  else{const [x,y]=fallback[j];list.push(standing(x,y));}
 }
 return [{kind:"reserved",x:0,y:0,w:0,h:0},...list];
}
window.__585Preview=new URLSearchParams(location.search).get("preview")==="jonah";
if(window.__585Preview)document.body.dataset.scenePreview="jonah";
window.__585EcosystemLayout={names,layout};
// Walk only along clear ground. The seated and deck positions remain anchored.
function walk(s,i,seed,now,mode,occupied=[]){
 if(s.kind!=="rear")return {x:0,y:0,scale:1,phase:0,amp:0};
 const x=s.x+s.w/2,foot=s.y+s.h;
 let room=Math.min(s.h*(mode==="scene-strut"?.65:.48),180,Math.max(0,x-550),Math.max(0,1659-x));
 // Keep walking routes clear of occupied spots on the same depth plane.
 for(const o of occupied){if(o===s||o.kind!=="rear")continue;const oy=o.y+o.h,ox=o.x+o.w/2;
  if(Math.abs(oy-foot)<Math.max(s.h,o.h)*.15)room=Math.min(room,Math.max(0,Math.abs(ox-x)*.42-(s.h+o.h)*.06));}
 const period=mode==="scene-strut"?9500:13000+seed%6000;
 const t=(now/period+(seed%1000)/1000)%1,ease=v=>v*v*(3-2*v);
 let pos=-1,amp=0;
 if(t>=.10&&t<.42){const q=(t-.10)/.32;pos=-1+2*ease(q);amp=Math.sin(Math.PI*q);}
 else if(t>=.42&&t<.58)pos=1;
 else if(t>=.58&&t<.90){const q=(t-.58)/.32;pos=1-2*ease(q);amp=Math.sin(Math.PI*q);}
 const dx=pos*room,dy=Math.max(505-foot,Math.min(940-foot,pos*Math.min(15,room*.075)));
 const scale=(foot+dy-505)/Math.max(1,foot-505);
 return {x:dx,y:dy,scale,phase:dx/Math.max(12,s.h*.19)*Math.PI*2,amp:amp*Math.min(1,room/20),dance:mode==="scene-dance"};
}
window.__585EcosystemWalk=walk;

const vertex=`
precision highp float;
attribute vec2 a_uv;
uniform vec4 u_rect;
uniform vec2 u_gait;
uniform float u_time,u_ratio,u_shadow,u_seat,u_dance;
varying vec2 v_uv,v_world;
void main(){
 vec2 p=a_uv;
 if(u_shadow<.5){
  float side=smoothstep(.40,.60,p.x)*2.-1.;
  float leg=smoothstep(.51,.72,p.y)*(1.-u_seat);
  float wave=sin(u_gait.x)*u_gait.y;
  p.x+=side*leg*wave*max(1.,u_ratio)*.12*(p.y-.50);
  p.y-=leg*max(0.,side*wave)*.022*smoothstep(.68,1.,p.y);
  float upper=(1.-smoothstep(.42,.67,a_uv.y));
  p.x+=upper*(sin(u_time*1.7)*.006+u_dance*sin(u_time*5.)*.025);
  float arms=(1.-smoothstep(.18,.34, min(a_uv.x,1.-a_uv.x)))*
    smoothstep(.22,.40,a_uv.y)*(1.-smoothstep(.53,.67,a_uv.y));
  p.x+=arms*wave*.016;
 }
 vec2 pos=u_rect.xy+p*u_rect.zw;
 v_world=pos;v_uv=a_uv;
 gl_Position=vec4(pos.x/1671.*2.-1.,1.-pos.y/941.*2.,0.,1.);
}`;
const fragment=`
precision highp float;
uniform sampler2D u_tex;
uniform float u_shadow,u_dj;
uniform vec3 u_light;
varying vec2 v_uv,v_world;
bool poly(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d){
 float c1=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
 float c2=(c.x-b.x)*(p.y-b.y)-(c.y-b.y)*(p.x-b.x);
 float c3=(d.x-c.x)*(p.y-c.y)-(d.y-c.y)*(p.x-c.x);
 float c4=(a.x-d.x)*(p.y-d.y)-(a.y-d.y)*(p.x-d.x);
 return (c1>=0.&&c2>=0.&&c3>=0.&&c4>=0.)||(c1<=0.&&c2<=0.&&c3<=0.&&c4<=0.);
}
void main(){
 if(u_shadow>.5){
  float a=1.-smoothstep(.05,.5,length(v_uv-vec2(.5)));
  gl_FragColor=vec4(.12,.10,.08,a*.37);return;
 }
 // Foreground decks, cases and speaker occlude the DJ behind them.
 if(u_dj>.5){
  vec2 p=v_world;
  if(poly(p,vec2(180.,699.),vec2(468.,671.),vec2(531.,696.),vec2(186.,731.))||
     poly(p,vec2(211.,747.),vec2(289.,739.),vec2(316.,770.),vec2(309.,892.))||
     poly(p,vec2(375.,741.),vec2(469.,729.),vec2(481.,845.),vec2(378.,860.)))discard;
 }
 vec4 c=texture2D(u_tex,v_uv);
 if(c.a<.025)discard;
 gl_FragColor=vec4(c.rgb*u_light,c.a);
}`;
function create(layer,nodes){
 const canvas=document.createElement("canvas");canvas.className="ecosystem-render";canvas.setAttribute("aria-hidden","true");layer.prepend(canvas);
 const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:"low-power"});
 if(!gl){window.__585EcosystemError="WebGL unavailable";canvas.remove();return null;}
 try{
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
  const verts=[];
  for(let y=0;y<32;y++)for(let x=0;x<16;x++){
   const a=x/16,b=y/32,c=(x+1)/16,d=(y+1)/32;
   verts.push(a,b,c,b,a,d,a,d,c,b,c,d);
  }
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
  const uv=gl.getAttribLocation(program,"a_uv");gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
  const u=Object.fromEntries(["rect","gait","time","ratio","shadow","seat","dance","tex","dj","light"].map(k=>[k,gl.getUniformLocation(program,"u_"+k)]));
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  const textures=new Map(),failed=new Set();
  function texture(img){
   const src=img.currentSrc||img.src;if(!src||failed.has(src))return null;
   if(textures.has(src))return textures.get(src);
   if(!img.complete||!img.naturalWidth)return null;
   // Remote user artwork stays on the normal DOM layer when cross-origin texture access is unavailable.
   try{
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    if(gl.getError()!==gl.NO_ERROR)throw Error();textures.set(src,t);return t;
   }catch{failed.add(src);return null;}
  }
  function draw(motions=[],time=0){
   if(gl.isContextLost())return;
   const bounds=canvas.parentElement.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
   const pixelWidth=Math.min(1671,Math.max(720,Math.round(bounds.width*Math.min(devicePixelRatio||1,1.5))));
   const pixelHeight=Math.round(pixelWidth*941/1671);
   if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;gl.viewport(0,0,pixelWidth,pixelHeight);}
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(program);
   const X=x=>(x-bounds.left)*1671/bounds.width,Y=y=>(y-bounds.top)*941/bounds.height;
   const entries=nodes.map((p,i)=>p&&!p.n.hidden?{p,i,r:p.night.getBoundingClientRect(),host:p.n.getBoundingClientRect()}:null).filter(Boolean)
    .sort((a,b)=>a.host.bottom-b.host.bottom);
   const daylight=parseFloat(getComputedStyle(document.querySelector(".street-scene")).getPropertyValue("--park-daylight"))||0;
   const tones={mlk:[1,.98,.95],highfalls:[.94,.98,1],market:[.96,.98,1],ontario:[.94,.98,1],genesee:[.96,.99,.97],kodak:[.97,.98,1],subway:[.94,.96,1]};
   const tone=tones[window.__585SceneId]||tones.mlk,exposure=.82+.18*daylight;
   for(const {p,i,r,host} of entries){
    const tex=texture(p.night);p.n.classList.toggle("ecosystem-rendered",!!tex);
    if(!tex||!r.width||!r.height)continue;
    const x=X(r.left),y=Y(r.top),w=r.width*1671/bounds.width,h=r.height*941/bounds.height;
    const m=motions[i]||{},seat=p.n.dataset.kind==="seat";
    const groundX=X(host.left+host.width/2),groundY=Y(host.bottom);
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1f(u.shadow,1);gl.uniform1f(u.dance,0);gl.uniform1f(u.seat,1);gl.uniform2f(u.gait,0,0);
    gl.uniform4f(u.rect,groundX-w*.44,groundY-h*.019,w*.88,Math.max(3,h*.041));gl.drawArrays(gl.TRIANGLES,0,verts.length/2);
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(u.tex,0);gl.uniform1f(u.shadow,0);gl.uniform1f(u.dj,0);
    gl.uniform3f(u.light,tone[0]*exposure,tone[1]*exposure,tone[2]*exposure);
    gl.uniform1f(u.time,time/1000+i*.83);gl.uniform1f(u.ratio,h/w);gl.uniform1f(u.seat,seat?1:0);gl.uniform1f(u.dance,m.dance?1:0);
    gl.uniform2f(u.gait,m.phase||0,m.amp||0);gl.uniform4f(u.rect,x,y,w,h);gl.drawArrays(gl.TRIANGLES,0,verts.length/2);
   }
  }
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();for(const p of nodes)if(p)p.n.classList.remove("ecosystem-rendered");canvas.hidden=true;});
  return {draw};
 }catch(e){window.__585EcosystemError=String(e);canvas.remove();return null;}
}
window.__585CreateEcosystem=create;
})();

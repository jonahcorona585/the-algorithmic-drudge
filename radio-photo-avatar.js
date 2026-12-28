(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/user-avatar";
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;return e;};
const root=document.querySelector(".park-presence");if(!root)return;
const open=el("button","Create / edit photo avatar");open.type="button";open.className="radio-small-action";root.append(open);
const dlg=el("dialog");dlg.className="park-dialog radio-account-dialog photo-avatar-dialog";document.body.append(dlg);
const title=el("h2","Your photo avatar"),note=el("p","Upload a full-body photo of yourself. Save the front standing view, then publish it to enter downtown. Add seated or side views for more poses.");
const pose=el("select"),angle=el("select"),file=el("input"),canvas=el("canvas"),preview=el("div"),controls=el("div"),status=el("p");
const angles=["front","front-right","right","back-right","back","back-left","left","front-left"];
for(const [v,t] of [["stand","Standing"],["seat","Seated"]]){const o=el("option",t);o.value=v;pose.append(o);}
for(const v of angles){const o=el("option",v.replaceAll("-"," "));o.value=v;angle.append(o);}
pose.setAttribute("aria-label","Pose");angle.setAttribute("aria-label","View angle");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.setAttribute("aria-label","Upload your photo");
canvas.width=320;canvas.height=360;canvas.setAttribute("aria-label","Photo cutout preview");preview.className="photo-avatar-preview";preview.append(canvas);
const remove=el("button","Remove background"),undo=el("button","Restore photo"),save=el("button","Save this view"),viewSaved=el("button","Preview saved view"),del=el("button","Delete this view"),clear=el("button","Delete all photos"),close=el("button","Close");
const outline=el("button","Outline person"),finish=el("button","Keep outlined area"),guide=el("p","For complex backgrounds, outline the person and keep the outlined area.");
outline.type=finish.type="button";finish.disabled=true;
const brush=el("select");for(const [v,t] of [["erase","Erase background"],["restore","Restore pixels"]]){const o=el("option",t);o.value=v;brush.append(o);}
const tol=el("input");tol.type="range";tol.min="8";tol.max="85";tol.value="30";tol.setAttribute("aria-label","Background removal tolerance");
const publicLabel=el("label"),visible=el("input");visible.type="checkbox";publicLabel.append(visible,el("span","Publish my photo avatar to everyone downtown"));
const rotation=el("input");rotation.type="range";rotation.min="0";rotation.max="7";rotation.value="0";rotation.setAttribute("aria-label","Rotate through saved angles");
const rotateLabel=el("label","View saved angles");rotateLabel.append(rotation);
for(const b of [remove,undo,save,viewSaved,del,clear,close])b.type="button";
controls.className="photo-avatar-actions";controls.append(remove,outline,finish,undo,save,viewSaved,del,clear,close);
status.setAttribute("role","status");
dlg.append(title,note,pose,angle,file,preview,guide,brush,tol,rotateLabel,publicLabel,controls,status);
let state={views:[],enabled:false},original=null,working=null,painting=false,dirty=false,busy=false,last=null,outlineMode=false,points=[];
const work=document.createElement("canvas"),ctx=work.getContext("2d",{willReadFrequently:true}),out=canvas.getContext("2d");
const view=()=>pose.value+"-"+angle.value;
async function req(body,query=""){
 const token=window.__585ParkAccount?.token();if(!token)throw Error("Sign in first.");
 const headers={Authorization:"Bearer "+token};
 if(body&&!(body instanceof FormData))headers["Content-Type"]="application/json";
 const r=await fetch(api+query,{method:body?"POST":"GET",headers,cache:"no-store",...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});
 if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||"Photo avatar unavailable.");}
 return query?r.blob():r.json();
}
function draw(){
 out.clearRect(0,0,canvas.width,canvas.height);if(!working)return;
 const scale=Math.min(canvas.width/work.width,canvas.height/work.height),w=work.width*scale,h=work.height*scale;
 out.drawImage(work,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
}
function reset(){original=working=null;dirty=false;last=null;out.clearRect(0,0,canvas.width,canvas.height);file.value="";}
async function loadImage(blob,source=false){
 const url=URL.createObjectURL(blob);
 try{
  const im=new Image();im.src=url;await im.decode();
  const scale=Math.min(1,1200/im.width,1800/im.height);work.width=Math.max(16,Math.round(im.width*scale));work.height=Math.max(16,Math.round(im.height*scale));
  ctx.drawImage(im,0,0,work.width,work.height);original=ctx.getImageData(0,0,work.width,work.height);working=ctx.getImageData(0,0,work.width,work.height);
  dirty=source;draw();
 }finally{URL.revokeObjectURL(url);}
}
function refreshState(d){state=d;visible.checked=d.enabled;status.textContent=d.views.length+" of 16 views saved.";}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status.textContent=e.message;}finally{busy=false;}}
open.onclick=()=>{
 if(!window.__585ParkAccount?.token()){window.dispatchEvent(new Event("585:account-open"));return;}
 reset();pose.value="stand";angle.value="front";rotation.value="0";dlg.showModal();run(async()=>refreshState(await req()));
};
window.__585PhotoAvatar={open:()=>open.click()};
close.onclick=()=>dlg.close();
file.onchange=()=>run(async()=>{if(!file.files[0])return;if(file.files[0].size>25*1024*1024)throw Error("Choose a photo under 25 MB.");await loadImage(file.files[0],true);await removeBackground();status.textContent="Background removed. Review the edges, then save this view.";});
undo.onclick=()=>{if(!original)return;working=new ImageData(new Uint8ClampedArray(original.data),original.width,original.height);ctx.putImageData(working,0,0);dirty=true;draw();};
async function removeBackground(){
 if(!original)throw Error("Choose a photo first.");
 // Remove only border-connected pixels close to a corner color. RGB values remain unchanged.
 const w=work.width,h=work.height,src=original.data,dst=new Uint8ClampedArray(src),seen=new Uint8Array(w*h),queue=new Int32Array(w*h),t=Number(tol.value);
 const corners=[0,w-1,(h-1)*w,h*w-1].map(i=>[src[i*4],src[i*4+1],src[i*4+2]]);
 let a=0,b=0;
 function add(i){if(i<0||i>=w*h||seen[i])return;seen[i]=1;const k=i*4;
  if(src[k+3]===0||corners.some(c=>Math.abs(src[k]-c[0])+Math.abs(src[k+1]-c[1])+Math.abs(src[k+2]-c[2])<=t*3)){queue[b++]=i;dst[k+3]=0;}}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
 while(a<b){const i=queue[a++],x=i%w;if(x>0)add(i-1);if(x<w-1)add(i+1);add(i-w);add(i+w);}
 working=new ImageData(dst,w,h);ctx.putImageData(working,0,0);dirty=true;draw();status.textContent="Background removed. Check the edges and use the brush to refine them.";
}
remove.onclick=()=>run(removeBackground);
function canvasPoint(e){
 const r=canvas.getBoundingClientRect(),scale=Math.min(canvas.width/work.width,canvas.height/work.height);
 return {x:((e.clientX-r.left)*canvas.width/r.width-(canvas.width-work.width*scale)/2)/scale,y:((e.clientY-r.top)*canvas.height/r.height-(canvas.height-work.height*scale)/2)/scale};
}
outline.onclick=()=>{if(!original){status.textContent="Choose a photo first.";return;}outlineMode=true;points=[];finish.disabled=false;status.textContent="Tap around the person, then choose Keep outlined area.";};
finish.onclick=()=>{
 if(!outlineMode||points.length<3){status.textContent="Add at least three outline points.";return;}
 const mask=document.createElement("canvas");mask.width=work.width;mask.height=work.height;const m=mask.getContext("2d");
 m.beginPath();points.forEach((p,i)=>i?m.lineTo(p.x,p.y):m.moveTo(p.x,p.y));m.closePath();m.fill();
 const a=m.getImageData(0,0,work.width,work.height).data,d=new Uint8ClampedArray(original.data);
 for(let i=3;i<d.length;i+=4)if(!a[i])d[i]=0;
 working=new ImageData(d,work.width,work.height);ctx.putImageData(working,0,0);outlineMode=false;points=[];finish.disabled=true;dirty=true;draw();
};
function point(e){
 if(!working)return;
 const r=canvas.getBoundingClientRect(),scale=Math.min(canvas.width/work.width,canvas.height/work.height);
 const x=((e.clientX-r.left)*canvas.width/r.width-(canvas.width-work.width*scale)/2)/scale,y=((e.clientY-r.top)*canvas.height/r.height-(canvas.height-work.height*scale)/2)/scale;
 if(x<0||y<0||x>=work.width||y>=work.height)return;
 const radius=Math.max(5,Math.round(work.width*.025)),d=working.data,s=original.data;
 const steps=last?Math.max(1,Math.ceil(Math.hypot(x-last.x,y-last.y)/radius)):1;
 for(let i=1;i<=steps;i++){
  const cx=last?last.x+(x-last.x)*i/steps:x,cy=last?last.y+(y-last.y)*i/steps:y;
  for(let yy=Math.max(0,Math.floor(cy-radius));yy<Math.min(work.height,cy+radius);yy++)for(let xx=Math.max(0,Math.floor(cx-radius));xx<Math.min(work.width,cx+radius);xx++){
   if((xx-cx)**2+(yy-cy)**2>radius**2)continue;const k=(yy*work.width+xx)*4;
   if(brush.value==="erase")d[k+3]=0;else d[k+3]=s[k+3];
  }
 }
 last={x,y};ctx.putImageData(working,0,0);dirty=true;draw();
}
canvas.addEventListener("pointerdown",e=>{
 if(outlineMode&&original){const p=canvasPoint(e);if(p.x>=0&&p.y>=0&&p.x<work.width&&p.y<work.height){points.push(p);const r=canvas.getBoundingClientRect(),scale=Math.min(canvas.width/work.width,canvas.height/work.height);out.fillStyle="#f0bd63";out.beginPath();out.arc((canvas.width-work.width*scale)/2+p.x*scale,(canvas.height-work.height*scale)/2+p.y*scale,3,0,Math.PI*2);out.fill();}return;}
 painting=true;last=null;canvas.setPointerCapture(e.pointerId);point(e);});
canvas.addEventListener("pointermove",e=>{if(painting)point(e);});
for(const ev of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(ev,()=>{painting=false;last=null;});
function trimTransparent(){
 const w=work.width,h=work.height,d=working.data;let l=w,r=-1,t=h,b=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>24){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 if(r<l||b<t)throw Error("No person remains in the cutout.");
 if(r-l+1===w&&b-t+1===h)return;
 const tmp=document.createElement("canvas");tmp.width=w;tmp.height=h;tmp.getContext("2d").putImageData(working,0,0);
 work.width=r-l+1;work.height=b-t+1;ctx.drawImage(tmp,l,t,work.width,work.height,0,0,work.width,work.height);
 working=ctx.getImageData(0,0,work.width,work.height);original=ctx.getImageData(0,0,work.width,work.height);draw();
}
function png(){return new Promise((res,rej)=>work.toBlob(b=>b?res(b):rej(Error("Image export failed.")),"image/png"));}
save.onclick=()=>run(async()=>{
 if(!working||!dirty)throw Error("Choose or edit a photo first.");
 let transparent=0;for(let i=3;i<working.data.length;i+=4)if(working.data[i]===0)transparent++;
 if(transparent<work.width*work.height*.005)throw Error("Remove the background before saving.");
 trimTransparent();
 let blob=await png();
 for(let i=0;blob.size>2*1024*1024&&i<5;i++){
  const tmp=document.createElement("canvas");tmp.width=work.width;tmp.height=work.height;tmp.getContext("2d").drawImage(work,0,0);
  work.width=Math.round(work.width*.8);work.height=Math.round(work.height*.8);ctx.drawImage(tmp,0,0,work.width,work.height);
  blob=await png();
 }
 if(blob.size>2*1024*1024)throw Error("Photo is too large. Use a smaller image.");
 const f=new FormData();f.set("view",view());f.set("image",blob,"view.png");refreshState(await req(f));dirty=false;status.textContent="Saved "+view()+".";
 window.dispatchEvent(new Event("585:photo-changed"));
});
viewSaved.onclick=()=>run(async()=>{await loadImage(await req(null,"?view="+view()));status.textContent="Previewing saved "+view()+".";});
rotation.oninput=()=>run(async()=>{angle.value=angles[Number(rotation.value)];if(state.views.some(v=>v.view===view()))await loadImage(await req(null,"?view="+view()));else{reset();status.textContent="No saved photo at this angle.";}});
angle.onchange=()=>{rotation.value=String(angles.indexOf(angle.value));};
visible.onchange=()=>run(async()=>{try{refreshState(await req({action:"visibility",enabled:visible.checked}));window.dispatchEvent(new Event("585:photo-changed"));if(visible.checked){dlg.close();window.__585ParkIdentity?.join();}}catch(e){visible.checked=state.enabled;throw e;}});
del.onclick=()=>run(async()=>{if(!confirm("Delete this saved view?"))return;refreshState(await req({action:"delete",view:view()}));reset();window.dispatchEvent(new Event("585:photo-changed"));});
clear.onclick=()=>run(async()=>{if(!confirm("Delete all your saved photo views?"))return;refreshState(await req({action:"delete"}));reset();window.dispatchEvent(new Event("585:photo-changed"));});
})();

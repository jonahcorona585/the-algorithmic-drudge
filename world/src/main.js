import * as T from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {createCity} from "./city.js";
import {createTerrain,flatTerrain} from "./terrain.js";
import {makeGraph,routeNear,simulationAt,hash,clamp} from "./navigation.js";
import {makePlayer} from "./player.js";
const sceneEl=document.querySelector(".street-scene");
if(!sceneEl)throw Error("World viewport missing");
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const landmarks={
 downtown:{name:"Downtown",lat:43.1566,lon:-77.6096},
 sibley:{name:"Sibley Square",lat:43.1579,lon:-77.60585},
 cityhall:{name:"City Hall",lat:43.15695,lon:-77.61505},
 times:{name:"Times Square Building",lat:43.15468,lon:-77.61244},
 legacy:{name:"Legacy Tower",lat:43.15469,lon:-77.60563},
 mlk:{name:"MLK Memorial Park",lat:43.1517,lon:-77.6052},
 highfalls:{name:"High Falls",lat:43.1613,lon:-77.6134},
 river:{name:"Genesee River",lat:43.1577,lon:-77.6122},
 xerox:{name:"Xerox Tower",lat:43.1547,lon:-77.6051}
};
const xy=(lat,lon)=>({x:(lon+77.6115)*111320*Math.cos(43.1565*Math.PI/180),z:(43.1565-lat)*110540});
const focusOf=k=>xy(landmarks[k].lat,landmarks[k].lon);
window.__585SceneId="mlk";
window.__585SceneLayouts={names:{mlk:"Downtown Rochester"}};
window.__585SelectScene=id=>{if(id==="mlk"||id==="auto")return;};
document.body.dataset.radioScene="downtown";
sceneEl.replaceChildren();sceneEl.classList.add("downtown-viewport");
sceneEl.setAttribute("aria-label","Interactive 3D downtown Rochester simulation");
const canvas=el("canvas","downtown-canvas"),labels=el("div","downtown-labels"),hud=el("div","downtown-hud"),
 title=el("strong","","Downtown Rochester"),sub=el("span","","3D world · simulation-controlled players"),
 notice=el("div","downtown-notice","Loading downtown…");
canvas.setAttribute("aria-label","3D city. Drag to orbit, scroll or pinch to zoom.");
hud.append(title,sub);sceneEl.append(canvas,labels,hud,notice);
const bar=el("div","downtown-toolbar"),select=el("select"),photoCredit=el("a","","Photo credits ↗"),reset=el("button","","Overview"),follow=el("button","","Follow my player"),mapLink=el("a","","Google Maps ↗"),credit=el("a","","© OpenStreetMap contributors · ODbL");
select.setAttribute("aria-label","Downtown landmark");
for(const [k,v] of Object.entries(landmarks)){const o=el("option","",v.name);o.value=k;select.append(o);}
reset.type=follow.type="button";follow.disabled=true;follow.setAttribute("aria-pressed","false");
mapLink.target=credit.target="_blank";mapLink.rel=credit.rel="noopener noreferrer";
credit.href="https://www.openstreetmap.org/copyright";
function mapRef(){const l=landmarks[select.value];mapLink.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(l.name+", Rochester, NY");}
photoCredit.href="downtown-photos/credits.html";photoCredit.target="_blank";photoCredit.rel="noopener noreferrer";
mapRef();bar.append(select,reset,follow,mapLink,credit,photoCredit);sceneEl.after(bar);
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});}
catch{notice.textContent="3D requires WebGL. Enable WebGL in your browser to enter downtown.";throw Error("WebGL unavailable");}
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
const world=new T.Scene();world.background=new T.Color(0x788995);world.fog=new T.FogExp2(0x788995,.0016);
const camera=new T.PerspectiveCamera(45,1,.18,2300);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.075;
controls.minDistance=4;controls.maxDistance=1000;controls.maxPolarAngle=Math.PI*.475;controls.minPolarAngle=.12;
const hemi=new T.HemisphereLight(0xbdd9ed,0x817568,1.4),sun=new T.DirectionalLight(0xffe3bd,2.1);
sun.position.set(-180,350,100);world.add(hemi,sun);
let terrain=flatTerrain,city=null,graph=[],players=new Map(),incoming=[],effects=[],mySlot=0,followId="",followOn=false,ready=false,offset=0,autoFollow=false,tracked="";
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
function setCamera(k,wide=true){
 const at=focusOf(k);followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow my player";
 const delta=wide?(k==="downtown"?new T.Vector3(120,145,180):new T.Vector3(52,38,65)):camera.position.clone().sub(controls.target);
 controls.target.set(at.x,terrain.height(at.x,at.z)+(k==="xerox"?48:k==="legacy"?38:k==="times"?26:k==="sibley"?15:1),at.z);camera.position.copy(controls.target).add(delta);controls.update();
}
select.onchange=()=>{mapRef();setCamera(select.value);};
reset.onclick=()=>{select.value="downtown";mapRef();setCamera("downtown");};
follow.onclick=()=>{
 if(!followId)return;
 followOn=!(followOn&&tracked===followId);follow.setAttribute("aria-pressed",String(followOn));follow.textContent=followOn?"Stop following":"Follow my player";
 if(followOn){tracked=followId;const p=players.get(tracked);if(p){const at=p.rig.root.position;controls.target.copy(at).add(new T.Vector3(0,1,0));camera.position.copy(controls.target).add(new T.Vector3(3,1.65,4.2));controls.update();}}
};
setCamera("downtown");
controls.addEventListener("start",()=>{if(followOn){followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow my player";}});
function resize(){
 const w=sceneEl.clientWidth,h=sceneEl.clientHeight;if(!w||!h)return;
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(sceneEl);resize();
const anchor=focusOf("downtown");
const offsets=[[-18,-12],[12,13],[29,-18],[-32,19],[4,-32],[38,20],[-46,-5],[20,34],[-14,39],[45,-36],[-40,-36],[1,48]];
const api="https://585-radio-api.jonahsanchez83.workers.dev";
function drop(p){
 labels.removeChild(p.label);world.remove(p.rig.root);p.rig.dispose();
}
function addPlayer(v){
 const id=v.avatar_id,slot=Number(v.scene_slot)||1,seed=hash(id+":"+slot),o=offsets[(slot-1)%12];
 const route=routeNear(graph,anchor.x+o[0],anchor.z+o[1],seed);
 if(!route?.total)return;
 const rig=makePlayer(id,null),label=el("div","world-player-label"),name=el("span","world-player-name",v.nickname||"Player"),
 bubble=el("span","world-player-bubble");
 label.dataset.avatarId=id;label.title=v.nickname||"Player";label.append(name,bubble);labels.append(label);world.add(rig.root);
 rig.root.visible=false;
 const p={id,slot,seed,route,rig,label,name,bubble,version:v.photo_views?.["stand-front"]?.version,loading:false};
 players.set(id,p);
 const m=simulationAt(route,(Date.now()+offset)/1000,seed);rig.update(route,m.d,.033,m.speed,m.turn);
 loadPhoto(p);
 if(id===followId&&autoFollow){autoFollow=false;follow.click();}
 return p;
}
async function loadPhoto(p){
 if(p.loading||!p.version)return;const token=window.__585ParkAccount?.token();if(!token)return;
 p.loading=true;const version=p.version;
 try{
  const r=await fetch(api+"/api/radio/user-avatar?view=stand-front&v="+encodeURIComponent(version),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  if(!r.ok)throw Error("Photo unavailable");
  const blob=await r.blob(),url=URL.createObjectURL(blob);
  try{
   const image=new Image();image.src=url;await image.decode();
   if(players.get(p.id)!==p||p.id!==followId||p.version!==version)return;
   const next=makePlayer(p.id,image);next.root.visible=true;world.remove(p.rig.root);p.rig.dispose();p.rig=next;world.add(next.root);
  }finally{URL.revokeObjectURL(url);}
 }catch{}finally{p.loading=false;}
}
let chatMessages=[];
const overflow=el("div","downtown-overflow");overflow.hidden=true;sceneEl.append(overflow);
function refreshPlayers(){
 if(!ready)return;
 const ids=new Set(incoming.map(v=>v.avatar_id));
 for(const [id,p] of players)if(!ids.has(id)){drop(p);players.delete(id);}
 for(const v of incoming){
  let p=players.get(v.avatar_id);
  if(p&&p.slot!==Number(v.scene_slot)){drop(p);players.delete(v.avatar_id);p=null;}
  if(!p)p=addPlayer(v);if(!p)continue;
  if(!p.rig.root.visible&&!p.loading)loadPhoto(p);
  p.name.textContent=v.nickname||"Player";
  const ver=v.photo_views?.["stand-front"]?.version;
  if(ver&&ver!==p.version){p.version=ver;p.loading=false;loadPhoto(p);}
  const msg=chatMessages.find(m=>(m.park_avatar_id||m.visitor_id)===v.avatar_id&&Date.now()-Date.parse(m.created_at)<60000);
  p.bubble.textContent=msg?.message||"";p.bubble.hidden=!msg;
  p.label.classList.toggle("battle-ready",!!v.battle_ready);p.battle=!!v.battle_ready;
 }
 const unplaced=chatMessages.filter(m=>!m.park_avatar_id&&Date.now()-Date.parse(m.created_at)<45000).slice(0,4).reverse();
 overflow.replaceChildren(...unplaced.map(m=>el("div","",m.nickname+": "+m.message)));overflow.hidden=!unplaced.length;
}
window.__585World={
 setPlayers(v,m,serverTime){incoming=Array.isArray(v)?v.filter(p=>followId&&p.avatar_id===followId):[];chatMessages=Array.isArray(m)?m:[];if(Number.isFinite(serverTime))offset=serverTime-Date.now();refreshPlayers();},
 setEffects(v){effects=Array.isArray(v)?v:[];},
 position(id){const p=id===followId?players.get(id):null;return p?{x:p.rig.root.position.x,z:p.rig.root.position.z}:null;},
 focusPlayer(id){const p=id===followId?players.get(id):null;if(p)window.__585World.focusSlot(p.slot);},
 watchPlayer(id){
  const p=id===followId?players.get(id):null;if(!p)return;
  tracked=id;followOn=true;follow.setAttribute("aria-pressed",String(id===followId));follow.textContent=id===followId?"Stop following":"Follow my player";
  controls.target.copy(p.rig.root.position).add(new T.Vector3(0,1,0));camera.position.copy(controls.target).add(new T.Vector3(3,1.65,4.2));controls.update();
 },
 overview(){select.value="downtown";mapRef();setCamera("downtown");},
 setOwn(id){
  const previous=followId;followId=id||"";follow.disabled=!followId;
  if(previous!==followId){incoming=incoming.filter(v=>v.avatar_id===followId);refreshPlayers();}
  if(!followId&&followOn&&tracked===previous){followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow my player";}
  if(followId&&followId!==previous){autoFollow=true;if(players.has(followId)){autoFollow=false;follow.click();}}
 },
 focusSlot(slot){
  const p=[...players.values()].find(x=>x.slot===Number(slot));
  if(!p)return;followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow my player";
  controls.target.copy(p.rig.root.position).add(new T.Vector3(0,1,0));camera.position.copy(controls.target).add(new T.Vector3(4,3,6));controls.update();
 }
};
window.__585FocusSlot=slot=>window.__585World.focusSlot(slot);
let frame=0,last=0,elapsed=0,visible=true;const projected=new T.Vector3(),prevTarget=new T.Vector3();
function lightAt(t){
 const h=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"numeric",hourCycle:"h23"}).format(new Date()));
 const daylight=clamp(Math.sin((h-6)/14*Math.PI)*1.7,0,1);
 city.night.value=1-daylight;hemi.intensity=.48+daylight*1.05;sun.intensity=.12+daylight*2;
 sun.color.setHex(daylight>.2?0xffe3bd:0x7190bd);
 const sky=new T.Color(0x172438).lerp(new T.Color(0x8297a7),daylight);
 world.background.copy(sky);world.fog.color.copy(sky);renderer.toneMappingExposure=.83+daylight*.27;
}
let lastLight=-1;
function loop(ms){
 frame=0;if(document.hidden||!visible)return;
 frame=requestAnimationFrame(loop);
 if(last&&ms-last<32)return;
 const dt=last?Math.min(.08,(ms-last)/1000):.033;last=ms;elapsed+=dt;
 if(!city)return;
 if(Math.floor(elapsed/30)!==lastLight){lastLight=Math.floor(elapsed/30);lightAt(elapsed);}
 city.animate(elapsed);
 const now=(Date.now()+offset)/1000;
 for(const p of players.values()){
  const m=simulationAt(p.route,now,p.seed);
  const active=effects.filter(e=>e.avatar_id===p.id&&e.ends_at>Date.now()+offset);
  const motion=active.find(e=>e.effect==="scene-dance"||e.effect==="scene-strut")?.effect||"";
  p.rig.equip(active.map(e=>e.effect).concat(p.battle?["battle"]:[]));
  p.rig.update(p.route,m.d,dt,m.speed,m.turn,motion,now);
 }
 if(followOn&&players.has(tracked)){
  const p=players.get(tracked);prevTarget.copy(p.rig.root.position).add(new T.Vector3(0,1,0));
  const delta=prevTarget.clone().sub(controls.target).multiplyScalar(Math.min(1,dt*7));
  controls.target.add(delta);camera.position.add(delta);
 }
 controls.update();camera.updateMatrixWorld();
 for(const p of players.values()){
  projected.copy(p.rig.root.position);projected.y+=1.9;
  const distance=projected.distanceTo(camera.position);projected.project(camera);
  const show=p.rig.root.visible&&projected.z>-1&&projected.z<1&&Math.abs(projected.x)<.96&&Math.abs(projected.y)<.96&&distance<130;
  p.label.hidden=!show;if(show){p.label.style.left=(projected.x*.5+.5)*100+"%";p.label.style.top=(-projected.y*.5+.5)*100+"%";}
 }
 renderer.render(world,camera);
}
function start(){if(!frame&&!document.hidden&&visible){last=0;frame=requestAnimationFrame(loop);}}
document.addEventListener("visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else start();});
if("IntersectionObserver" in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(!visible){cancelAnimationFrame(frame);frame=0;}else start();}).observe(sceneEl);
Promise.all(["downtown-map.json","downtown-terrain.json","downtown-photos.json"].map(name=>fetch(new URL(name,document.baseURI)).then(r=>{if(!r.ok)throw Error(name+" unavailable");return r.json();}))).then(([data,elevation,photos])=>{
 terrain=createTerrain(elevation);graph=makeGraph(data.roads,terrain);city=createCity(data,terrain,photos);if(!followOn)setCamera(select.value);world.add(city.group);ready=true;notice.hidden=true;refreshPlayers();start();
 // A local-only fixture exercises the rig and navigation without publishing a fake player.
 if(["localhost","127.0.0.1"].includes(location.hostname)&&new URLSearchParams(location.search).has("world-test")){
  followId="local-rig-test";incoming=[{avatar_id:"local-rig-test",nickname:"Local rig test",scene_slot:1}];refreshPlayers();const p=players.get("local-rig-test");if(p)p.rig.root.visible=true;
  followId="local-rig-test";follow.disabled=false;follow.click();
 }
}).catch(e=>{notice.hidden=false;notice.textContent="Downtown could not load. Please refresh to try again.";console.error(e);});

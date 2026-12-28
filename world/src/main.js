import * as T from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {createCity} from "./city.js";
import {createTerrain,flatTerrain} from "./terrain.js";
import {makeGraph,routeNear,simulationAt,hash,clamp} from "./navigation.js";
import {makePlayer} from "./player.js";
import {residentRoutes,residentMotion} from "./residents.js";
import {createSky} from "./sky.js";
import {cameraViews,prepareCameraMap,resolveCamera,inPolygon} from "./camera-views.js";
import {directorOffset,nextResident,followOffset,followPathClear} from "./director.js";
import {createInterior} from "./interiors.js";
import {worldTrees} from "./vegetation.js";
import {makeWorldCollision} from "./collisions.js";
import {loadScan,makeScanPlayer,makePersonalFallback} from "./scan-player.js";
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
const bar=el("div","downtown-toolbar"),select=el("select"),photoCredit=el("a","","Photo credits ↗"),
 reset=el("button","","Overview"),follow=el("button","","Follow player"),streetView=el("button","","Street view"),
 pause=el("button","","Pause motion"),auto=el("button","","Auto cameras"),indoor=el("button","","Explore interior"),
 floor=el("select"),picker=el("div","downtown-camera-picker"),mapLink=el("a","","Google Maps ↗"),credit=el("a","","© OpenStreetMap contributors · ODbL");
select.setAttribute("aria-label","City camera views");floor.setAttribute("aria-label","Interior floor");floor.hidden=true;
for(const group of ["Skyline","River & parks","Landmarks"]){
 const g=el("optgroup");g.label=group;
 for(const v of cameraViews.filter(v=>v.group===group)){const o=el("option","",v.label);o.value=v.id;g.append(o);}select.append(g);
}
select.value="skyline";picker.append(el("span","","City cameras"),select,auto,indoor,floor);sceneEl.append(picker);
for(const n of [reset,follow,streetView,pause,auto,indoor])n.type="button";
follow.disabled=true;follow.setAttribute("aria-pressed","false");auto.setAttribute("aria-pressed","false");
indoor.disabled=true;
mapLink.target=credit.target="_blank";mapLink.rel=credit.rel="noopener noreferrer";credit.href="https://www.openstreetmap.org/copyright";
function mapRef(){const v=cameraViews.find(v=>v.id===select.value)||cameraViews[0],l=landmarks[v.landmark];
 mapLink.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent((v.building||l.name)+", Rochester, NY");}
photoCredit.href="downtown-photos/CREDITS.md";photoCredit.target="_blank";photoCredit.rel="noopener noreferrer";
mapRef();const rosterSelect=el("select"),remember=el("button","","Remember player"),share=el("button","","Copy player link"),
 humanLink=sourceLink("Human library","human-library.html"),vehicleLink=sourceLink("Vehicle library","vehicle-library.html"),sourcesLink=sourceLink("World sources","downtown-credits.html"),
 streetLink=el("a","","Google Street View ↗");
rosterSelect.setAttribute("aria-label","Select player by ID");remember.type=share.type="button";
let saved=[];try{saved=JSON.parse(localStorage.getItem("585-downtown-saved")||"[]");if(!Array.isArray(saved))saved=[];}catch{}
function updateStreetLink(x,z){
 const lat=43.1565-z/110540,lon=-77.6115+x/(111320*Math.cos(43.1565*Math.PI/180));
 streetLink.href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint="+lat.toFixed(6)+","+lon.toFixed(6);
 streetLink.target="_blank";streetLink.rel="noopener noreferrer";
}
updateStreetLink(anchorX(),0);
function anchorX(){return 155;}
bar.append(reset,streetView,rosterSelect,follow,remember,share,pause,mapLink,streetLink,credit,photoCredit,humanLink,vehicleLink,sourcesLink);sceneEl.after(bar);
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});}
catch{notice.textContent="3D requires WebGL. Enable WebGL in your browser to enter downtown.";throw Error("WebGL unavailable");}
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
const world=new T.Scene();world.background=new T.Color(0x788995);world.fog=new T.FogExp2(0x788995,.0016);
const camera=new T.PerspectiveCamera(45,1,.18,2300);
const skyLayer=createSky();world.add(skyLayer.mesh);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.075;
controls.minDistance=.55;controls.maxDistance=1000;controls.maxPolarAngle=Math.PI*.475;controls.minPolarAngle=.12;
const hemi=new T.HemisphereLight(0xbdd9ed,0x817568,1.4),sun=new T.DirectionalLight(0xffe3bd,2.1);
sun.position.set(-180,350,100);world.add(hemi,sun);
let terrain=flatTerrain,city=null,graph=[],followOn=false,ready=false,offset=0,tracked="";
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let cameraMap=[],worldMap=null,directing=false,directed=null,nextCut=0,shot=0,interior=null,insideMode=false,interiorData=null;
const cut=el("div","downtown-camera-cut");sceneEl.append(cut);
function stopDirector(){
 directing=false;directed=null;sub.textContent="3D world · simulation-controlled players";auto.setAttribute("aria-pressed","false");auto.textContent="Auto cameras";
}
function leaveInterior(){
 if(!insideMode)return;
 insideMode=false;interior?.hide();city?.setInterior(false);floor.hidden=true;indoor.textContent="Explore interior";
 select.hidden=false;auto.hidden=false;controls.enabled=true;
}
function setCamera(k){
 const v=cameraViews.find(v=>v.id===k)||cameraViews[0];
 stopDirector();leaveInterior();followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow player";
 const pose=resolveCamera(v,landmarks,cameraMap,terrain);
 controls.enabled=true;controls.target.fromArray(pose.target);camera.position.fromArray(pose.eye);controls.update();
}
select.onchange=()=>{mapRef();setCamera(select.value);};
reset.onclick=()=>{select.value="skyline";mapRef();setCamera("skyline");};
auto.onclick=()=>{
 if(directing){stopDirector();controls.update();return;}
 if(!residents.length)return;
 leaveInterior();followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow player";
 directing=true;nextCut=0;directed=null;auto.setAttribute("aria-pressed","true");auto.textContent="Stop auto cameras";
};
function tickDirector(t,dt){
 if(!directing||!residents.length||(!directed&&t<nextCut))return;
 if(!directed||t>=nextCut){
  directed=nextResident(residents,directed);nextCut=t+14+(shot%4)*2;shot++;sub.textContent="Auto camera · "+directed.profile.name;
  cut.classList.remove("flash");void cut.offsetWidth;cut.classList.add("flash");
 }
 const p=directed.rig.root.position,yaw=directed.rig.root.rotation.y;
 const eye=directorOffset(p,yaw,cameraMap,terrain,shot);
 camera.position.fromArray(eye);controls.target.copy(p).add(new T.Vector3(0,1.25,0));camera.lookAt(controls.target);
}
function showFloor(){
 if(!interior||!interiorData)return;
 const level=Number(floor.value);insideMode=true;stopDirector();followOn=false;
 city.setInterior(true);interior.show(level);controls.enabled=true;
 const [x,base,z]=interior.center,y=base+.24+level*3.45;
 controls.target.set(x,y,z);camera.position.set(x+65,y+95,z+95);controls.update();
 floor.hidden=false;select.hidden=true;auto.hidden=true;indoor.textContent="Exit interior";
}
indoor.onclick=()=>{
 if(insideMode){leaveInterior();setCamera(select.value);return;}
 if(interior)showFloor();
};
floor.onchange=showFloor;
function selectPlayer(id){
 const p=residents.find(p=>p.profile.id===id);if(!p)return;
 rosterSelect.value=id;updateStreetLink(p.rig.root.position.x,p.rig.root.position.z);
 remember.textContent=saved.includes(id)?"Forget player":"Remember player";
}
function watchPlayer(id){
 const p=residents.find(p=>p.profile.id===id);if(!p)return;
 selectPlayer(id);stopDirector();leaveInterior();tracked=id;followOn=true;
 sub.textContent="Following "+p.profile.name+" · "+id;
 follow.setAttribute("aria-pressed","true");follow.textContent="Stop following";
 controls.target.copy(p.rig.root.position).add(new T.Vector3(0,1,0));
 camera.position.fromArray(followOffset(p.rig.root.position,p.rig.root.rotation.y,cameraMap,terrain));controls.update();
}
follow.onclick=()=>{
 if(followOn&&tracked===rosterSelect.value){
  followOn=false;sub.textContent="3D world · simulation-controlled players";follow.setAttribute("aria-pressed","false");follow.textContent="Follow player";
 }else watchPlayer(rosterSelect.value);
};
rosterSelect.onchange=()=>{const wasFollowing=followOn;selectPlayer(rosterSelect.value);if(wasFollowing)watchPlayer(rosterSelect.value);};
remember.onclick=()=>{
 const id=rosterSelect.value;if(!id)return;
 saved=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
 try{localStorage.setItem("585-downtown-saved",JSON.stringify(saved));}catch{}
 fillRoster();selectPlayer(id);
};
share.onclick=async()=>{
 const url=new URL(location.href);url.searchParams.set("player",rosterSelect.value);url.hash="";
 try{await navigator.clipboard.writeText(url.href);share.textContent="Link copied";setTimeout(()=>share.textContent="Copy player link",2000);}
 catch{window.prompt("Copy this player link",url.href);}
};
function fillRoster(){
 const selected=rosterSelect.value;rosterSelect.replaceChildren();
 for(const [label,people] of [["Remembered",residents.filter(p=>saved.includes(p.profile.id))],["All players",residents]]){
  if(!people.length)continue;const g=el("optgroup");g.label=label;
  for(const {profile:p} of people){const o=el("option","",p.name+" · "+p.id);o.value=p.id;g.append(o);}rosterSelect.append(g);
 }
 if(residents.some(p=>p.profile.id===selected))rosterSelect.value=selected;
 follow.disabled=remember.disabled=share.disabled=!residents.length;
}
setCamera("skyline");
controls.addEventListener("start",()=>{if(directing)stopDirector();if(followOn){followOn=false;sub.textContent="3D world · simulation-controlled players";follow.setAttribute("aria-pressed","false");follow.textContent="Follow player";}});
function resize(){
 const w=sceneEl.clientWidth,h=sceneEl.clientHeight;if(!w||!h)return;
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(sceneEl);resize();
const anchor=focusOf("downtown");
let chatMessages=[];
const overflow=el("div","downtown-overflow");overflow.hidden=true;sceneEl.append(overflow);
function refreshPlayers(){
 const unplaced=chatMessages.filter(m=>Date.now()-Date.parse(m.created_at)<45000).slice(0,4).reverse();
 overflow.replaceChildren(...unplaced.map(m=>el("div","",m.nickname+": "+m.message)));overflow.hidden=!unplaced.length;
}
window.__585World={
 setPlayers(_v,m,serverTime){chatMessages=Array.isArray(m)?m:[];if(Number.isFinite(serverTime))offset=serverTime-Date.now();refreshPlayers();},
 setEffects(){},
 position(id){const p=residents.find(p=>p.profile.id===id);return p?{x:p.rig.root.position.x,z:p.rig.root.position.z}:null;},
 focusPlayer:watchPlayer,watchPlayer,overview(){select.value="downtown";mapRef();setCamera("downtown");},
 setOwn(){},focusSlot(slot){const p=residents[Number(slot)-1];if(p)watchPlayer(p.profile.id);}
};
window.__585FocusSlot=slot=>window.__585World.focusSlot(slot);
let frame=0,last=0,elapsed=0,visible=true,paused=reduced.matches,worldEpoch=(Date.now()+offset)/1000;
pause.textContent=paused?"Resume motion":"Pause motion";pause.setAttribute("aria-pressed",String(paused));
pause.onclick=()=>{paused=!paused;pause.textContent=paused?"Resume motion":"Pause motion";pause.setAttribute("aria-pressed",String(paused));};
let residents=[],conditions=null,trafficMarkers=null;
streetView.onclick=()=>{
 stopDirector();leaveInterior();
 const p=residents[0];if(!p)return;
 followOn=false;follow.setAttribute("aria-pressed","false");follow.textContent="Follow player";
 const at=p.rig.root.position;controls.target.copy(at).add(new T.Vector3(0,1.15,0));
 camera.position.copy(controls.target).add(new T.Vector3(10,4.2,14));controls.update();
};
const context=el("details","downtown-context"),summary=el("summary","","Rochester conditions & sources"),contextBody=el("div","downtown-context-body");
context.append(summary,contextBody);bar.after(context);
function sourceLink(name,url){const a=el("a","",name+" ↗");a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;}
function showConditions(data){
 conditions=data;if(ready)showTraffic();
 const now=Date.now(),fresh=(v,h)=>v&&Number.isFinite(Date.parse(v))&&now-Date.parse(v)>=-300000&&now-Date.parse(v)<h*3600000;
 const wx=data.weather&&fresh(data.weather.observed_at,3)?data.weather:null;
 city?.setWeather(wx);
 const items=[];
 const line=t=>{const p=el("p","",t);items.push(p);};
 line(wx?"Rochester airport observation · "+Math.round(wx.temperature_c)+"°C · "+(wx.cover||"sky unknown")+" · "+(wx.phenomena||"no reported precipitation"):"Weather observation unavailable or stale.");
 if(data.traffic&&fresh(data.traffic.fetched_at,2)){
  line("511NY traffic reports in the mapped area · "+data.traffic.items.length);
  for(const v of data.traffic.items.slice(0,5))line(v.type+" · "+(v.road||"roadway unspecified"));
 }else line("Live traffic incidents unavailable. Check 511NY for current conditions.");
 if(data.streets&&fresh(data.streets.fetched_at,48)){
  line("City Street Beat construction notices · source updates vary");
  for(const v of data.streets.items.slice(0,5))line(v.name+(v.city_update?" · "+v.city_update:"")+" — "+v.restriction);
 }
 if(data.safety&&fresh(data.safety.fetched_at,48))
  line("RPD citywide preliminary Part I reports · "+data.safety.start+" to "+data.safety.end_exclusive+" (end exclusive, seven-day delay) · "+data.safety.citywide_part_i_reports);
 else line("Delayed citywide RPD summary unavailable.");
 line("Pedestrians and vehicle movements are simulated. No live police locations are shown.");
 const links=el("p","downtown-source-links");
 links.append(sourceLink("Weather","https://aviationweather.gov/"),sourceLink("Street Beat","https://www.cityofrochester.gov/departments/department-environmental-services-des/street-beat"),sourceLink("511NY","https://511ny.org/"),sourceLink("RPD data","https://www.cityofrochester.gov/departments/rochester-police-department/rpd-open-data-portal"));
 contextBody.replaceChildren(...items,links);
}
function refreshConditions(){
 if(document.hidden)return;
 fetch(new URL("downtown-conditions.json",document.baseURI),{cache:"no-cache"})
  .then(r=>{if(!r.ok)throw Error();return r.json();}).then(showConditions).catch(()=>{if(!conditions)showConditions({});});
}
refreshConditions();setInterval(refreshConditions,600000);
async function initResidents(){
 const entries=residentRoutes(graph,anchor,18);
 const scans=new Map();
 await Promise.all([...new Set(entries.map(e=>e.profile.scan).filter(Boolean))].map(async id=>{
  try{scans.set(id,await loadScan(id));}catch(e){console.warn("Scan fallback",id,e.message);}
 }));
 const personalFallback=entries.some(e=>e.profile.scan==="jonah-original")&&!scans.has("jonah-original")
  ?await makePersonalFallback("DW-0001",entries.find(e=>e.profile.id==="DW-0001").profile):null;
 residents=entries.map(({profile,route})=>{
  const rig=scans.has(profile.scan)?makeScanPlayer(profile.id,profile,scans.get(profile.scan)):
   profile.id==="DW-0001"&&personalFallback?personalFallback:makePlayer(profile.id,null,profile);
  const label=el("div","world-player-label world-resident-label");
  label.append(el("span","world-player-name",profile.name+" · "+profile.id));labels.append(label);world.add(rig.root);
  // Place each rig on its route before any follow camera is initialized.
  const motion=residentMotion(route,worldEpoch+elapsed,profile);
  rig.update(route,motion.d,1,motion.speed,motion.turn,"",elapsed+profile.seed%100);
  return {profile,route,rig,label};
 });
 fillRoster();if(residents.length)selectPlayer(rosterSelect.value);
}
function showTraffic(){
 if(trafficMarkers){world.remove(trafficMarkers);trafficMarkers.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}
 trafficMarkers=new T.Group();world.add(trafficMarkers);
 if(!conditions?.traffic||Date.now()-Date.parse(conditions.traffic.fetched_at)>7200000)return;
 for(const v of conditions.traffic.items){
  const a=xy(v.lat,v.lon);let best=null,dist=16;
  for(const n of graph){const d=Math.hypot(n.x-a.x,n.z-a.z);if(d<dist){dist=d;best=n;}}
  if(!best)continue;
  // A small roadside marker denotes a report near this point, not a road closure.
  const cone=new T.Mesh(new T.ConeGeometry(.18,.52,8),new T.MeshStandardMaterial({color:0xd06b30}));
  cone.position.set(best.x,best.y+.26,best.z);trafficMarkers.add(cone);
 }
}
const projected=new T.Vector3(),prevTarget=new T.Vector3();
function lightAt(t){
 const h=Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"numeric",hourCycle:"h23"}).format(new Date()));
 const daylight=clamp(Math.sin((h-6)/14*Math.PI)*1.7,0,1);
 city.night.value=1-daylight;hemi.intensity=.48+daylight*1.05;sun.intensity=.12+daylight*2;
 sun.color.setHex(daylight>.2?0xffe3bd:0x7190bd);
 const sky=new T.Color(0x172438).lerp(new T.Color(0x8297a7),daylight);
 world.background.copy(sky);world.fog.color.copy(sky);
 const wx=conditions?.weather,valid=wx&&Date.now()-Date.parse(wx.observed_at)<10800000?wx:null;
 world.fog.density=.0016;
 const vis=parseFloat(valid?.visibility_mi);if(Number.isFinite(vis)&&vis<5)world.fog.density=.0016+(5-vis)*.00045;
 skyLayer.update(camera,elapsed,daylight,valid);renderer.toneMappingExposure=.83+daylight*.27;
}
let lastLight=-1;
function loop(ms){
 frame=0;if(document.hidden||!visible)return;
 frame=requestAnimationFrame(loop);
 if(last&&ms-last<32)return;
 const dt=last?Math.min(.08,(ms-last)/1000):.033;last=ms;if(!paused)elapsed+=dt;
 if(!city)return;
 if(Math.floor(elapsed/30)!==lastLight){lastLight=Math.floor(elapsed/30);lightAt(elapsed);}

 for(const p of residents){
  const m=residentMotion(p.route,worldEpoch+elapsed,p.profile);
  p.rig.update(p.route,m.d,dt,m.speed,m.turn,"",elapsed+p.profile.seed%100);
 }
 const pedestrians=residents.map(p=>p.rig.root.position);
 city.animate(elapsed,pedestrians);
 if(followOn){
  const p=residents.find(p=>p.profile.id===tracked);
  if(p){prevTarget.copy(p.rig.root.position).add(new T.Vector3(0,1,0));
   const delta=prevTarget.clone().sub(controls.target).multiplyScalar(Math.min(1,dt*7));
   controls.target.add(delta);camera.position.add(delta);
   if(!followPathClear(p.rig.root.position,camera.position.toArray(),cameraMap,terrain)){
    camera.position.fromArray(followOffset(p.rig.root.position,p.rig.root.rotation.y,cameraMap,terrain));
    controls.target.copy(prevTarget);
   }
   updateStreetLink(p.rig.root.position.x,p.rig.root.position.z);}
 }
 if(directing)tickDirector(elapsed,dt);else controls.update();camera.updateMatrixWorld();skyLayer.mesh.position.copy(camera.position);
 for(const p of residents){
  projected.copy(p.rig.root.position);projected.y+=p.profile.height*1.76+.07;
  const distance=projected.distanceTo(camera.position);projected.project(camera);
  const show=distance<40&&projected.z>-1&&projected.z<1&&Math.abs(projected.x)<.94&&Math.abs(projected.y)<.94;
  p.label.hidden=!show;if(show){p.label.style.left=(projected.x*.5+.5)*100+"%";p.label.style.top=(-projected.y*.5+.5)*100+"%";}
 }
 renderer.render(world,camera);
}
function start(){if(!frame&&!document.hidden&&visible){last=0;frame=requestAnimationFrame(loop);}}
document.addEventListener("visibilitychange",()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else start();});
if("IntersectionObserver" in window)new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(!visible){cancelAnimationFrame(frame);frame=0;}else start();}).observe(sceneEl);
Promise.all(["downtown-map.json","downtown-terrain.json","downtown-photos.json"].map(name=>fetch(new URL(name,document.baseURI)).then(r=>{if(!r.ok)throw Error(name+" unavailable");return r.json();}))).then(async ([data,elevation,photos])=>{
 data.buildings=data.buildings.map(([p,h,t,n])=>[p,n==="The Metropolitan"?119.5:h,t,n]);
 terrain=createTerrain(elevation);cameraMap=prepareCameraMap(data,terrain);worldMap=data;city=createCity(data,terrain,photos);
 const collision=makeWorldCollision(data,terrain,worldTrees(data).map(([x,z])=>[x,z,.3]),city.obstacles);
 graph=makeGraph(data.roads,terrain,collision);
 city.setWeather(conditions?.weather&&Date.now()-Date.parse(conditions.weather.observed_at)<10800000?conditions.weather:null);
 await initResidents();showTraffic();if(!followOn)setCamera(select.value);world.add(city.group);ready=true;notice.hidden=true;refreshPlayers();
 start();
 fetch(new URL("downtown-interiors.json",document.baseURI)).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{
  const outline=data.buildings.find(([p])=>inPolygon(...d.anchor,p))?.[0];
  if(!outline)return;interiorData=d;interior=createInterior(d,outline,terrain);world.add(interior.group);
  for(const l of d.levels){const o=el("option","","Level "+l);o.value=String(l);floor.append(o);}
  indoor.disabled=false;indoor.title=d.building+" · cutaway floors";
 }).catch(()=>{indoor.disabled=true;});
 
 const requested=new URLSearchParams(location.search).get("player")||"DW-0001";
 if(residents.some(p=>p.profile.id===requested))watchPlayer(requested);
}).catch(e=>{notice.hidden=false;notice.textContent="Downtown could not load. Please refresh to try again.";console.error(e);});

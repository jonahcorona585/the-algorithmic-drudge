import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {roadProfile} from "./terrain.js";
import {random,sampleRoute} from "./navigation.js";

const types=["primary","secondary","tertiary","residential","primary_link","secondary_link"];
export const vehicleModels=[
 {id:"blue-sedan-car",length:4.45},{id:"blue-hatchback-car",length:4.05},
 {id:"white-electric-hatchback",length:4.2},{id:"lowered-street-pickup-truck",length:5.1}
];
// Construct connected routes from mapped road node IDs. Bridges retain their road elevation.
export function trafficNetwork(streets,terrain){
 const nodes=new Map(),edges=[];
 const node=(p,y)=>{let n=nodes.get(p[2]);if(!n){n={id:p[2],x:p[0],z:p[1],y,links:[]};nodes.set(p[2],n);}else n.y=Math.max(n.y,y);return n;};
 const seen=new Set();
 for(const [type,width,pts,bridge] of streets){
  if(!types.includes(type))continue;
  const profile=roadProfile(pts,bridge,terrain);
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],len=Math.hypot(a[0]-b[0],a[1]-b[1]);
   const key=[a[2],b[2]].sort().join(":");if(len<.1||len>350||seen.has(key))continue;seen.add(key);
   const A=node(a,profile(a[0],a[1],i-1,0)),B=node(b,profile(b[0],b[1],i-1,1));
   const e={a:A,b:B,len,width,type};A.links.push(e);B.links.push(e);edges.push(e);
  }
 }
 const signals=[...nodes.values()].filter(n=>n.links.length>=3&&n.links.some(e=>e.type==="primary"||e.type==="secondary"))
  .sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)).slice(0,30).map((n,i)=>{
   const e=n.links.find(e=>e.type==="primary")||n.links[0],other=e.a===n?e.b:e.a;
   const l=Math.hypot(other.x-n.x,other.z-n.z);
   return {...n,axis:[(other.x-n.x)/l,(other.z-n.z)/l],offset:(i*7.31)%22,width:Math.max(...n.links.map(e=>e.width))};
  });
 return {nodes,edges,signals};
}
class Heap{
 a=[];
 push(v){let a=this.a,i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(a[p][0]<=v[0])break;a[i]=a[p];i=p;}a[i]=v;}
 pop(){const a=this.a,root=a[0],v=a.pop();if(a.length){let i=0;while(true){let j=i*2+1;if(j>=a.length)break;if(j+1<a.length&&a[j+1][0]<a[j][0])j++;if(a[j][0]>=v[0])break;a[i]=a[j];i=j;}a[i]=v;}return root;}
 get size(){return this.a.length;}
}
function other(e,n){return e.a===n?e.b:e.a;}
function returnPath(start,end,exclude){
 const heap=new Heap(),dist=new Map([[start.id,0]]),prev=new Map();heap.push([0,start]);
 while(heap.size){
  const [d,n]=heap.pop();if(d!==dist.get(n.id)||d>950)continue;
  if(n===end){const path=[n];let cur=n;while(cur!==start){cur=prev.get(cur.id);path.push(cur);}return path.reverse();}
  for(const e of n.links){if(e===exclude)continue;const next=other(e,n),v=d+e.len;
   if(v<(dist.get(next.id)??Infinity)){dist.set(next.id,v);prev.set(next.id,n);heap.push([v,next]);}
  }
 }
 return null;
}
function makeLane(nodes,width){
 const raw=nodes.map(n=>({x:n.x,y:n.y,z:n.z})),curve=[];
 for(let i=0;i<raw.length;i++){
  const a=raw[(i+raw.length-1)%raw.length],b=raw[i],c=raw[(i+1)%raw.length];
  const la=Math.hypot(b.x-a.x,b.z-a.z),lb=Math.hypot(c.x-b.x,c.z-b.z);
  if(la<.1||lb<.1)continue;
  const r=Math.min(5,la*.30,lb*.30),A={x:b.x+(a.x-b.x)*r/la,y:b.y+(a.y-b.y)*r/la,z:b.z+(a.z-b.z)*r/la};
  const B={x:b.x+(c.x-b.x)*r/lb,y:b.y+(c.y-b.y)*r/lb,z:b.z+(c.z-b.z)*r/lb};
  curve.push(A);
  for(let j=1;j<=5;j++){const t=j/5,u=1-t;curve.push({x:u*u*A.x+2*u*t*b.x+t*t*B.x,y:u*u*A.y+2*u*t*b.y+t*t*B.y,z:u*u*A.z+2*u*t*b.z+t*t*B.z});}
 }
 const points=curve.map((p,i)=>{
  const a=curve[(i+curve.length-1)%curve.length],b=curve[(i+1)%curve.length],yaw=Math.atan2(b.x-a.x,b.z-a.z);
  const off=Math.min(1.65,Math.max(.65,width*.22));
  return {x:p.x+Math.cos(yaw)*off,y:p.y,z:p.z-Math.sin(yaw)*off};
 });
 if(points.length<5)return null;
 points.push({...points[0]});const lengths=[0];
 for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
 return {points,lengths,total:lengths.at(-1)};
}
export function trafficRoutes(network,count=32){
 const rng=random(585391),pool=network.edges.filter(e=>Math.hypot(e.a.x,e.a.z)<510&&e.len>9),routes=[];
 for(let tries=0;tries<pool.length*2&&routes.length<count;tries++){
  const e=pool[Math.floor(rng()*pool.length)];if(!e)break;
  const a=rng()<.5?e.a:e.b,b=other(e,a),back=returnPath(b,a,e);
  if(!back||back.length<4)continue;
  const route=makeLane([a,...back.slice(0,-1)],e.width);
  if(!route||route.total<80||route.total>950)continue;
  route.signals=[];
  for(const s of network.signals){
   let best=Infinity,at=0,yaw=0;
   for(let i=0;i<route.points.length-1;i++){
    const p=route.points[i],q=route.points[i+1],dx=q.x-p.x,dz=q.z-p.z;
    const t=Math.max(0,Math.min(1,((s.x-p.x)*dx+(s.z-p.z)*dz)/(dx*dx+dz*dz||1)));
    const d=Math.hypot(p.x+t*dx-s.x,p.z+t*dz-s.z);
    if(d<best){best=d;at=route.lengths[i]+t*(route.lengths[i+1]-route.lengths[i]);yaw=Math.atan2(dx,dz);}
   }
   if(best<Math.max(5,s.width*.7))route.signals.push({at,signal:s,axis:Math.abs(Math.sin(yaw)*s.axis[0]+Math.cos(yaw)*s.axis[1])>.70?0:1});
  }
  routes.push(route);
 }
 return routes;
}
export function signalState(signal,axis,t){
 const p=(t+signal.offset)%22;
 if(axis===0)return p<8?"green":p<10?"amber":"red";
 return p<10?"red":p<20?"green":"amber";
}
export function desiredSpeed(car,others,pedestrians,t){
 let speed=car.cruise;
 for(const s of car.route.signals){
  const ahead=(s.at-car.d+car.route.total)%car.route.total;
  if(ahead<19&&signalState(s.signal,s.axis,t)!=="green")speed=Math.min(speed,Math.sqrt(2*2.1*Math.max(0,ahead-3.2)));
 }
 const p=car.pose,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);
 for(const o of others){
  if(o===car)continue;
  const q=o.pose,dx=q.x-p.x,dz=q.z-p.z,ahead=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
  if(ahead>0&&side<1.65&&Math.abs(q.y-p.y)<2.2)speed=Math.min(speed,Math.max(0,(ahead-4.8)*.85));
  // Give the lower-index vehicle priority at crossing paths.
  if(o.index<car.index&&Math.hypot(dx,dz)<6&&ahead>0&&Math.abs(Math.sin(q.yaw-p.yaw))>.65&&Math.abs(q.y-p.y)<2.2)
   speed=Math.min(speed,Math.max(0,(ahead-3.4)*.7));
 }
 for(const q of pedestrians){
  const dx=q.x-p.x,dz=q.z-p.z,ahead=dx*fx+dz*fz,side=Math.abs(dx*fz-dz*fx);
  if(ahead>0&&side<1.15&&Math.abs((q.y||0)-p.y)<2.3)speed=Math.min(speed,Math.sqrt(2*2.1*Math.max(0,ahead-2.7)));
 }
 return speed;
}
export function createTraffic(streets,terrain,night){
 const group=new T.Group(),net=trafficNetwork(streets,terrain),routes=trafficRoutes(net),rng=random(55371);
 const cars=routes.map((route,index)=>{const d=rng()*route.total;return {route,index,d,pose:sampleRoute(route,d),speed:2,cruise:4.5+rng()*3.3,kind:index%vehicleModels.length};});
 const models=[],loader=new GLTFLoader(),matrix=new T.Object3D();
 for(const [kind,model] of vehicleModels.entries()){
  loader.load(new URL("vehicle-models/"+model.id+".glb",document.baseURI).href,g=>{
   let mesh;g.scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o;});if(!mesh)return;
   const geo=mesh.geometry.clone();geo.computeBoundingBox();const box=geo.boundingBox,size=new T.Vector3(),center=new T.Vector3();box.getSize(size);box.getCenter(center);
   const scale=model.length/size.z;
   geo.translate(-center.x,-box.min.y,-center.z);geo.scale(scale,scale,scale);geo.computeBoundingSphere();
   const inst=new T.InstancedMesh(geo,mesh.material,cars.filter(c=>c.kind===kind).length);
   inst.frustumCulled=false;group.add(inst);models[kind]=inst;
  },undefined,()=>{});
 }
 const shadow=new T.InstancedMesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({color:0x15191d,transparent:true,opacity:.32,depthWrite:false}),cars.length);
 shadow.frustumCulled=false;group.add(shadow);
 const lampMat=new T.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:0});
 const poles=new T.InstancedMesh(new T.CylinderGeometry(.055,.075,4.6,8),new T.MeshStandardMaterial({color:0x42484a,roughness:.7}),net.signals.length*2);
 const heads=new T.InstancedMesh(new T.BoxGeometry(.30,.83,.27),new T.MeshStandardMaterial({color:0x24292b}),net.signals.length*2);
 const bulbs=new T.InstancedMesh(new T.SphereGeometry(.09,8,6),lampMat,net.signals.length*6);
 let bi=0,pi=0;const lightInfo=[];
 for(const s of net.signals)for(const side of [-1,1]){
  const x=s.x+side*s.axis[1]*(s.width/2+1),z=s.z-side*s.axis[0]*(s.width/2+1),y=terrain.height(x,z);
  matrix.position.set(x,y+2.3,z);matrix.rotation.set(0,0,0);matrix.scale.set(1,1,1);matrix.updateMatrix();poles.setMatrixAt(pi,matrix.matrix);
  matrix.position.y=y+4.35;matrix.updateMatrix();heads.setMatrixAt(pi++,matrix.matrix);
  for(let k=0;k<3;k++){
   matrix.position.set(x+s.axis[0]*side*.15,y+4.6-k*.25,z+s.axis[1]*side*.15);matrix.updateMatrix();
   bulbs.setMatrixAt(bi++,matrix.matrix);lightInfo.push({s,side,k});
  }
 }
 group.add(poles,heads,bulbs);
 let last=null;
 function update(t,pedestrians=[]){
  const dt=last===null?0:Math.max(0,Math.min(.1,t-last));last=t;
  const speeds=cars.map(c=>desiredSpeed(c,cars,pedestrians,t));
  const counts=[0,0,0,0];
  for(const c of cars){
   const want=speeds[c.index];c.speed+=Math.max(-3.5*dt,Math.min(1.5*dt,want-c.speed));
   c.d=(c.d+c.speed*dt)%c.route.total;c.pose=sampleRoute(c.route,c.d);
   const p=c.pose,kind=c.kind,j=counts[kind]++;
   matrix.position.set(p.x,p.y+.17,p.z);matrix.rotation.set(0,p.yaw,0);matrix.scale.set(1,1,1);matrix.updateMatrix();
   models[kind]?.setMatrixAt(j,matrix.matrix);
   matrix.position.y=p.y+.19;matrix.rotation.set(-Math.PI/2,0,-p.yaw);matrix.scale.set(.93,vehicleModels[kind].length*.47,1);matrix.updateMatrix();shadow.setMatrixAt(c.index,matrix.matrix);
  }
  for(const m of models)if(m)m.instanceMatrix.needsUpdate=true;
  shadow.instanceMatrix.needsUpdate=true;
  for(let i=0;i<lightInfo.length;i++){
   const {s,side,k}=lightInfo[i],state=signalState(s,side<0?0:1,t),active=["red","amber","green"][k]===state;
   bulbs.setColorAt(i,new T.Color(active? [0xff3724,0xffb52e,0x32db75][k]:0x242523));
  }
  if(bulbs.instanceColor)bulbs.instanceColor.needsUpdate=true;
  lampMat.emissiveIntensity=night.value*.12;
 }
 update(0);return {group,update};
}

import {hash,random,routeNear,simulationAt,smooth} from "./navigation.js";

// Fictional residents are separate from account players and never use account photos.
const first=["Avery","Mika","Jordan","Devin","Riley","Nico","Sam","Terry","Casey","Morgan","Alex","Drew"];
const last=["Vale","Reed","Lane","Cole","Park","Brooks","West","Gray","Stone","Bell","Ray","Cross"];
const shirts=[0x424f62,0x6b4439,0x3b514a,0x766c58,0x343c49,0x73535a,0x536474,0x596050];
const skins=[0x754b36,0x9a6346,0xb78360,0x593c2e,0xc49372,0x875438,0xd2a17c];
const pants=[0x26364b,0x45443f,0x394b60,0x303234,0x514a42];
const shoes=[0x25282b,0x544035,0x74716a,0x333c43];
export function residentProfile(index){
 const seed=hash("downtown-resident-"+index),r=random(seed),pick=a=>a[Math.floor(r()*a.length)];
 return {id:"resident-"+index,seed,name:first[index%first.length]+" "+last[(index*5+3)%last.length],
  skin:pick(skins),shirt:pick(shirts),pants:pick(pants),shoe:pick(shoes),
  hair:pick([0x211a18,0x2d211b,0x40302a,0x4a3930,0x252426]),
  hairStyle:index%4,coat:index%3,glasses:index%5===2,cap:index%4===1,
  build:.94+r()*.12,temperament:index%3};
}
export function residentRoutes(graph,anchor,count){
 // The first stops are beside mapped landmarks with photographic facades.
 const places=[[385,80],[450,-145],[-70,190],[-270,-35],
  ...[[-8,-5],[12,8],[-22,14],[25,-12],[-36,-18],[34,23],[-12,33],[6,-34]].map(([x,z])=>[anchor.x+x,anchor.z+z])];
 return places.slice(0,count).map(([x,z],i)=>{
  const profile=residentProfile(i);
  return {profile,route:routeNear(graph,x,z,profile.seed)};
 }).filter(p=>p.route?.total>15);
}
// Smoothly slow down for short, individual pauses. The virtual walk clock stays
// continuous across cycles, so pedestrians never teleport when they resume.
export function residentMotion(route,clock,profile){
 const walk=24+profile.seed%13,rest=3+profile.seed%6,ramp=.8,period=walk+rest;
 const t=((clock+(profile.seed%10000)/1000)%period+period)%period;
 const cycle=Math.floor((clock+(profile.seed%10000)/1000)/period);
 const integral=u=>u*u*u-.5*u*u*u*u;
 let elapsed,activity;
 if(t<ramp){const u=t/ramp;elapsed=ramp*integral(u);activity=smooth(u);}
 else if(t>walk-ramp&&t<walk){const u=(walk-t)/ramp;elapsed=walk-ramp-ramp*integral(u);activity=smooth(u);}
 else if(t>=walk){elapsed=walk-ramp;activity=0;}
 else {elapsed=t-ramp/2;activity=1;}
 const m=simulationAt(route,cycle*(walk-ramp)+elapsed,profile.seed);
 return {...m,speed:m.speed*activity,idle:1-activity};
}

import {hash,random,routeNear,simulationAt,smooth} from "./navigation.js";
import {skinTones,bodyProfiles} from "./character-profiles.js";
// IDs and names are maintained in source control. No account can create a player.
const roster=[
 ["DW-0001","Jonah",385,80,"jonah-original"],["DW-0002","Avery Vale",450,-145,"HSR0015-Body-023"],
 ["DW-0003","Mika Reed",-70,190,"HSR0042-Body-018"],["DW-0004","Jordan Lane",-270,-35],
 ["DW-0005","Devin Cole",560,200],["DW-0006","Riley Park",450,200],
 ["DW-0007","Nico Brooks",155,70],["DW-0008","Sam West",-160,-430],
 ["DW-0009","Terry Gray",110,-90],["DW-0010","Casey Stone",405,12],
 ["DW-0011","Morgan Bell",-250,20],["DW-0012","Alex Ray",-90,220],
 ["DW-0013","Drew Cross",485,-120],["DW-0014","Taylor Lake",510,160],
 ["DW-0015","Quinn Ford",20,-120],["DW-0016","Jules Hill",180,145],
 ["DW-0017","Remy Wells",350,-55],["DW-0018","Emery Hart",-200,-160]
];
const shirts=[0x424f62,0x6b4439,0x3b514a,0x766c58,0x343c49,0x73535a,0x536474,0x596050];
const pants=[0x26364b,0x45443f,0x394b60,0x303234,0x514a42];
const shoes=[0x25282b,0x544035,0x74716a,0x333c43];
export function residentProfile(index){
 const [id,name,,,scan]=roster[index],seed=hash(id),r=random(seed),pick=a=>a[Math.floor(r()*a.length)];
 const body=bodyProfiles[index%bodyProfiles.length];
 const p={id,name,seed,scan,body:body.name,height:body.height,skin:pick(skinTones),shirt:pick(shirts),
  pants:pick(pants),shoe:pick(shoes),hair:pick([0x211a18,0x2d211b,0x40302a,0x4a3930,0x252426]),
  hairStyle:index%4,coat:index%3,glasses:index%5===2,cap:index%4===1,build:body.build,temperament:index%3};
 if(index===0)Object.assign(p,{mask:true,giants:true,shirt:0xc49a5e,pants:0x31547c,shoe:0xad8249,skin:0x795039,cap:true,coat:1});
 return p;
}
export function residentRoutes(graph,anchor,count=roster.length){
 return roster.slice(0,count).map(([, ,x,z],i)=>{
  const profile=residentProfile(i);return {profile,route:routeNear(graph,x,z,profile.seed)};
 }).filter(p=>p.route?.total>15);
}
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

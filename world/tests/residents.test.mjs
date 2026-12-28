import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeGraph,sampleRoute} from "../src/navigation.js";
import {residentProfile,residentRoutes,residentMotion} from "../src/residents.js";
const map=JSON.parse(await readFile(new URL("../../downtown-map.json",import.meta.url)));
const graph=makeGraph(map.roads);
test("fictional residents have stable distinct profiles and mapped routes",()=>{
 const people=residentRoutes(graph,{x:155,z:-10},9);
 assert.equal(people.length,9);
 assert.equal(new Set(people.map(p=>p.profile.name)).size,9);
 assert.deepEqual(residentProfile(2),residentProfile(2));
 for(const {route} of people)assert.ok(route.total>15);
});
test("pauses and turns remain continuous",()=>{
 const {route,profile}=residentRoutes(graph,{x:155,z:-10},1)[0];
 let prev=null,idle=0;
 for(let t=0;t<240;t+=.04){
  const m=residentMotion(route,t,profile),p=sampleRoute(route,m.d);
  if(m.idle===1)idle++;
  if(prev)assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<.12);
  assert.ok(m.speed>=0&&m.speed<=1);prev=p;
 }
 assert.ok(idle>0);
});

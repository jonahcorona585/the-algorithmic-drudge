import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeGraph,routeNear,sampleRoute,simulationAt,gaitFoot} from "../src/navigation.js";
const data=JSON.parse(await readFile(new URL("../../downtown-map.json",import.meta.url),"utf8"));
const graph=makeGraph(data.roads);
test("mapped downtown has connected, repeatable pedestrian routes",()=>{
 assert.ok(graph.length>1000);
 for(let slot=0;slot<12;slot++){
  const r=routeNear(graph,155+(slot%4)*12,-10+Math.floor(slot/4)*12,1234+slot);
  assert.ok(r.total>10);assert.deepEqual(r,routeNear(graph,155+(slot%4)*12,-10+Math.floor(slot/4)*12,1234+slot));
  assert.ok(Math.hypot(r.points[0].x-r.points.at(-1).x,r.points[0].z-r.points.at(-1).z)<.01);
  for(let d=0;d<r.total;d+=.4){const p=sampleRoute(r,d);assert.ok(Number.isFinite(p.x+p.z+p.yaw));}
 }
});
test("stance holds a fixed foot target and swing lifts it",()=>{
 const a=gaitFoot(.12,0),b=gaitFoot(.50,0),s=gaitFoot(.99,0);
 assert.equal(a.from,b.from);assert.equal(a.lift,0);assert.ok(s.lift>0);assert.ok(s.t>0&&s.t<1);
});
test("walks accelerate, pause and turn without teleporting",()=>{
 const r=routeNear(graph,155,-10,1234);let prev=null,max=0,turns=0;
 for(let t=0;t<160;t+=.03){
  const m=simulationAt(r,t,1234),p=sampleRoute(r,m.d);if(m.turn)turns++;
  if(prev)max=Math.max(max,Math.hypot(p.x-prev.x,p.z-prev.z));prev=p;
  assert.ok(m.speed>=0&&m.speed<=1);
 }
 assert.ok(turns>0);assert.ok(max<.07);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {makeWorldCollision} from "../src/collisions.js";
import {makeGraph} from "../src/navigation.js";
import {residentRoutes} from "../src/residents.js";
import {flatTerrain} from "../src/terrain.js";
const square=[[0,0],[10,0],[10,10],[0,10]],water=[[20,0],[30,0],[30,10],[20,10]];
test("swept pedestrian clearance excludes buildings, water, trunks and street furniture",()=>{
 const c=makeWorldCollision({buildings:[[square]],areas:[["water",water]]},flatTerrain,[[15,5,.3]],[[40,5,.5]]);
 const a=(x,z,y=.2)=>({x,z,y});
 assert.equal(c.clear(a(-2,5),a(12,5)),false);
 assert.equal(c.clear(a(-2,-.25),a(12,-.25)),false);
 assert.equal(c.clear(a(-2,-1),a(12,-1)),true);
 assert.equal(c.clear(a(19,5),a(31,5)),false);
 assert.equal(c.clear(a(19,5,.6),a(31,5,.6)),true);
 assert.equal(c.clear(a(14,5),a(16,5)),false);
 assert.equal(c.clear(a(39,5),a(41,5)),false);
});
test("every generated downtown route clears mapped obstacles after smoothing",async()=>{
 const d=JSON.parse(await readFile(new URL("../../downtown-map.json",import.meta.url)));
 const c=makeWorldCollision(d,flatTerrain,d.trees),g=makeGraph(d.roads,flatTerrain,c);
 const routes=residentRoutes(g,{x:155,z:0},18);
 assert.ok(routes.length>=15);
 for(const {route} of routes)for(let i=1;i<route.points.length;i++)
  assert.ok(c.clear(route.points[i-1],route.points[i]),"route crosses an obstacle");
 assert.equal(new Set(routes.map(p=>p.profile.id)).size,routes.length);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createTerrain,roadProfile} from "../src/terrain.js";
import {makeGraph,routeNear,sampleRoute} from "../src/navigation.js";
const read=async f=>JSON.parse(await readFile(new URL("../../"+f,import.meta.url),"utf8"));
const data=await read("downtown-terrain.json"),map=await read("downtown-map.json"),terrain=createTerrain(data);
test("USGS grid has finite variation and clamps at its bounds",()=>{
 assert.equal(data.decimeters.length,data.width*data.height);
 assert.ok(Math.max(...data.decimeters)-Math.min(...data.decimeters)>100);
 assert.equal(terrain.height(-10000,-10000),terrain.height(data.bounds[0],data.bounds[2]));
});
test("bridge profiles stay above ground and routes carry elevation",()=>{
 const pts=[[-10,0],[0,0],[10,0]],profile=roadProfile(pts,true,terrain);
 for(let i=0;i<2;i++)for(let t=0;t<=1;t+=.1){const x=pts[i][0]+10*t;assert.ok(profile(x,0,i,t)>=terrain.height(x,0)-1e-8);}
 const route=routeNear(makeGraph(map.roads,terrain),155,-10,1234);
 assert.ok(route.total>10);for(let d=0;d<route.total;d+=.8)assert.ok(Number.isFinite(sampleRoute(route,d).y));
});

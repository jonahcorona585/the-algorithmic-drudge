import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {cameraViews,prepareCameraMap,resolveCamera,inPolygon} from "../src/camera-views.js";
import {safeCameraPoint,directorOffset,nextResident} from "../src/director.js";
import {createTerrain} from "../src/terrain.js";
const read=async p=>JSON.parse(await readFile(new URL("../../"+p,import.meta.url)));
const map=await read("downtown-map.json"),terrain=createTerrain(await read("downtown-terrain.json")),inside=await read("downtown-interiors.json");
const buildings=prepareCameraMap(map,terrain);
const coords={downtown:[43.1566,-77.6096],sibley:[43.1579,-77.60585],cityhall:[43.15695,-77.61505],times:[43.15468,-77.61244],legacy:[43.15469,-77.60563],mlk:[43.1517,-77.6052],highfalls:[43.1613,-77.6134],river:[43.1577,-77.6122],xerox:[43.1547,-77.6051]};
const landmarks=Object.fromEntries(Object.entries(coords).map(([k,[lat,lon]])=>[k,{lat,lon}]));
test("camera presets have unique names and usable positions",()=>{
 assert.equal(new Set(cameraViews.map(v=>v.id)).size,13);
 for(const v of cameraViews){const p=resolveCamera(v,landmarks,buildings,terrain);assert.ok([...p.eye,...p.target].every(Number.isFinite));assert.ok(safeCameraPoint(p.eye[0],p.eye[2],p.eye[1],buildings,0));}
});
test("mapped interior uses a real footprint and valid floor features",()=>{
 assert.ok(map.buildings.some(([p])=>inPolygon(...inside.anchor,p)));
 assert.deepEqual(inside.levels,[0,1,2]);assert.ok(inside.features.length>50);
 for(const f of inside.features){assert.ok(f.points.length>=2);assert.ok(f.levels.every(l=>inside.levels.includes(l)));}
});
test("director rotates residents and checks camera clearance",()=>{
 const people=[{id:1},{id:2},{id:3}];assert.equal(nextResident(people,people[0],()=>0),people[1]);
 assert.equal(nextResident([],null),null);
 const at={x:155,y:terrain.height(155,-10)+.2,z:-10},p=directorOffset(at,0,buildings,terrain);
 assert.ok(p.every(Number.isFinite));assert.ok(safeCameraPoint(p[0],p[2],p[1],buildings));
});

test("follow cameras avoid facades between the eye and player",async()=>{
 const {followPathClear,followOffset}=await import("../src/director.js");
 const ground={height:()=>0},at={x:0,y:0,z:0};
 const wall={poly:[[-1,1],[1,1],[1,1.2],[-1,1.2]],bounds:[-1,1,1,1.2],base:0,h:8};
 assert.equal(followPathClear(at,[0,1.8,3],[wall],ground),false);
 assert.equal(followPathClear(at,[0,1.8,3],[],ground),true);
 const eye=followOffset(at,.65,[wall],ground);
 assert.equal(followPathClear(at,eye,[wall],ground),true);
});

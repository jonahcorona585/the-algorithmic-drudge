import test from "node:test";
import assert from "node:assert/strict";
import {residentProfile} from "../src/residents.js";
import * as body from "../src/personal-body.js";
import {facadeStyle} from "../src/building-style.js";

test("Jonah uses the personal volumetric rig instead of a projected body scan",()=>{
 const p=residentProfile(0);
 assert.equal(p.id,"DW-0001");assert.equal(p.personal,true);assert.equal(p.scan,undefined);
 for(const k of ["personalTorso","personalHead","personalArm","personalBoot","personalTrouserLeg"])assert.equal(typeof body[k],"function");
});
test("facade styles agree on the bay grid for trim and shader",()=>{
 assert.equal(Math.floor(facadeStyle("office",()=>.1)),2);
 assert.equal(Math.floor(facadeStyle("church",()=>.5)),1);
 assert.equal(Math.floor(facadeStyle("residential",()=>.8)),0);
});

import * as T from "three";
import {personalTrouserLeg} from "../src/personal-body.js";
import {walkingPitch,turnBlend} from "../src/personal-gait.js";
test("captured foot roll is continuous and turn transitions settle",()=>{
 assert.ok(Math.abs(walkingPitch(0)-walkingPitch(1))<1e-8);
 for(let i=0;i<100;i++){
  assert.ok(Number.isFinite(walkingPitch(i/100)));
  assert.ok(Math.abs(walkingPitch((i+1)/100)-walkingPitch(i/100))<.5);
 }
 assert.equal(turnBlend(0),0);assert.equal(turnBlend(1),0);assert.equal(turnBlend(.5),1);
});
test("continuous trousers remain finite through straight and bent knees",()=>{
 const root=new T.Group(),update=personalTrouserLeg(root,new T.MeshStandardMaterial(),1);
 for(let i=0;i<=20;i++){
  const a=i/20,hip=new T.Vector3(.1,.935,0),knee=new T.Vector3(.1,.49,.08+a*.16),ankle=new T.Vector3(.1,.083+a*.08,-.25+a*.5);
  update(hip,knee,ankle);
  for(const mesh of root.children)for(const attr of ["position","normal"]){
   assert.ok(mesh.geometry.attributes[attr].array.every(Number.isFinite),attr);
  }
 }
});

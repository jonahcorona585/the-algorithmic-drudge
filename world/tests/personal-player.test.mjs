import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {residentProfile} from "../src/residents.js";
import {personalGuide} from "../src/personal-guide.js";

test("Jonah uses the authorized original player and a complete joint guide",()=>{
 const p=residentProfile(0),g=personalGuide;
 assert.equal(p.id,"DW-0001");assert.equal(p.scan,"jonah-original");assert.ok(g.personal);
 for(const key of ["pelvis","torso","head","upperL","lowerL","handL","upperR","lowerR","handR","thighL","shinL","footL","toeL","thighR","shinR","footR","toeR"])
  assert.ok(g.joints[key].every(Number.isFinite),key);
});
test("the personal player mesh and texture are valid deployable assets",async()=>{
 const b=await readFile(new URL("../../player-assets/jonah-original.mesh",import.meta.url));
 assert.equal(b.toString("ascii",0,4),"HSM1");
 const n=b.readUInt32LE(4),count=b.readUInt32LE(8);
 assert.ok(n>0&&count>0&&count%3===0);
 assert.equal(b.length,12+n*20+count*4);
 for(let i=0;i<count;i++)assert.ok(b.readUInt32LE(12+n*20+i*4)<n);
 const t=await readFile(new URL("../../player-assets/jonah-original.webp",import.meta.url));
 assert.equal(t.toString("ascii",0,4),"RIFF");assert.equal(t.toString("ascii",8,12),"WEBP");
});

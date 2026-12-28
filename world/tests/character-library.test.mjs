import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {skinTones,bodyProfiles} from "../src/character-profiles.js";
const read=async f=>JSON.parse(await readFile(new URL(f,import.meta.url)));
test("fictional character presets cover distinct complexions and proportions",()=>{
 assert.equal(new Set(skinTones).size,12);assert.ok(bodyProfiles.length>=5);
 for(const b of bodyProfiles)assert.ok(b.build>0&&b.height>0);
});
test("sampled CC0 motion has finite normalized arm directions",async()=>{
 const data=await read("../src/character-motion.json");
 assert.equal(data.license,"CC0-1.0");
 for(const clip of Object.values(data.clips)){
  assert.ok(clip.duration>0&&clip.frames.length>1);
  for(const f of clip.frames){assert.equal(f.length,4);for(const v of f)assert.ok(Math.abs(Math.hypot(...v)-1)<.001);}
 }
});

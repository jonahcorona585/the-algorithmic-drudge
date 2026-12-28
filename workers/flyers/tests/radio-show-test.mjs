import assert from "node:assert/strict";
import {withRadioShow,segmentAt,INTRO_MS,fullMp3Duration} from "../src/radio-live.mjs";
import {validateShow,fallbackShow} from "../src/radio-show.mjs";
const base=Array.from({length:6},(_,i)=>({id:"track"+i,durationMs:60000}));
const show={id:"2026-12-28",durationMs:300000};
const lineup=withRadioShow(base,show);
assert.equal(lineup.length,30);
assert.equal(lineup.filter(x=>x.show).length,6);
assert.deepEqual(lineup.flatMap((x,i)=>x.show?[i]:[]),[0,5,10,15,20,25]);
const schedule={epochMs:1000,tracks:lineup};
let s=segmentAt(schedule,1000);
assert.equal(s.segment,"show");assert.equal(s.showEnd,301000);assert.equal(s.musicStart,301000+INTRO_MS);
s=segmentAt(schedule,301000+INTRO_MS+100);
assert.equal(s.segment,"music");assert.equal(s.trackId,"track0");
const lines=Array.from({length:12},(_,i)=>({host:i%2?"Switch":"Rook",text:Array(42).fill("music").join(" ")}));
assert.equal(validateShow({lines}).length,12);
assert.throws(()=>validateShow({lines:[{host:"Rook",text:"hello"}]}));
assert.throws(()=>validateShow({lines:lines.map(x=>({...x,host:"Unknown"}))}));
assert.deepEqual(withRadioShow(base,null),base);
console.log("Two-host show validation and five-track shared timeline passed.");

assert.equal(validateShow({lines:fallbackShow({tracks:[{artist:"Test Artist",title:"Test Title"}]})}).length,12);

const mp3=new Uint8Array(417*100);for(let i=0;i<100;i++)mp3.set([255,251,144,0],i*417);
assert.ok(Math.abs(fullMp3Duration(mp3)-100*1152/44100)<0.001);

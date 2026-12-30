import assert from "node:assert/strict";
import {approvedStoredKey,gameTracks,gameTrackAudio} from "../src/gta585-playback.mjs";
const origin="https://radio.test";
const id="aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const key="talent/aaaaaaaa-aaaa-4aaa-8aaa-000000000002.mp3";
const row={id,artist:"Fixture",title:"Synthetic",genre:"Test",public_url:origin+"/files/"+key,owner_permission:null,owner_key:null,receipt_key:key};
let current=row,heads=0,gets=0,type="audio/mpeg";
const cors={"Access-Control-Allow-Origin":"*"};
const env={DB:{prepare(){return {bind(){return {first:async()=>current}},all:async()=>({results:[row,{...row,id:"aaaaaaaa-aaaa-4aaa-8aaa-000000000003",receipt_key:null}]})}}},UPLOADS:{
 head:async k=>{heads++;assert.equal(k,key);return {size:4,httpMetadata:{contentType:type}};},
 get:async(k,o)=>{gets++;assert.equal(k,key);const bytes=new Uint8Array([1,2,3,4]);return {body:o?.range?bytes.slice(o.range.offset,o.range.offset+o.range.length):bytes};}
}};
const req=(method="GET",headers={})=>new Request(origin+"/api/game-tracks/"+id+"/audio",{method,headers});
assert.equal(approvedStoredKey(row,origin),key);
assert.equal(approvedStoredKey({...row,owner_permission:0},origin),null);
assert.equal(approvedStoredKey({...row,owner_permission:1,owner_key:key},origin),key);
assert.equal(approvedStoredKey({...row,owner_permission:1,owner_key:"talent/different.mp3"},origin),null);
assert.equal(approvedStoredKey({...row,public_url:"https://external.test/files/"+key},origin),null);
assert.equal(approvedStoredKey({...row,receipt_key:null},origin),null);
const manifest=await gameTracks(env.DB,origin);
assert.deepEqual(manifest,[{id,artist:"Fixture",title:"Synthetic",genre:"Test",gta585_permission:true,audio_url:origin+"/api/game-tracks/"+id+"/audio"}]);
let res=await gameTrackAudio(req("HEAD"),env,id,cors);assert.equal(res.status,200);assert.equal(res.headers.get("Content-Length"),"4");assert.equal(gets,0);assert.equal(heads,1);
res=await gameTrackAudio(req("GET",{Range:"bytes=1-2"}),env,id,cors);assert.equal(res.status,206);assert.equal(res.headers.get("Content-Range"),"bytes 1-2/4");assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[2,3]);
res=await gameTrackAudio(req("GET",{Range:"bytes=-2"}),env,id,cors);assert.equal(res.status,206);assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],[3,4]);
assert.equal((await gameTrackAudio(req("GET",{Range:"bytes=4-5"}),env,id,cors)).status,416);
assert.equal((await gameTrackAudio(req("GET",{Range:"bytes=0-1,2-3"}),env,id,cors)).status,416);
let before=heads;current={...row,owner_permission:0};assert.equal((await gameTrackAudio(req("HEAD"),env,id,cors)).status,404);assert.equal(heads,before);
current={...row,receipt_key:null};assert.equal((await gameTrackAudio(req(),env,id,cors)).status,404);assert.equal(heads,before);
current=null;assert.equal((await gameTrackAudio(req(),env,id,cors)).status,404);assert.equal(heads,before);
assert.equal((await gameTrackAudio(req(),env,"bad-id",cors)).status,404);assert.equal(heads,before);
current=row;type="text/html";assert.equal((await gameTrackAudio(req(),env,id,cors)).status,404);assert.equal(gets,2);
console.log("GTA585 audio authorization, owner/receipt lineage, denial, MIME and byte ranges passed using four non-musical fixture bytes.");

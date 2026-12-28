import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {battleRoute,settleBattles,validateBattleWav,battleOutcome} from "../src/battle-rap.mjs";
import {createHash} from "node:crypto";

const sql=new DatabaseSync(":memory:");
sql.exec(readFileSync(new URL("../migrations/0014_battle_rap.sql",import.meta.url),"utf8"));
sql.exec("CREATE TABLE upload_quota(id INTEGER PRIMARY KEY,stored_bytes INTEGER NOT NULL DEFAULT 0,write_count INTEGER NOT NULL DEFAULT 0,blocked_until TEXT,limit_reached_at TEXT,month_key TEXT,monthly_uploaded_bytes INTEGER NOT NULL DEFAULT 0)");
const db={
 prepare(q){let args=[];return {bind(...a){args=a;return this;},async first(){return sql.prepare(q).get(...args)||null;},
  async all(){return {results:sql.prepare(q).all(...args)};},async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}};}};},
 async batch(stmts){sql.exec("BEGIN");try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}}
};
const objects=new Map(),bucket={
 async put(k,b){objects.set(k,new Uint8Array(b));},async head(k){const b=objects.get(k);return b?{size:b.length}:null;},
 async delete(k){objects.delete(k);},async get(k,options){let b=objects.get(k);if(!b)return null;const r=options?.range;if(r)b=b.slice(r.offset,r.offset+r.length);return {body:b};}
};
const env={DB:db,UPLOADS:bucket};
function req(path,ip,body,token,range){
 const headers={"CF-Connecting-IP":ip};if(token)headers.Authorization="Bearer "+token;
 if(body&&!(body instanceof FormData))headers["Content-Type"]="application/json";if(range)headers.Range=range;
 return new Request("https://example.test"+path,{method:body?"POST":"GET",headers,body:body?(body instanceof FormData?body:JSON.stringify(body)):undefined});
}
async function call(path,ip,body,token){const r=await battleRoute(req(path,ip,body,token),env);return [r.status,await r.json()];}
sql.exec("CREATE TABLE community_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,nickname TEXT,expires_at INTEGER); CREATE TABLE park_avatars(user_id TEXT PRIMARY KEY,avatar_id TEXT,nickname TEXT,appearance_seed TEXT,last_seen INTEGER); CREATE TABLE radio_battle_ready(user_id TEXT PRIMARY KEY,enabled INTEGER)");
async function guest(name,ip){
 const token=(name==="Alpha"?"a":"b").repeat(64),avatar_id=name==="Alpha"?"11111111-1111-4111-8111-111111111111":"22222222-2222-4222-8222-222222222222";
 const hash=createHash("sha256").update(token).digest("hex");
 sql.prepare("INSERT INTO community_sessions VALUES(?,?,?,?)").run(hash,name,name,Date.now()+600000);
 sql.prepare("INSERT INTO park_avatars VALUES(?,?,?,?,?)").run(name,avatar_id,name,"style:1",Date.now());
 sql.prepare("INSERT INTO radio_battle_ready VALUES(?,1)").run(name);
 return {token,avatar_id};
}
function wav(){
 const b=new Uint8Array(44+44100*60*2),v=new DataView(b.buffer);
 const tag=(i,s)=>[...s].forEach((c,j)=>b[i+j]=c.charCodeAt(0));
 tag(0,"RIFF");v.setUint32(4,b.length-8,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,44100,true);v.setUint32(28,88200,true);
 v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,b.length-44,true);return b;
}
const bytes=wav();assert(validateBattleWav(bytes));assert(!validateBattleWav(bytes.slice(0,-2)));
assert.equal(battleOutcome(1,1),null);assert.equal(battleOutcome(2,1),"a");
function upload(action,g,id){const f=new FormData();f.set("action",action);f.set("avatar_id",g.avatar_id);if(id)f.set("id",id);f.set("audio",new Blob([bytes],{type:"audio/wav"}),"track.wav");return f;}
const a=await guest("Alpha","192.0.2.1"),b=await guest("Bravo","192.0.2.2"),base="/api/radio/battles";
let [status,data]=await call(base,"192.0.2.1",upload("create",a),a.token);assert.equal(status,201,JSON.stringify(data));const id=data.id;
[status,data]=await call(base,"192.0.2.1",upload("accept",a,id),a.token);assert.equal(status,409);
[status,data]=await call(base,"192.0.2.2",upload("accept",b,id),b.token);assert.equal(status,201,JSON.stringify(data));
let result=await battleRoute(req(base+"/"+id+"/audio/a","192.0.2.8",null,null,"bytes=0-43"),env);
assert.equal(result.status,206);assert.equal((await result.arrayBuffer()).byteLength,44);
[status]=await call(base,"192.0.2.1",{action:"vote",id,choice:"a",avatar_id:a.avatar_id},a.token);assert.equal(status,409);
for(const [ip,choice] of [["192.0.2.3","a"],["192.0.2.4","b"]]){[status]=await call(base,ip,{action:"vote",id,choice});assert.equal(status,200);}
[status]=await call(base,"192.0.2.3",{action:"vote",id,choice:"b"});assert.equal(status,409);
sql.prepare("UPDATE rap_battles SET ends_at=? WHERE id=?").run(Date.now()-1,id);
await settleBattles(db);let row=sql.prepare("SELECT * FROM rap_battles WHERE id=?").get(id);assert.equal(row.round,2);assert.equal(row.state,"voting");
assert(row.ends_at-Date.now()>3590000);assert(row.a_key&&row.b_key);
[status]=await call(base,"192.0.2.3",{action:"vote",id,choice:"a"});assert.equal(status,200);
sql.prepare("UPDATE rap_battles SET ends_at=? WHERE id=?").run(Date.now()-1,id);
await settleBattles(db);row=sql.prepare("SELECT * FROM rap_battles WHERE id=?").get(id);
assert.equal(row.state,"finished");assert.equal(row.winner,"a");
console.log("Battle creation, audio ranges, votes, tie revote and result passed.");



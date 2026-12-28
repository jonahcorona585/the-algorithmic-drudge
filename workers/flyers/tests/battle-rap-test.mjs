import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {battleRoute,settleBattles,validateBattleWav} from "../src/battle-rap.mjs";
import {flexRoute} from "../src/radio-flex.mjs";
import {friendsRoute} from "../src/radio-friends.mjs";
const sql=new DatabaseSync(":memory:");
const migration=n=>readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8");
for(const n of ["0014_battle_rap.sql","0015_radio_points.sql","0016_radio_rewards.sql","0017_radio_accounts.sql","0018_battle_flex.sql","0019_radio_friends.sql","0020_radio_events.sql"])sql.exec(migration(n));
sql.exec("CREATE TABLE park_avatars(user_id TEXT PRIMARY KEY,avatar_id TEXT,nickname TEXT,appearance_seed TEXT,last_seen INTEGER); CREATE TABLE upload_quota(id INTEGER PRIMARY KEY,stored_bytes INTEGER NOT NULL DEFAULT 0,write_count INTEGER NOT NULL DEFAULT 0,blocked_until TEXT,limit_reached_at TEXT,month_key TEXT,monthly_uploaded_bytes INTEGER NOT NULL DEFAULT 0)");
const db={
 prepare(q){let args=[];return {bind(...a){args=a;return this;},async first(){return sql.prepare(q).get(...args)||null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}};}};},
 async batch(stmts){sql.exec("BEGIN");try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}}
};
const objects=new Map(),bucket={async put(k,b){objects.set(k,new Uint8Array(b));},async head(k){const b=objects.get(k);return b?{size:b.length}:null;},async delete(k){objects.delete(k);},async get(k,o){let b=objects.get(k);if(!b)return null;if(o?.range)b=b.slice(o.range.offset,o.range.offset+o.range.length);return {body:b};}};
const env={DB:db,UPLOADS:bucket};
function req(path,ip,body,token,range){
 const h={"CF-Connecting-IP":ip};if(token)h.Authorization="Bearer "+token;
 if(body&&!(body instanceof FormData))h["Content-Type"]="application/json";if(range)h.Range=range;
 return new Request("https://example.test"+path,{method:body?"POST":"GET",headers:h,body:body?(body instanceof FormData?body:JSON.stringify(body)):undefined});
}
async function call(fn,path,ip,body,token){const r=await fn(req(path,ip,body,token),env);return [r.status,await r.json()];}
function user(name,c){const token=c.repeat(64),avatar_id=(c.repeat(8)+"-"+c.repeat(4)+"-4"+c.repeat(3)+"-8"+c.repeat(3)+"-"+c.repeat(12));
 const hash=createHash("sha256").update(token).digest("hex");
 sql.prepare("INSERT INTO community_sessions VALUES(?,?,?,?)").run(hash,name,name,Date.now()+600000);
 sql.prepare("INSERT INTO park_avatars VALUES(?,?,?,?,?)").run(name,avatar_id,name,"style:1",Date.now());
 sql.prepare("INSERT INTO radio_battle_ready VALUES(?,1)").run(name);return {token,avatar_id};}
function wav(){const b=new Uint8Array(44+44100*60*2),v=new DataView(b.buffer),tag=(i,s)=>[...s].forEach((c,j)=>b[i+j]=c.charCodeAt(0));tag(0,"RIFF");v.setUint32(4,b.length-8,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,44100,true);v.setUint32(28,88200,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,b.length-44,true);return b;}
const bytes=wav();assert(validateBattleWav(bytes));assert(!validateBattleWav(bytes.slice(0,-2)));
function upload(u,id){const f=new FormData();f.set("action","submit");f.set("avatar_id",u.avatar_id);f.set("id",id);f.set("audio",new Blob([bytes],{type:"audio/wav"}),"track.wav");return f;}
const a=user("Alpha","a"),b=user("Bravo","b"),base="/api/radio/battles",flex="/api/radio/flex";
let [s,d]=await call(battleRoute,base,"192.0.2.1",{action:"create",avatar_id:a.avatar_id,target:b.avatar_id},a.token);assert.equal(s,201,JSON.stringify(d));const id=d.id;
[s,d]=await call(battleRoute,base,"192.0.2.2",{action:"accept",id,avatar_id:b.avatar_id},b.token);assert.equal(s,200,JSON.stringify(d));
[s]=await call(battleRoute,base,"192.0.2.1",upload(a,id),a.token);assert.equal(s,201);
[s]=await call(battleRoute,base,"192.0.2.2",upload(b,id),b.token);assert.equal(s,201);
assert.equal((await battleRoute(req(base+"/"+id+"/audio/a","192.0.2.8"),env)).status,404);
sql.prepare("UPDATE rap_battles SET submit_until=? WHERE id=?").run(Date.now()-1,id);await settleBattles(db);
let row=sql.prepare("SELECT * FROM rap_battles WHERE id=?").get(id);assert.equal(row.state,"voting");assert.equal(row.ends_at-row.starts_at,86400000);
const audio=await battleRoute(req(base+"/"+id+"/audio/a","192.0.2.8",null,null,"bytes=0-43"),env);assert.equal(audio.status,206);assert.equal((await audio.arrayBuffer()).byteLength,44);
for(const [ip,choice] of [["192.0.2.3","a"],["192.0.2.4","b"]]){[s,d]=await call(battleRoute,base,ip,{action:"vote",id,choice});assert.equal(s,200,JSON.stringify(d));}
[s]=await call(battleRoute,base,"192.0.2.3",{action:"vote",id,choice:"b"});assert.equal(s,409);
sql.prepare("UPDATE rap_battles SET ends_at=? WHERE id=?").run(Date.now()-1,id);await settleBattles(db);
row=sql.prepare("SELECT * FROM rap_battles WHERE id=?").get(id);assert.equal(row.round,2);assert.equal(row.ends_at-row.starts_at,3600000);
[s]=await call(battleRoute,base,"192.0.2.3",{action:"vote",id,choice:"a"});assert.equal(s,200);
sql.prepare("UPDATE rap_battles SET ends_at=? WHERE id=?").run(Date.now()-1,id);await settleBattles(db);await settleBattles(db);
row=sql.prepare("SELECT * FROM rap_battles WHERE id=?").get(id);assert.equal(row.winner,"a");assert.equal(row.state,"finished");assert.equal(sql.prepare("SELECT SUM(amount) AS n FROM radio_flex_credits WHERE actor_key='u:Alpha'").get().n,25);
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"presence",avatar_id:a.avatar_id,scene:"mlk"},a.token);assert.equal(s,200,JSON.stringify(d));const first=d;
[s,d]=await call(flexRoute,flex,"192.0.2.2",{action:"presence",avatar_id:b.avatar_id,scene:"mlk"},b.token);assert.equal(s,200);assert.notEqual(d.slot,first.slot);
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"activate",avatar_id:a.avatar_id,scene:"mlk",effect:"gold-chain",request_id:crypto.randomUUID()},a.token);assert.equal(s,201,JSON.stringify(d));assert.equal(d.balance,15);
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"activate",avatar_id:a.avatar_id,scene:"mlk",effect:"comic-tap",target:b.avatar_id,request_id:crypto.randomUUID()},a.token);assert.equal(s,409);
await call(flexRoute,flex,"192.0.2.2",{action:"preferences",allow_taps:true},b.token);
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"activate",avatar_id:a.avatar_id,scene:"mlk",effect:"comic-tap",target:b.avatar_id,request_id:crypto.randomUUID()},a.token);assert.equal(s,201,JSON.stringify(d));assert.equal(d.balance,0);
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"teleport",avatar_id:a.avatar_id,scene:"mlk"},a.token);assert.equal(s,200,JSON.stringify(d));assert.equal(d.scene,"mlk");assert.notEqual(d.slot,first.slot);assert(d.slot>=1&&d.slot<=12);assert(["stand","seat"].includes(d.pose));
sql.prepare("INSERT INTO radio_flex_credits VALUES(?,?,?,?)").run("test-credit","u:Alpha",50,Date.now());
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"activate",avatar_id:a.avatar_id,scene:d.scene||"mlk",effect:"scene-strut",request_id:crypto.randomUUID()},a.token);
assert.equal(s,201,JSON.stringify(d));
const scene=sql.prepare("SELECT scene_id FROM radio_scene_placements WHERE user_id='Alpha'").get().scene_id;
[s,d]=await call(flexRoute,flex,"192.0.2.1",{action:"activate",avatar_id:a.avatar_id,scene,effect:"scene-dance",request_id:crypto.randomUUID()},a.token);assert.equal(s,409);
const friends="/api/radio/friends";
await call(friendsRoute,friends,"192.0.2.1",{action:"follow",avatar_id:b.avatar_id},a.token);
await call(friendsRoute,friends,"192.0.2.2",{action:"share",enabled:true},b.token);
[s,d]=await call(friendsRoute,friends,"192.0.2.1",null,a.token);assert.equal(s,200);assert.equal(d.roster[0].scene,null);
await call(friendsRoute,friends,"192.0.2.2",{action:"follow",avatar_id:a.avatar_id},b.token);
[s,d]=await call(friendsRoute,friends,"192.0.2.1",null,a.token);assert.equal(d.roster[0].scene,"mlk");
await call(friendsRoute,friends,"192.0.2.2",{action:"share",enabled:false},b.token);
[s,d]=await call(friendsRoute,friends,"192.0.2.1",null,a.token);assert.equal(d.roster[0].scene,null);
await call(friendsRoute,friends,"192.0.2.1",{action:"unfollow",avatar_id:b.avatar_id},a.token);
[s,d]=await call(friendsRoute,friends,"192.0.2.1",null,a.token);assert.equal(d.roster[0].following,0);
console.log("Battle schedules, revotes, awards, Flex spending, consent and teleport passed.");

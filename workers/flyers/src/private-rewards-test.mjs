import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {rewardsRoute} from "./radio-rewards.mjs";
import {privateAvatarRoute} from "./radio-private-avatar.mjs";
import {ensurePoints,award,resolveMember} from "./radio-points.mjs";
import {readFileSync,existsSync} from "node:fs";
const raw=new DatabaseSync(":memory:");
class Statement{
 constructor(sql,values=[]){this.sql=sql;this.values=values;}
 bind(...v){return new Statement(this.sql,v);}
 async first(){return raw.prepare(this.sql).get(...this.values)||null;}
 async run(){return raw.prepare(this.sql).run(...this.values);}
 async all(){return {results:raw.prepare(this.sql).all(...this.values)};}
}
const db={prepare:s=>new Statement(s),batch:async a=>Promise.all(a.map(s=>s.run()))};
raw.exec("CREATE TABLE park_guests(avatar_id TEXT PRIMARY KEY,nickname TEXT,seed TEXT,token_hash TEXT,expires INTEGER)");
const local=new URL("./0016_radio_rewards.sql",import.meta.url);
raw.exec(readFileSync(existsSync(local)?local:new URL("../migrations/0016_radio_rewards.sql",import.meta.url),"utf8"));
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const id="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",token="a".repeat(64),otherToken="b".repeat(64);
for(const [a,t] of [[id,token],[other,otherToken]])raw.prepare("INSERT INTO park_guests VALUES(?,?,?,?,?)").run(a,"Listener","style:1",await hash(t),Date.now()+600000);
const store=new Map(),bucket={head:async k=>store.has(k),put:async(k,v)=>store.set(k,new Uint8Array(v)),get:async k=>store.has(k)?{json:async()=>JSON.parse(new TextDecoder().decode(store.get(k)))}:null};
const env={DB:db,UPLOADS:bucket};
const req=(path,t=token,body)=>new Request("https://example.test"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+t,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
await ensurePoints(db);const m=await resolveMember(req("/"),db,id);assert(m);
await award(db,m,"test:earn","visit",100);
const reward=body=>rewardsRoute(req("/rewards",token,{avatar_id:id,...body}),env);
let r=await reward({action:"checkin"});assert.equal((await r.json()).balance,105);
r=await reward({action:"checkin"});assert.equal((await r.json()).balance,105);
const purchase={action:"buy",item:"amber-frame",request_id:crypto.randomUUID()};
r=await reward(purchase);assert.equal((await r.json()).balance,80);
r=await reward(purchase);assert.equal((await r.json()).balance,80);
r=await reward({...purchase,request_id:crypto.randomUUID()});assert.equal(r.status,409);
r=await reward({action:"equip",item:"amber-frame"});assert.equal((await r.json()).equipped.frame,"amber-frame");
r=await rewardsRoute(req("/rewards",otherToken,{avatar_id:id,action:"checkin"}),env);assert.equal(r.status,401);
r=await privateAvatarRoute(req("/avatar",token,{avatar_id:id,action:"claim",code:"0".repeat(64)}),env);assert.equal(r.status,403);
if(process.env.TEST_PRIVATE_AVATAR_CODE){
 r=await privateAvatarRoute(req("/avatar",token,{avatar_id:id,action:"claim",code:process.env.TEST_PRIVATE_AVATAR_CODE}),env);assert.equal(r.status,200);
 r=await privateAvatarRoute(req("/avatar?member="+id+"&variant=wheat-seat"),env);assert.equal(r.status,200);
 const bytes=new Uint8Array(await r.arrayBuffer());assert.equal(new TextDecoder().decode(bytes.slice(0,4)),"RIFF");
 r=await privateAvatarRoute(req("/avatar?member="+id+"&variant=wheat-seat",otherToken),env);assert.equal(r.status,401);
 r=await privateAvatarRoute(req("/avatar?member="+other+"&variant=wheat-seat",otherToken),env);assert.equal(r.status,404);
}
console.log("Private avatar and rewards checks passed.");

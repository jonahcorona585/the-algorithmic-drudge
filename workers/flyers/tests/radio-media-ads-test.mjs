import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {handleMediaAds,processAdDecisions,cleanMediaAds,durationMp4,imageType,PERIOD} from "../src/radio-media-ads.mjs";
const sqlite=new DatabaseSync(":memory:");sqlite.exec(readFileSync(new URL("../migrations/0011_radio_media_ads.sql",import.meta.url),"utf8"));
sqlite.exec(readFileSync(new URL("../migrations/0012_cloud_placements.sql",import.meta.url),"utf8"));
sqlite.exec("CREATE TABLE upload_quota(id INTEGER PRIMARY KEY,stored_bytes INTEGER,write_count INTEGER,blocked_until TEXT,limit_reached_at TEXT,month_key TEXT,monthly_uploaded_bytes INTEGER)");
const wrap=(sql,args=[])=>({bind:(...a)=>wrap(sql,a),first:async()=>sqlite.prepare(sql).get(...args)??null,all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>sqlite.prepare(sql).run(...args)});
const db={prepare:sql=>wrap(sql),batch:async a=>{sqlite.exec("BEGIN");try{for(const s of a)await s.run();sqlite.exec("COMMIT")}catch(e){sqlite.exec("ROLLBACK");throw e}}};
const stored=new Map(),env={DB:db,UPLOADS:{put:async(k,b)=>stored.set(k,b),delete:async k=>stored.delete(k),get:async(k,o)=>{const b=stored.get(k);return b?{body:o?.range?b.slice(o.range.offset,o.range.offset+o.range.length):b}:null}}};
const now=Date.parse("2026-12-27T20:00:00Z"),root="https://example.test/api/radio/media-ads";
async function call(path="",options={},time=now){try{const req=new Request(root+path,options);return await handleMediaAds(req,env,new URL(req.url),time)}catch(e){return new Response(JSON.stringify({error:e.message}),{status:e.status||500})}}
const prefix=Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000","hex");
assert.equal(imageType(prefix),"image/png");assert.equal(imageType(new Uint8Array(48)),null);
function box(name,...data){const b=Buffer.concat(data),h=Buffer.alloc(8);h.writeUInt32BE(b.length+8);h.write(name,4);return Buffer.concat([h,b])}
function duration(sec){const b=Buffer.alloc(20);b.writeUInt32BE(1000,12);b.writeUInt32BE(sec*1000,16);return b}
function mp4(sec){const handler=Buffer.alloc(12);handler.write("vide",8);return Buffer.concat([box("ftyp",Buffer.from("isom")),box("mdat",Buffer.alloc(8)),box("moov",box("mvhd",duration(sec)),box("trak",box("mdia",box("mdhd",duration(sec)),box("hdlr",handler))))])}
assert.equal(durationMp4(mp4(30)),30);assert.equal(durationMp4(mp4(31)),31);assert.equal(durationMp4(Buffer.alloc(80)),null);
const submit=async(kind,file)=>{const f=new FormData();f.set("kind",kind);f.set("sponsor","Test Sponsor");f.set("contact","test@example.invalid");f.set("caption","Fixture");f.set("target_url","https://example.invalid");f.set("rights","yes");if(file)f.set("media",new Blob([file]),"fixture");return call("/submit",{method:"POST",body:f})};
assert.equal((await submit("video",mp4(31))).status,400);
const res=await submit("image",prefix);assert.equal(res.status,201);const a=await res.json();assert.equal(a.order.amount_cents,1000);assert.equal((await (await call()).json()).ads.length,0);
assert.equal((await call("/preview/"+a.id)).status,401);assert.equal((await call("/file/"+a.id)).status,404);
const auth={Authorization:"Bearer "+a.receipt_key},j={...auth,"Content-Type":"application/json"};
assert.equal((await call("/receipt/"+a.id,{headers:auth})).status,200);assert.equal((await call("/preview/"+a.id,{headers:auth})).status,200);
await processAdDecisions(env,now,[{order_id:a.order.id,amount_cents:1000,decision:"approve"}]);assert.equal((await (await call()).json()).ads.length,0);
const claim=await call("/claim/"+a.id,{method:"POST",headers:j,body:JSON.stringify({order_id:a.order.id,reference:a.order.reference,payment_method:"cashapp"})});assert.equal(claim.status,200);
await processAdDecisions(env,now,[{order_id:a.order.id,amount_cents:999,decision:"approve"}]);assert.equal((await (await call()).json()).ads.length,0);
await processAdDecisions(env,now,[{order_id:a.order.id,amount_cents:1000,decision:"approve"}]);const active=(await (await call()).json()).ads[0];assert.equal(active.sponsor,"Test Sponsor");assert.equal(active.expires_at,now+PERIOD);assert.ok(!JSON.stringify(active).includes("example.invalid\"")||active.target_url==="https://example.invalid/");assert.ok(!("contact" in active));
const renew=await call("/renew/"+a.id,{method:"POST",headers:j},now+1000);assert.equal(renew.status,201);const o=(await renew.json()).order;assert.equal(o.amount_cents,500);
await call("/claim/"+a.id,{method:"POST",headers:j,body:JSON.stringify({order_id:o.id,reference:o.reference,payment_method:"stripe"})},now+1000);
await processAdDecisions(env,now+1000,[{order_id:o.id,amount_cents:500,decision:"approve"}]);await processAdDecisions(env,now+1000,[{order_id:o.id,amount_cents:500,decision:"approve"}]);assert.equal((await (await call()).json()).ads[0].expires_at,now+2*PERIOD);
await cleanMediaAds(env,now+2*PERIOD+1);assert.equal(stored.size,0);assert.equal((await (await call("",{},now+2*PERIOD+1)).json()).ads.length,0);
console.log("Private media ad tests passed: upload, no unapproved public media, verified MP4 limit, payment declaration, manual approval, half-price renewal, idempotency, expiry.");

const cloudTime=now+2*PERIOD+2;
const cloudRes=await submit("cloud",prefix);assert.equal(cloudRes.status,201);const cloud=await cloudRes.json();assert.equal(cloud.order.amount_cents,2000);
const ca={Authorization:"Bearer "+cloud.receipt_key,"Content-Type":"application/json"};
await call("/claim/"+cloud.id,{method:"POST",headers:ca,body:JSON.stringify({order_id:cloud.order.id,reference:cloud.order.reference,payment_method:"cashapp"})},cloudTime);
await processAdDecisions(env,cloudTime,[{order_id:cloud.order.id,amount_cents:2000,decision:"approve"}]);
const cr=await call("/renew/"+cloud.id,{method:"POST",headers:ca},cloudTime+1);assert.equal(cr.status,201);assert.equal((await cr.json()).order.amount_cents,1000);
assert.equal((await (await call("",{},cloudTime+1)).json()).ads.find(a=>a.id===cloud.id).placement,"cloud");

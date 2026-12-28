import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {parkGuestRoute} from "../src/park-guests.mjs";
import {ensurePoints,resolveMember,visit,award,rankings,awardBattles} from "../src/radio-points.mjs";
const sql=new DatabaseSync(":memory:");
const db={
 prepare(q){let args=[];return {bind(...a){args=a;return this;},async first(){return sql.prepare(q).get(...args)||null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){const r=sql.prepare(q).run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}};}};},
 async batch(stmts){sql.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec("COMMIT");return out;}catch(e){sql.exec("ROLLBACK");throw e;}}
};
function req(body,token=""){return new Request("https://example.test/api/park/guests",{method:"POST",headers:{"Content-Type":"application/json","CF-Connecting-IP":"192.0.2.1",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});}
let r=await parkGuestRoute(req({action:"join",nickname:"Alpha",consent:true,appearance:4}),{DB:db});
assert.equal(r.status,201);const guest=await r.json();assert.equal(guest.appearance_seed,"style:4");
const member=await resolveMember(req({},guest.token),db,guest.avatar_id);assert.equal(member.key,"g:"+guest.avatar_id);
assert.equal(await resolveMember(req({},"f".repeat(64)),db,guest.avatar_id),null);
await visit(db,member);await visit(db,member);
await award(db,member,"chat:1","chat");await award(db,member,"chat:1","chat");await award(db,member,"vote:1","vote");await award(db,member,"upload:1","upload");
assert.equal((await rankings(db))[0].points,4);
sql.exec("CREATE TABLE rap_battles(id TEXT,a_actor TEXT,a_avatar TEXT,a_name TEXT,b_actor TEXT,b_avatar TEXT,b_name TEXT,winner TEXT,state TEXT)");
sql.prepare("INSERT INTO rap_battles VALUES(?,?,?,?,?,?,?,?,?)").run("battle1",member.key,member.avatar,"Alpha","g:other","other","Bravo","a","finished");
await awardBattles(db);await awardBattles(db);
const ranks=await rankings(db);assert.equal(ranks.find(x=>x.nickname==="Alpha").points,24);assert.equal(ranks.find(x=>x.nickname==="Bravo").points,-20);
await parkGuestRoute(req({action:"leave"},guest.token),{DB:db});
r=await parkGuestRoute(req({action:"join",nickname:"Alpha",consent:true,appearance:2},guest.token),{DB:db});const resumed=await r.json();
assert.equal(resumed.avatar_id,guest.avatar_id);assert.equal(resumed.appearance_seed,"style:2");
r=await parkGuestRoute(req({action:"join",nickname:"Alpha",consent:true,appearance:99}),{DB:db});assert.equal(r.status,400);
console.log("Points, duplicate prevention, battle awards and guest resume passed.");

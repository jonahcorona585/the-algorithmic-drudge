import {authRoute} from "../src/community-auth.mjs";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {parkRoute} from "../src/community-park.mjs";
import {userAvatarRoute} from "../src/radio-user-avatar.mjs";
import {eventsRoute} from "../src/radio-events.mjs";
const sql=new DatabaseSync(":memory:");
for(const n of ["0014_battle_rap.sql","0015_radio_points.sql","0016_radio_rewards.sql","0017_radio_accounts.sql","0018_battle_flex.sql","0019_radio_friends.sql","0020_radio_events.sql"])
 sql.exec(readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8"));
sql.exec("CREATE TABLE talent_tracks(id TEXT PRIMARY KEY,artist TEXT,title TEXT,public_url TEXT)");
const db={prepare(q){let args=[];return {bind(...a){args=a;return this;},async first(){return sql.prepare(q).get(...args)||null;},async all(){return {results:sql.prepare(q).all(...args)};},async run(){return sql.prepare(q).run(...args);}};},
 async batch(stmts){sql.exec("BEGIN");try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}};
const env={DB:db,COMMUNITY_DB:db,UPLOADS:{}};
function req(path,body,token="a".repeat(64)){
 return new Request("https://example.test"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
}
const hash=t=>createHash("sha256").update(t).digest("hex");
sql.prepare("INSERT INTO community_sessions VALUES(?,?,?,?)").run(hash("a".repeat(64)),"alice","Alice",Date.now()+600000);
await parkRoute(req("/park/status"),env);
let refresh=await authRoute(req("/auth/refresh",{}),env);assert.equal(refresh.status,200);
assert.ok(sql.prepare("SELECT expires_at FROM community_sessions WHERE token_hash=?").get(hash("a".repeat(64))).expires_at>Date.now()+29*86400000);
assert.equal((await authRoute(req("/auth/refresh",{},"b".repeat(64)),env)).status,401);
let r=await parkRoute(req("/park/avatar",{action:"join",consent:true,appearance:1}),env);assert.equal(r.status,409);
sql.prepare("INSERT INTO radio_user_avatars VALUES(?,1)").run("alice");
sql.prepare("INSERT INTO radio_user_avatar_views VALUES(?,?,?,?,?,?,?)").run("alice","stand-front","test-key","v1",240,660,100);
r=await parkRoute(req("/park/avatar",{action:"join",consent:true}),env);assert.equal(r.status,200);const joined=await r.json();assert(joined.avatar_id);
r=await parkRoute(req("/park/avatars?scene=mlk"),env);let d=await r.json();assert.equal(d.avatars.length,0);
r=await parkRoute(req("/park/self"),env);assert.equal(r.status,200);d=await r.json();assert.equal(d.player.avatar_id,joined.avatar_id);assert.equal(d.player.photo_views["stand-front"].version,"v1");
assert.equal((await parkRoute(req("/park/self",null,"b".repeat(64)),env)).status,401);
assert.equal((await userAvatarRoute(req("/api/radio/user-avatar?member="+joined.avatar_id+"&view=stand-front"),env)).status,403);
assert.equal((await userAvatarRoute(req("/api/radio/user-avatar?view=stand-front",null,"b".repeat(64)),env)).status,401);
r=await userAvatarRoute(req("/api/radio/user-avatar",{action:"visibility",enabled:false}),env);assert.equal(r.status,200);
r=await parkRoute(req("/park/avatar",{action:"heartbeat"}),env);assert.equal(r.status,409);
d=await (await parkRoute(req("/park/avatars?scene=mlk"),env)).json();assert.equal(d.avatars.length,0);
d=await (await parkRoute(req("/park/self"),env)).json();assert.equal(d.player,null);
r=await eventsRoute(req("/api/radio/events",{action:"create",title:"Test show",description:"",scene:"mlk",starts_at:Date.now()+60000,minutes:30,tracks:[]}),env);
assert.equal(r.status,201,await r.clone().text());const ev=await r.json();
r=await eventsRoute(req("/api/radio/events",{action:"rsvp",id:ev.id,attending:true}),env);assert.equal(r.status,200);
d=await (await eventsRoute(req("/api/radio/events"),env)).json();assert.equal(d.events[0].attendees,1);assert.equal(d.events[0].mine,1);
r=await eventsRoute(req("/api/radio/events",{action:"cancel",id:ev.id}),env);assert.equal(r.status,200);
console.log("Photo-only world, visibility, heartbeat and event scheduling passed.");

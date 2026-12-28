import {sessionUser} from "./community-auth.mjs";
const hex=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const bearer=req=>(req.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1]||"";
const validId=id=>typeof id==="string"&&/^[a-f0-9-]{36}$/.test(id);
let ready;
export async function ensurePoints(db){
 if(!ready)ready=db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS radio_members(actor_key TEXT PRIMARY KEY,avatar_id TEXT NOT NULL,nickname TEXT NOT NULL,appearance_seed TEXT NOT NULL DEFAULT '',points INTEGER NOT NULL DEFAULT 0)"),
  db.prepare("CREATE TABLE IF NOT EXISTS radio_point_events(event_key TEXT PRIMARY KEY,actor_key TEXT NOT NULL,kind TEXT NOT NULL,delta INTEGER NOT NULL,created_at INTEGER NOT NULL)"),
  db.prepare("CREATE INDEX IF NOT EXISTS radio_point_actor_kind ON radio_point_events(actor_key,kind,created_at)"),
  db.prepare("CREATE TRIGGER IF NOT EXISTS radio_points_add AFTER INSERT ON radio_point_events BEGIN UPDATE radio_members SET points=points+NEW.delta WHERE actor_key=NEW.actor_key; END"),
  db.prepare("CREATE TABLE IF NOT EXISTS radio_track_avatars(track_id TEXT PRIMARY KEY,avatar_id TEXT NOT NULL,nickname TEXT NOT NULL,appearance_seed TEXT NOT NULL)")
 ]).catch(e=>{ready=null;throw e;});
 return ready;
}
export async function resolveMember(req,db,id){
 if(!validId(id)||!bearer(req))return null;
 const guest=await db.prepare("SELECT avatar_id,nickname,seed,token_hash,expires FROM park_guests WHERE avatar_id=?").bind(id).first().catch(()=>null);
 if(guest){
  if(guest.expires<Date.now()||guest.token_hash!==await hex(bearer(req)))return null;
  return {key:"g:"+id,avatar:id,nickname:guest.nickname,seed:guest.seed};
 }
 const user=await sessionUser(req,{COMMUNITY_DB:db});if(!user)return null;
 const row=await db.prepare("SELECT avatar_id,nickname,appearance_seed FROM park_avatars WHERE user_id=? AND avatar_id=? AND last_seen>?").bind(user.user_id,id,Date.now()-90000).first();
 return row?{key:"u:"+user.user_id,avatar:row.avatar_id,nickname:row.nickname,seed:row.appearance_seed}:null;
}
export async function registerMember(db,m){
 await ensurePoints(db);
 await db.prepare("INSERT INTO radio_members(actor_key,avatar_id,nickname,appearance_seed) VALUES(?,?,?,?) ON CONFLICT(actor_key) DO UPDATE SET avatar_id=excluded.avatar_id,nickname=excluded.nickname,appearance_seed=excluded.appearance_seed").bind(m.key,m.avatar,m.nickname,m.seed||"").run();
}
export async function award(db,m,event,kind,delta=1){
 if(!m)return;
 await registerMember(db,m);
 await db.prepare("INSERT OR IGNORE INTO radio_point_events(event_key,actor_key,kind,delta,created_at) VALUES(?,?,?,?,?)").bind(event,m.key,kind,delta,Date.now()).run();
}
export async function visit(db,m){
 await registerMember(db,m);
 const now=Date.now();
 await db.prepare("INSERT INTO radio_point_events(event_key,actor_key,kind,delta,created_at) SELECT ?,?,'visit',1,? WHERE NOT EXISTS(SELECT 1 FROM radio_point_events WHERE actor_key=? AND kind='visit' AND created_at>?)").bind("visit:"+crypto.randomUUID(),m.key,now,m.key,now-1800000).run();
}
export async function rankings(db){
 await ensurePoints(db);
 const {results}=await db.prepare("SELECT avatar_id,nickname,appearance_seed,points FROM radio_members ORDER BY points DESC,nickname COLLATE NOCASE,actor_key LIMIT 100").all();
 return (results||[]).map((r,i)=>({...r,rank:i+1}));
}
export async function awardBattles(db){
 await ensurePoints(db);
 const {results}=await db.prepare("SELECT id,a_actor,a_avatar,a_name,b_actor,b_avatar,b_name,winner FROM rap_battles b WHERE state='finished' AND winner IN ('a','b') AND NOT EXISTS(SELECT 1 FROM radio_point_events e WHERE e.event_key='battle:'||b.id||':a') LIMIT 100").all();
 for(const b of results||[]){
  for(const side of ["a","b"]){
   const key=b[side+"_actor"],avatar=b[side+"_avatar"],nickname=b[side+"_name"];if(!key||!avatar)continue;
   await db.prepare("INSERT OR IGNORE INTO radio_members(actor_key,avatar_id,nickname) VALUES(?,?,?)").bind(key,avatar,nickname||"Listener").run();
   await db.prepare("INSERT OR IGNORE INTO radio_point_events(event_key,actor_key,kind,delta,created_at) VALUES(?,?,'battle',?,?)").bind("battle:"+b.id+":"+side,key,b.winner===side?20:-20,Date.now()).run();
  }
 }
}

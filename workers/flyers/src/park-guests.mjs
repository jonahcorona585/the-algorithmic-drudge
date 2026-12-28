// Temporary, opt-in illustrated park visitors. No social profile data is collected.
import {isReservedDjIdentity} from "./radio-dj.mjs";
const enc=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
let ready;
async function schema(db){
 if(!ready)ready=db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS park_guests (avatar_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, seed TEXT NOT NULL, expires INTEGER NOT NULL)"),
  db.prepare("CREATE TABLE IF NOT EXISTS park_guest_rate (actor TEXT NOT NULL, bucket INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY(actor,bucket))")
 ]).catch(e=>{ready=null;throw e;});
 return ready;
}
const reply=(body,status=200)=>Response.json(body,{status,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store"}});
const tokenOf=req=>(req.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1]||"";
export async function parkGuestRoute(req,env){
 const db=env.DB;if(!db)return reply({error:"Park unavailable"},503);
 await schema(db);
 if(req.method==="GET"){
  const {results}=await db.prepare("SELECT g.avatar_id,g.nickname,g.seed AS appearance_seed,e.frame,e.bubble,e.badge FROM park_guests g LEFT JOIN radio_reward_equips e ON e.actor_key='g:'||g.avatar_id WHERE g.expires>? ORDER BY g.expires DESC LIMIT 24").bind(Date.now()).all();
  return reply({avatars:results||[]});
 }
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const raw=await req.text();if(raw.length>1024)return reply({error:"Request too large"},413);
 let body;try{body=JSON.parse(raw);}catch{return reply({error:"Invalid request"},400);}
 if(body.action==="join"){
  const nickname=String(body.nickname||"").trim().slice(0,22);
  if(body.appearance!=null&&(!Number.isInteger(body.appearance)||body.appearance<1||body.appearance>8))return reply({error:"Choose an available avatar."},400);
  if(!body.consent||!nickname||isReservedDjIdentity(nickname,""))return reply({error:"Choose a display name and agree to show your character."},400);
  const ip=req.headers.get("CF-Connecting-IP");if(!ip)return reply({error:"Connection unavailable"},503);
  const actor=await hash("park-rate:"+ip),bucket=Math.floor(Date.now()/600000);
  const rate=await db.prepare("INSERT INTO park_guest_rate(actor,bucket,hits) VALUES(?,?,1) ON CONFLICT(actor,bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(actor,bucket).first();
  if(rate.hits>20)return reply({error:"Please try again later."},429);
  await db.prepare("DELETE FROM park_guest_rate WHERE bucket<?").bind(bucket-6).run();
  const existingToken=tokenOf(req);
  if(existingToken){
   const digest=await hash(existingToken);
   const saved=await db.prepare("UPDATE park_guests SET nickname=?,seed=?,expires=? WHERE token_hash=? RETURNING avatar_id,nickname,seed AS appearance_seed").bind(nickname,body.appearance!=null?"style:"+body.appearance:crypto.randomUUID(),Date.now()+90000,digest).first();
   if(saved)return reply({...saved,token:existingToken},201);
  }
  const avatar_id=crypto.randomUUID(),token=(crypto.randomUUID()+crypto.randomUUID()).replace(/-/g,""),seed=body.appearance!=null?"style:"+body.appearance:crypto.randomUUID();
  await db.prepare("INSERT INTO park_guests(avatar_id,token_hash,nickname,seed,expires) VALUES(?,?,?,?,?)").bind(avatar_id,await hash(token),nickname,seed,Date.now()+90000).run();
  return reply({avatar_id,token,nickname,appearance_seed:seed},201);
 }
 const token=tokenOf(req);if(!token)return reply({error:"Guest session expired"},401);
 const digest=await hash(token);
 if(body.action==="leave"){await db.prepare("UPDATE park_guests SET expires=0 WHERE token_hash=?").bind(digest).run();return reply({ok:true});}
 if(body.action==="heartbeat"){
  const row=await db.prepare("UPDATE park_guests SET expires=? WHERE token_hash=? RETURNING avatar_id,nickname,seed AS appearance_seed").bind(Date.now()+90000,digest).first();
  return row?reply(row):reply({error:"Guest session expired"},401);
 }
 return reply({error:"Invalid action"},400);
}
export async function verifyParkGuest(req,db,id){
 await schema(db);
 const row=await db.prepare("SELECT token_hash,nickname,expires FROM park_guests WHERE avatar_id=?").bind(id).first();
 if(!row)return null;
 const token=tokenOf(req);
 if(!token||row.expires<Date.now()||await hash(token)!==row.token_hash)return false;
 return {nickname:row.nickname};
}


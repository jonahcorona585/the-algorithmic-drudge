import {sessionUser} from "./community-auth.mjs";
const json=(x,s=200)=>Response.json(x,{status:s,headers:{"Cache-Control":"no-store"}});
const allowed=(value,provider)=>{
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
  const hosts={google:["googleusercontent.com"],facebook:["fbcdn.net","facebook.com","fbsbx.com"],x:["twimg.com"]}[provider]||[];
  if(!hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))return null;
  if(provider==="google")u.pathname=u.pathname.replace(/=s\d+(-c)?$/,"=s96-c");
  return u.href;
 }catch{return null;}
};
let ready;
async function tables(db){
 if(!ready)ready=(async()=>{
  await db.batch([
   db.prepare("CREATE TABLE IF NOT EXISTS park_pending (user_id TEXT PRIMARY KEY, photo_url TEXT NOT NULL, provider TEXT NOT NULL, expires_at INTEGER NOT NULL)"),
   db.prepare("CREATE TABLE IF NOT EXISTS park_avatars (user_id TEXT PRIMARY KEY, avatar_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, photo TEXT NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0, personality TEXT NOT NULL DEFAULT 'listener', ability TEXT NOT NULL DEFAULT 'stationary character', appearance_seed TEXT NOT NULL DEFAULT '')")
  ]);
  for(const sql of [
   "ALTER TABLE park_avatars ADD COLUMN personality TEXT NOT NULL DEFAULT 'listener'",
   "ALTER TABLE park_avatars ADD COLUMN ability TEXT NOT NULL DEFAULT 'stationary character'",
   "ALTER TABLE park_avatars ADD COLUMN appearance_seed TEXT NOT NULL DEFAULT ''"
  ])try{await db.prepare(sql).run();}catch{}
 })().catch(e=>{ready=null;throw e;});
 return ready;
}
async function makeCharacter(userId,avatarId){
 const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(userId+":"+avatarId)));
 const styles=[
  ["beat listener","follows the live beat with a relaxed head nod"],
  ["park connector","turns to greet nearby visitors"],
  ["freestyler","uses expressive, brief performance gestures"],
  ["two-step dancer","switches between subtle footwork patterns"],
  ["sky watcher","pauses to look toward Rochester's skyline"]
 ];
 const style=styles[bytes[0]%styles.length];
 return {personality:style[0],ability:style[1],appearance_seed:Array.from(bytes.slice(0,8),b=>b.toString(16).padStart(2,"0")).join("")};
}
export async function rememberPhoto(db,user,provider,url){
 const photo=allowed(url,provider);
 if(!photo)return;
 await tables(db);
 await db.batch([
  db.prepare("DELETE FROM park_pending WHERE expires_at<=?").bind(Date.now()),
  db.prepare("INSERT OR REPLACE INTO park_pending(user_id,photo_url,provider,expires_at) VALUES(?,?,?,?)").bind(user,photo,provider,Date.now()+600000)
 ]);
}
async function photoData(value,provider){
 let url=allowed(value,provider);
 for(let i=0;i<4&&url;i++){
  const r=await fetch(url,{redirect:"manual",headers:{Accept:"image/jpeg,image/png,image/webp"}});
  if(r.status>=300&&r.status<400){url=allowed(new URL(r.headers.get("Location")||"",url).href,provider);continue;}
  const type=(r.headers.get("Content-Type")||"").split(";")[0].toLowerCase();
  if(!r.ok||!["image/jpeg","image/png","image/webp"].includes(type)||Number(r.headers.get("Content-Length"))>65536)throw Error("Photo unavailable");
  const reader=r.body.getReader(),chunks=[];let n=0;
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>65536){await reader.cancel();throw Error("Photo too large");}chunks.push(value);}
  const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
  return "data:"+type+";base64,"+btoa(binary);
 }
 throw Error("Photo unavailable");
}
export async function parkRoute(req,env){
 const db=env.COMMUNITY_DB;if(!db)return json({error:"Park unavailable"},503);
 await tables(db);
 const path=new URL(req.url).pathname;
 if(path==="/park/avatars"&&req.method==="GET"){
  const requested=new URL(req.url).searchParams.get("scene")||"mlk";
  if(!["mlk","highfalls","market","ontario","genesee","kodak","subway"].includes(requested))return json({error:"Unknown scene"},400);
  const {results}=await db.prepare("SELECT p.avatar_id,p.nickname,p.personality,p.ability,p.appearance_seed,sp.scene_id,sp.slot AS scene_slot,sp.pose AS scene_pose,e.frame,e.bubble,e.badge,pub.variant AS custom_variant,pub.pose AS custom_pose,pub.version AS custom_version,COALESCE(br.enabled,0) AS battle_ready,COALESCE(ua.enabled,0) AS photo_avatar FROM park_avatars p LEFT JOIN radio_scene_placements sp ON sp.user_id=p.user_id AND sp.seen_at>? LEFT JOIN radio_avatar_publications pub ON pub.owner_key='u:'||p.user_id LEFT JOIN radio_battle_ready br ON br.user_id=p.user_id LEFT JOIN radio_user_avatars ua ON ua.user_id=p.user_id LEFT JOIN radio_reward_equips e ON e.actor_key='u:'||p.user_id WHERE p.last_seen>? AND COALESCE(sp.scene_id,'mlk')=? ORDER BY p.last_seen DESC LIMIT 12").bind(Date.now()-90000,Date.now()-90000,requested).all();
  const photos=await db.prepare("SELECT p.avatar_id,v.view,v.version,v.width,v.height FROM park_avatars p JOIN radio_user_avatars a ON a.user_id=p.user_id AND a.enabled=1 JOIN radio_user_avatar_views v ON v.user_id=p.user_id WHERE p.last_seen>?").bind(Date.now()-90000).all();
  const byId=new Map();for(const v of photos.results||[]){if(!byId.has(v.avatar_id))byId.set(v.avatar_id,{});byId.get(v.avatar_id)[v.view]={version:v.version,width:v.width,height:v.height};}
  for(const p of results||[])if(byId.has(p.avatar_id))p.photo_views=byId.get(p.avatar_id);
  return json({avatars:results});
 }
 const photoMatch=path.match(/^\/park\/photo\/([a-f0-9-]{36})$/);
 if(photoMatch&&req.method==="GET"){
  const row=await db.prepare("SELECT photo FROM park_avatars WHERE avatar_id=? AND last_seen>?").bind(photoMatch[1],Date.now()-90000).first();
  return row?json({photo:row.photo}):json({error:"Photo unavailable"},404);
 }
 const user=await sessionUser(req,env);if(!user)return json({error:"Sign in to join the park"},401);
 if(path==="/park/status"&&req.method==="GET"){
  const row=await db.prepare("SELECT avatar_id,last_seen,personality,ability,appearance_seed FROM park_avatars WHERE user_id=?").bind(user.user_id).first();
  return json({created:!!row,active:!!row&&row.last_seen>Date.now()-90000,avatar_id:row?.avatar_id||"",personality:row?.personality||"",ability:row?.ability||"",appearance_seed:row?.appearance_seed||""});
 }
 if(path!=="/park/avatar"||req.method!=="POST")return json({error:"Not found"},404);
 const minute=Math.floor(Date.now()/60000);
 const rate=await db.prepare("INSERT INTO community_rate(actor,minute,hits) VALUES(?,?,1) ON CONFLICT(actor,minute) DO UPDATE SET hits=hits+1 RETURNING hits").bind("park:"+user.user_id,minute).first();
 if(rate.hits>20)return json({error:"Please wait before trying again"},429);
 if(Number(req.headers.get("Content-Length")||0)>1024)return json({error:"Request too large"},413);
 let body;try{const text=await req.text();if(text.length>1024)throw Error();body=JSON.parse(text);}catch{return json({error:"Invalid request"},400);}
 if(body.action==="remove"){
  await db.batch([db.prepare("DELETE FROM park_avatars WHERE user_id=?").bind(user.user_id),db.prepare("DELETE FROM park_pending WHERE user_id=?").bind(user.user_id)]);
  return json({ok:true});
 }
 if(body.action==="leave"){await db.batch([db.prepare("UPDATE park_avatars SET last_seen=0 WHERE user_id=?").bind(user.user_id),db.prepare("DELETE FROM radio_scene_placements WHERE user_id=?").bind(user.user_id),db.prepare("DELETE FROM radio_flex_presence WHERE user_id=?").bind(user.user_id)]);return json({ok:true});}
 if(body.action==="heartbeat"){
  await db.prepare("UPDATE park_avatars SET last_seen=? WHERE user_id=?").bind(Date.now(),user.user_id).run();return json({ok:true});
 }
 if(body.action!=="join"||body.consent!==true)return json({error:"Character sharing consent required"},400);
 if(body.appearance!=null&&(!Number.isInteger(body.appearance)||body.appearance<1||body.appearance>8))return json({error:"Choose an available avatar."},400);
 let existing=await db.prepare("SELECT avatar_id,appearance_seed FROM park_avatars WHERE user_id=?").bind(user.user_id).first();
 let avatarId=existing?.avatar_id||"";
 if(!existing){
  let photo="";
  if(body.appearance==null){
   const pending=await db.prepare("SELECT photo_url,provider FROM park_pending WHERE user_id=? AND expires_at>?").bind(user.user_id,Date.now()).first();
   if(!pending)return json({error:"Choose an avatar to enter the park."},409);
   try{photo=await photoData(pending.photo_url,pending.provider);}catch{return json({error:"Profile photo could not be loaded"},502);}
  }
  avatarId=crypto.randomUUID();
  const character=await makeCharacter(user.user_id,avatarId);
  await db.batch([
   db.prepare("INSERT OR REPLACE INTO park_avatars(user_id,avatar_id,nickname,photo,last_seen,personality,ability,appearance_seed) VALUES(?,?,?,?,?,?,?,?)").bind(user.user_id,avatarId,user.nickname,photo,Date.now(),character.personality,character.ability,character.appearance_seed),
   db.prepare("DELETE FROM park_pending WHERE user_id=?").bind(user.user_id)
  ]);
 }else{
  if(!existing.appearance_seed){
   const character=await makeCharacter(user.user_id,existing.avatar_id);
   await db.prepare("UPDATE park_avatars SET last_seen=?,nickname=?,personality=?,ability=?,appearance_seed=? WHERE user_id=?")
    .bind(Date.now(),user.nickname,character.personality,character.ability,character.appearance_seed,user.user_id).run();
  }else{
   await db.prepare("UPDATE park_avatars SET last_seen=?,nickname=? WHERE user_id=?").bind(Date.now(),user.nickname,user.user_id).run();
  }
 }
 if(body.appearance!=null)await db.prepare("UPDATE park_avatars SET appearance_seed=? WHERE user_id=?").bind("style:"+body.appearance,user.user_id).run();
 const saved=await db.prepare("SELECT avatar_id,personality,ability,appearance_seed FROM park_avatars WHERE user_id=?").bind(user.user_id).first();
 return json({ok:true,avatar_id:saved.avatar_id,personality:saved.personality,ability:saved.ability,appearance_seed:saved.appearance_seed});
}



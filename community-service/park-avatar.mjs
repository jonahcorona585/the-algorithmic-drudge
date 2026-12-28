import {sessionUser} from "./auth.mjs";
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
 if(!ready)ready=db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS park_pending (user_id TEXT PRIMARY KEY, photo_url TEXT NOT NULL, provider TEXT NOT NULL, expires_at INTEGER NOT NULL)"),
  db.prepare("CREATE TABLE IF NOT EXISTS park_avatars (user_id TEXT PRIMARY KEY, avatar_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, photo TEXT NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0)")
 ]).catch(e=>{ready=null;throw e;});
 return ready;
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
  const {results}=await db.prepare("SELECT avatar_id,nickname FROM park_avatars WHERE last_seen>? ORDER BY last_seen DESC LIMIT 24").bind(Date.now()-90000).all();
  return json({avatars:results});
 }
 const photoMatch=path.match(/^\/park\/photo\/([a-f0-9-]{36})$/);
 if(photoMatch&&req.method==="GET"){
  const row=await db.prepare("SELECT photo FROM park_avatars WHERE avatar_id=? AND last_seen>?").bind(photoMatch[1],Date.now()-90000).first();
  return row?json({photo:row.photo}):json({error:"Photo unavailable"},404);
 }
 const user=await sessionUser(req,env);if(!user)return json({error:"Sign in to join the park"},401);
 if(path==="/park/status"&&req.method==="GET"){
  const row=await db.prepare("SELECT last_seen FROM park_avatars WHERE user_id=?").bind(user.user_id).first();
  return json({created:!!row,active:!!row&&row.last_seen>Date.now()-90000});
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
 if(body.action==="leave"){await db.prepare("UPDATE park_avatars SET last_seen=0 WHERE user_id=?").bind(user.user_id).run();return json({ok:true});}
 if(body.action==="heartbeat"){
  await db.prepare("UPDATE park_avatars SET last_seen=? WHERE user_id=?").bind(Date.now(),user.user_id).run();return json({ok:true});
 }
 if(body.action!=="join"||body.consent!==true)return json({error:"Photo sharing consent required"},400);
 const existing=await db.prepare("SELECT avatar_id FROM park_avatars WHERE user_id=?").bind(user.user_id).first();
 if(!existing){
  const pending=await db.prepare("SELECT photo_url,provider FROM park_pending WHERE user_id=? AND expires_at>?").bind(user.user_id,Date.now()).first();
  if(!pending)return json({error:"No profile photo available. Sign in again with a provider that supplies a photo."},409);
  let photo;try{photo=await photoData(pending.photo_url,pending.provider);}catch{return json({error:"Profile photo could not be loaded"},502);}
  await db.batch([
   db.prepare("INSERT OR REPLACE INTO park_avatars(user_id,avatar_id,nickname,photo,last_seen) VALUES(?,?,?,?,?)").bind(user.user_id,crypto.randomUUID(),user.nickname,photo,Date.now()),
   db.prepare("DELETE FROM park_pending WHERE user_id=?").bind(user.user_id)
  ]);
 }else await db.prepare("UPDATE park_avatars SET last_seen=? WHERE user_id=?").bind(Date.now(),user.user_id).run();
 return json({ok:true});
}

import {verifyParkGuest} from "./park-guests.mjs";
import {sessionUser} from "./community-auth.mjs";
import {awardBattles} from "./radio-points.mjs";
import {reserveUpload,releaseUploadReservation} from "./upload-quota.mjs";

const HOUR=3600000, MAX_AUDIO=44+44100*60*4;
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization,Range","Access-Control-Expose-Headers":"Content-Range,Accept-Ranges","Cache-Control":"no-store"};
const json=(x,status=200)=>Response.json(x,{status,headers});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const uuid=s=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s||"");
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
export function validateBattleWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<44||bytes.length>MAX_AUDIO)return false;
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=(p,s)=>[...s].every((c,i)=>bytes[p+i]===c.charCodeAt(0));
 const channels=d.getUint16(22,true),rate=d.getUint32(24,true),size=d.getUint32(40,true);
 return tag(0,"RIFF")&&d.getUint32(4,true)===bytes.length-8&&tag(8,"WAVE")&&tag(12,"fmt ")&&
  d.getUint32(16,true)===16&&d.getUint16(20,true)===1&&(channels===1||channels===2)&&rate===44100&&
  d.getUint32(28,true)===rate*channels*2&&d.getUint16(32,true)===channels*2&&d.getUint16(34,true)===16&&
  tag(36,"data")&&size===bytes.length-44&&size===rate*60*channels*2;
}
export function battleOutcome(a,b){return a>b?"a":b>a?"b":null;}
let saltPromise;
async function ipKey(req,db){
 const ip=req.headers.get("CF-Connecting-IP");if(!ip)throw fail("Connection identity unavailable.",503);
 if(!saltPromise)saltPromise=(async()=>{
  const value=(crypto.randomUUID()+crypto.randomUUID()).replace(/-/g,"");
  await db.prepare("INSERT OR IGNORE INTO battle_config(key,value) VALUES('ip_salt',?)").bind(value).run();
  return (await db.prepare("SELECT value FROM battle_config WHERE key='ip_salt'").first()).value;
 })().catch(e=>{saltPromise=null;throw e;});
 return digest((await saltPromise)+":"+ip);
}
async function actor(req,db,id){
 if(!uuid(id)||!req.headers.get("Authorization"))throw fail("Join MLK Park live chat first.",401);
 const guest=await verifyParkGuest(req,db,id);
 if(guest)return {id:"g:"+id,avatar:id,name:guest.nickname};
 if(guest===false)throw fail("Your park session expired. Join again.",401);
 const user=await sessionUser(req,{COMMUNITY_DB:db});if(!user)throw fail("Sign in or join the park as a guest.",401);
 const row=await db.prepare("SELECT avatar_id,nickname FROM park_avatars WHERE user_id=? AND avatar_id=? AND last_seen>?").bind(user.user_id,id,Date.now()-90000).first();
 if(!row)throw fail("Join MLK Park live chat first.",401);
 return {id:"u:"+user.user_id,avatar:id,name:row.nickname};
}
async function form(req){
 const len=Number(req.headers.get("Content-Length")||0),limit=MAX_AUDIO+65536;
 if(len>limit)throw fail("Audio upload is too large.",413);
 const reader=req.body?.getReader();if(!reader)throw fail("Missing upload.");
 let chunks=[],n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw fail("Audio upload is too large.",413);}chunks.push(value);}
 const bytes=new Uint8Array(n);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.length;}
 try{return await new Response(bytes,{headers:{"Content-Type":req.headers.get("Content-Type")||""}}).formData();}catch{throw fail("Invalid upload form.");}
}
async function activeAvatars(db){
 const cutoff=Date.now()-90000;
 const queries=[
  ["SELECT avatar_id,nickname,seed AS appearance_seed FROM park_guests WHERE expires>?",Date.now()],
  ["SELECT avatar_id,nickname,appearance_seed FROM park_avatars WHERE last_seen>?",cutoff]
 ];
 const all=await Promise.all(queries.map(([q,t])=>db.prepare(q).bind(t).all().then(r=>r.results||[]).catch(()=>[])));
 return all.flat().slice(0,48);
}
const counts=(choice)=>"(SELECT COUNT(*) FROM rap_battle_votes v WHERE v.battle_id=rap_battles.id AND v.round=rap_battles.round AND v.choice='"+choice+"')";
export async function settleBattles(db,now=Date.now()){
 const a=counts("a"),b=counts("b");
 await db.batch([
  db.prepare("UPDATE rap_battles SET state='finished',winner=CASE WHEN "+a+">"+b+" THEN 'a' ELSE 'b' END WHERE state='voting' AND ends_at<=? AND "+a+"<>"+b).bind(now),
  db.prepare("UPDATE rap_battles SET round=round+1,starts_at=?,ends_at=? WHERE state='voting' AND ends_at<=?").bind(now,now+HOUR,now)
 ]);
 await awardBattles(db);
}
const select="SELECT id,state,a_avatar,a_name,target_avatar,target_name,b_avatar,b_name,created_at,starts_at,ends_at,round,winner,"+counts("a")+" AS votes_a,"+counts("b")+" AS votes_b FROM rap_battles";
async function cleanup(db,bucket){
 const {results}=await db.prepare("SELECT id,a_key FROM rap_battles WHERE state='cancelled' AND a_key IS NOT NULL LIMIT 20").all();
 for(const row of results||[])try{
  const obj=await bucket.head(row.a_key);if(obj)await bucket.delete(row.a_key);
  const cleared=await db.prepare("UPDATE rap_battles SET a_key=NULL WHERE id=? AND a_key=? RETURNING id").bind(row.id,row.a_key).first();
  if(cleared&&obj)await releaseUploadReservation({DB:db},obj.size);
 }catch{}
}
export async function maintainBattles(env){
 if(!env.DB||!env.UPLOADS)return;
 await settleBattles(env.DB);await cleanup(env.DB,env.UPLOADS);
}
async function audio(req,env,id,side){
 const row=await env.DB.prepare("SELECT a_key,b_key,state FROM rap_battles WHERE id=? AND state IN ('open','voting','finished')").bind(id).first();
 const key=row?.[side+"_key"];if(!key)return json({error:"Audio not found."},404);
 const info=await env.UPLOADS.head(key);if(!info)return json({error:"Audio not found."},404);
 const size=info.size,range=req.headers.get("Range");let part=null;
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  const start=m?.[1]?Number(m[1]):m?.[2]?Math.max(0,size-Number(m[2])):-1;
  const end=m?.[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return new Response(null,{status:416,headers:{...headers,"Content-Range":"bytes */"+size}});
  part={offset:start,length:end-start+1};
 }
 const obj=await env.UPLOADS.get(key,part?{range:part}:undefined);if(!obj)return json({error:"Audio not found."},404);
 const h={...headers,"Content-Type":"audio/wav","Accept-Ranges":"bytes","Content-Length":String(part?part.length:size)};
 if(part)h["Content-Range"]="bytes "+part.offset+"-"+(part.offset+part.length-1)+"/"+size;
 return new Response(obj.body,{status:part?206:200,headers:h});
}
export async function battleRoute(req,env){
 try{
  const db=env.DB,bucket=env.UPLOADS;if(!db||!bucket)throw fail("Arena unavailable.",503);
  const url=new URL(req.url),path=url.pathname,base="/api/radio/battles";
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(path===base+"/avatars"&&req.method==="GET")return json({avatars:await activeAvatars(db)});
  const am=path.match(/^\/api\/radio\/battles\/([a-f0-9-]{36})\/audio\/([ab])$/);
  if(am&&req.method==="GET"&&uuid(am[1]))return await audio(req,env,am[1],am[2]);
  if(req.method==="GET"){
   await settleBattles(db);
   const dm=path.match(/^\/api\/radio\/battles\/([a-f0-9-]{36})$/);
   if(dm&&uuid(dm[1])){
    const row=await db.prepare(select+" WHERE id=? AND state<>'cancelled'").bind(dm[1]).first();
    return row?json({battle:row}):json({error:"Battle not found."},404);
   }
   if(path!==base)return json({error:"Not found."},404);
   const {results}=await db.prepare(select+" WHERE state<>'cancelled' ORDER BY created_at DESC LIMIT 50").all();
   return json({battles:results||[],server_time:Date.now()});
  }
  if(req.method!=="POST"||path!==base)return json({error:"Not found."},404);
  const type=req.headers.get("Content-Type")||"";
  let data;
  if(type.startsWith("multipart/form-data"))data=await form(req);
  else if(type.startsWith("application/json")){
   if(Number(req.headers.get("Content-Length")||0)>4096)throw fail("Request too large.",413);
   const raw=await req.text();if(raw.length>4096)throw fail("Request too large.",413);
   try{data=Object.entries(JSON.parse(raw)).reduce((m,[k,v])=>(m.set(k,v),m),new Map());}catch{throw fail("Invalid request.");}
  }else throw fail("Invalid request.");
  const get=k=>String(data.get(k)||""),action=get("action"),id=get("id");
  if(action==="vote"){
   if(!uuid(id)||!["a","b"].includes(get("choice")))throw fail("Invalid vote.");
   await settleBattles(db);
   const ip=await ipKey(req,db),now=Date.now();
   const voter=req.headers.get("Authorization")?await actor(req,db,get("avatar_id")):null;
   const row=await db.prepare("INSERT OR IGNORE INTO rap_battle_votes(battle_id,round,voter,choice,created_at) SELECT id,round,?,?,? FROM rap_battles WHERE id=? AND state='voting' AND ends_at>? AND a_ip<>? AND b_ip<>? AND (?='' OR (a_actor<>? AND b_actor<>?)) RETURNING battle_id").bind(ip,get("choice"),now,id,now,ip,ip,voter?.id||"",voter?.id||"",voter?.id||"").first();
   return row?json({ok:true}):json({error:"Voting is closed, you already voted this round, or you are a contestant."},409);
  }
  const who=await actor(req,db,get("avatar_id"));
  if(action==="cancel"){
   if(!uuid(id))throw fail("Invalid battle.");
   const row=await db.prepare("UPDATE rap_battles SET state='cancelled' WHERE id=? AND a_actor=? AND state='open' RETURNING id").bind(id,who.id).first();
   if(!row)throw fail("Only your open challenges can be cancelled.",409);
   await cleanup(db,bucket);return json({ok:true});
  }
  if(!["create","accept"].includes(action))throw fail("Invalid action.");
  const file=data.get("audio");if(!file||typeof file.arrayBuffer!=="function"||file.size>MAX_AUDIO)throw fail("Attach a one-minute WAV.");
  const bytes=new Uint8Array(await file.arrayBuffer());if(!validateBattleWav(bytes))throw fail("Audio must be exactly 60 seconds of 44.1 kHz PCM WAV.");
  const ip=await ipKey(req,db),now=Date.now(),battleId=action==="create"?crypto.randomUUID():id;
  let target=null;
  if(action==="create"){
   const targetId=get("target");if(targetId){
    target=(await activeAvatars(db)).find(a=>a.avatar_id===targetId&&a.avatar_id!==who.avatar);
    if(!target)throw fail("That avatar is no longer in the park.",409);
   }
   const limit=await db.prepare("SELECT COUNT(*) AS n FROM rap_battles WHERE a_ip=? AND created_at>? AND state<>'cancelled'").bind(ip,now-24*HOUR).first();
   const pending=await db.prepare("SELECT id FROM rap_battles WHERE a_actor=? AND state='open'").bind(who.id).first();
   if(Number(limit.n)>=4||pending)throw fail("Finish or cancel your open challenge first. Maximum four new challenges per day.",429);
  }else{
   if(!uuid(id))throw fail("Invalid battle.");
   const row=await db.prepare("SELECT * FROM rap_battles WHERE id=? AND state='open'").bind(id).first();
   if(!row||row.a_actor===who.id||row.a_ip===ip||(row.target_avatar&&row.target_avatar!==who.avatar))throw fail("This challenge cannot be accepted by this avatar.",409);
  }
  const key="battles/"+battleId+"-"+crypto.randomUUID()+".wav";
  await reserveUpload(env,bytes.length);
  let stored=false,committed=false;
  try{
   await bucket.put(key,bytes,{httpMetadata:{contentType:"audio/wav"}});stored=true;
   if(action==="create"){
    const row=await db.prepare("INSERT INTO rap_battles(id,state,a_actor,a_avatar,a_name,a_ip,a_key,target_avatar,target_name,created_at) SELECT ?,'open',?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM rap_battles WHERE a_actor=? AND state='open') AND (SELECT COUNT(*) FROM rap_battles WHERE a_ip=? AND created_at>? AND state<>'cancelled')<4 RETURNING id")
     .bind(battleId,who.id,who.avatar,who.name,ip,key,target?.avatar_id||null,target?.nickname||null,now,who.id,ip,now-24*HOUR).first();
    if(!row)throw fail("Challenge limit reached.",409);
   }else{
    const row=await db.prepare("UPDATE rap_battles SET state='voting',b_actor=?,b_avatar=?,b_name=?,b_ip=?,b_key=?,starts_at=?,ends_at=? WHERE id=? AND state='open' AND a_actor<>? AND a_ip<>? AND (target_avatar IS NULL OR target_avatar=?) RETURNING id")
     .bind(who.id,who.avatar,who.name,ip,key,now,now+24*HOUR,battleId,who.id,ip,who.avatar).first();
    if(!row)throw fail("This challenge is no longer available.",409);
   }
   committed=true;return json({ok:true,id:battleId},201);
  }finally{
   if(!committed){
    let removed=!stored;
    if(stored)try{await bucket.delete(key);removed=true;}catch{}
    if(removed)await releaseUploadReservation(env,bytes.length);
   }
  }
 }catch(e){return json({error:e.status?e.message:"Arena temporarily unavailable."},e.status||503);}
}

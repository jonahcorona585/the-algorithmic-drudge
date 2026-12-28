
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
 const user=await sessionUser(req,{COMMUNITY_DB:db});if(!user)throw fail("Sign in to the park first.",401);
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
 const {results}=await db.prepare("SELECT p.avatar_id,p.nickname,p.appearance_seed,COALESCE(b.enabled,0) AS battle_ready FROM park_avatars p LEFT JOIN radio_battle_ready b ON b.user_id=p.user_id WHERE p.last_seen>? ORDER BY p.last_seen DESC LIMIT 48").bind(cutoff).all();
 return results||[];
}
const DAY=24*HOUR;
const counts=choice=>"(SELECT COUNT(*) FROM rap_battle_votes v WHERE v.battle_id=rap_battles.id AND v.round=rap_battles.round AND v.choice='"+choice+"')";
export async function settleBattles(db,now=Date.now()){
 const a=counts("a"),b=counts("b");
 await db.batch([
  // At the submission deadline, a single submitted track wins by forfeit.
  db.prepare("UPDATE rap_battles SET state='finished',winner=CASE WHEN a_key IS NOT NULL THEN 'a' ELSE 'b' END,result_reason='forfeit',ends_at=submit_until,celebrate_until=submit_until+? WHERE state='open' AND accepted_at IS NOT NULL AND submit_until<=? AND ((a_key IS NULL AND b_key IS NOT NULL) OR (b_key IS NULL AND a_key IS NOT NULL))").bind(DAY,now),
  db.prepare("UPDATE rap_battles SET state='cancelled',result_reason='no submissions' WHERE state='open' AND accepted_at IS NOT NULL AND submit_until<=? AND a_key IS NULL AND b_key IS NULL").bind(now),
  db.prepare("UPDATE rap_battles SET state='voting',starts_at=submit_until,ends_at=submit_until+?,result_reason=NULL WHERE state='open' AND accepted_at IS NOT NULL AND submit_until<=? AND a_key IS NOT NULL AND b_key IS NOT NULL").bind(DAY,now),
  db.prepare("UPDATE rap_battles SET state='finished',winner=CASE WHEN "+a+">"+b+" THEN 'a' ELSE 'b' END,result_reason='votes',celebrate_until=ends_at+? WHERE state='voting' AND ends_at<=? AND "+a+"<>"+b).bind(DAY,now),
  // A tie starts a one-hour revote. Catch up if maintenance ran late.
  db.prepare("UPDATE rap_battles SET round=round+CAST((?-ends_at)/? AS INTEGER)+1,starts_at=ends_at+(CAST((?-ends_at)/? AS INTEGER))*?,ends_at=ends_at+(CAST((?-ends_at)/? AS INTEGER)+1)*? WHERE state='voting' AND ends_at<=?").bind(now,HOUR,now,HOUR,HOUR,now,HOUR,HOUR,now),
  db.prepare("INSERT OR IGNORE INTO radio_flex_credits(event_id,actor_key,amount,created_at) SELECT 'battle:'||id,CASE WHEN winner='a' THEN a_actor ELSE b_actor END,25,COALESCE(ends_at,?) FROM rap_battles WHERE state='finished' AND accepted_at IS NOT NULL AND winner IN ('a','b') AND (CASE WHEN winner='a' THEN a_actor ELSE b_actor END) LIKE 'u:%'").bind(now)
 ]);
 await awardBattles(db);
}
const profile=col=>"(SELECT appearance_seed FROM park_avatars WHERE avatar_id="+col+")";
const select="SELECT id,state,a_avatar,a_name,target_avatar,target_name,b_avatar,b_name,created_at,accepted_at,submit_until,starts_at,ends_at,round,winner,celebrate_until,result_reason,a_submitted_at,b_submitted_at,"+
 profile("a_avatar")+" AS a_style,"+profile("COALESCE(b_avatar,target_avatar)")+" AS b_style,"+counts("a")+" AS votes_a,"+counts("b")+" AS votes_b FROM rap_battles";
async function cleanup(db,bucket){
 const {results}=await db.prepare("SELECT id,a_key,b_key FROM rap_battles WHERE state='cancelled' AND (a_key IS NOT NULL OR b_key IS NOT NULL) LIMIT 20").all();
 for(const row of results||[])for(const side of ["a","b"]){
  const col=side+"_key",key=row[col];if(!key)continue;
  try{const obj=await bucket.head(key);if(obj)await bucket.delete(key);
   const cleared=await db.prepare("UPDATE rap_battles SET "+col+"=NULL WHERE id=? AND "+col+"=? RETURNING id").bind(row.id,key).first();
   if(cleared&&obj)await releaseUploadReservation({DB:db},obj.size);
  }catch{}
 }
}
export async function maintainBattles(env){
 if(!env.DB||!env.UPLOADS)return;
 await settleBattles(env.DB);await cleanup(env.DB,env.UPLOADS);
}
async function audio(req,env,id,side){
 const row=await env.DB.prepare("SELECT a_key,b_key FROM rap_battles WHERE id=? AND state IN ('voting','finished')").bind(id).first();
 const key=row?.[side+"_key"];if(!key)return json({error:"Audio not available."},404);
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
async function battleImage(env,id,side){
 const row=await env.DB.prepare("SELECT CASE WHEN ?='a' THEN a_actor ELSE COALESCE(b_actor,(SELECT 'u:'||user_id FROM park_avatars WHERE avatar_id=target_avatar)) END AS actor FROM rap_battles WHERE id=? AND state<>'cancelled'").bind(side,id).first();
 if(!row?.actor?.startsWith("u:"))return json({error:"Avatar unavailable"},404);
 const uid=row.actor.slice(2);
 const photo=await env.DB.prepare("SELECT v.object_key FROM radio_user_avatar_views v JOIN radio_user_avatars a ON a.user_id=v.user_id AND a.enabled=1 WHERE v.user_id=? AND v.view='stand-front'").bind(uid).first();
 if(photo){const o=await env.UPLOADS.get(photo.object_key);if(o)return new Response(o.body,{headers:{...headers,"Content-Type":"image/png"}});}
 const custom=await env.DB.prepare("SELECT a.object_key,pub.variant FROM radio_private_avatar a JOIN radio_avatar_publications pub ON pub.owner_key=a.owner_key WHERE a.owner_key=?").bind(row.actor).first();
 if(custom&&["wheat","winter-blue","winter-red","natural-blue","natural-red","warm-blue","warm-red"].includes(custom.variant)){
  const o=await env.UPLOADS.get(custom.object_key);if(o){const pack=await o.json(),data=pack[custom.variant+"-stand"];if(data)return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{...headers,"Content-Type":"image/webp"}});}
 }
 return json({error:"Use assigned preset avatar"},404);
}
async function submitTrack(req,env,data,who,id){
 const db=env.DB,bucket=env.UPLOADS,now=Date.now();
 if(!uuid(id))throw fail("Invalid battle.");
 const row=await db.prepare("SELECT a_actor,b_actor,a_key,b_key,submit_until,state FROM rap_battles WHERE id=?").bind(id).first();
 if(!row||row.state!=="open"||!row.submit_until||now>=row.submit_until)throw fail("The submission window has closed.",409);
 const side=row.a_actor===who.id?"a":row.b_actor===who.id?"b":null;
 if(!side)throw fail("Only the two contestants can submit.",403);
 if(row[side+"_key"])throw fail("Your clip is already submitted.",409);
 const file=data.get("audio");if(!file||typeof file.arrayBuffer!=="function"||file.size>MAX_AUDIO)throw fail("Attach a one-minute WAV.");
 const bytes=new Uint8Array(await file.arrayBuffer());if(!validateBattleWav(bytes))throw fail("Audio must be exactly 60 seconds of 44.1 kHz PCM WAV.");
 const key="battles/"+id+"-"+crypto.randomUUID()+".wav";
 await reserveUpload(env,bytes.length);let stored=false,committed=false;
 try{
  await bucket.put(key,bytes,{httpMetadata:{contentType:"audio/wav"}});stored=true;
  const result=await db.prepare("UPDATE rap_battles SET "+side+"_key=?,"+side+"_submitted_at=? WHERE id=? AND state='open' AND submit_until>? AND "+side+"_actor=? AND "+side+"_key IS NULL RETURNING id").bind(key,Date.now(),id,Date.now(),who.id).first();
  if(!result)throw fail("The submission window closed or your clip was already posted.",409);
  committed=true;return json({ok:true,id},201);
 }finally{if(!committed){let removed=!stored;if(stored)try{await bucket.delete(key);removed=true;}catch{}if(removed)await releaseUploadReservation(env,bytes.length);}}
}
export async function battleRoute(req,env){
 try{
  const db=env.DB,bucket=env.UPLOADS;if(!db||!bucket)throw fail("Arena unavailable.",503);
  const url=new URL(req.url),path=url.pathname,base="/api/radio/battles";
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(path===base+"/avatars"&&req.method==="GET")return json({avatars:await activeAvatars(db)});
  const im=path.match(/^\/api\/radio\/battles\/([a-f0-9-]{36})\/avatar\/([ab])$/);
  if(im&&req.method==="GET"&&uuid(im[1]))return await battleImage(env,im[1],im[2]);
  const am=path.match(/^\/api\/radio\/battles\/([a-f0-9-]{36})\/audio\/([ab])$/);
  if(am&&req.method==="GET"&&uuid(am[1]))return await audio(req,env,am[1],am[2]);
  await settleBattles(db);
  if(req.method==="GET"){
   const dm=path.match(/^\/api\/radio\/battles\/([a-f0-9-]{36})$/);
   if(dm&&uuid(dm[1])){const row=await db.prepare(select+" WHERE id=? AND state<>'cancelled'").bind(dm[1]).first();return row?json({battle:row}):json({error:"Battle not found."},404);}
   if(path!==base)return json({error:"Not found."},404);
   const [list,featured]=await Promise.all([
    db.prepare(select+" WHERE state<>'cancelled' ORDER BY created_at DESC LIMIT 50").all(),
    db.prepare(select+" WHERE state='finished' AND celebrate_until>? ORDER BY celebrate_until DESC LIMIT 20").bind(Date.now()).all()
   ]);
   return json({battles:list.results||[],featured:featured.results||[],server_time:Date.now()});
  }
  if(req.method!=="POST"||path!==base)return json({error:"Not found."},404);
  const type=req.headers.get("Content-Type")||"";let data;
  if(type.startsWith("multipart/form-data"))data=await form(req);
  else if(type.startsWith("application/json")){
   if(Number(req.headers.get("Content-Length")||0)>4096)throw fail("Request too large.",413);
   const raw=await req.text();if(raw.length>4096)throw fail("Request too large.",413);
   try{data=new Map(Object.entries(JSON.parse(raw)));}catch{throw fail("Invalid request.");}
  }else throw fail("Invalid request.");
  const get=k=>String(data.get(k)||""),action=get("action"),id=get("id");
  if(action==="vote"){
   if(!uuid(id)||!["a","b"].includes(get("choice")))throw fail("Invalid vote.");
   const ip=await ipKey(req,db),now=Date.now(),voter=req.headers.get("Authorization")?await actor(req,db,get("avatar_id")):null;
   const row=await db.prepare("INSERT OR IGNORE INTO rap_battle_votes(battle_id,round,voter,choice,created_at) SELECT id,round,?,?,? FROM rap_battles WHERE id=? AND state='voting' AND starts_at<=? AND ends_at>? AND a_ip<>? AND b_ip<>? AND (?='' OR (a_actor<>? AND b_actor<>?)) RETURNING battle_id").bind(ip,get("choice"),now,id,now,now,ip,ip,voter?.id||"",voter?.id||"",voter?.id||"").first();
   return row?json({ok:true}):json({error:"Voting is closed, already recorded, or you are a contestant."},409);
  }
  const who=await actor(req,db,get("avatar_id"));
  if(action==="cancel"){
   if(!uuid(id))throw fail("Invalid battle.");
   const row=await db.prepare("UPDATE rap_battles SET state='cancelled' WHERE id=? AND a_actor=? AND state='open' AND accepted_at IS NULL RETURNING id").bind(id,who.id).first();
   return row?json({ok:true}):json({error:"Only an unaccepted challenge can be cancelled."},409);
  }
  const ready=await db.prepare("SELECT b.enabled FROM radio_battle_ready b JOIN park_avatars p ON p.user_id=b.user_id WHERE p.avatar_id=?").bind(who.avatar).first();
  if(!ready?.enabled)throw fail("Turn on battle mode in your radio account first.",403);
  if(action==="submit")return await submitTrack(req,env,data,who,id);
  const ip=await ipKey(req,db),now=Date.now();
  if(action==="create"){
   let target=null;const targetId=get("target");
   if(targetId){target=(await activeAvatars(db)).find(a=>a.avatar_id===targetId&&a.avatar_id!==who.avatar&&a.battle_ready);if(!target)throw fail("That avatar is no longer battle-ready.",409);}
   const bid=crypto.randomUUID();
   const row=await db.prepare("INSERT INTO rap_battles(id,state,a_actor,a_avatar,a_name,a_ip,target_avatar,target_name,created_at) SELECT ?,'open',?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM rap_battles WHERE a_actor=? AND state='open') AND (SELECT COUNT(*) FROM rap_battles WHERE a_ip=? AND created_at>? AND state<>'cancelled')<4 RETURNING id")
    .bind(bid,who.id,who.avatar,who.name,ip,target?.avatar_id||null,target?.nickname||null,now,who.id,ip,now-DAY).first();
   return row?json({ok:true,id:bid},201):json({error:"Finish your open challenge first. Maximum four per day."},409);
  }
  if(action==="accept"){
   if(!uuid(id))throw fail("Invalid battle.");
   const row=await db.prepare("UPDATE rap_battles SET b_actor=?,b_avatar=?,b_name=?,b_ip=?,accepted_at=?,submit_until=?,starts_at=?,ends_at=? WHERE id=? AND state='open' AND accepted_at IS NULL AND a_actor<>? AND (target_avatar IS NULL OR target_avatar=?) AND NOT EXISTS(SELECT 1 FROM rap_battles x WHERE x.id<>? AND x.state IN ('open','voting') AND x.accepted_at IS NOT NULL AND (x.a_actor=? OR x.b_actor=?)) RETURNING id")
    .bind(who.id,who.avatar,who.name,ip,now,now+DAY,now+DAY,now+2*DAY,id,who.id,who.avatar,id,who.id,who.id).first();
   return row?json({ok:true,id},200):json({error:"Challenge unavailable or you already have an active battle."},409);
  }
  throw fail("Unknown action.");
 }catch(e){return json({error:e.status?e.message:"Arena temporarily unavailable."},e.status||503);}
}

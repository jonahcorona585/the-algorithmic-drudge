import {accountUser,randomHex} from "./radio-accounts.mjs";
import {reserveUpload,releaseUploadReservation} from "./upload-quota.mjs";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const json=(v,s=200)=>Response.json(v,{status:s,headers});
const angles=["front","front-right","right","back-right","back","back-left","left","front-left"];
const views=new Set(["stand","seat"].flatMap(p=>angles.map(a=>p+"-"+a)));
const MAX=2*1024*1024;
async function boundedBody(req,max){
 const reader=req.body?.getReader();if(!reader)throw Error("Missing upload");
 const chunks=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error("Upload too large");}chunks.push(value);}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}return result;
}
function pngSize(bytes){
 const b=new Uint8Array(bytes),v=new DataView(bytes);
 if(b.length<33||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)||String.fromCharCode(...b.slice(12,16))!=="IHDR")return null;
 const w=v.getUint32(16),h=v.getUint32(20);
 return w>=16&&h>=16&&w<=1600&&h<=2400&&w*h<=3000000?{w,h}:null;
}
async function list(db,uid){
 const a=await db.prepare("SELECT enabled FROM radio_user_avatars WHERE user_id=?").bind(uid).first();
 const {results}=await db.prepare("SELECT view,version,width,height FROM radio_user_avatar_views WHERE user_id=?").bind(uid).all();
 return {enabled:!!a?.enabled,views:(results||[]).map(r=>({...r}))};
}
export async function userAvatarRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB,bucket=env.UPLOADS;if(!db||!bucket)return json({error:"Avatar storage unavailable"},503);
 const url=new URL(req.url),publicId=url.searchParams.get("member");
 if(publicId){
  const view=url.searchParams.get("view");
  if(req.method!=="GET"||!views.has(view)||!/^[a-f0-9-]{36}$/.test(publicId))return json({error:"Invalid view"},400);
  const row=await db.prepare("SELECT v.object_key FROM radio_user_avatar_views v JOIN radio_user_avatars a ON a.user_id=v.user_id AND a.enabled=1 JOIN park_avatars p ON p.user_id=v.user_id WHERE p.avatar_id=? AND p.last_seen>? AND v.view=?").bind(publicId,Date.now()-90000,view).first();
  if(!row)return json({error:"View unavailable"},404);
  const o=await bucket.get(row.object_key);return o?new Response(o.body,{headers:{...headers,"Content-Type":"image/png"}}):json({error:"View unavailable"},404);
 }
 const user=await accountUser(req,db);if(!user)return json({error:"Sign in first"},401);
 const uid=user.user_id;
 if(req.method==="GET"){
  const view=url.searchParams.get("view");
  if(view){
   if(!views.has(view))return json({error:"Invalid view"},400);
   const row=await db.prepare("SELECT object_key FROM radio_user_avatar_views WHERE user_id=? AND view=?").bind(uid,view).first();
   const o=row?await bucket.get(row.object_key):null;
   return o?new Response(o.body,{headers:{...headers,"Content-Type":"image/png"}}):json({error:"View unavailable"},404);
  }
  return json(await list(db,uid));
 }
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(Number(req.headers.get("Content-Length")||0)>MAX+65536)return json({error:"Image too large"},413);
 const content=req.headers.get("Content-Type")||"";
 if(content.startsWith("multipart/form-data")){
  let f;try{const bytes=await boundedBody(req,MAX+65536);f=await new Request("https://upload.invalid",{method:"POST",headers:{"Content-Type":content},body:bytes}).formData();}catch{return json({error:"Invalid or oversized upload"},400);}
  const view=f.get("view"),file=f.get("image");
  if(!views.has(view)||!file||typeof file.arrayBuffer!=="function"||file.size>MAX||file.type!=="image/png")return json({error:"Upload a valid PNG view under 2 MB"},400);
  const data=await file.arrayBuffer(),size=pngSize(data);if(!size)return json({error:"Invalid PNG dimensions"},400);
  const minute=Math.floor(Date.now()/60000);
  const rate=await db.prepare("INSERT INTO community_rate(actor,minute,hits) VALUES(?,?,1) ON CONFLICT(actor,minute) DO UPDATE SET hits=hits+1 RETURNING hits").bind("avatar:"+uid,minute).first();
  if(rate.hits>12)return json({error:"Please wait before uploading more views"},429);
  const old=await db.prepare("SELECT object_key,bytes FROM radio_user_avatar_views WHERE user_id=? AND view=?").bind(uid,view).first();
  const key="user-avatars/"+randomHex(16)+".png",version=randomHex(8);
  try{await reserveUpload(env,data.byteLength);try{await bucket.put(key,data,{httpMetadata:{contentType:"image/png"}});}catch(e){await releaseUploadReservation(env,data.byteLength);throw e;}}
  catch(e){return json({error:e.status?e.message:"Upload unavailable"},e.status||503);}
  try{
   await db.batch([
    db.prepare("INSERT OR IGNORE INTO radio_user_avatars(user_id,enabled) VALUES(?,0)").bind(uid),
    db.prepare("INSERT INTO radio_user_avatar_views(user_id,view,object_key,version,width,height,bytes) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,view) DO UPDATE SET object_key=excluded.object_key,version=excluded.version,width=excluded.width,height=excluded.height,bytes=excluded.bytes").bind(uid,view,key,version,size.w,size.h,data.byteLength)
   ]);
  }catch(e){await bucket.delete(key);await releaseUploadReservation(env,data.byteLength);throw e;}
  if(old&&old.object_key!==key){try{await bucket.delete(old.object_key);await releaseUploadReservation(env,old.bytes);}catch{}}
  return json(await list(db,uid));
 }
 let b;try{const s=await req.text();if(s.length>1024)throw Error();b=JSON.parse(s);}catch{return json({error:"Invalid request"},400);}
 if(b.action==="visibility"&&typeof b.enabled==="boolean"){
  const front=await db.prepare("SELECT 1 FROM radio_user_avatar_views WHERE user_id=? AND view='stand-front'").bind(uid).first();
  if(b.enabled&&!front)return json({error:"Save a front view first"},409);
  await db.prepare("INSERT INTO radio_user_avatars(user_id,enabled) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled").bind(uid,b.enabled?1:0).run();
  if(!b.enabled)await db.prepare("UPDATE park_avatars SET last_seen=0 WHERE user_id=?").bind(uid).run();
  return json(await list(db,uid));
 }
 if(b.action==="delete"){
  if(b.view&&!views.has(b.view))return json({error:"Invalid view"},400);
  const q=b.view?"SELECT object_key,bytes FROM radio_user_avatar_views WHERE user_id=? AND view=?":"SELECT object_key,bytes FROM radio_user_avatar_views WHERE user_id=?";
  const rows=(await db.prepare(q).bind(...(b.view?[uid,b.view]:[uid])).all()).results||[];
  const ops=[b.view?db.prepare("DELETE FROM radio_user_avatar_views WHERE user_id=? AND view=?").bind(uid,b.view):db.prepare("DELETE FROM radio_user_avatar_views WHERE user_id=?").bind(uid)];
  if(!b.view||b.view==="stand-front"){
   ops.push(db.prepare("UPDATE radio_user_avatars SET enabled=0 WHERE user_id=?").bind(uid));
   ops.push(db.prepare("UPDATE park_avatars SET last_seen=0 WHERE user_id=?").bind(uid));
  }
  await db.batch(ops);
  for(const r of rows)try{await bucket.delete(r.object_key);await releaseUploadReservation(env,r.bytes);}catch{}
  return json(await list(db,uid));
 }
 return json({error:"Unknown action"},400);
}

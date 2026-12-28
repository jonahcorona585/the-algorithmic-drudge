// Private uploads and owner-confirmed ad orders. Cash App is manual;
// the public repository approval file contains only opaque order IDs,
// decisions and amounts, never customer details, receipt keys or media.
import decisions from "../../../radio-media-decisions.json" with {type:"json"};
import {reserveUpload,releaseUploadReservation} from "./upload-quota.mjs";
export const MEDIA_AD_CAPABILITY="media-approval-v1";
export const PERIOD=30*86400000;
const PRICE={image:1000,video:5000,design:2500,cloud:2000},LIMIT={image:4*1024*1024,video:20*1024*1024};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization, Range","Access-Control-Expose-Headers":"Content-Length, Content-Range, Accept-Ranges","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...CORS,"Content-Type":"application/json"}});
const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(v,max)=>String(v??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max);
const validEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const orderId=()=>crypto.randomUUID();
const reference=id=>"585AD-"+id.replace(/-/g,"").slice(0,16).toUpperCase();
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)))).map(n=>n.toString(16).padStart(2,"0")).join("");
const secret=()=>crypto.randomUUID().replace(/-/g,"")+crypto.randomUUID().replace(/-/g,"");
const safeTarget=v=>{if(!v)return "";try{const u=new URL(v);if(u.protocol==="https:"&&!u.username&&!u.password)return u.href;}catch{}throw invalid("Use a public HTTPS website link or leave it blank.");};
const code=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
const BE=(b,i,n)=>{let v=0;for(let j=0;j<n;j++)v=v*256+b[i+j];return v;};
export function imageType(b){
 if(b.length>12&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217)return "image/jpeg";
 if(b.length>24&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)&&code(b,12,4)==="IHDR"&&BE(b,16,4)>0&&BE(b,20,4)>0)return "image/png";
 if(b.length>16&&code(b,0,4)==="RIFF"&&code(b,8,4)==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(code(b,12,4)))return "image/webp";
 return null;
}
function boxes(b,from,to){
 const out=[];let pos=from;
 while(pos+8<=to&&out.length<12000){
  let size=BE(b,pos,4),head=8;const type=code(b,pos+4,4);
  if(size===1){if(pos+16>to)return null;size=BE(b,pos+8,8);head=16;}
  if(size===0)size=to-pos;
  if(!Number.isSafeInteger(size)||size<head||size>to-pos)return null;
  out.push({type,start:pos+head,end:pos+size});pos+=size;
 }
 return pos===to?out:null;
}
function durationOf(b,box){
 const p=box.start,version=b[p];const t=p+(version===1?20:12),n=version===1?8:4;
 if(![0,1].includes(version)||t+4+n>box.end)return null;
 const scale=BE(b,t,4),duration=BE(b,t+4,n);
 return scale&&Number.isSafeInteger(duration)&&duration>0?duration/scale:null;
}
export function durationMp4(b){
 const top=boxes(b,0,b.length);if(!top||!top.some(x=>x.type==="ftyp")||!top.some(x=>x.type==="mdat")||top.some(x=>x.type==="moof"))return null;
 const movie=top.find(x=>x.type==="moov");if(!movie)return null;
 const entries=boxes(b,movie.start,movie.end);if(!entries)return null;
 const mh=entries.find(x=>x.type==="mvhd");if(!mh)return null;
 let max=durationOf(b,mh),hasVideo=false;if(!Number.isFinite(max))return null;
 for(const tr of entries.filter(x=>x.type==="trak")){
  const track=boxes(b,tr.start,tr.end),media=track?.find(x=>x.type==="mdia");
  const segments=media&&boxes(b,media.start,media.end);
  const md=segments?.find(x=>x.type==="mdhd"),handler=segments?.find(x=>x.type==="hdlr");
  if(!md||!handler||handler.start+12>handler.end)return null;
  const seconds=durationOf(b,md);if(!Number.isFinite(seconds))return null;
  if(code(b,handler.start+8,4)==="vide")hasVideo=true;
  max=Math.max(max,seconds);
 }
 return hasVideo&&max>0?max:null;
}
const orderPublic=o=>o?{id:o.id,purpose:o.purpose,amount_cents:o.amount_cents,reference:o.reference,status:o.status,created_at:o.created_at,claimed_at:o.claimed_at,payment_method:o.payment_method??null}:null;
async function latestOrder(db,id){return db.prepare("SELECT * FROM radio_media_orders WHERE ad_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1").bind(id).first();}
const publicAd=(row,origin)=>({id:row.id,kind:row.kind,placement:row.placement||"platform",sponsor:row.sponsor,caption:row.caption,target_url:row.target_url,expires_at:row.expires_at,duration_seconds:row.duration_seconds,media_url:origin+"/api/radio/media-ads/file/"+row.id});
const privateAd=(row,order)=>({id:row.id,kind:row.kind,placement:row.placement||"platform",sponsor:row.sponsor,contact:row.contact,caption:row.caption,target_url:row.target_url,asset_mime:row.asset_mime,asset_bytes:row.asset_bytes,duration_seconds:row.duration_seconds,state:row.state,created_at:row.created_at,expires_at:row.expires_at,order:orderPublic(order)});
async function authorized(req,db,id){
 if(!UUID.test(id))throw invalid("Ad not found",404);
 const token=req.headers.get("Authorization")?.replace(/^Bearer /,"")??"";
 if(!/^[0-9a-f]{64}$/i.test(token))throw invalid("Private receipt key required.",401);
 const row=await db.prepare("SELECT * FROM radio_media_ads WHERE id=? AND receipt_hash=?").bind(id,await hash(token)).first();
 if(!row)throw invalid("Receipt not found.",404);
 return row;
}
async function makeOrder(db,id,purpose,amount,now){
 const oid=orderId(),ref=reference(oid);
 await db.prepare("INSERT INTO radio_media_orders(id,ad_id,purpose,amount_cents,reference,created_at) VALUES(?,?,?,?,?,?)").bind(oid,id,purpose,amount,ref,now).run();
 return {id:oid,purpose,amount_cents:amount,reference:ref,status:"awaiting",created_at:now};
}
async function submit(req,env,now){
 const contentLength=Number(req.headers.get("Content-Length"));
 if(contentLength>LIMIT.video+256*1024)throw invalid("Video file must be 20 MB or less.",413);
 const f=await req.formData(),requestedKind=clean(f.get("kind"),15),placement=requestedKind==="cloud"?"cloud":"platform",kind=placement==="cloud"?"image":requestedKind,sponsor=clean(f.get("sponsor"),80),contact=clean(f.get("contact"),140).toLowerCase(),caption=clean(f.get("caption"),500),target=safeTarget(clean(f.get("target_url"),500));
 if(!Object.hasOwn(PRICE,requestedKind)||!sponsor||!validEmail(contact)||!caption)throw invalid("Enter a sponsor name, valid private email and ad message or design brief.");
 if(f.get("rights")!=="yes")throw invalid("Confirm that you own or have permission to use the uploaded creative.");
 const db=env.DB;
 const recent=await db.prepare("SELECT COUNT(*) AS n FROM radio_media_ads WHERE contact=? AND created_at>?").bind(contact,now-86400000).first();
 if(Number(recent?.n)>=4)throw invalid("Maximum four ad requests per email per day. Contact the station for additional requests.",429);
 let bytes=null,mime=null,seconds=null,ext=null,key=null;
 const file=f.get("media");
 if(kind!=="design"){
  if(!file||typeof file.arrayBuffer!=="function"||file.size<1||file.size>LIMIT[kind])throw invalid(kind==="image"?"Upload a JPG, PNG or WebP image up to 4 MB.":"Upload an MP4 video up to 20 MB and 30 seconds.");
  bytes=new Uint8Array(await file.arrayBuffer());
  if(kind==="image"){mime=imageType(bytes);ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[mime];if(!mime)throw invalid("Invalid JPG, PNG or WebP image.");}
  else{seconds=durationMp4(bytes);if(seconds===null||seconds>30)throw invalid("Upload a standard MP4 video with verified duration of no more than 30 seconds.");mime="video/mp4";ext="mp4";}
 }
 if(placement==="cloud"){
  const slots=await db.prepare("SELECT count(*) AS n FROM radio_media_ads WHERE placement='cloud' AND state IN ('pending','active')").first();
  if(Number(slots?.n) >=58)throw invalid("Cloud inventory is currently full. Contact the station.",409);
 }
 const id=crypto.randomUUID(),token=secret(),receiptHash=await hash(token),oid=orderId(),ref=reference(oid);
 let reserved=false,stored=false;
 try{
  if(bytes){key="radio-ads/"+id+"."+ext;await reserveUpload(env,bytes.length,now);reserved=true;await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:mime},customMetadata:{category:"radio-ad"}});stored=true;}
  const ad=db.prepare("INSERT INTO radio_media_ads(id,kind,sponsor,contact,caption,target_url,asset_key,asset_mime,asset_bytes,duration_seconds,receipt_hash,created_at,placement) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,kind,sponsor,contact,caption,target,key,mime,bytes?.length??0,seconds,receiptHash,now,placement);
  const order=db.prepare("INSERT INTO radio_media_orders(id,ad_id,purpose,amount_cents,reference,created_at) VALUES(?,?,'initial',?,?,?)").bind(oid,id,PRICE[requestedKind],ref,now);
  await db.batch([ad,order]);
 }catch(e){let removed=!stored;if(stored)try{await env.UPLOADS.delete(key);removed=true;}catch{}if(reserved&&removed)try{await releaseUploadReservation(env,bytes.length);}catch{}throw e;}
 return json({ok:true,id,receipt_key:token,order:{id:oid,purpose:"initial",reference:ref,amount_cents:PRICE[requestedKind],status:"awaiting"},state:"pending"},201);
}
async function mediaResponse(req,env,row){
 if(!row?.asset_key||row.deleted)return json({error:"Media unavailable"},404);
 const header=req.headers.get("Range"),headers=new Headers({...CORS,"Content-Type":row.asset_mime,"Accept-Ranges":"bytes"});let range;
 if(header){
  const m=/^bytes=(\d*)-(\d*)$/.exec(header),total=row.asset_bytes;
  if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{...CORS,"Content-Range":"bytes */"+total}});
  const start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2])),end=m[1]&&m[2]?Math.min(total-1,Number(m[2])):total-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=total||end<start)return new Response(null,{status:416,headers:{...CORS,"Content-Range":"bytes */"+total}});
  range={offset:start,length:end-start+1};headers.set("Content-Range","bytes "+start+"-"+end+"/"+total);
 }
 const object=await env.UPLOADS.get(row.asset_key,range?{range}:undefined);if(!object)return json({error:"Media unavailable"},404);
 headers.set("Content-Length",String(range?range.length:row.asset_bytes));
 return new Response(object.body,{status:range?206:200,headers});
}
export async function handleMediaAds(req,env,url,now=Date.now()){
 const p=url.pathname,db=env.DB;
 if(!p.startsWith("/api/radio/media-ads"))return null;
 if(!db||!env.UPLOADS)return json({error:"Ad storage is unavailable"},503);
 if(p==="/api/radio/media-ads"&&req.method==="GET"){
  const {results}=await db.prepare("SELECT id,kind,placement,sponsor,caption,target_url,expires_at,duration_seconds FROM radio_media_ads WHERE state='active' AND expires_at>? AND asset_key IS NOT NULL AND deleted=0 ORDER BY approved_at ASC,id ASC LIMIT 100").bind(now).all();
  return json({ads:(results??[]).map(r=>publicAd(r,url.origin))});
 }
 if(p==="/api/radio/media-ads/submit"&&req.method==="POST")return submit(req,env,now);
 const match=p.match(/^\/api\/radio\/media-ads\/(receipt|preview|file|claim|renew)\/([0-9a-f-]+)$/i);
 if(!match)return json({error:"Ad route not found"},404);
 const [,action,id]=match;if(!UUID.test(id))return json({error:"Ad not found"},404);
 if(action==="file"&&req.method==="GET"){
  const row=await db.prepare("SELECT * FROM radio_media_ads WHERE id=? AND state='active' AND expires_at>? AND deleted=0").bind(id,now).first();
  return row?mediaResponse(req,env,row):json({error:"Ad not published"},404);
 }
 const row=await authorized(req,db,id);let order=await latestOrder(db,id);
 if(action==="receipt"&&req.method==="GET")return json(privateAd(row,order));
 if(action==="preview"&&req.method==="GET")return mediaResponse(req,env,row);
 if(action==="claim"&&req.method==="POST"){
  const d=await req.json();
  if(!order||order.id!==d.order_id||d.reference!==order.reference||!["awaiting","claimed"].includes(order.status))throw invalid("Payment order not available.",409);
  if(row.state==="rejected"||row.state==="expired"||order.purpose==="renewal"&&(!(row.expires_at>now)||row.state!=="active"))throw invalid("Ad is no longer eligible; contact the station.",409);
  if(!["cashapp","stripe"].includes(d.payment_method))throw invalid("Select a payment method.");
  if(order.status==="claimed"&&order.payment_method!==d.payment_method)throw invalid("Payment method is already recorded for this order.",409);
  if(order.status==="awaiting")await db.prepare("UPDATE radio_media_orders SET status='claimed',claimed_at=?,payment_method=? WHERE id=? AND status='awaiting'").bind(now,d.payment_method,order.id).run();
  order=await latestOrder(db,id);return json({ok:true,ad:privateAd(row,order)});
 }
 if(action==="renew"&&req.method==="POST"){
  if(row.state!=="active"||!(row.expires_at>now)||!["image","video"].includes(row.kind))throw invalid("Only an active image/video ad can be renewed early.",409);
  if(order&&["awaiting","claimed"].includes(order.status))return json({order:orderPublic(order)});
  try{order=await makeOrder(db,id,"renewal",PRICE[row.placement==="cloud"?"cloud":row.kind]/2,now);}catch{order=await latestOrder(db,id);if(!order||!["awaiting","claimed"].includes(order.status))throw invalid("Unable to create renewal.",503);}
  return json({order:orderPublic(order)},201);
 }
 return json({error:"Method not allowed"},405);
}
// Only the publisher's committed decision, never a visitor's claim, can
// approve. Repeated cron runs cannot extend the same paid order twice.
export async function processAdDecisions(env,now=Date.now(),manifest=decisions){
 if(!Array.isArray(manifest))return;
 const db=env.DB;
 for(const d of manifest.slice(-500)){
  if(!UUID.test(String(d?.order_id??""))||!["approve","reject"].includes(d.decision)||!Number.isInteger(d.amount_cents))continue;
  const order=await db.prepare("SELECT * FROM radio_media_orders WHERE id=? AND status IN ('claimed','awaiting')").bind(d.order_id).first();
  if(!order||order.amount_cents!==d.amount_cents)continue;
  const row=await db.prepare("SELECT * FROM radio_media_ads WHERE id=?").bind(order.ad_id).first();if(!row)continue;
  if(d.decision==="reject"){
   if(order.purpose==="initial"){
    await db.batch([db.prepare("UPDATE radio_media_ads SET state='rejected',last_order_id=? WHERE id=? AND state='pending'").bind(order.id,row.id),db.prepare("UPDATE radio_media_orders SET status='rejected',decided_at=? WHERE id=? AND status IN ('claimed','awaiting')").bind(now,order.id)]);
   }else await db.prepare("UPDATE radio_media_orders SET status='rejected',decided_at=? WHERE id=? AND status IN ('claimed','awaiting')").bind(now,order.id).run();
   continue;
  }
  if(order.status!=="claimed")continue;
  if(order.purpose==="initial"){
   const design=row.kind==="design",next=design?"design_review":"active";
   await db.batch([db.prepare("UPDATE radio_media_ads SET state=?,approved_at=?,expires_at=?,last_order_id=? WHERE id=? AND state='pending' AND (placement<>'cloud' OR (SELECT count(*) FROM radio_media_ads WHERE placement='cloud' AND state='active' AND expires_at>?)<58) AND EXISTS(SELECT 1 FROM radio_media_orders WHERE id=? AND status='claimed')").bind(next,now,design?null:now+PERIOD,order.id,row.id,now,order.id),
    db.prepare("UPDATE radio_media_orders SET status='approved',decided_at=? WHERE id=? AND status='claimed' AND EXISTS(SELECT 1 FROM radio_media_ads WHERE id=? AND last_order_id=?)").bind(now,order.id,row.id,order.id)]);
  }else{
   await db.batch([db.prepare("UPDATE radio_media_ads SET expires_at=expires_at+?,last_order_id=? WHERE id=? AND state='active' AND expires_at>? AND (last_order_id IS NULL OR last_order_id<>?) AND EXISTS(SELECT 1 FROM radio_media_orders WHERE id=? AND status='claimed')").bind(PERIOD,order.id,row.id,now,order.id,order.id),
    db.prepare("UPDATE radio_media_orders SET status='approved',decided_at=? WHERE id=? AND status='claimed' AND EXISTS(SELECT 1 FROM radio_media_ads WHERE id=? AND last_order_id=?)").bind(now,order.id,row.id,order.id)]);
  }
 }
}
export async function cleanMediaAds(env,now=Date.now()){
 const db=env.DB;
 await db.prepare("UPDATE radio_media_ads SET state='expired' WHERE state='active' AND expires_at<=?").bind(now).run();
 await db.prepare("UPDATE radio_media_ads SET state='expired' WHERE state='pending' AND created_at<? AND NOT EXISTS(SELECT 1 FROM radio_media_orders WHERE ad_id=radio_media_ads.id AND status='claimed')").bind(now-2*86400000).run();
 const {results}=await db.prepare("SELECT id,asset_key,asset_bytes FROM radio_media_ads WHERE state IN ('expired','rejected') AND asset_key IS NOT NULL AND deleted=0 LIMIT 50").all();
 for(const row of results??[]){
  const claim=await db.prepare("UPDATE radio_media_ads SET deleted=1 WHERE id=? AND deleted=0 RETURNING id").bind(row.id).first();if(!claim)continue;
  try{await env.UPLOADS.delete(row.asset_key);}catch{await db.prepare("UPDATE radio_media_ads SET deleted=0 WHERE id=?").bind(row.id).run();continue;}
  try{await releaseUploadReservation(env,row.asset_bytes);}catch{/* Conservative: do not refund an uncertain stored-byte debit. */}
 }
}
export async function maintainMediaAds(env){await processAdDecisions(env);await cleanMediaAds(env);}

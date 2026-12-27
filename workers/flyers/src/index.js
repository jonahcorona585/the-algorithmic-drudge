async function copyRadioLibrary(env){
 await ensureTalentSchema(env);
 const rows=[
 ["b7792089-1beb-42e5-8458-9749513e37f0","Theory","Boss sauce","4c6aed21-847b-4526-8aeb-719a4ad4a10c",107,"2026-12-26T16:46:57.309Z","2026-12-26T17:07:56.485Z"],
 ["31d02823-5e8d-453d-9800-7b3ed8025d06","Galleria Filth ( AB x D.O.P.E Dinero )","Dirtbag State Of Mind ( p ) by Chup","8f39405a-0d52-4512-9564-7f60c0352a16",41,"2026-12-26T19:44:03.128Z","2026-12-26T19:45:06.434Z"]];
 for(const [id,artist,title,file,plays,created,vote] of rows){
 const key="talent/"+file+".mp3";
 if(await env.DB.prepare("SELECT id FROM talent_tracks WHERE id=?").bind(id).first())continue;
 const original=await env.LEGACY.get(key);
 if(!original||!original.size)throw Error("Source missing");
 if(!await env.UPLOADS.head(key))await env.UPLOADS.put(key,original.body,{httpMetadata:{contentType:"audio/mpeg"},onlyIf:{etagDoesNotMatch:"*"}});
 const copy=await env.UPLOADS.head(key);
 if(!copy||copy.size!==original.size||copy.etag!==original.etag)throw Error("Copy mismatch");
 await env.DB.prepare("INSERT OR IGNORE INTO talent_tracks(id,artist,title,genre,public_url,play_count,created_at,up_votes,down_votes,last_vote_at) VALUES(?,?,?,'Hip-hop / Rap',?,?,?,1,0,?)").bind(id,artist,title,"https://585-radio-api.jonahsanchez83.workers.dev/files/"+key,plays,created,vote).run();
 }
}
/* Public community endpoints are used by GitHub Pages and the custom news domain. */
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const clean=(v,n)=>String(v??"").trim().slice(0,n);
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const fileUrl=(key,request)=>new URL("/files/"+key,request.url).toString();
const UPLOAD_MAX_BYTES=8*1024*1024*1024;
const UPLOAD_MAX_WRITES=700000;
const UPLOAD_COOLDOWN_MS=30*24*60*60*1000;
let flyerStreamSchemaReady=false;
async function ensureFlyerStreamSchema(env){if(flyerStreamSchemaReady)return;try{await env.DB.prepare("ALTER TABLE flyers ADD COLUMN stream_url TEXT").run();}catch(e){}flyerStreamSchemaReady=true;}
async function ensureTalentSchema(env){
 if(!env.DB)throw Object.assign(new Error("The Worker database binding (DB) is not connected."),{status:503});
 if(!env.UPLOADS)throw Object.assign(new Error("The audio storage binding (UPLOADS) is not connected."),{status:503});
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS upload_quota (id INTEGER PRIMARY KEY CHECK(id=1), stored_bytes INTEGER NOT NULL DEFAULT 0, write_count INTEGER NOT NULL DEFAULT 0, blocked_until TEXT, limit_reached_at TEXT)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS talent_tracks (id TEXT PRIMARY KEY, artist TEXT NOT NULL, title TEXT NOT NULL, genre TEXT, public_url TEXT NOT NULL, play_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS talent_votes (id TEXT PRIMARY KEY, track_id TEXT NOT NULL, voter_id TEXT NOT NULL, vote TEXT NOT NULL CHECK(vote IN ('up','down')), created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS talent_streams (id TEXT PRIMARY KEY, title TEXT NOT NULL, streamer TEXT NOT NULL, stream_url TEXT NOT NULL, created_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS radio_chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, nickname TEXT NOT NULL, message TEXT NOT NULL, visitor_id TEXT NOT NULL, ip_hash TEXT, created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS radio_chat_recent ON radio_chat_messages(created_at)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS radio_chat_visitor ON radio_chat_messages(visitor_id,created_at)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS talent_votes_recent ON talent_votes(track_id,voter_id,created_at)").run();
 try{await env.DB.prepare("ALTER TABLE talent_tracks ADD COLUMN up_votes INTEGER NOT NULL DEFAULT 0").run();}catch(e){}
 try{await env.DB.prepare("ALTER TABLE talent_tracks ADD COLUMN down_votes INTEGER NOT NULL DEFAULT 0").run();}catch(e){}
 try{await env.DB.prepare("ALTER TABLE talent_tracks ADD COLUMN last_vote_at TEXT").run();}catch(e){}
 await env.DB.prepare("UPDATE talent_tracks SET last_vote_at=(SELECT MAX(created_at) FROM talent_votes WHERE talent_votes.track_id=talent_tracks.id) WHERE last_vote_at IS NULL AND EXISTS (SELECT 1 FROM talent_votes WHERE talent_votes.track_id=talent_tracks.id)").run();
}
async function removeTalentTrack(env,track){
 const key=decodeURIComponent(new URL(track.public_url).pathname.slice(7));
 if(key.startsWith("talent/")){
  const object=await env.UPLOADS.head(key);
  await env.UPLOADS.delete(key);
  if(object)await env.DB.prepare("UPDATE upload_quota SET stored_bytes=MAX(0,stored_bytes-?) WHERE id=1").bind(object.size||0).run();
 }
 await env.DB.prepare("DELETE FROM talent_votes WHERE track_id=?").bind(track.id).run();
 await env.DB.prepare("DELETE FROM talent_tracks WHERE id=?").bind(track.id).run();
}
async function purgeInactiveTalentTracks(env){
 await ensureTalentSchema(env);
 const cutoff=new Date(Date.now()-30*24*60*60*1000).toISOString();
 const {results}=await env.DB.prepare("SELECT id,public_url FROM talent_tracks WHERE COALESCE(last_vote_at,created_at)<=? ORDER BY COALESCE(last_vote_at,created_at) ASC LIMIT 100").bind(cutoff).all();
 let deleted=0;
 for(const track of results||[]){await removeTalentTrack(env,track);deleted++;}
 return deleted;
}
async function reserveUpload(env,size){
 const now=Date.now(),iso=new Date(now).toISOString();
 await env.DB.prepare("INSERT OR IGNORE INTO upload_quota (id,stored_bytes,write_count,blocked_until,limit_reached_at) VALUES (1,0,0,NULL,NULL)").run();
 let row=await env.DB.prepare("SELECT stored_bytes,write_count,blocked_until FROM upload_quota WHERE id=1").first();
 if(row?.blocked_until&&Date.parse(row.blocked_until)>now)throw Object.assign(new Error("Uploads are paused because the free storage allowance has been reached. They will be reconsidered after the 30-day cooldown."),{status:429});
 if(row?.blocked_until&&Date.parse(row.blocked_until)<=now){
  await env.DB.prepare("UPDATE upload_quota SET write_count=0,blocked_until=NULL,limit_reached_at=NULL WHERE id=1 AND blocked_until<=?").bind(iso).run();
  row=await env.DB.prepare("SELECT stored_bytes,write_count,blocked_until FROM upload_quota WHERE id=1").first();
 }
 if(!row||Number(row.stored_bytes)+size>UPLOAD_MAX_BYTES||Number(row.write_count)>=UPLOAD_MAX_WRITES){
  const until=new Date(now+UPLOAD_COOLDOWN_MS).toISOString();
  await env.DB.prepare("UPDATE upload_quota SET blocked_until=COALESCE(blocked_until,?),limit_reached_at=COALESCE(limit_reached_at,?) WHERE id=1").bind(until,iso).run();
  throw Object.assign(new Error("The conservative free-tier upload limit has been reached. New uploads are paused for 30 days."),{status:429});
 }
 const reservation=await env.DB.prepare("UPDATE upload_quota SET stored_bytes=stored_bytes+?,write_count=write_count+1 WHERE id=1 AND stored_bytes+?<=? AND write_count<? AND (blocked_until IS NULL OR blocked_until<=?) RETURNING id").bind(size,size,UPLOAD_MAX_BYTES,UPLOAD_MAX_WRITES,iso).first();
 if(!reservation){
  const until=new Date(now+UPLOAD_COOLDOWN_MS).toISOString();
  await env.DB.prepare("UPDATE upload_quota SET blocked_until=COALESCE(blocked_until,?),limit_reached_at=COALESCE(limit_reached_at,?) WHERE id=1").bind(until,iso).run();
  throw Object.assign(new Error("The conservative free-tier upload limit has been reached. New uploads are paused for 30 days."),{status:429});
 }
}
async function releaseUploadReservation(env,size){
 await env.DB.prepare("UPDATE upload_quota SET stored_bytes=MAX(0,stored_bytes-?),write_count=MAX(0,write_count-1) WHERE id=1").bind(size).run();
}
async function saveDataUrl(env,data,category,name,request){
 const m=/^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(data||"");
 if(!m)throw new Error("Invalid upload data.");
 const binary=atob(m[2]),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 const ext=({"image/png":"png","image/jpeg":"jpg","image/webp":"webp","application/pdf":"pdf","text/plain":"txt","application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx"}[m[1]]||"bin");
 const key=category+"/"+crypto.randomUUID()+"."+ext;
 await reserveUpload(env,bytes.byteLength);
 try{await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:m[1]},customMetadata:{category,originalName:clean(name,120)}});}catch(err){await releaseUploadReservation(env,bytes.byteLength);throw err;}
 return fileUrl(key,request);
}
export default {async scheduled(controller,env,ctx){ctx.waitUntil(copyRadioLibrary(env));},async fetch(request,env){const url=new URL(request.url);if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});if(url.pathname==="/"&&request.method==="GET")return json({ok:true,service:"585 Radio API",database:!!env.DB,storage:!!env.UPLOADS,endpoints:["POST /api/upload","GET /api/talent/tracks","POST /api/talent/tracks","GET /files/:key"]});try{
 if(url.pathname.startsWith("/files/")&&request.method==="GET"){const key=decodeURIComponent(url.pathname.slice(7));if(!/^(flyers|talent|reports\/[a-z0-9-]+|classifieds\/(jobs|for-sale|lost-found|services|housing|community))\/[a-zA-Z0-9._-]+$/.test(key))return json({error:"Not found"},404);const object=await env.UPLOADS.get(key);if(!object)return json({error:"Not found"},404);const headers=new Headers(cors);object.writeHttpMetadata(headers);headers.set("Cache-Control","public, max-age=86400");headers.set("ETag",object.httpEtag);return new Response(object.body,{headers});}
 if(url.pathname==="/api/upload"&&request.method==="POST"){await ensureTalentSchema(env);const form=await request.formData(),file=form.get("file"),category=clean(form.get("category"),20),reportCategory=clean(form.get("report_category"),50);const limits={talent:50*1024*1024,reports:20*1024*1024};const audioTypes={"audio/mpeg":1,"audio/mp3":1,"audio/mp4":1,"audio/aac":1,"audio/wav":1,"audio/x-wav":1,"audio/ogg":1,"audio/webm":1,"audio/flac":1,"audio/x-flac":1,"audio/aiff":1,"audio/x-aiff":1};const reportTypes={"image/jpeg":1,"image/png":1,"image/webp":1,"image/gif":1,"video/mp4":1,"video/quicktime":1,"video/webm":1,"application/pdf":1};const valid=category==="talent"?!!(audioTypes[file?.type]||/\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|flac|aiff|aif)$/i.test(file?.name||"")):category==="reports"?!!reportTypes[file?.type]:false;if(!limits[category]||!file||typeof file.arrayBuffer!=="function"||file.size<1||file.size>limits[category]||!valid)return json({error:category==="reports"?"News evidence must be a JPG, PNG, WebP, GIF, MP4, MOV, WebM or PDF no larger than 20 MB.":"Choose a supported audio file no larger than 50 MB."},400);const ext=(clean(file.name,120).match(/\.([a-z0-9]{2,5})$/i)||[])[1]?.toLowerCase()||"bin",reportSlugs={"Breaking news":"breaking-news","Community":"community","Public safety":"public-safety","Local business":"local-business","Events":"events","Correction":"correction","Other Rochester news":"other-rochester-news"},folder=category==="reports"?"reports/"+(reportSlugs[reportCategory]||""):category;if(category==="reports"&&!reportSlugs[reportCategory])return json({error:"Choose a valid news report category before uploading evidence."},400);const key=folder+"/"+crypto.randomUUID()+"."+ext;const bytes=await file.arrayBuffer();const mime=file.type||({mp3:"audio/mpeg",m4a:"audio/mp4",aac:"audio/aac",wav:"audio/wav",ogg:"audio/ogg",oga:"audio/ogg",opus:"audio/ogg",webm:"audio/webm",flac:"audio/flac",aiff:"audio/aiff",aif:"audio/aiff"}[ext]||"application/octet-stream");await reserveUpload(env,bytes.byteLength);try{await env.UPLOADS.put(key,bytes,{httpMetadata:{contentType:mime},customMetadata:{category:folder,originalName:clean(file.name,120),uploadedAt:new Date().toISOString()}});}catch(err){await releaseUploadReservation(env,bytes.byteLength);throw err;}return json({url:fileUrl(key,request),key,name:clean(file.name,120),size:file.size},201);}

 if(url.pathname==="/api/radio/chat"&&request.method==="GET"){
  await ensureTalentSchema(env);
  await env.DB.prepare("DELETE FROM radio_chat_messages WHERE created_at<?").bind(new Date(Date.now()-48*60*60*1000).toISOString()).run();
  const {results}=await env.DB.prepare("SELECT id,nickname,message,created_at FROM radio_chat_messages ORDER BY id DESC LIMIT 70").all();
  const online=await env.DB.prepare("SELECT COUNT(DISTINCT visitor_id) AS count FROM radio_chat_messages WHERE created_at>=?").bind(new Date(Date.now()-3*60*1000).toISOString()).first();
  return json({messages:(results||[]).reverse(),online:Number(online?.count)||0});
 }
 if(url.pathname==="/api/radio/chat"&&request.method==="POST"){
  await ensureTalentSchema(env);
  const d=await request.json(),nickname=clean(d.nickname,22),message=clean(d.message,320),visitorId=clean(d.visitor_id,80);
  if(!/^[a-zA-Z0-9-]{20,80}$/.test(visitorId)||nickname.length<1||message.length<1)return json({error:"Enter a display name and a message."},400);
  if(message.includes("http://")||message.includes("https://"))return json({error:"Links aren't allowed in listener chat."},400);
  const ip=request.headers.get("CF-Connecting-IP")||"",digest=ip?await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip)):null,ipHash=digest?Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join(""):"";
  const previous=await env.DB.prepare("SELECT created_at FROM radio_chat_messages WHERE visitor_id=? OR (?<>'' AND ip_hash=?) ORDER BY id DESC LIMIT 1").bind(visitorId,ipHash,ipHash).first();
  if(previous&&Date.now()-Date.parse(previous.created_at)<4000)return json({error:"Give the chat a few seconds between messages."},429);
  const created=new Date().toISOString();
  const result=await env.DB.prepare("INSERT INTO radio_chat_messages (nickname,message,visitor_id,ip_hash,created_at) VALUES (?,?,?,?,?)").bind(nickname,message,visitorId,ipHash||null,created).run();
  return json({ok:true,id:Number(result.meta?.last_row_id)||0,created_at:created},201);
 }
 if(url.pathname==="/api/talent/streams"&&request.method==="GET"){await ensureTalentSchema(env);const {results}=await env.DB.prepare("SELECT id,title,streamer,stream_url,created_at FROM talent_streams WHERE active=1 ORDER BY created_at DESC LIMIT 100").all();return json({streams:results||[]});}
 if(url.pathname==="/api/talent/streams"&&request.method==="POST"){await ensureTalentSchema(env);const d=await request.json(),title=clean(d.title,120),streamer=clean(d.streamer,100),streamUrl=clean(d.stream_url,500);let host="";try{host=new URL(streamUrl).hostname.toLowerCase();}catch(e){}const allowed=["youtube.com","www.youtube.com","youtu.be","www.youtube-nocookie.com","twitch.tv","www.twitch.tv","player.twitch.tv","vimeo.com","www.vimeo.com","player.vimeo.com","kick.com","www.kick.com"];if(!title||!streamer||!/^https:\/\//i.test(streamUrl)||!allowed.includes(host))return json({error:"Enter a title, streamer name and public YouTube, Twitch, Vimeo or Kick URL."},400);const id=crypto.randomUUID(),created=new Date().toISOString();await env.DB.prepare("INSERT INTO talent_streams (id,title,streamer,stream_url,created_at,active) VALUES (?,?,?,?,?,1)").bind(id,title,streamer,streamUrl,created).run();return json({ok:true,id},201);}
 if(url.pathname==="/api/talent/tracks"&&request.method==="GET"){await ensureTalentSchema(env);const {results}=await env.DB.prepare("SELECT id,artist,title,genre,public_url,play_count,created_at,up_votes,down_votes FROM talent_tracks ORDER BY created_at DESC LIMIT 500").all();return json({tracks:results||[]});}
 if(url.pathname==="/api/talent/tracks"&&request.method==="POST"){await ensureTalentSchema(env);const d=await request.json(),artist=clean(d.artist,100),title=clean(d.title,140),genre=clean(d.genre,60),publicUrl=clean(d.public_url,1000);if(!artist||!title||!/^https:\/\//.test(publicUrl)||!publicUrl.includes("/files/talent/")||new URL(publicUrl).origin!==url.origin)return json({error:"Track details or uploaded audio URL are invalid."},400);const id=crypto.randomUUID(),created=new Date().toISOString();await env.DB.prepare("INSERT INTO talent_tracks (id,artist,title,genre,public_url,play_count,created_at) VALUES (?,?,?,?,?,0,?)").bind(id,artist,title,genre||"Independent",publicUrl,created).run();return json({ok:true,id},201);}
 const voteMatch=url.pathname.match(/^\/api\/talent\/tracks\/([a-f0-9-]+)\/vote$/i);if(voteMatch&&request.method==="POST"){await ensureTalentSchema(env);const d=await request.json(),trackId=voteMatch[1],voterId=clean(d.voter_id,80),vote=clean(d.vote,8);if(!/^[a-zA-Z0-9-]{20,80}$/.test(voterId)||!["up","down"].includes(vote))return json({error:"Choose UP or DOWN to vote."},400);const track=await env.DB.prepare("SELECT id,public_url,up_votes,down_votes FROM talent_tracks WHERE id=?").bind(trackId).first();if(!track)return json({error:"This song is no longer available."},404);const previous=await env.DB.prepare("SELECT created_at FROM talent_votes WHERE track_id=? AND voter_id=? ORDER BY created_at DESC LIMIT 1").bind(trackId,voterId).first();if(previous&&Date.now()-Date.parse(previous.created_at)<86400000){const remaining=Math.ceil((86400000-(Date.now()-Date.parse(previous.created_at)))/60000);return json({error:"You already voted on this song. You can vote again in about "+remaining+" minutes."},429);}const now=new Date().toISOString();await env.DB.prepare("INSERT INTO talent_votes (id,track_id,voter_id,vote,created_at) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(),trackId,voterId,vote,now).run();if(vote==="up")await env.DB.prepare("UPDATE talent_tracks SET up_votes=up_votes+1,last_vote_at=? WHERE id=?").bind(now,trackId).run();else await env.DB.prepare("UPDATE talent_tracks SET down_votes=down_votes+1,last_vote_at=? WHERE id=?").bind(now,trackId).run();const counts=await env.DB.prepare("SELECT up_votes,down_votes FROM talent_tracks WHERE id=?").bind(trackId).first();if(Number(counts.down_votes)*5>Number(counts.up_votes)){await removeTalentTrack(env,track);return json({ok:true,deleted:true,up_votes:counts.up_votes,down_votes:counts.down_votes,message:"Song removed: DOWN votes exceeded 20% of UP votes."});}return json({ok:true,deleted:false,up_votes:counts.up_votes,down_votes:counts.down_votes,message:"Vote recorded. You can vote on this song again in 24 hours."});}
 const playMatch=url.pathname.match(/^\/api\/talent\/tracks\/([a-f0-9-]+)\/play$/i);if(playMatch&&request.method==="POST"){await env.DB.prepare("UPDATE talent_tracks SET play_count=play_count+1 WHERE id=?").bind(playMatch[1]).run();return json({ok:true});}
 if(url.pathname==="/api/reports"&&request.method==="POST"){const d=await request.json(),name=clean(d.name,100),contact=clean(d.contact,160),category=clean(d.category,50),location=clean(d.location,180),details=clean(d.details,6000),evidence=clean(d.evidence_url,1000);const categories=["Breaking news","Community","Public safety","Local business","Events","Correction","Other Rochester news"];if(!categories.includes(category)||!location||!details||contact.length>160||evidence&&!evidence.startsWith("https://"))return json({error:"Complete the report details and use a valid uploaded news-evidence file."},400);const id=crypto.randomUUID(),created=new Date().toISOString();await env.DB.prepare("INSERT INTO news_reports (id,name,contact,category,location,details,evidence_url,status,created_at) VALUES (?,?,?,?,?,?,?,'pending',?)").bind(id,name||null,contact||null,category,location,details,evidence||null,created).run();return json({ok:true,id,message:"Your report was received for newsroom review."},201);}
// Private flyer approval API. The admin token is stored only as a Worker secret.
 const flyerAdminPath=url.pathname;
 if(flyerAdminPath==="/api/admin/flyers"||flyerAdminPath.startsWith("/api/admin/flyers/")){
  if(!env.FLYER_ADMIN_TOKEN)return json({error:"Flyer admin is not configured. Add the FLYER_ADMIN_TOKEN Worker secret."},503);
  if(request.headers.get("Authorization")!=="Bearer "+env.FLYER_ADMIN_TOKEN)return json({error:"Unauthorized. Enter the private admin token."},401);
  if(flyerAdminPath==="/api/admin/flyers"&&request.method==="GET"){
   await ensureFlyerStreamSchema(env);
   const {results}=await env.DB.prepare("SELECT id,business_name,email,title,description,venue,start_at,end_at,event_url,stream_url,image_data,created_at FROM flyers WHERE status='pending' ORDER BY created_at ASC LIMIT 200").all();
   return json({flyers:results||[]});
  }
  const adminParts=flyerAdminPath.split("/");
  const adminId=adminParts[4]||"";
  const adminVerb=(adminParts[5]||"").toLowerCase();
  if(adminParts.length===6&&/^[a-f0-9-]+$/i.test(adminId)&&["approve","reject"].includes(adminVerb)&&request.method==="POST"){
   const nextStatus=adminVerb==="approve"?"paid":"removed";
   const result=await env.DB.prepare("UPDATE flyers SET status=? WHERE id=? AND status='pending'").bind(nextStatus,adminId).run();
   if(!result.meta||Number(result.meta.changes)!==1)return json({error:"This flyer is no longer pending. Refresh the queue."},409);
   return json({ok:true,status:adminVerb==="approve"?"paid":"rejected",flyer_id:adminId});
  }
  return json({error:"Method not allowed."},405);
 }
 if(url.pathname==="/api/events"&&request.method==="GET"){await ensureFlyerStreamSchema(env);const now=new Date().toISOString();const {results}=await env.DB.prepare("SELECT id,business_name,title,description,venue,start_at,end_at,event_url,stream_url,image_data FROM flyers WHERE status='paid' AND end_at>? ORDER BY start_at ASC LIMIT 500").bind(now).all();return json({events:results||[]});}
 if(url.pathname==="/api/checkout"&&request.method==="POST"){await ensureFlyerStreamSchema(env);const d=await request.json();const imageData=clean(d.image_data,1400000),business=clean(d.business_name,100),email=clean(d.email,160),title=clean(d.title,120),description=clean(d.description,1600),venue=clean(d.venue,180),eventUrl=clean(d.event_url,500),streamUrl=clean(d.stream_url,500),start=new Date(d.start_at),end=new Date(d.end_at);if(!business||!emailOk(email)||!title||!description||!venue||!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start<=new Date()||end<=start)return json({error:"Please complete all required fields and choose valid future event dates."},400);if(eventUrl&&!/^https:\/\//i.test(eventUrl))return json({error:"Event links must use HTTPS."},400);if(streamUrl){let streamHost="";try{streamHost=new URL(streamUrl).hostname.toLowerCase();}catch(e){}if(!/^https:\/\//i.test(streamUrl)||!(["youtube.com","www.youtube.com","youtu.be","www.youtube-nocookie.com","player.twitch.tv","twitch.tv","www.twitch.tv","vimeo.com","player.vimeo.com","kick.com","www.kick.com"].includes(streamHost)))return json({error:"Use a public YouTube, Twitch, Vimeo or Kick stream URL."},400);}if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(imageData)||imageData.length>1400000)return json({error:"A valid flyer image is required (PNG, JPG or WebP, maximum 1 MB)."},400);const storedImage=await saveDataUrl(env,imageData,"flyers",title+".flyer",request);const id=crypto.randomUUID(),now=new Date().toISOString();await env.DB.prepare("INSERT INTO flyers (id,business_name,email,title,description,venue,start_at,end_at,event_url,stream_url,image_data,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?, 'pending',?)").bind(id,business,email,title,description,venue,start.toISOString(),end.toISOString(),eventUrl||null,streamUrl||null,storedImage,now).run();return json({ok:true,payment_url:"https://cash.app/$TheJonahCorona",flyer_id:id,amount_usd:5,payment_method:"Cash App",message:"Flyer submitted. Complete the $5 Cash App payment, then the publisher will verify it manually before publication."},201);}


 if(url.pathname==="/api/classifieds"&&request.method==="GET"){
  const now=new Date().toISOString(),category=clean(url.searchParams.get("category"),30),q=clean(url.searchParams.get("q"),80);
  const allowed=["jobs","for-sale","lost-found","services","housing","community"];
  if(category&&!allowed.includes(category))return json({error:"Invalid category"},400);
  let sql="SELECT id,category,title,description,price,location,contact_name,contact_email,contact_phone,attachment_name,attachment_type,attachment_data,created_at,expires_at FROM classified_ads WHERE status='published' AND expires_at>?";
  const args=[now];if(category){sql+=" AND category=?";args.push(category);}
  if(q){sql+=" AND (title LIKE ? OR description LIKE ? OR location LIKE ?)";const term="%"+q.replace(/[%_]/g,"")+"%";args.push(term,term,term);}
  sql+=" ORDER BY created_at DESC LIMIT 200";
  const {results}=await env.DB.prepare(sql).bind(...args).all();return json({ads:results||[]});
 }
 if(url.pathname==="/api/classifieds"&&request.method==="POST"){
  const d=await request.json(),category=clean(d.category,30),title=clean(d.title,100),description=clean(d.description,1800),price=clean(d.price,50),location=clean(d.location,120),contactName=clean(d.contact_name,80),email=clean(d.contact_email,160),phone=clean(d.contact_phone,35),attachmentName=clean(d.attachment_name,120).replace(/[\\/]/g,"_"),attachmentType=clean(d.attachment_type,100),attachmentData=clean(d.attachment_data,1400000);
  if(clean(d.website,200))return json({ok:true});
  const allowed=["jobs","for-sale","lost-found","services","housing","community"];
  if(!allowed.includes(category)||!title||!description||!location||!contactName||(!email&&!phone)||email&&!emailOk(email))return json({error:"Complete the required fields and provide a valid email or phone number."},400);
  if(attachmentData){const imageTypes=["image/png","image/jpeg","image/webp"],documentTypes=["application/pdf","text/plain","application/vnd.openxmlformats-officedocument.wordprocessingml.document"],typesByCategory={jobs:["application/pdf","text/plain","application/vnd.openxmlformats-officedocument.wordprocessingml.document"],"for-sale":imageTypes,"lost-found":imageTypes,services:[...imageTypes,...documentTypes],housing:[...imageTypes,"application/pdf"],community:[...imageTypes,...documentTypes]},types=typesByCategory[category]||[];const pattern=/^data:(application\/pdf|image\/(png|jpeg|webp)|text\/plain|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[A-Za-z0-9+/=]+$/;if(!types.includes(attachmentType)||!pattern.test(attachmentData)||attachmentData.length>1400000||!attachmentName||!attachmentData.startsWith("data:"+attachmentType+";base64,"))return json({error:"Attachment must be a PDF, PNG, JPG, WebP, TXT or DOCX file no larger than 1 MB."},400);}const duration=Number(d.duration);if(![14,30,60].includes(duration))return json({error:"Choose a 14, 30 or 60 day listing duration."},400);
  const storedAttachment=attachmentData?await saveDataUrl(env,attachmentData,"classifieds/"+category,attachmentName,request):null;const id=crypto.randomUUID(),created=new Date(),expires=new Date(created.getTime()+duration*86400000);
  await env.DB.prepare("INSERT INTO classified_ads (id,category,title,description,price,location,contact_name,contact_email,contact_phone,attachment_name,attachment_type,attachment_data,status,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?,?)")
   .bind(id,category,title,description,price||null,location,contactName,email||null,phone||null,attachmentData?attachmentName:null,attachmentData?attachmentType:null,storedAttachment,created.toISOString(),expires.toISOString()).run();
  return json({ok:true,id,expires_at:expires.toISOString()},201);
 }
 return json({error:"Not found"},404);
 }catch(e){return json({error:e.message||"Unexpected server error"},e.status||500);}}};

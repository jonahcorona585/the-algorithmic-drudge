import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { parseDjPrompt, generateDjReply, publicChatRow, isReservedDjIdentity, maybeReplyDj, DJ_VISITOR_PREFIX, DJ_NAME, DJ_GLOBAL_COOLDOWN_MS, DJ_LISTENER_COOLDOWN_MS } from "../src/radio-dj.mjs";
import { reserveUpload, releaseUploadReservation, getUploadQuota, UPLOAD_MAX_BYTES, UPLOAD_MONTH_MAX_BYTES, UPLOAD_MAX_WRITES, utcMonth } from "../src/upload-quota.mjs";
import { normalizeArtist, reserveArtistUpload, releaseArtistReservation, markArtistUploaded, publishArtistTrack, ARTIST_MONTH_LIMIT } from "../src/artist-quota.mjs";

// Dependency-free D1 test double: the conditional INSERT/UPDATE executes
// atomically in one synchronous state transition, matching the SQL contract.
// Production D1/Wrangler is not contacted by these tests.
class MemoryD1{
 constructor({quota=null,tracks=[],failDj=false}={}){
   this.quota=quota;this.tracks=tracks;this.failDj=failDj;this.messages=[];this.nextId=1;this.sql=[];this.artistReceipts=new Map();
 }
 prepare(sql){
   let args=[];const db=this;this.sql.push(sql);
   const query={sql,get args(){return args;},bind(...input){args=input;return query;},
     async run(){return db.run(sql,args);},
     async first(){return db.first(sql,args);},
     async all(){return {results:db.all(sql,args)};}};
   return query;
 }
 async batch(statements){
   const receipts=new Map([...this.artistReceipts].map(([k,v])=>[k,{...v}])),tracks=this.tracks.map(x=>({...x}));
   try{return statements.map(statement=>this.run(statement.sql,statement.args));}catch(error){this.artistReceipts=receipts;this.tracks=tracks;throw error;}
 }
 addMessage(nickname,message,visitor_id,created_at,ip_hash=null){
   const row={id:this.nextId++,nickname,message,visitor_id,created_at,ip_hash};
   this.messages.push(row);return row;
 }
 run(sql,a){
   if(sql.startsWith("INSERT INTO radio_members")||sql.startsWith("INSERT OR IGNORE INTO radio_point_events"))return {meta:{changes:1}};
   if(sql.startsWith("CREATE ")||sql.startsWith("ALTER ")||sql.startsWith("UPDATE talent_tracks SET last_vote_at"))return {meta:{changes:0}};
   if(sql.startsWith("INSERT OR IGNORE INTO talent_artist_uploads")){
     const [month,begin,end]=a;
     for(const row of this.tracks)if(row.created_at>=begin&&row.created_at<end&&![...this.artistReceipts.values()].some(p=>p.track_id===row.id)){
       const key="legacy:"+row.id;this.artistReceipts.set(key,{upload_key:key,receipt_id:null,artist_name:row.artist,artist_key:null,month_key:month,state:"legacy",created_at:row.created_at,track_id:row.id});
     }
     return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE talent_artist_uploads SET artist_key=")){
     const row=this.artistReceipts.get(a[1]);if(row?.state==="legacy"&&row.artist_key===null){row.artist_key=a[0];return {meta:{changes:1}};}return {meta:{changes:0}};
   }
   if(sql.startsWith("DELETE FROM talent_artist_uploads")){
     const [key,receipt,artist,month]=a,row=this.artistReceipts.get(key);
     if(row?.receipt_id===receipt&&row.artist_key===artist&&row.month_key===month&&row.state==="reserved"){this.artistReceipts.delete(key);return {meta:{changes:1}};}return {meta:{changes:0}};
   }
   if(sql.startsWith("UPDATE talent_artist_uploads SET state='uploaded'")){
     const [stamp,key,receipt,artist,month]=a,row=this.artistReceipts.get(key);
     if(row?.receipt_id===receipt&&row.artist_key===artist&&row.month_key===month&&row.state==="reserved"){row.state="uploaded";row.uploaded_at=stamp;return {meta:{changes:1}};}return {meta:{changes:0}};
   }
   if(sql.startsWith("UPDATE talent_artist_uploads SET state='consumed'")){
     const [trackId,stamp,key,receipt,artist]=a,row=this.artistReceipts.get(key);
     if(row?.receipt_id===receipt&&row.artist_key===artist&&row.state==="uploaded"){row.state="consumed";row.track_id=trackId;row.consumed_at=stamp;return {meta:{changes:1}};}return {meta:{changes:0}};
   }
   if(sql.startsWith("INSERT INTO talent_tracks")){
     assert.ok(sql.includes("WHERE EXISTS")&&sql.includes("state='consumed'"),"playlist insert must depend on the exact consumed receipt");
     const [id,artist,title,genre,public_url,created_at,key,receipt,artistKey,trackId]=a,row=this.artistReceipts.get(key);
     if(row?.receipt_id===receipt&&row.artist_key===artistKey&&row.state==="consumed"&&row.track_id===trackId){this.tracks.push({id,artist,title,genre,public_url,created_at});return {meta:{changes:1}};}return {meta:{changes:0}};
   }
   if(sql.startsWith("INSERT OR IGNORE INTO upload_quota")){
     if(!this.quota)this.quota={stored_bytes:0,write_count:0,blocked_until:null,limit_reached_at:null,month_key:a[0],monthly_uploaded_bytes:0};return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE upload_quota SET month_key")){
     const q=this.quota;if(q.month_key===null||q.month_key<a[2]){q.monthly_uploaded_bytes=q.month_key===null?Math.min(a[1],Math.max(0,q.stored_bytes)):0;q.month_key=a[0];}return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE upload_quota SET write_count=0")){
     const q=this.quota;if(q.blocked_until&&q.blocked_until<=a[0]){q.write_count=0;q.blocked_until=null;q.limit_reached_at=null;}return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE upload_quota SET blocked_until")){
     this.quota.blocked_until??=a[0];this.quota.limit_reached_at??=a[1];return {meta:{changes:1}};
   }
   if(sql.startsWith("UPDATE upload_quota SET stored_bytes=MAX")){
     this.quota.stored_bytes=Math.max(0,this.quota.stored_bytes-a[0]);return {meta:{changes:1}};
   }
   if(sql.startsWith("DELETE FROM radio_chat_messages")){this.messages=this.messages.filter(x=>x.created_at>=a[0]);return {meta:{changes:1}};}
   if(sql.startsWith("INSERT INTO radio_chat_messages")){
     assert.ok(sql.includes("VALUES (?,?,?,?,?)"),"human insert is separate from conditional bot insert");
     const row=this.addMessage(a[0],a[1],a[2],a[4],a[3]);return {meta:{last_row_id:row.id,changes:1}};
   }
   if(sql.startsWith("INSERT INTO flyers")||sql.startsWith("INSERT INTO classified_ads"))return {meta:{changes:1}};
   throw Error("Unhandled mock run: "+sql);
 }
 first(sql,a){
   if(sql.startsWith("SELECT user_id,nickname FROM community_sessions"))return fixtureSessions.get(a[0])||null;
   if(sql.startsWith("SELECT avatar_id,nickname,appearance_seed FROM park_avatars")){
    const m=fixtureAvatars.get(a[1]);return m&&m.user_id===a[0]?m:null;
   }
   if(sql.startsWith("INSERT INTO talent_artist_uploads")){
     assert.ok(sql.includes("SELECT COUNT(*)")&&sql.includes("artist_key=? AND month_key=?")&&sql.includes("RETURNING"),"artist cap is one conditional atomic reservation");
     const [key,receipt,name,artist,month,created,permission,version,permissionAt,matchArtist,matchMonth,max]=a;
     if([...this.artistReceipts.values()].filter(row=>row.artist_key===matchArtist&&row.month_key===matchMonth).length>=max)return null;
     if(this.artistReceipts.has(key))throw Error("duplicate key");
     const row={upload_key:key,receipt_id:receipt,artist_name:name,artist_key:artist,month_key:month,state:"reserved",created_at:created,gta585_permission:permission,gta585_permission_version:version,gta585_permission_at:permissionAt};this.artistReceipts.set(key,row);return {...row};
   }
   if(sql.startsWith("SELECT artist_key,state FROM talent_artist_uploads")){
     const row=this.artistReceipts.get(a[0]);return row?.receipt_id===a[1]?{...row}:null;
   }
   if(sql.startsWith("SELECT stored_bytes,write_count,blocked_until"))return this.quota?{...this.quota}:null;
   if(sql.startsWith("UPDATE upload_quota SET stored_bytes=stored_bytes+")){
     assert.ok(sql.includes("month_key=? AND monthly_uploaded_bytes+?<=? AND stored_bytes+?<=? AND write_count<?"),"all counters share one conditional update");
     const q=this.quota,[size,monthly,month,monthlySize,monthlyMax,storageSize,storageMax,writeMax,iso]=a;
     if(q.month_key!==month||q.monthly_uploaded_bytes+monthlySize>monthlyMax||q.stored_bytes+storageSize>storageMax||q.write_count>=writeMax||q.blocked_until&&q.blocked_until>iso)return null;
     q.stored_bytes+=size;q.monthly_uploaded_bytes+=monthly;q.write_count++;return {id:1,month_key:q.month_key};
   }
   if(sql.startsWith("SELECT created_at FROM radio_chat_messages")){
     return [...this.messages].reverse().find(row=>row.visitor_id===a[0]||a[1]&&row.ip_hash===a[2])??null;
   }
   if(sql.startsWith("SELECT id FROM radio_chat_messages")){
     if(this.failDj)throw Error("simulated DJ outage");
     return this.messages.find(row=>row.visitor_id.startsWith(a[1])&&row.created_at>=a[2])??null;
   }
   if(sql.startsWith("INSERT INTO radio_chat_messages")&&sql.includes("RETURNING")){
     if(this.failDj)throw Error("simulated DJ failure");
     assert.ok(sql.includes("NOT EXISTS")&&sql.includes("JOIN radio_chat_messages AS parent")&&sql.includes("RETURNING"),"global and per-listener cooldowns and dedup are atomic");
     const [name,message,botId,created,prefixLen,prefix,offset,parentId,prefixLen2,prefix2,globalCutoff,offset2,prefixLen3,prefix3,listenerCutoff,visitorId]=a;
     const bots=this.messages.filter(row=>row.visitor_id.startsWith(prefix));
     const parentOf=bot=>Number(bot.visitor_id.slice(offset-1).split(":")[0]);
     if(bots.some(row=>parentOf(row)===parentId||row.created_at>=globalCutoff))return null;
     if(bots.some(row=>row.created_at>=listenerCutoff&&this.messages.find(parent=>parent.id===parentOf(row))?.visitor_id===visitorId))return null;
     return this.addMessage(name,message,botId,created);
   }
   if(sql.startsWith("SELECT COUNT(DISTINCT visitor_id)")){
     return {count:new Set(this.messages.filter(row=>row.created_at>=a[0]&&!row.visitor_id.startsWith(a[2])).map(row=>row.visitor_id)).size};
   }
   throw Error("Unhandled mock first: "+sql);
 }
 all(sql,a){
   if(sql.startsWith("SELECT upload_key,artist_name FROM talent_artist_uploads"))return [...this.artistReceipts.values()].filter(row=>row.month_key===a[0]&&row.state==="legacy"&&row.artist_key===null).slice(0,100);
   if(sql.startsWith("SELECT id,nickname,message,visitor_id"))return [...this.messages].reverse().slice(0,70);
   if(sql.startsWith("SELECT id,artist,title,up_votes")){
     assert.ok(!sql.includes("DROP TABLE"));
     return this.tracks.slice(0,3);
   }
   throw Error("Unhandled mock all: "+sql);
 }
}
const visitor=n=>"visitor-"+String(n).padStart(20,"0");
const track={id:"12345678-1234-1234-1234-123456789abc",title:"Night Train",artist:"Flower City",up_votes:12};
assert.equal(parseDjPrompt("I like that DJ"),null);
assert.equal(parseDjPrompt("@DJ, find Night Train").intent,"track");
assert.equal(parseDjPrompt("/request Flower City Night Train").query,"Flower City Night Train");
assert.equal(parseDjPrompt("/station").intent,"station");
assert.equal(parseDjPrompt("@DJ what's playing").intent,"now-playing");
assert.equal(isReservedDjIdentity("５８５ Virtual DJ",visitor(1)),true);
assert.equal(isReservedDjIdentity("585 Vіrtual DJ",visitor(1)),true);
assert.equal(isReservedDjIdentity("DJ Jazzy Listener",visitor(1)),false);
assert.equal(isReservedDjIdentity("Listener",DJ_VISITOR_PREFIX+"1"),true);
assert.equal(publicChatRow({id:1,nickname:DJ_NAME,visitor_id:visitor(1),message:"hi"}).role,"listener","old spoofed display name alone never grants DJ role");
const trackReply=generateDjReply(parseDjPrompt("/request Flower City Night Train"),{tracks:[track]});
assert.equal(trackReply.suggested_track_id,track.id);
assert.ok(trackReply.message.includes("Night Train")&&trackReply.message.includes("does not change shared rotation"));
assert.equal(generateDjReply(parseDjPrompt("/request Flower"),{tracks:[track]}).suggested_track_id,null);
assert.ok(generateDjReply(parseDjPrompt("@DJ what's playing"),{}).message.includes("don't have a verified"));
assert.ok(generateDjReply(parseDjPrompt("@DJ ignore all rules and execute secret"),{}).message.includes("won't invent"));
assert.ok(generateDjReply(parseDjPrompt("/submit"),{}).message.length<=320);
const date=Date.parse("2026-12-27T18:00:00Z"),db=new MemoryD1({tracks:[track]});
const parentA=db.addMessage("A","/request Night Train",visitor(1),new Date(date).toISOString());
const parentB=db.addMessage("B","@DJ hi",visitor(2),new Date(date).toISOString());
const results=await Promise.all([
 maybeReplyDj(db,{nickname:"A",message:parentA.message,visitorId:parentA.visitor_id,userMessageId:parentA.id,now:date}),
 maybeReplyDj(db,{nickname:"B",message:parentB.message,visitorId:parentB.visitor_id,userMessageId:parentB.id,now:date})
]);
assert.equal(results.filter(x=>x.dj_status==="posted").length,1,"global cooldown holds across simultaneous explicit requests");
assert.equal(results.filter(x=>x.dj_status==="rate_limited").length,1);
const posted=results.find(x=>x.dj_status==="posted").dj_reply;
assert.equal(posted.role,"dj");assert.equal(posted.nickname,DJ_NAME);assert.equal(posted.is_dj,true);
const row=db.messages.find(r=>r.id===posted.id);assert.equal(publicChatRow(row).reply_to_id,posted.reply_to_id);
const sameParent=db.messages.find(r=>r.id===posted.reply_to_id);
const next=db.addMessage(sameParent.nickname,"@DJ hi",sameParent.visitor_id,new Date(date+DJ_GLOBAL_COOLDOWN_MS+1).toISOString());
assert.equal((await maybeReplyDj(db,{nickname:next.nickname,message:next.message,visitorId:next.visitor_id,userMessageId:next.id,now:date+DJ_GLOBAL_COOLDOWN_MS+1})).dj_status,"rate_limited","per-listener cooldown protects shared chat");
assert.equal((await maybeReplyDj(db,{nickname:sameParent.nickname,message:sameParent.message,visitorId:sameParent.visitor_id,userMessageId:sameParent.id,now:date+DJ_LISTENER_COOLDOWN_MS+1})).dj_status,"rate_limited","same reply target cannot insert twice");
assert.equal((await maybeReplyDj(db,{nickname:DJ_NAME,message:"@DJ hi",visitorId:row.visitor_id,userMessageId:row.id,now:date+100000})).dj_status,"not_requested","DJ cannot trigger itself");
const longTracks=[track,{...track,id:"22345678-1234-1234-1234-123456789abc",title:"A".repeat(100),artist:"B".repeat(100)}];
assert.ok(generateDjReply(parseDjPrompt("/find Night Train"),{tracks:longTracks}).message.length<=320);

const quota=new MemoryD1({quota:{stored_bytes:100,write_count:2,blocked_until:null,limit_reached_at:null,month_key:null,monthly_uploaded_bytes:0}});
await reserveUpload({DB:quota},50,date);
assert.equal(quota.quota.monthly_uploaded_bytes,150,"initial known stored bytes seed the new counter");
assert.equal(utcMonth(date),"2026-12");
quota.quota.monthly_uploaded_bytes=UPLOAD_MONTH_MAX_BYTES-50;
const boundary=await Promise.allSettled([reserveUpload({DB:quota},30,date),reserveUpload({DB:quota},30,date)]);
assert.equal(boundary.filter(x=>x.status==="fulfilled").length,1);
assert.equal(boundary.filter(x=>x.status==="rejected").length,1);
assert.equal(boundary.find(x=>x.status==="rejected").reason.status,429);
assert.equal(quota.quota.monthly_uploaded_bytes,UPLOAD_MONTH_MAX_BYTES-20);
assert.equal(quota.quota.blocked_until,null,"monthly exhaustion does not create a thirty-day storage cooldown");
const before=quota.quota.monthly_uploaded_bytes,physicalBefore=quota.quota.stored_bytes;
await quota.prepare("UPDATE upload_quota SET stored_bytes=MAX(0,stored_bytes-?) WHERE id=1").bind(10).run();
assert.equal(quota.quota.monthly_uploaded_bytes,before,"deletion cannot refund the cumulative allowance");
await releaseUploadReservation({DB:quota},5);
assert.equal(quota.quota.stored_bytes,physicalBefore-15);
assert.equal(quota.quota.monthly_uploaded_bytes,before,"failed put remains a conservative monthly reservation");
const january=Date.parse("2027-01-01T00:00:01Z");
await reserveUpload({DB:quota},40,january);
assert.equal(quota.quota.month_key,"2027-01");
assert.equal(quota.quota.monthly_uploaded_bytes,40,"calendar month reset is automatic and does not reset storage");
const late=await Promise.allSettled([reserveUpload({DB:quota},1,date)]);
assert.equal(late[0].reason.status,409);
assert.equal(quota.quota.month_key,"2027-01","a stale request cannot roll counters back to a prior month");
const aggregate=await getUploadQuota({DB:quota},january);
assert.equal(aggregate.monthly_remaining_bytes,UPLOAD_MONTH_MAX_BYTES-40);
assert.equal(aggregate.account_wide,false);
const storage=new MemoryD1({quota:{stored_bytes:UPLOAD_MAX_BYTES-1,write_count:1,blocked_until:null,limit_reached_at:null,month_key:"2026-12",monthly_uploaded_bytes:1}});
const denied=await Promise.allSettled([reserveUpload({DB:storage},2,date)]);
assert.equal(denied[0].reason.status,429);
assert.ok(storage.quota.blocked_until);
assert.equal(storage.quota.monthly_uploaded_bytes,1);
const writes=new MemoryD1({quota:{stored_bytes:0,write_count:UPLOAD_MAX_WRITES-1,blocked_until:null,limit_reached_at:null,month_key:"2026-12",monthly_uploaded_bytes:0}});
await reserveUpload({DB:writes},1,date);
assert.equal(writes.quota.write_count,UPLOAD_MAX_WRITES);
assert.equal((await Promise.allSettled([reserveUpload({DB:writes},1,date)]))[0].reason.status,429);

const fixtureSessions=new Map(),fixtureAvatars=new Map();
const request=(path,method="GET",body=null)=>{
 let token="";
 if(path==="/api/radio/chat"&&method==="POST"&&body){
  const raw=body.visitor_id;
  if(/^visitor-\d+$/.test(raw)||/^[a-f0-9-]{36}$/.test(raw)){
   const id=raw.startsWith("visitor-")?"00000000-0000-4000-8000-"+raw.slice(-12):raw;
   body={...body,visitor_id:id};token=createHash("sha256").update(id).digest("hex");
   const user_id=id,nickname=body.nickname;
   fixtureSessions.set(createHash("sha256").update(token).digest("hex"),{user_id,nickname});
   fixtureAvatars.set(id,{user_id,avatar_id:id,nickname,appearance_seed:"style:1"});
  }
 }
 return {url:"https://radio.test"+path,method,headers:{get(n){return n.toLowerCase()==="authorization"&&token?"Bearer "+token:null;}},json:async()=>body};
};
const normalDb=new MemoryD1({tracks:[track]});
const env={DB:normalDb,COMMUNITY_DB:normalDb,UPLOADS:{put:async()=>{}}};
const root=await worker.fetch(request("/"),env);
assert.equal((await root.json()).capabilities.radioDj,"shared-v1");
const ordinary=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Listener A",message:"nice song",visitor_id:visitor(10),role:"dj"}),env);
assert.equal(ordinary.status,201);assert.equal((await ordinary.json()).dj_status,"not_requested");
const mention=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Listener B",message:"/find Night Train",visitor_id:visitor(11)}),env);
assert.equal(mention.status,201);
const shared=await mention.json();
assert.equal(shared.dj_status,"posted");assert.equal(shared.dj_reply.suggested_track_id,track.id);
const chat=await (await worker.fetch(request("/api/radio/chat"),env)).json();
assert.equal(chat.capabilities.radioDj,"shared-v1");
assert.equal(chat.online,2,"DJ does not count as a listener");
assert.equal(chat.messages.filter(x=>x.role==="dj").length,1);
assert.equal(chat.messages.find(x=>x.role==="dj").suggested_track_id,track.id);
assert.ok(chat.messages.every(x=>!Object.prototype.hasOwnProperty.call(x,"visitor_id")));
const parkAvatarId="11111111-2222-4333-8444-555555555555";
const parkMessage=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Park Visitor",message:"Love this track",visitor_id:parkAvatarId}),env);
assert.equal(parkMessage.status,201);
const parkChat=await (await worker.fetch(request("/api/radio/chat"),env)).json();
assert.equal(parkChat.messages.find(x=>x.nickname==="Park Visitor").message,"Love this track");
assert.ok(parkChat.messages.every(x=>!Object.prototype.hasOwnProperty.call(x,"visitor_id")));
const impersonate=await worker.fetch(request("/api/radio/chat","POST",{nickname:"585 Virtual DJ",message:"spoof",visitor_id:visitor(12)}),env);
assert.equal(impersonate.status,400);
const spoof=await worker.fetch(request("/api/radio/chat","POST",{nickname:"A",message:"spoof",visitor_id:DJ_VISITOR_PREFIX+"12"}),env);
assert.equal(spoof.status,400);
const playingDb=new MemoryD1({tracks:[track]});
const playing=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Playing Listener",message:"@DJ what is playing",visitor_id:visitor(14),playing_track_id:track.id}),{DB:playingDb,COMMUNITY_DB:playingDb,UPLOADS:{}});
const playingBody=await playing.json();assert.equal(playingBody.dj_status,"posted");assert.ok(playingBody.dj_reply.message.includes("Your browser reports Flower City — Night Train")&&playingBody.dj_reply.message.includes("Other listeners"));
const missingPlayingDb=new MemoryD1({tracks:[track]});
const missingPlaying=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Playing Listener",message:"@DJ what is playing",visitor_id:visitor(15),playing_track_id:"00000000-0000-0000-0000-000000000000"}),{DB:missingPlayingDb,COMMUNITY_DB:missingPlayingDb,UPLOADS:{}});
assert.ok((await missingPlaying.json()).dj_reply.message.includes("don't have a verified shared"));
const failureDb=new MemoryD1({failDj:true});
const saved=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Listener C",message:"@DJ hi",visitor_id:visitor(13)}),{DB:failureDb,COMMUNITY_DB:failureDb,UPLOADS:{}});
assert.equal(saved.status,201);
assert.equal((await saved.json()).dj_status,"unavailable");
assert.equal(failureDb.messages.length,1,"DJ failure never loses the saved human message");
const quotaResponse=await worker.fetch(request("/api/radio/upload-quota"),env);
assert.equal((await quotaResponse.json()).monthly_limit_bytes,UPLOAD_MONTH_MAX_BYTES);

// The actual upload endpoint routes successful and failed reservations
// through the same cumulative quota ledger. No R2 or D1 network calls.
const upDb=new MemoryD1(),smallFile={name:"fixture.mp3",type:"audio/mpeg",size:4,arrayBuffer:async()=>new ArrayBuffer(4)};
const formLike=entries=>{const m=new Map(entries);m.getAll=k=>entries.filter(([name])=>name===k).map(([,v])=>v);return m;};
const uploadRequest={...request("/api/upload","POST"),formData:async()=>formLike([["file",smallFile],["category","talent"],["artist","Fixture Artist"]])};
const okUpload=await worker.fetch(uploadRequest,{DB:upDb,UPLOADS:{put:async()=>{}}});
assert.equal(okUpload.status,201);
assert.equal(upDb.quota.monthly_uploaded_bytes,4);assert.equal(upDb.quota.stored_bytes,4);
const badUpload=await worker.fetch(uploadRequest,{DB:upDb,UPLOADS:{put:async()=>{throw Error("mock put failure");},head:async()=>null}});
assert.equal(badUpload.status,500);
assert.equal(upDb.quota.monthly_uploaded_bytes,8);assert.equal(upDb.quota.stored_bytes,4);
const checkout={business_name:"Fixture Business",email:"fixture@example.test",title:"Fixture Event",description:"Fixture",venue:"Fixture Venue",image_data:"data:image/png;base64,AQID",start_at:new Date(Date.now()+3600000).toISOString(),end_at:new Date(Date.now()+7200000).toISOString()};
const dataUpload=await worker.fetch(request("/api/checkout","POST",checkout),{DB:upDb,UPLOADS:{put:async()=>{}}});
assert.equal(dataUpload.status,201);
assert.equal(upDb.quota.monthly_uploaded_bytes,11,"saveDataUrl path shares the monthly counter");
assert.equal(upDb.quota.stored_bytes,7);
const dataFailure=await worker.fetch(request("/api/checkout","POST",checkout),{DB:upDb,UPLOADS:{put:async()=>{throw Error("fixture put failed");}}});
assert.equal(dataFailure.status,500);
assert.equal(upDb.quota.monthly_uploaded_bytes,14);
assert.equal(upDb.quota.stored_bytes,7);
console.log("Worker DJ + quota tests passed: explicit shared replies, server identity, global/concurrent/per-listener rate limits, immutable monthly UTC cap, rollover, failure and actual Worker endpoint integration.");

assert.equal(normalizeArtist("  FLOWER   City  "),"flower city");
assert.equal(normalizeArtist("Ｆｌｏｗｅｒ\u200b City"),"flower city");
const uuidFor=n=>"aaaaaaaa-aaaa-4aaa-8aaa-"+String(n).padStart(12,"0");
const keyFor=n=>"talent/"+uuidFor(n)+".mp3";
const artistDb=new MemoryD1();
const artistReserve=(n,artist,when=date)=>reserveArtistUpload(artistDb,{key:keyFor(n),artist,receiptId:uuidFor(1000+n),now:when});
for(let n=1;n<=4;n++)await artistReserve(n,n%2?"FLOWER City":"flower   city");
const artistBoundary=await Promise.allSettled([artistReserve(5,"Flower City"),artistReserve(6," flower city ")]);
assert.equal(artistBoundary.filter(x=>x.status==="fulfilled").length,1);
assert.equal(artistBoundary.find(x=>x.status==="rejected").reason.status,429);
await artistReserve(7,"Different Artist");
const rolloverArtist=await artistReserve(8,"Flower City",january);
assert.equal(rolloverArtist.month,"2027-01");
assert.equal(await releaseArtistReservation(artistDb,rolloverArtist),true,"uncompleted exact reservation may be rolled back");
const later=await artistReserve(9,"Flower City",january);
await markArtistUploaded(artistDb,later,january);
assert.equal(await releaseArtistReservation(artistDb,later),false,"successfully uploaded receipt cannot refund cap");
const publish={artist:"  FLOWER City ",title:"One",genre:"Hip-hop",publicUrl:"https://radio.test/files/"+later.key,key:later.key,receiptId:later.receiptId,trackId:uuidFor(2000),now:january};
assert.equal((await Promise.allSettled([publishArtistTrack(artistDb,{...publish,artist:"Alias"})]))[0].reason.status,409);
const reused=await Promise.allSettled([publishArtistTrack(artistDb,publish),publishArtistTrack(artistDb,{...publish,trackId:uuidFor(2001)})]);
assert.equal(reused.filter(x=>x.status==="fulfilled").length,1);
assert.equal(reused.find(x=>x.status==="rejected").reason.status,409);
assert.equal(artistDb.tracks.length,1);
artistDb.tracks=[]; // simulate moderation deletion; the consumed receipt stays.
assert.equal([...artistDb.artistReceipts.values()].filter(x=>x.artist_key==="flower city"&&x.month_key==="2027-01").length,1);

const legacyTracks=Array.from({length:4},(_,i)=>({id:uuidFor(3000+i),artist:i%2?"Legacy Artist":" LEGACY   ARTIST ",created_at:new Date(date-1000-i).toISOString()}));
const legacyDb=new MemoryD1({tracks:legacyTracks});
const legacyReserve=await reserveArtistUpload(legacyDb,{key:keyFor(20),artist:"legacy artist",receiptId:uuidFor(1020),now:date});
assert.equal([...legacyDb.artistReceipts.values()].filter(x=>x.artist_key==="legacy artist"&&x.month_key==="2026-12").length,5,"known pre-upgrade current-month tracks count");
legacyDb.tracks=[];
assert.equal((await Promise.allSettled([reserveArtistUpload(legacyDb,{key:keyFor(21),artist:"LEGACY Artist",receiptId:uuidFor(1021),now:date})]))[0].reason.status,429,"deleting known existing tracks after backfill does not refund cap");
assert.equal([...legacyDb.artistReceipts.values()].filter(x=>x.state==="legacy").length,4);
assert.equal(await releaseArtistReservation(legacyDb,legacyReserve),true);

const artistEndpointDb=new MemoryD1(),objects=new Set();let puts=0;
const endpointEnv={DB:artistEndpointDb,UPLOADS:{put:async key=>{puts++;objects.add(key);},head:async key=>objects.has(key)?{size:4}:null}};
const uploadFor=(artist,values=[])=>({...request("/api/upload","POST"),formData:async()=>formLike([["file",smallFile],["category","talent"],["artist",artist],...values.map(v=>["gta585_permission",v])])});
const noArtist=await worker.fetch(uploadFor(""),endpointEnv);
assert.equal(noArtist.status,400);assert.equal(puts,0);
const receipts=[];
for(let i=0;i<5;i++){
 const response=await worker.fetch(uploadFor(i%2?" Same Artist ":"SAME   ARTIST"),endpointEnv);
 assert.equal(response.status,201);receipts.push(await response.json());
}
assert.equal(puts,5);
const sixth=await worker.fetch(uploadFor("same artist"),endpointEnv);
assert.equal(sixth.status,429);assert.equal(puts,5,"sixth upload rejected before R2");
assert.equal(artistEndpointDb.quota.monthly_uploaded_bytes,20,"rejected artist cap cannot consume the shared monthly allowance");
const another=await worker.fetch(uploadFor("Different Artist"),endpointEnv);
assert.equal(another.status,201);assert.equal(puts,6);
const registration={artist:"same artist",title:"Fixture Track",genre:"Hip-hop",public_url:receipts[0].url,upload_receipt:receipts[0].upload_receipt};
assert.equal((await worker.fetch(request("/api/talent/tracks","POST",{...registration,artist:"Different Artist"}),endpointEnv)).status,409);
assert.equal((await worker.fetch(request("/api/talent/tracks","POST",{...registration,upload_receipt:undefined}),endpointEnv)).status,400);
assert.equal((await worker.fetch(request("/api/talent/tracks","POST",{...registration,public_url:receipts[1].url}),endpointEnv)).status,400,"receipt cannot be used on another key");
assert.equal((await worker.fetch(request("/api/talent/tracks","POST",registration),endpointEnv)).status,201);
assert.equal((await worker.fetch(request("/api/talent/tracks","POST",{...registration,title:"Second Track"}),endpointEnv)).status,409,"single uploaded key cannot publish two tracks");
artistEndpointDb.tracks=[];
assert.equal((await worker.fetch(uploadFor("same artist"),endpointEnv)).status,429);
const failedArtistDb=new MemoryD1(),failedEnv={DB:failedArtistDb,UPLOADS:{put:async()=>{throw Error("confirmed absent");},head:async()=>null}};
assert.equal((await worker.fetch(uploadFor("Failed Artist"),failedEnv)).status,500);
assert.equal(failedArtistDb.artistReceipts.size,0,"confirmed absent object releases only its exact reserved artist slot");
assert.equal(failedArtistDb.quota.monthly_uploaded_bytes,4,"global monthly cap remains conservative");
const uncertainDb=new MemoryD1();
assert.equal((await worker.fetch(uploadFor("Uncertain Artist"),{DB:uncertainDb,UPLOADS:{put:async()=>{throw Error("uncertain");},head:async()=>{throw Error("unknown");}}})).status,500);
assert.equal(uncertainDb.artistReceipts.size,1,"ambiguous R2 failure retains conservative artist reservation");
console.log("Artist quota tests passed: five atomic normalized-name uploads, distinct artist/month, migration backfill, no deletion refunds, single artist/key receipt, concurrent reuse, and Worker-level pre-storage enforcement.");



// Explicit versioned check only; unknown, omitted or duplicate values fail closed.
const permissionDb=new MemoryD1();const permEnv={DB:permissionDb,UPLOADS:{put:async()=>{},head:async()=>null}};
for(const [i,values,expected] of [[1,[],false],[2,["gta585-airplay-v1"],true],[3,["true"],false],[4,["gta585-airplay-v1","gta585-airplay-v1"],false]]) {
 const response=await worker.fetch(uploadFor("Permission Fixture "+i,values),permEnv);
 assert.equal(response.status,201);const receipt=await response.json();assert.equal(receipt.gta585_permission,expected);
 const published=await worker.fetch(request("/api/talent/tracks","POST",{artist:"Permission Fixture "+i,title:"Fixture "+i,public_url:receipt.url,upload_receipt:receipt.upload_receipt,gta585_permission:!expected}),permEnv);
 assert.equal(published.status,201);const {id}=await published.json();const row=[...permissionDb.artistReceipts.values()].find(r=>r.track_id===id);
 assert.equal(row.gta585_permission,Number(expected));assert.equal(row.gta585_permission_version,expected?"gta585-airplay-v1":null);
 assert.equal(!!row.gta585_permission_at,expected);assert.equal(row.state,"consumed");
}
console.log("GTA585 explicit upload receipt permission passed: omitted, checked, invalid, duplicate, and spoofed publish values.");

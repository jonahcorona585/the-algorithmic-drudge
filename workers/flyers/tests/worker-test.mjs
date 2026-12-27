import assert from "node:assert/strict";
import worker from "../src/index.js";
import { parseDjPrompt, generateDjReply, publicChatRow, isReservedDjIdentity, maybeReplyDj, DJ_VISITOR_PREFIX, DJ_NAME, DJ_GLOBAL_COOLDOWN_MS, DJ_LISTENER_COOLDOWN_MS } from "../src/radio-dj.mjs";
import { reserveUpload, releaseUploadReservation, getUploadQuota, UPLOAD_MAX_BYTES, UPLOAD_MONTH_MAX_BYTES, UPLOAD_MAX_WRITES, utcMonth } from "../src/upload-quota.mjs";

// Dependency-free D1 test double: the conditional INSERT/UPDATE executes
// atomically in one synchronous state transition, matching the SQL contract.
// Production D1/Wrangler is not contacted by these tests.
class MemoryD1{
 constructor({quota=null,tracks=[],failDj=false}={}){
   this.quota=quota;this.tracks=tracks;this.failDj=failDj;this.messages=[];this.nextId=1;this.sql=[];
 }
 prepare(sql){
   let args=[];const db=this;this.sql.push(sql);
   const query={bind(...input){args=input;return query;},
     async run(){return db.run(sql,args);},
     async first(){return db.first(sql,args);},
     async all(){return {results:db.all(sql,args)};}};
   return query;
 }
 addMessage(nickname,message,visitor_id,created_at,ip_hash=null){
   const row={id:this.nextId++,nickname,message,visitor_id,created_at,ip_hash};
   this.messages.push(row);return row;
 }
 run(sql,a){
   if(sql.startsWith("CREATE ")||sql.startsWith("ALTER ")||sql.startsWith("UPDATE talent_tracks SET last_vote_at"))return {meta:{changes:0}};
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

const request=(path,method="GET",body=null)=>({url:"https://radio.test"+path,method,headers:{get(){return null;}},json:async()=>body});
const normalDb=new MemoryD1({tracks:[track]});
const env={DB:normalDb,UPLOADS:{put:async()=>{}}};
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
const impersonate=await worker.fetch(request("/api/radio/chat","POST",{nickname:"585 Virtual DJ",message:"spoof",visitor_id:visitor(12)}),env);
assert.equal(impersonate.status,400);
const spoof=await worker.fetch(request("/api/radio/chat","POST",{nickname:"A",message:"spoof",visitor_id:DJ_VISITOR_PREFIX+"12"}),env);
assert.equal(spoof.status,400);
const playingDb=new MemoryD1({tracks:[track]});
const playing=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Playing Listener",message:"@DJ what is playing",visitor_id:visitor(14),playing_track_id:track.id}),{DB:playingDb,UPLOADS:{}});
const playingBody=await playing.json();assert.equal(playingBody.dj_status,"posted");assert.ok(playingBody.dj_reply.message.includes("Your browser reports Flower City — Night Train")&&playingBody.dj_reply.message.includes("Other listeners"));
const missingPlayingDb=new MemoryD1({tracks:[track]});
const missingPlaying=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Playing Listener",message:"@DJ what is playing",visitor_id:visitor(15),playing_track_id:"00000000-0000-0000-0000-000000000000"}),{DB:missingPlayingDb,UPLOADS:{}});
assert.ok((await missingPlaying.json()).dj_reply.message.includes("don't have a verified shared"));
const failureDb=new MemoryD1({failDj:true});
const saved=await worker.fetch(request("/api/radio/chat","POST",{nickname:"Listener C",message:"@DJ hi",visitor_id:visitor(13)}),{DB:failureDb,UPLOADS:{}});
assert.equal(saved.status,201);
assert.equal((await saved.json()).dj_status,"unavailable");
assert.equal(failureDb.messages.length,1,"DJ failure never loses the saved human message");
const quotaResponse=await worker.fetch(request("/api/radio/upload-quota"),env);
assert.equal((await quotaResponse.json()).monthly_limit_bytes,UPLOAD_MONTH_MAX_BYTES);

// The actual upload endpoint routes successful and failed reservations
// through the same cumulative quota ledger. No R2 or D1 network calls.
const upDb=new MemoryD1(),smallFile={name:"fixture.mp3",type:"audio/mpeg",size:4,arrayBuffer:async()=>new ArrayBuffer(4)};
const uploadRequest={...request("/api/upload","POST"),formData:async()=>new Map([["file",smallFile],["category","talent"]])};
const okUpload=await worker.fetch(uploadRequest,{DB:upDb,UPLOADS:{put:async()=>{}}});
assert.equal(okUpload.status,201);
assert.equal(upDb.quota.monthly_uploaded_bytes,4);assert.equal(upDb.quota.stored_bytes,4);
const badUpload=await worker.fetch(uploadRequest,{DB:upDb,UPLOADS:{put:async()=>{throw Error("mock put failure");}}});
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

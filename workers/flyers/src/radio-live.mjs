import {readyShow} from "./radio-show.mjs";
import ownerApprovedAds from "../../../radio-approved-ads.json" with {type:"json"};
// An authoritative shared rotation using durable D1 state and R2 audio metadata.
// No listener votes, play counts, audio bytes or upload receipts are modified.
export const LIVE_CAPABILITY="timeline-v1";
export const INTRO_MS=15000;
export const SPONSOR_MS=30000;
const SLOT_GAP=15*60*1000;
const MAX_SECONDS=3*60*60, HEADER_BYTES=65536, MAX_PROBES=8;
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
const be=(b,p,n)=>{let v=0;for(let i=0;i<n;i++)v=v*256+b[p+i];return v;};
const le=(b,p,n)=>{let v=0;for(let i=n-1;i>=0;i--)v=v*256+b[p+i];return v;};
const validSeconds=n=>Number.isFinite(n)&&n>=1&&n<=MAX_SECONDS;
const mp3Rates=[[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]];
function mp3Header(b,i){
 if(i+4>b.length||b[i]!==255||(b[i+1]&224)!==224)return null;
 const version=(b[i+1]>>3)&3,layer=(b[i+1]>>1)&3,rateIndex=(b[i+2]>>4)&15,sampleIndex=(b[i+2]>>2)&3;
 if(version===1||layer!==1||!rateIndex||rateIndex===15||sampleIndex===3)return null;
 const sr=[44100,48000,32000][sampleIndex]/(version===3?1:version===2?2:4);
 const kbps=mp3Rates[version===3?0:1][rateIndex],samples=version===3?1152:576;
 const frame=Math.floor(samples/8*kbps*1000/sr)+((b[i+2]>>1)&1);
 return {sr,kbps,samples,frame,side:version===3?((b[i+3]>>6)===3?17:32):((b[i+3]>>6)===3?9:17),crc:(b[i+1]&1)?0:2};
}
function id3Size(b){
 if(b.length>=10&&ascii(b,0,3)==="ID3"&&[...b.subarray(6,10)].every(x=>x<128)){
  const tag=b[6]*2097152+b[7]*16384+b[8]*128+b[9];return 10+tag+((b[5]&16)?10:0);
 }
 return 0;
}
export function mp3Duration(b,total,start=0){
 for(let i=0;i+120<b.length;i++){
  const h=mp3Header(b,i);if(!h)continue;
  const next=mp3Header(b,i+h.frame);if(!next||next.sr!==h.sr||next.samples!==h.samples)continue;
  const x=i+4+h.crc+h.side;
  if(x+12<=b.length&&["Xing","Info"].includes(ascii(b,x,4))&&(be(b,x+4,4)&1)){
   const seconds=be(b,x+8,4)*h.samples/h.sr;if(validSeconds(seconds))return seconds;
  }
  const v=i+36;
  if(v+18<=b.length&&ascii(b,v,4)==="VBRI"){
   const seconds=be(b,v+14,4)*h.samples/h.sr;if(validSeconds(seconds))return seconds;
  }
  // Only use the bitrate estimate for consistent frames; don't label a VBR
  // file with no usable frame count as measured. The tiny tag/padding error
  // is corrected by clients near boundaries, never by inventing a new song.
  let at=i,count=0;
  while(at+4<=b.length&&count<32){
   const f=mp3Header(b,at);
   if(!f||f.sr!==h.sr||f.kbps!==h.kbps||f.samples!==h.samples)break;
   count++;at+=f.frame;
  }
  if(count>=8){
   const seconds=(total-start-i)*8/(h.kbps*1000);
   if(validSeconds(seconds))return seconds;
  }
  return null;
 }
 return null;
}
// Measure the complete generated MP3 by counting frames, including VBR.
// Unlike the catalog header probe, this has the entire short voice clip.
export function fullMp3Duration(bytes){
 const start=id3Size(bytes);let at=start,total=0,frames=0;
 while(at+4<=bytes.length){
  const frame=mp3Header(bytes,at);
  if(!frame||at+frame.frame>bytes.length){
   if(frames>=2)break;
   at++;continue;
  }
  total+=frame.samples/frame.sr;frames++;at+=frame.frame;
 }
 return frames>=2&&validSeconds(total)?total:null;
}
export function otherDuration(b,total){
 // PCM WAV, including extra RIFF chunks before data.
 if(b.length>=12&&ascii(b,0,4)==="RIFF"&&ascii(b,8,4)==="WAVE"){
  let byteRate=0;
  for(let at=12;at+8<=b.length;){
   const kind=ascii(b,at,4),len=le(b,at+4,4);
   if(kind==="fmt "&&len>=16&&at+24<=b.length)byteRate=le(b,at+16,4);
   if(kind==="data"&&byteRate&&len<=total-at-8){const s=len/byteRate;return validSeconds(s)?s:null;}
   at+=8+len+(len%2);
  }
 }
 // FLAC STREAMINFO stores the exact sample count and sample rate.
 if(b.length>=42&&ascii(b,0,4)==="fLaC"&&(b[4]&127)===0&&be(b,5,3)===34){
  const rate=be(b,18,3)>>4,samples=(b[21]&15)*4294967296+be(b,22,4);
  const s=samples/rate;return validSeconds(s)?s:null;
 }
 return null;
}
async function range(bucket,key,offset=0,length=HEADER_BYTES){
 const object=await bucket.get(key,{range:{offset,length}});
 if(!object)return null;
 return {bytes:new Uint8Array(await object.arrayBuffer()),total:object.size};
}
export async function measureTrack(bucket,row,origin){
 try{
  const url=new URL(row.public_url);
  if(url.origin!==origin||!/^\/files\/talent\/[a-zA-Z0-9._-]+$/.test(url.pathname))return null;
  const key=url.pathname.slice(7);
  // Metadata probes are restricted to the station's own submitted audio.
  if(!/\.(mp3|wav|flac)$/i.test(key))return null;
  let data=await range(bucket,key);
  if(!data||!data.bytes.length)return null;
  if(/\.mp3$/i.test(key)){
   const start=id3Size(data.bytes);
   if(start>=data.total)return null;
   if(start>0){data=await range(bucket,key,start,Math.min(HEADER_BYTES,data.total-start));if(!data)return null;}
   return mp3Duration(data.bytes,data.total,start);
  }
  return otherDuration(data.bytes,data.total);
 }catch{return null;}
}
// Single persistent epoch and playlist preserve position across Worker isolates.
// Catalog changes preserve the current segment whenever its track remains.
// If it has been removed, immediately rebuild the rotation.
function approvedAds(value,now){
 const list=Array.isArray(value)?value:Array.isArray(value?.ads)?value.ads:[];
 const safe=a=>a&&a.approved===true&&a.active!==false&&typeof a.id==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(a.id)&&
  typeof a.sponsor==="string"&&a.sponsor.trim()&&a.sponsor.length<=80&&!/[<>\u0000-\u001f]/.test(a.sponsor)&&
  typeof a.script==="string"&&a.script.trim()&&a.script.length<=280&&!/[<>\u0000-\u001f]/.test(a.script)&&
  typeof a.startsAt==="string"&&typeof a.endsAt==="string"&&Date.parse(a.startsAt)<=now&&now<Date.parse(a.endsAt);
 return list.filter(safe).slice(0,30).map(a=>({id:a.id,sponsor:a.sponsor,script:a.script,startsAt:a.startsAt,endsAt:a.endsAt}));
}
const adDuration=t=>Array.isArray(t.ads)&&t.ads.length?SPONSOR_MS:0;
const showDuration=t=>Number(t.show?.durationMs)||0;
const slotLength=t=>INTRO_MS+t.durationMs+adDuration(t)+showDuration(t);
// Repeat the catalog to a whole number of five-track blocks, preserving
// every submission while keeping the show cadence consistent across wraps.
export function withRadioShow(base,show){
 if(!show||!base.length)return base;
 const repeat=base.length%5===0?1:5,tracks=[];
 for(let i=0;i<base.length*repeat;i++){
  const t={...base[i%base.length]};
  if(i%5===0)t.show={id:show.id,durationMs:show.durationMs};
  tracks.push(t);
 }
 return tracks;
}
export function buildLineup(base,manifest,now){
 const ads=approvedAds(manifest,now);
 if(!ads.length||!base.length)return base;
 // Repeat a small catalog as needed so paid spots never occur sooner than
 // five complete tracks and fifteen minutes, including across cycle wraps.
 let tracks=[],elapsed=0,placed=false;
 for(let i=0;i<500;i++){
  const at={...base[i%base.length]};
  if(!placed&&i>=5&&elapsed>=SLOT_GAP){at.ads=ads;placed=true;}
  tracks.push(at);elapsed+=slotLength(at);
  if(placed&&(i+1)%base.length===0)break;
 }
 return placed?tracks:base;
}
export function segmentAt(schedule,now){
 if(!schedule||!Number.isFinite(schedule.epochMs)||!Array.isArray(schedule.tracks)||!schedule.tracks.length)return null;
 const cycle=schedule.tracks.reduce((n,t)=>n+slotLength(t),0);
 if(!Number.isFinite(cycle)||cycle<=0||now<schedule.epochMs)return null;
 const cycleNumber=Math.floor((now-schedule.epochMs)/cycle);
 let cursor=schedule.epochMs+cycleNumber*cycle;
 for(const t of schedule.tracks){
  const showStart=cursor,showEnd=cursor+showDuration(t);
  const introStart=showEnd+adDuration(t),musicStart=introStart+INTRO_MS,end=musicStart+t.durationMs;
  if(now<showEnd&&t.show)return {live:true,trackId:t.id,segment:"show",segmentKey:cursor+":show:"+t.show.id,
   showId:t.show.id,showStart,showEnd,positionSeconds:0,serverTime:now,introStart,musicStart,trackEnd:end};
  if(now<end){
   const sponsor=now<introStart, intro=now<musicStart;
   const ad=sponsor?t.ads[cycleNumber%t.ads.length]:null;
   const validAd=ad&&Date.parse(ad.startsAt)<=now&&now<Date.parse(ad.endsAt)?ad:null;
   return {live:true,trackId:t.id,segment:sponsor?"sponsor":intro?"intro":"music",segmentKey:cursor+":"+musicStart+":"+t.id,
      positionSeconds:intro?0:(now-musicStart)/1000,serverTime:now,slotStart:cursor,introStart,musicStart,trackEnd:end,
      ...(validAd?{sponsor:validAd}:{})};
  }
  cursor=end;
 }
 return null;
}
function parseSchedule(row){
 try{
  if(!row)return null;
  const tracks=JSON.parse(row.tracks_json);
  if(!Array.isArray(tracks)||!tracks.length||tracks.length>2500||tracks.some(t=>typeof t.id!=="string"||!Number.isInteger(t.durationMs)||!validSeconds(t.durationMs/1000)))return null;
  return {epochMs:Number(row.epoch_ms),tracks,revision:Number(row.revision)};
 }catch{return null;}
}
function durationList(rows){
 return rows.filter(r=>validSeconds(Number(r.duration_seconds))).map(r=>({id:r.id,durationMs:Math.round(Number(r.duration_seconds)*1000)}));
}
async function readCatalog(db){
 return (await db.prepare("SELECT t.id,t.public_url,d.duration_seconds,d.checked_at FROM (SELECT id,public_url,created_at FROM talent_tracks ORDER BY created_at DESC LIMIT 500) AS t LEFT JOIN radio_track_durations d ON d.track_id=t.id ORDER BY t.id").all()).results??[];
}
export async function getLive(env,origin,now=Date.now(),manifest=ownerApprovedAds){
 let rows=await readCatalog(env.DB),probes=0;
 // A persisted claim limits range reads to one per track per day even under
 // concurrent requests. Never scan a complete audio file or use a paid service.
 for(const row of rows){
  if(probes>=MAX_PROBES)break;
  if(row.duration_seconds>0||Number(row.checked_at)>now-86400000)continue;
  const claim=await env.DB.prepare("INSERT INTO radio_track_durations(track_id,duration_seconds,checked_at) VALUES(?,NULL,?) ON CONFLICT(track_id) DO UPDATE SET checked_at=excluded.checked_at WHERE duration_seconds IS NULL AND checked_at<=? RETURNING track_id").bind(row.id,now,now-86400000).first();
  if(!claim)continue;
  probes++;
  const seconds=await measureTrack(env.UPLOADS,row,origin);
  if(validSeconds(seconds))await env.DB.prepare("UPDATE radio_track_durations SET duration_seconds=? WHERE track_id=? AND checked_at=?").bind(seconds,row.id,now).run();
 }
 if(probes)rows=await readCatalog(env.DB);
 const eligible=withRadioShow(buildLineup(durationList(rows),manifest,Date.now()),await readyShow(env.DB));
 if(!eligible.length)return {live:false,serverTime:Date.now(),reason:"No submitted tracks with supported duration metadata yet"};
 const db=env.DB;
 for(let attempt=0;attempt<3;attempt++){
  const current=parseSchedule(await db.prepare("SELECT epoch_ms,tracks_json,revision FROM radio_live_schedule WHERE id=1").first());
  const ts=Date.now();
  const changed=!current||JSON.stringify(current.tracks)!==JSON.stringify(eligible);
  if(changed){
   const playing=segmentAt(current,ts),index=eligible.findIndex(t=>t.id===playing?.trackId);
   const prior=index>=0?eligible.slice(0,index).reduce((sum,t)=>sum+slotLength(t),0):0;
   const epoch=index>=0?playing.musicStart-INTRO_MS-adDuration(eligible[index])-showDuration(eligible[index])-prior:ts;
   const result=await db.prepare("INSERT INTO radio_live_schedule(id,epoch_ms,tracks_json,revision) VALUES(1,?,?,1) ON CONFLICT(id) DO UPDATE SET epoch_ms=excluded.epoch_ms,tracks_json=excluded.tracks_json,revision=radio_live_schedule.revision+1 WHERE radio_live_schedule.revision=? RETURNING revision").bind(epoch,JSON.stringify(eligible),current?.revision??0).first();
   if(result)return segmentAt({epochMs:epoch,tracks:eligible},ts)??{live:false,serverTime:ts};
   continue;
  }
  return segmentAt(current,ts)??{live:false,serverTime:ts};
 }
 return {live:false,serverTime:Date.now(),reason:"Schedule is being updated"};
}


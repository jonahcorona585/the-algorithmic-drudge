// Durable named-artist upload allowance for 585 Radio. This is a normalized
// display-name limit, not verified artist identity: a distinct alias can
// evade it. The receipt ledger survives track deletion and month rollover.
import { utcMonth } from "./upload-quota.mjs";
export const ARTIST_MONTH_LIMIT=5;
export const ARTIST_QUOTA_CAPABILITY="normalized-name-v1";
export const GTA585_PERMISSION_VERSION="gta585-airplay-v1";
export const parseGta585Permission=value=>value===GTA585_PERMISSION_VERSION;
const error=(message,status)=>Object.assign(new Error(message),{status});
const uuid=value=>typeof value==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const talentKey=value=>typeof value==="string"&&/^talent\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[a-z0-9]{2,5}$/i.test(value);
export function artistDisplay(value){
 if(typeof value!=="string")return "";
 // Normalize Unicode compatibility characters and collapse whitespace.
 // Drop invisible format/control characters rather than treating them
 // as a way to create an alternate quota key.
 const result=value.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\p{Cc}/gu," ").replace(/\s+/gu," ").trim();
 return result.length<=100?result:"";
}
export function normalizeArtist(value){
 return artistDisplay(value).toLowerCase();
}
function monthEnd(month){
 const date=new Date(month+"-01T00:00:00Z");
 return new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)).toISOString();
}
function capError(month){
 return error("This artist name has reached the limit of 5 audio uploads per UTC calendar month. New submissions for this name open "+monthEnd(month).slice(0,10)+" UTC. Deleting a track does not restore an upload.",429);
}
// Snapshot existing registrations missed between migration and Worker
// rollout; current-month active songs seed the cap. Consumed upload rows
// already own their track IDs and must not be counted twice.
export async function backfillArtistMonth(db,month){
 const begin=month+"-01T00:00:00",end=monthEnd(month).slice(0,19);
 await db.prepare("INSERT OR IGNORE INTO talent_artist_uploads (upload_key,receipt_id,artist_name,artist_key,month_key,state,created_at,uploaded_at,consumed_at,track_id) SELECT 'legacy:' || t.id,NULL,t.artist,NULL,?,'legacy',t.created_at,t.created_at,t.created_at,t.id FROM talent_tracks t WHERE t.created_at>=? AND t.created_at<? AND NOT EXISTS (SELECT 1 FROM talent_artist_uploads a WHERE a.track_id=t.id)").bind(month,begin,end).run();
 // SQLite lower()/trim() cannot reproduce Unicode compatibility and
 // internal-whitespace normalization. Normalize captured legacy names
 // with the exact JavaScript method used for every new upload.
 for(;;){
   const {results}=await db.prepare("SELECT upload_key,artist_name FROM talent_artist_uploads WHERE month_key=? AND state='legacy' AND artist_key IS NULL ORDER BY upload_key LIMIT 100").bind(month).all();
   const rows=results??[];
   if(!rows.length)break;
   await db.batch(rows.map(row=>db.prepare("UPDATE talent_artist_uploads SET artist_key=? WHERE upload_key=? AND state='legacy' AND artist_key IS NULL")
     .bind(normalizeArtist(row.artist_name)||"legacy-unknown:"+row.upload_key,row.upload_key)));
 }
}
export async function reserveArtistUpload(db,{key,artist,receiptId,gta585Permission=false,now=Date.now()}){
 const display=artistDisplay(artist),artistKey=normalizeArtist(artist),month=utcMonth(now);
 if(!display||!artistKey)throw error("Enter an artist name (1–100 characters) before uploading audio.",400);
 if(!talentKey(key)||!uuid(receiptId))throw error("An upload receipt could not be created.",503);
 await backfillArtistMonth(db,month);
 const created=new Date(now).toISOString();
 const allowed=gta585Permission===true;
 // Single conditional D1/SQLite write: reservations count as soon as they
 // are made, so concurrent requests cannot both claim the fifth slot.
 const reservation=await db.prepare("INSERT INTO talent_artist_uploads (upload_key,receipt_id,artist_name,artist_key,month_key,state,created_at,gta585_permission,gta585_permission_version,gta585_permission_at) SELECT ?,?,?,?,?,'reserved',?,?,?,? WHERE (SELECT COUNT(*) FROM talent_artist_uploads WHERE artist_key=? AND month_key=?)<? RETURNING upload_key,receipt_id,artist_key,month_key")
   .bind(key,receiptId,display,artistKey,month,created,allowed?1:0,allowed?GTA585_PERMISSION_VERSION:null,allowed?created:null,artistKey,month,ARTIST_MONTH_LIMIT).first();
 if(!reservation)throw capError(month);
 return {key,receiptId,artistKey,artistName:display,month,gta585Permission:allowed};
}
export async function releaseArtistReservation(db,reservation){
 if(!reservation)return false;
 // Only the exact uncompleted reservation can be removed. An uploaded,
 // consumed or legacy row is immutable for purposes of the monthly cap.
 const result=await db.prepare("DELETE FROM talent_artist_uploads WHERE upload_key=? AND receipt_id=? AND artist_key=? AND month_key=? AND state='reserved'")
   .bind(reservation.key,reservation.receiptId,reservation.artistKey,reservation.month).run();
 return Number(result.meta?.changes)===1;
}
export async function markArtistUploaded(db,reservation,now=Date.now()){
 const result=await db.prepare("UPDATE talent_artist_uploads SET state='uploaded',uploaded_at=? WHERE upload_key=? AND receipt_id=? AND artist_key=? AND month_key=? AND state='reserved'")
   .bind(new Date(now).toISOString(),reservation.key,reservation.receiptId,reservation.artistKey,reservation.month).run();
 if(Number(result.meta?.changes)!==1)throw error("The uploaded audio receipt could not be confirmed. Please contact the publisher before uploading it again.",503);
}
export function parseTalentPublicUrl(value,origin){
 try{
   if(typeof value!=="string")return null;
   const url=new URL(value);
   if(url.protocol!=="https:"||url.origin!==origin||url.username||url.password||url.search||url.hash)return null;
   if(!url.pathname.startsWith("/files/"))return null;
   const key=url.pathname.slice(7);
   return talentKey(key)?key:null;
 }catch{return null;}
}
export async function publishArtistTrack(db,{artist,title,genre,publicUrl,key,receiptId,trackId,now=Date.now()}){
 const display=artistDisplay(artist),artistKey=normalizeArtist(artist);
 if(!display||!artistKey||!talentKey(key)||!uuid(receiptId)||!uuid(trackId))throw error("A valid artist upload receipt is required. Upload the audio with the same artist name first.",400);
 const existing=await db.prepare("SELECT artist_key,state FROM talent_artist_uploads WHERE upload_key=? AND receipt_id=?").bind(key,receiptId).first();
 if(!existing)throw error("Invalid upload receipt. Select the original audio upload and artist name.",400);
 if(existing.artist_key!==artistKey)throw error("The artist name does not match this audio upload receipt.",409);
 if(existing.state!=="uploaded")throw error("This upload receipt was already used or the audio upload was not confirmed.",409);
 const created=new Date(now).toISOString();
 // D1 batch is one database transaction: consuming the receipt and
 // inserting the playlist row are all-or-nothing. The second statement
 // may only publish the track whose ID was established by the first.
 const use=db.prepare("UPDATE talent_artist_uploads SET state='consumed',track_id=?,consumed_at=? WHERE upload_key=? AND receipt_id=? AND artist_key=? AND state='uploaded'")
   .bind(trackId,created,key,receiptId,artistKey);
 const publish=db.prepare("INSERT INTO talent_tracks (id,artist,title,genre,public_url,play_count,created_at) SELECT ?,?,?,?,?,0,? WHERE EXISTS (SELECT 1 FROM talent_artist_uploads WHERE upload_key=? AND receipt_id=? AND artist_key=? AND state='consumed' AND track_id=?)")
   .bind(trackId,display,title,genre||"Independent",publicUrl,created,key,receiptId,artistKey,trackId);
 const result=await db.batch([use,publish]);
 if(Number(result?.[0]?.meta?.changes)!==1||Number(result?.[1]?.meta?.changes)!==1)throw error("This upload receipt was already used or no longer matches the artist.",409);
 return {id:trackId};
}

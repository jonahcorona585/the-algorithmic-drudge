// 585 Radio's conservative Worker-scoped upload guard. R2 account-wide
// billing also includes manually uploaded objects, other buckets, storage,
// and operation quotas; this local ledger cannot measure those independently.
export const UPLOAD_MAX_BYTES=8*1024*1024*1024;
export const UPLOAD_MONTH_MAX_BYTES=10000000000;
export const UPLOAD_MAX_WRITES=700000;
export const UPLOAD_COOLDOWN_MS=30*24*60*60*1000;
const err=(message,status=429)=>Object.assign(new Error(message),{status});
export const utcMonth=now=>new Date(now).toISOString().slice(0,7);
const nextMonth=now=>{const d=new Date(now);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)).toISOString();};
const quotaSelect="SELECT stored_bytes,write_count,blocked_until,month_key,monthly_uploaded_bytes FROM upload_quota WHERE id=1";
async function quotaRow(db){return db.prepare(quotaSelect).first();}
export async function ensureQuotaMonth(db,now){
 const month=utcMonth(now);
 await db.prepare("INSERT OR IGNORE INTO upload_quota (id,stored_bytes,write_count,blocked_until,limit_reached_at,month_key,monthly_uploaded_bytes) VALUES (1,0,0,NULL,NULL,?,0)").bind(month).run();
 // Null identifies an existing pre-migration row. Seed from known stored
 // bytes conservatively; earlier deleted/manual uploads are not observable.
 // A captured request from an older month must never reset a newer counter.
 await db.prepare("UPDATE upload_quota SET month_key=?,monthly_uploaded_bytes=CASE WHEN month_key IS NULL THEN MIN(?,MAX(0,stored_bytes)) ELSE 0 END WHERE id=1 AND (month_key IS NULL OR month_key<?)").bind(month,UPLOAD_MONTH_MAX_BYTES,month).run();
 return month;
}
function monthlyError(now){return err("The 10 GB UTC calendar-month Worker upload allowance has been reached. Uploads resume no earlier than "+nextMonth(now).slice(0,10)+" UTC, subject to the separate stored-byte and write limits.");}
const storageError=()=>err("The conservative free-tier stored-byte or write limit has been reached. New uploads are paused for 30 days.");
async function blockStorage(db,now,iso){
 const until=new Date(now+UPLOAD_COOLDOWN_MS).toISOString();
 await db.prepare("UPDATE upload_quota SET blocked_until=COALESCE(blocked_until,?),limit_reached_at=COALESCE(limit_reached_at,?) WHERE id=1").bind(until,iso).run();
}
export async function reserveUpload(env,size,now=Date.now()){
 if(!Number.isSafeInteger(size)||size<1)throw err("Invalid upload size.",400);
 const iso=new Date(now).toISOString(),db=env.DB,month=await ensureQuotaMonth(db,now);
 let row=await quotaRow(db);
 if(!row)throw err("Upload quota is temporarily unavailable.",503);
 if(row.month_key!==month)throw err("The upload month changed. Please retry the upload.",409);
 if(row.blocked_until&&Date.parse(row.blocked_until)>now)throw err("Uploads are paused because the conservative storage or write allowance was reached. They will be reconsidered after the 30-day cooldown.");
 if(row.blocked_until&&Date.parse(row.blocked_until)<=now){
  await db.prepare("UPDATE upload_quota SET write_count=0,blocked_until=NULL,limit_reached_at=NULL WHERE id=1 AND blocked_until<=?").bind(iso).run();
  row=await quotaRow(db);
 }
 if(!row||row.month_key!==month)throw err("The upload month changed. Please retry the upload.",409);
 // An independent monthly cumulative cap never sets the 30-day stored
 // allowance cooldown. Calendar rollover resets monthly bytes only.
 if(Number(row.monthly_uploaded_bytes)+size>UPLOAD_MONTH_MAX_BYTES)throw monthlyError(now);
 if(Number(row.stored_bytes)+size>UPLOAD_MAX_BYTES||Number(row.write_count)>=UPLOAD_MAX_WRITES){
  await blockStorage(db,now,iso);throw storageError();
 }
 // One conditional SQLite update reserves all three counters; no two
 // concurrent callers can both pass an exhausted monthly/storage limit.
 const reservation=await db.prepare("UPDATE upload_quota SET stored_bytes=stored_bytes+?,write_count=write_count+1,monthly_uploaded_bytes=monthly_uploaded_bytes+? WHERE id=1 AND month_key=? AND monthly_uploaded_bytes+?<=? AND stored_bytes+?<=? AND write_count<? AND (blocked_until IS NULL OR blocked_until<=?) RETURNING id,month_key").bind(size,size,month,size,UPLOAD_MONTH_MAX_BYTES,size,UPLOAD_MAX_BYTES,UPLOAD_MAX_WRITES,iso).first();
 if(!reservation){
  row=await quotaRow(db);
  if(!row||row.month_key!==month)throw err("The upload month changed. Please retry the upload.",409);
  if(Number(row.monthly_uploaded_bytes)+size>UPLOAD_MONTH_MAX_BYTES)throw monthlyError(now);
  if(row.blocked_until&&Date.parse(row.blocked_until)>now)throw err("Uploads are paused because the conservative storage or write allowance was reached.");
  if(Number(row.stored_bytes)+size>UPLOAD_MAX_BYTES||Number(row.write_count)>=UPLOAD_MAX_WRITES){
   await blockStorage(db,now,iso);throw storageError();
  }
  throw err("The upload reservation could not be confirmed. Please retry.",503);
 }
 return {size,monthKey:reservation.month_key};
}
export async function releaseUploadReservation(env,size){
 // Release physical stored-byte reservations after a failed put. Keep the
 // monthly cumulative reserved bytes and write counter conservative: the
 // attempt might have incurred transfer or an operation, and a stale
 // completion must not refund a newer calendar month or cooldown epoch.
 await env.DB.prepare("UPDATE upload_quota SET stored_bytes=MAX(0,stored_bytes-?) WHERE id=1").bind(size).run();
}
export async function getUploadQuota(env,now=Date.now()){
 const month=utcMonth(now),row=await quotaRow(env.DB);
 const stored=Math.max(0,Number(row?.stored_bytes)||0);
 const monthly=row?.month_key===month?Math.max(0,Number(row.monthly_uploaded_bytes)||0):
   row?.month_key==null?Math.min(UPLOAD_MONTH_MAX_BYTES,stored):0;
 return {utc_month:month,monthly_uploaded_bytes:monthly,monthly_limit_bytes:UPLOAD_MONTH_MAX_BYTES,
   monthly_remaining_bytes:Math.max(0,UPLOAD_MONTH_MAX_BYTES-monthly),stored_bytes:stored,stored_limit_bytes:UPLOAD_MAX_BYTES,
   write_count:Math.max(0,Number(row?.write_count)||0),write_limit:UPLOAD_MAX_WRITES,blocked_until:row?.blocked_until??null,
   monthly_counter_initialized:row?.month_key===month,monthly_includes_failed_reservations:true,deletion_refunds_monthly:false,
   account_wide:false,scope:"585 Radio Worker upload reservations only; existing stored bytes are conservatively seeded on first use. Other bucket objects and account billing are not included."};
}

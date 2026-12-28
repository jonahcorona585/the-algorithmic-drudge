const enc=new TextEncoder();
export const randomHex=(n=32)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,"0")).join("");
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const hex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const reply=(d,s=200)=>Response.json(d,{status:s,headers:{"Cache-Control":"no-store"}});
const bearer=r=>(r.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1]||"";
export async function accountUser(req,db){
 const t=bearer(req);if(!t)return null;
 return db.prepare("SELECT user_id,nickname FROM community_sessions WHERE token_hash=? AND expires_at>?").bind(await digest(t),Date.now()).first();
}
async function session(db,user){
 const token=randomHex();await db.prepare("INSERT INTO community_sessions(token_hash,user_id,nickname,expires_at) VALUES(?,?,?,?)").bind(await digest(token),user.user_id,user.nickname,Date.now()+30*86400000).run();
 return {token,user:{id:user.user_id,nickname:user.nickname}};
}
// Six chained PBKDF2 rounds stay within the Workers per-call iteration limit.
async function passwordVerifier(password,salt){
 let material=enc.encode(password);
 for(let i=0;i<6;i++){
  const key=await crypto.subtle.importKey("raw",material,"PBKDF2",false,["deriveBits"]);
  material=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:enc.encode(salt+":"+i),iterations:100000},key,256);
 }
 return Array.from(new Uint8Array(material),b=>b.toString(16).padStart(2,"0")).join("");
}
const normalizedEmail=x=>typeof x==="string"?x.trim().toLowerCase():"";
const validEmail=s=>s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const validPassword=s=>typeof s==="string"&&s.length>=12&&s.length<=128;
async function limit(req,db,salt,key){
 const ip=req.headers.get("CF-Connecting-IP");if(!ip||!salt)return false;
 const now=Date.now(),slot=Math.floor(now/900000),ids=[await digest(salt+":ip:"+ip+":"+slot),await digest(salt+":account:"+key+":"+slot)];
 const rows=await db.batch(ids.map(id=>db.prepare("INSERT INTO radio_auth_rate(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits").bind(id,(slot+2)*900000)));
 // D1 batch results contain returned rows in results.
 return (rows[0]?.results?.[0]?.hits||0)<=30&&(rows[1]?.results?.[0]?.hits||0)<=8;
}
export async function emailRoute(req,env){
 const db=env.COMMUNITY_DB,path=new URL(req.url).pathname;
 if(!db||req.method!=="POST")return reply({error:"Method not allowed"},405);
 let b;try{const s=await req.text();if(s.length>2048)throw Error();b=JSON.parse(s);}catch{return reply({error:"Invalid request"},400);}
 const email=normalizedEmail(b.email);if(!validEmail(email))return reply({error:"Enter a valid email address"},400);
 if(!validPassword(b.password))return reply({error:"Use a password of 12–128 characters"},400);
 const emailKey=await digest(email);
 if(!await limit(req,db,env.COMMUNITY_SALT,emailKey))return reply({error:"Too many attempts. Try again later."},429);
 const row=await db.prepare("SELECT user_id,nickname,salt,verifier,recovery_hash FROM radio_email_accounts WHERE email_key=?").bind(emailKey).first();
 if(path==="/auth/email/link"){
  const user=await accountUser(req,db);if(!user)return reply({error:"Sign in first"},401);
  if(row)return reply({error:"This email already has an account"},409);
  const salt=randomHex(16),verifier=await passwordVerifier(b.password,salt),recovery=randomHex();
  const inserted=await db.prepare("INSERT OR IGNORE INTO radio_email_accounts(email_key,user_id,nickname,salt,verifier,recovery_hash,created_at) VALUES(?,?,?,?,?,?,?) RETURNING user_id").bind(emailKey,user.user_id,user.nickname,salt,verifier,await digest(recovery),Date.now()).first();
  return inserted?reply({ok:true,recovery_code:recovery}):reply({error:"This account already has an email login"},409);
 }
 if(path==="/auth/email/register"){
  const nickname=String(b.nickname||"").trim().slice(0,22);
  if(!nickname||/[\u0000-\u001f<>]/.test(nickname))return reply({error:"Choose a park name"},400);
  if(row)return reply({error:"This email already has an account. Sign in instead."},409);
  const salt=randomHex(16),verifier=await passwordVerifier(b.password,salt),user_id=randomHex(),recovery=randomHex();
  const created=await db.prepare("INSERT OR IGNORE INTO radio_email_accounts(email_key,user_id,nickname,salt,verifier,recovery_hash,created_at) VALUES(?,?,?,?,?,?,?) RETURNING user_id").bind(emailKey,user_id,nickname,salt,verifier,await digest(recovery),Date.now()).first();
  if(!created)return reply({error:"This email already has an account"},409);
  return reply({...await session(db,{user_id,nickname}),recovery_code:recovery},201);
 }
 if(path==="/auth/email/login"){
  const v=await passwordVerifier(b.password,row?.salt||"00000000000000000000000000000000");
  if(!row||v!==row.verifier)return reply({error:"Email or password is incorrect"},401);
  return reply(await session(db,row));
 }
 if(path==="/auth/email/reset"){
  if(!row||typeof b.recovery_code!=="string"||!/^[a-f0-9]{64}$/.test(b.recovery_code)||await digest(b.recovery_code)!==row.recovery_hash)return reply({error:"Invalid recovery code"},401);
  const salt=randomHex(16),verifier=await passwordVerifier(b.password,salt),recovery=randomHex();
  await db.batch([
   db.prepare("UPDATE radio_email_accounts SET salt=?,verifier=?,recovery_hash=? WHERE user_id=?").bind(salt,verifier,await digest(recovery),row.user_id),
   db.prepare("DELETE FROM community_sessions WHERE user_id=?").bind(row.user_id)
  ]);
  return reply({...await session(db,row),recovery_code:recovery});
 }
 return reply({error:"Not found"},404);
}
export async function linkTicket(req,env){
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const db=env.COMMUNITY_DB,user=await accountUser(req,db);if(!user)return reply({error:"Sign in first"},401);
 let provider;try{provider=(await req.json()).provider;}catch{return reply({error:"Invalid request"},400);}
 if(!["google","facebook","apple"].includes(provider))return reply({error:"Unknown provider"},400);
 const ticket=randomHex();await db.prepare("INSERT INTO radio_auth_link_tickets(ticket_hash,provider,user_id,expires_at) VALUES(?,?,?,?)").bind(await digest(ticket),provider,user.user_id,Date.now()+600000).run();
 return reply({ticket});
}
export async function consumeLink(db,ticket,provider){
 if(!/^[a-f0-9]{64}$/.test(ticket||""))return null;
 return db.prepare("DELETE FROM radio_auth_link_tickets WHERE ticket_hash=? AND provider=? AND expires_at>? RETURNING user_id").bind(await digest(ticket),provider,Date.now()).first();
}
export async function socialUser(db,provider,subject,nickname,linkUser){
 const subjectHash=await digest(provider+":"+subject);
 const existing=await db.prepare("SELECT user_id FROM radio_social_links WHERE provider=? AND subject=?").bind(provider,subjectHash).first();
 if(existing&&linkUser&&existing.user_id!==linkUser)return null;
 const legacy=await db.prepare("SELECT nickname FROM park_avatars WHERE user_id=?").bind(subjectHash).first().catch(()=>null);
 if(linkUser&&legacy&&subjectHash!==linkUser)return null;
 const uid=existing?.user_id||linkUser||subjectHash;
 const other=await db.prepare("SELECT subject FROM radio_social_links WHERE provider=? AND user_id=?").bind(provider,uid).first();
 if(other&&other.subject!==subjectHash)return null;
 try{await db.prepare("INSERT OR IGNORE INTO radio_social_links(provider,subject,user_id) VALUES(?,?,?)").bind(provider,subjectHash,uid).run();}
 catch{return null;}
 const actual=await db.prepare("SELECT user_id FROM radio_social_links WHERE provider=? AND subject=?").bind(provider,subjectHash).first();
 if(actual?.user_id!==uid)return null;
 const emailRow=await db.prepare("SELECT nickname FROM radio_email_accounts WHERE user_id=?").bind(uid).first();
 const parkRow=await db.prepare("SELECT nickname FROM park_avatars WHERE user_id=?").bind(uid).first().catch(()=>null);
 return {user_id:uid,nickname:emailRow?.nickname||parkRow?.nickname||nickname};
}
export async function adoptGuest(req,env){
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const db=env.COMMUNITY_DB,user=await accountUser(req,db);if(!user)return reply({error:"Sign in first"},401);
 let b;try{const s=await req.text();if(s.length>1024)throw Error();b=JSON.parse(s);}catch{return reply({error:"Invalid request"},400);}
 if(!/^[a-f0-9-]{36}$/.test(b.avatar_id||"")||!/^[a-f0-9]{64}$/.test(b.guest_token||""))return reply({error:"Invalid guest session"},400);
 const guest=await db.prepare("SELECT avatar_id,nickname,seed,token_hash FROM park_guests WHERE avatar_id=?").bind(b.avatar_id).first();
 if(!guest||guest.token_hash!==await digest(b.guest_token))return reply({error:"Guest session could not be verified"},401);
 const g="g:"+guest.avatar_id,u="u:"+user.user_id,now=Date.now();
 await db.prepare("CREATE TABLE IF NOT EXISTS park_avatars (user_id TEXT PRIMARY KEY, avatar_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, photo TEXT NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0, personality TEXT NOT NULL DEFAULT 'listener', ability TEXT NOT NULL DEFAULT 'stationary character', appearance_seed TEXT NOT NULL DEFAULT '')").run();
 // Existing account appearance wins. A new account adopts the guest's avatar ID.
 await db.batch([
  db.prepare("INSERT OR IGNORE INTO park_avatars(user_id,avatar_id,nickname,photo,last_seen,personality,ability,appearance_seed) VALUES(?,?,?,'',?,'listener','stationary character',?)").bind(user.user_id,guest.avatar_id,user.nickname,now,guest.seed),
  db.prepare("INSERT OR IGNORE INTO radio_members(actor_key,avatar_id,nickname,appearance_seed,points) SELECT ?,avatar_id,nickname,appearance_seed,0 FROM park_avatars WHERE user_id=?").bind(u,user.user_id),
  db.prepare("UPDATE radio_point_events SET actor_key=? WHERE actor_key=?").bind(u,g),
  db.prepare("UPDATE radio_members SET points=(SELECT COALESCE(SUM(delta),0) FROM radio_point_events WHERE actor_key=?) WHERE actor_key=?").bind(u,u),
  db.prepare("UPDATE radio_reward_redemptions SET kind='merged-item' WHERE actor_key=? AND kind='item' AND item IN (SELECT item FROM radio_reward_redemptions WHERE actor_key=? AND kind='item')").bind(g,u),
  db.prepare("UPDATE radio_reward_redemptions SET actor_key=? WHERE actor_key=?").bind(u,g),
  db.prepare("INSERT OR IGNORE INTO radio_reward_equips(actor_key,frame,bubble,badge) SELECT ?,frame,bubble,badge FROM radio_reward_equips WHERE actor_key=?").bind(u,g),
  db.prepare("DELETE FROM radio_reward_equips WHERE actor_key=?").bind(g),
  db.prepare("UPDATE radio_private_avatar SET owner_key=? WHERE owner_key=? AND NOT EXISTS(SELECT 1 FROM radio_private_avatar WHERE owner_key=?)").bind(u,g,u),
  db.prepare("DELETE FROM radio_members WHERE actor_key=?").bind(g),
  db.prepare("DELETE FROM park_guests WHERE avatar_id=? AND token_hash=?").bind(guest.avatar_id,guest.token_hash)
 ]);
 return reply({ok:true});
}

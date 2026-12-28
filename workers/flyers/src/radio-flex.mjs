import {accountUser} from "./radio-accounts.mjs";
import {resolveMember} from "./radio-points.mjs";
const scenes=new Set(["mlk","highfalls","market","ontario","genesee","kodak","subway"]);
const catalog=[
 {id:"gold-chain",name:"Gold chain",cost:10,seconds:300,description:"Wear a large gold chain for five minutes."},
 {id:"crown",name:"Gold crown",cost:15,seconds:300,description:"Wear a crown for five minutes."},
 {id:"shades",name:"Designer shades",cost:8,seconds:300,description:"Wear dark shades for five minutes."},
 {id:"cash-fan",name:"Cash fan",cost:12,seconds:30,description:"Show a fan of stylized bills."},
 {id:"mic-flourish",name:"Mic flourish",cost:10,seconds:30,description:"Spin a microphone with a stage glow."},
 {id:"luxury-ride",name:"Luxury drop-off",cost:35,seconds:20,description:"A rotating luxury car pulls up for a drop-off."},
 {id:"scene-strut",name:"Scene strut",cost:15,seconds:30,description:"Let your avatar strut along its nearby path for 30 seconds."},
 {id:"scene-dance",name:"Dance step",cost:12,seconds:30,description:"Give your avatar a 30-second dance step."},
 {id:"comic-tap",name:"Comic slap",cost:15,seconds:10,description:"One playful animated slap toward a consenting avatar."}
];
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store"};
const json=(v,s=200)=>Response.json(v,{status:s,headers});
const balanceSql="COALESCE((SELECT SUM(amount) FROM radio_flex_credits WHERE actor_key=?),0)-COALESCE((SELECT SUM(cost) FROM radio_flex_events WHERE actor_key=?),0)";
async function balance(db,key){const r=await db.prepare("SELECT "+balanceSql+" AS balance").bind(key,key).first();return Number(r?.balance)||0;}
const seatStart={mlk:6,highfalls:10,market:12,ontario:12,genesee:12,kodak:12,subway:11};
const poseFor=(scene,slot)=>slot>=seatStart[scene]?"seat":"stand";
function shuffle(a){
 for(let i=a.length-1;i>0;i--){const n=crypto.getRandomValues(new Uint32Array(1))[0],j=n%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;
}
async function place(db,user,scene,teleport,now){
 const old=await db.prepare("SELECT scene_id,slot,pose FROM radio_scene_placements WHERE user_id=?").bind(user).first();
 if(!teleport&&old?.scene_id===scene){
  const keep=await db.prepare("UPDATE radio_scene_placements SET seen_at=? WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM radio_scene_placements p WHERE p.scene_id=? AND p.slot=? AND p.user_id<>? AND p.seen_at>?) RETURNING scene_id,slot,pose").bind(now,user,scene,old.slot,user,now-90000).first();
  if(keep)return keep;
 }
 const occupied=new Set((await db.prepare("SELECT scene_id,slot FROM radio_scene_placements WHERE user_id<>? AND seen_at>?").bind(user,now-90000).all()).results.map(r=>r.scene_id+":"+r.slot));
 const candidates=scene==="mlk"?[scene]:teleport?shuffle([...scenes].filter(s=>s!==scene)):[scene];
 for(const s of candidates){
  for(const slot of shuffle(Array.from({length:12},(_,i)=>i+1))){
   if(occupied.has(s+":"+slot)||(teleport&&s===old?.scene_id&&slot===old.slot))continue;
   const row=await db.prepare("INSERT INTO radio_scene_placements(user_id,scene_id,slot,pose,seen_at) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM radio_scene_placements WHERE scene_id=? AND slot=? AND user_id<>? AND seen_at>?) ON CONFLICT(user_id) DO UPDATE SET scene_id=excluded.scene_id,slot=excluded.slot,pose=excluded.pose,seen_at=excluded.seen_at RETURNING scene_id,slot,pose")
    .bind(user,s,slot,poseFor(s,slot),now,s,slot,user,now-90000).first();
   if(row)return row;
  }
 }
 return null;
}
export async function flexRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB;if(!db)return json({error:"Flex unavailable"},503);
 const url=new URL(req.url);
 if(req.method==="GET"&&url.searchParams.get("scene")){
  const scene=url.searchParams.get("scene");if(!scenes.has(scene))return json({error:"Unknown scene"},400);
  const {results}=await db.prepare("SELECT id,avatar_id,effect,target_avatar,started_at,ends_at FROM radio_flex_events WHERE scene_id=? AND ends_at>? ORDER BY started_at DESC LIMIT 60").bind(scene,Date.now()).all();
  return json({events:results||[],server_time:Date.now()});
 }
 const user=await accountUser(req,db);
 if(req.method==="GET"){
  const pref=user?await db.prepare("SELECT allow_taps FROM radio_flex_preferences WHERE user_id=?").bind(user.user_id).first():null;
  return json({catalog,balance:user?await balance(db,"u:"+user.user_id):null,allow_taps:!!pref?.allow_taps});
 }
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 if(!user)return json({error:"Sign in first"},401);
 let b;try{const text=await req.text();if(text.length>2048)throw Error();b=JSON.parse(text);}catch{return json({error:"Invalid request"},400);}
 if(b.action==="preferences"&&typeof b.allow_taps==="boolean"){
  await db.prepare("INSERT INTO radio_flex_preferences(user_id,allow_taps) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET allow_taps=excluded.allow_taps").bind(user.user_id,b.allow_taps?1:0).run();
  return json({allow_taps:b.allow_taps});
 }
 if(!scenes.has(b.scene))return json({error:"Unknown scene"},400);
 const member=await resolveMember(req,db,b.avatar_id);if(!member)return json({error:"Enter the park first"},401);
 const now=Date.now();
 if(b.action==="watch"&&typeof b.enabled==="boolean"){
  if(b.enabled)await db.batch([
   db.prepare("INSERT INTO radio_scene_watchers(user_id,updated_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET updated_at=excluded.updated_at").bind(user.user_id,now),
   db.prepare("DELETE FROM radio_scene_placements WHERE user_id=?").bind(user.user_id),
   db.prepare("DELETE FROM radio_flex_presence WHERE user_id=?").bind(user.user_id)
  ]);
  else await db.prepare("DELETE FROM radio_scene_watchers WHERE user_id=?").bind(user.user_id).run();
  return json({ok:true});
 }
 if(b.action==="presence"||b.action==="teleport"){
  await db.prepare("DELETE FROM radio_scene_watchers WHERE user_id=?").bind(user.user_id).run();
  const placement=await place(db,user.user_id,b.scene,b.action==="teleport",now);
  if(!placement)return json({error:"This scene is full. Try Teleport again."},409);
  await db.prepare("INSERT INTO radio_flex_presence(user_id,scene_id,seen_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET scene_id=excluded.scene_id,seen_at=excluded.seen_at").bind(user.user_id,placement.scene_id,now).run();
  return json({ok:true,scene:placement.scene_id,slot:placement.slot,pose:placement.pose});
 }
 if(b.action!=="activate")return json({error:"Unknown action"},400);
 const item=catalog.find(x=>x.id===b.effect);
 if(!item||typeof b.request_id!=="string"||! /^[a-f0-9-]{36}$/.test(b.request_id))return json({error:"Invalid flex"},400);
 const existing=await db.prepare("SELECT id FROM radio_flex_events WHERE actor_key=? AND request_key=?").bind(member.key,b.request_id).first();
 if(existing)return json({ok:true,balance:await balance(db,member.key)});
 const target=item.id==="comic-tap"?b.target:null;
 if(item.id==="comic-tap"&&(!/^[a-f0-9-]{36}$/.test(target||"")||target===member.avatar))return json({error:"Choose a consenting avatar in this scene"},400);
 const id=crypto.randomUUID(),end=now+item.seconds*1000;
 const q="INSERT OR IGNORE INTO radio_flex_events(id,actor_key,avatar_id,scene_id,effect,target_avatar,cost,started_at,ends_at,request_key) SELECT ?,?,?,?,?,?,?,?,?,? WHERE ("+balanceSql+")>=? AND EXISTS(SELECT 1 FROM radio_flex_presence WHERE user_id=? AND scene_id=? AND seen_at>?) AND NOT EXISTS(SELECT 1 FROM radio_flex_events WHERE actor_key=? AND (effect=? OR (? IN ('scene-strut','scene-dance') AND effect IN ('scene-strut','scene-dance'))) AND ends_at>?)"+
  (target?" AND EXISTS(SELECT 1 FROM park_avatars p JOIN radio_flex_preferences f ON f.user_id=p.user_id AND f.allow_taps=1 JOIN radio_flex_presence s ON s.user_id=p.user_id WHERE p.avatar_id=? AND p.last_seen>? AND s.scene_id=? AND s.seen_at>?)":"")+" RETURNING id";
 const args=[id,member.key,member.avatar,b.scene,item.id,target||null,item.cost,now,end,b.request_id,member.key,member.key,item.cost,user.user_id,b.scene,now-60000,member.key,item.id,item.id,now];
 if(target)args.push(target,now-90000,b.scene,now-60000);
 const row=await db.prepare(q).bind(...args).first();
 if(!row)return json({error:"Not enough Flex Points, effect already active, or target is unavailable.",balance:await balance(db,member.key)},409);
 return json({ok:true,id,balance:await balance(db,member.key)},201);
}

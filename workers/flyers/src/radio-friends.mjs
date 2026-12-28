import {accountUser} from "./radio-accounts.mjs";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store"};
const json=(v,s=200)=>Response.json(v,{status:s,headers});
const valid=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id||"");
export async function friendsRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB;if(!db)return json({error:"Friends unavailable."},503);
 const user=await accountUser(req,db);if(!user)return json({error:"Sign in to use the friends map."},401);
 const uid=user.user_id,now=Date.now();
 if(req.method==="GET"){
  const q=(new URL(req.url).searchParams.get("q")||"").trim().slice(0,40);
  const pref=await db.prepare("SELECT share_scene FROM radio_friend_preferences WHERE user_id=?").bind(uid).first();
  // Scene information is returned only for mutual follows with explicit sharing enabled.
  const select="SELECT p.avatar_id,p.nickname,EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=? AND f.target_user_id=p.user_id) AS following,EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=p.user_id AND f.target_user_id=?) AS follows_you,CASE WHEN COALESCE(pref.share_scene,0)=1 AND EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=? AND f.target_user_id=p.user_id) AND EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=p.user_id AND f.target_user_id=?) THEN sp.scene_id ELSE NULL END AS scene,CASE WHEN COALESCE(pref.share_scene,0)=1 AND EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=? AND f.target_user_id=p.user_id) AND EXISTS(SELECT 1 FROM radio_follows f WHERE f.user_id=p.user_id AND f.target_user_id=?) THEN sp.slot ELSE NULL END AS scene_slot FROM park_avatars p LEFT JOIN radio_friend_preferences pref ON pref.user_id=p.user_id LEFT JOIN radio_scene_placements sp ON sp.user_id=p.user_id AND sp.seen_at>? ";
  const args=[uid,uid,uid,uid,uid,uid,now-90000];
  const roster=await db.prepare(select+"WHERE p.user_id<>? AND EXISTS(SELECT 1 FROM radio_follows f WHERE (f.user_id=? AND f.target_user_id=p.user_id) OR (f.user_id=p.user_id AND f.target_user_id=?)) ORDER BY p.nickname LIMIT 200").bind(...args,uid,uid,uid).all();
  const search=q.length>=2?await db.prepare(select+"WHERE p.user_id<>? AND instr(lower(p.nickname),lower(?))>0 ORDER BY p.nickname LIMIT 20").bind(...args,uid,q).all():{results:[]};
  return json({share_scene:!!pref?.share_scene,roster:roster.results||[],search:search.results||[]});
 }
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 let b;try{const raw=await req.text();if(raw.length>1024)throw Error();b=JSON.parse(raw);}catch{return json({error:"Invalid request."},400);}
 if(b.action==="share"&&typeof b.enabled==="boolean"){
  await db.prepare("INSERT INTO radio_friend_preferences(user_id,share_scene) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET share_scene=excluded.share_scene").bind(uid,b.enabled?1:0).run();
  return json({ok:true});
 }
 if(!["follow","unfollow"].includes(b.action)||!valid(b.avatar_id))return json({error:"Invalid follow request."},400);
 const target=await db.prepare("SELECT user_id FROM park_avatars WHERE avatar_id=?").bind(b.avatar_id).first();
 if(!target||target.user_id===uid)return json({error:"Account unavailable."},404);
 if(b.action==="follow")await db.prepare("INSERT OR IGNORE INTO radio_follows(user_id,target_user_id,created_at) VALUES(?,?,?)").bind(uid,target.user_id,now).run();
 else await db.prepare("DELETE FROM radio_follows WHERE user_id=? AND target_user_id=?").bind(uid,target.user_id).run();
 return json({ok:true});
}

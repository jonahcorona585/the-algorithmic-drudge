import {accountUser} from "./radio-accounts.mjs";
const scenes=new Set(["mlk","highfalls","market","ontario","genesee","kodak","subway"]);
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type,Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store"};
const json=(v,s=200)=>Response.json(v,{status:s,headers});
const uuid=s=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s||"");
export async function eventsRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB;if(!db)return json({error:"Events unavailable."},503);
 const user=await accountUser(req,db),now=Date.now();
 if(req.method==="GET"){
  const {results}=await db.prepare("SELECT e.id,e.host_name,e.title,e.description,e.scene_id,e.starts_at,e.ends_at,e.tracks_json,CASE WHEN e.host_id=? THEN 1 ELSE 0 END AS mine,(SELECT COUNT(*) FROM radio_scene_event_rsvps r WHERE r.event_id=e.id) AS attendees,EXISTS(SELECT 1 FROM radio_scene_event_rsvps r WHERE r.event_id=e.id AND r.user_id=?) AS attending FROM radio_scene_events e WHERE e.cancelled=0 AND e.ends_at>? ORDER BY e.starts_at LIMIT 50").bind(user?.user_id||"",user?.user_id||"",now).all();
  const ids=new Set();for(const e of results){try{e.track_ids=JSON.parse(e.tracks_json);}catch{e.track_ids=[];}delete e.tracks_json;for(const id of e.track_ids)ids.add(id);}
  const tracks=ids.size?(await db.prepare("SELECT id,artist,title,public_url FROM talent_tracks WHERE id IN ("+[...ids].map(()=>"?").join(",")+")").bind(...ids).all()).results:[];
  const byId=new Map(tracks.map(t=>[t.id,t]));for(const e of results)e.tracks=e.track_ids.map(id=>byId.get(id)).filter(Boolean);
  return json({events:results,server_time:now,signed_in:!!user});
 }
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 if(!user)return json({error:"Sign in to schedule or attend events."},401);
 let b;try{const raw=await req.text();if(raw.length>4096)throw Error();b=JSON.parse(raw);}catch{return json({error:"Invalid request."},400);}
 if(b.action==="create"){
  const title=typeof b.title==="string"?b.title.trim():"",description=typeof b.description==="string"?b.description.trim():"";
  const tracks=Array.isArray(b.tracks)?[...new Set(b.tracks)]:[];
  if(!title||title.length>80||description.length>300||!scenes.has(b.scene)||!Number.isSafeInteger(b.starts_at)||b.starts_at<now-300000||b.starts_at>now+90*86400000||!Number.isInteger(b.minutes)||b.minutes<15||b.minutes>180||tracks.length>8||tracks.some(x=>!uuid(x)))return json({error:"Check the event details and time."},400);
  if(tracks.length){
   const row=await db.prepare("SELECT COUNT(*) AS n FROM talent_tracks WHERE id IN ("+tracks.map(()=>"?").join(",")+")").bind(...tracks).first();
   if(row.n!==tracks.length)return json({error:"A selected track is unavailable."},400);
  }
  const id=crypto.randomUUID(),row=await db.prepare("INSERT INTO radio_scene_events(id,host_id,host_name,title,description,scene_id,starts_at,ends_at,tracks_json,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM radio_scene_events WHERE host_id=? AND cancelled=0 AND ends_at>?)<5 AND (SELECT COUNT(*) FROM radio_scene_events WHERE host_id=? AND created_at>?)<3 RETURNING id").bind(id,user.user_id,user.nickname,title,description,b.scene,b.starts_at,b.starts_at+b.minutes*60000,JSON.stringify(tracks),now,user.user_id,now,user.user_id,now-3600000).first();
  return row?json({ok:true,id},201):json({error:"You can host up to five upcoming events and create three per hour."},409);
 }
 if(!uuid(b.id))return json({error:"Invalid event."},400);
 if(b.action==="cancel"){
  const row=await db.prepare("UPDATE radio_scene_events SET cancelled=1 WHERE id=? AND host_id=? AND cancelled=0 AND ends_at>? RETURNING id").bind(b.id,user.user_id,now).first();
  return row?json({ok:true}):json({error:"Only the host can cancel an active event."},403);
 }
 if(b.action==="rsvp"){
  const e=await db.prepare("SELECT id FROM radio_scene_events WHERE id=? AND cancelled=0 AND ends_at>?").bind(b.id,now).first();
  if(!e)return json({error:"Event has ended or was cancelled."},404);
  if(b.attending===true)await db.prepare("INSERT OR IGNORE INTO radio_scene_event_rsvps VALUES(?,?,?)").bind(b.id,user.user_id,now).run();
  else if(b.attending===false)await db.prepare("DELETE FROM radio_scene_event_rsvps WHERE event_id=? AND user_id=?").bind(b.id,user.user_id).run();
  else return json({error:"Invalid RSVP."},400);
  return json({ok:true});
 }
 return json({error:"Unknown action."},400);
}

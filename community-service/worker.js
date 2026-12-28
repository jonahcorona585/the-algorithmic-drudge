import {authRoute,sessionUser} from "./auth.mjs";
import {parkRoute} from "./park-avatar.mjs";
// 585 Radio community service. Bind D1 as COMMUNITY_DB and set COMMUNITY_SALT as a secret.
const STATION = "https://585-radio-api.jonahsanchez83.workers.dev";
const origins = new Set(["https://585radio.pages.dev","https://jonahcorona585.github.io","http://localhost:8788","http://localhost:8080"]);
const json = (data,status=200) => Response.json(data,{status});
const clean = (x,n) => String(x??"").trim().slice(0,n);
async function digest(value) {
 const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
async function trackExists(id) {
 const r=await fetch(STATION+"/api/talent/tracks");
 if(!r.ok) throw Error("Station catalog unavailable");
 const data=await r.json();
 return (data.tracks||[]).some(t=>String(t.id)===id);
}
export default {
 async fetch(req,env) {
  const origin=req.headers.get("Origin"), url=new URL(req.url);
  const cors={"Vary":"Origin","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization"};
  if(origin && origins.has(origin)) cors["Access-Control-Allow-Origin"]=origin;
  const respond=(r)=>{const h=new Headers(r.headers);for(const [k,v] of Object.entries(cors))h.set(k,v);h.set("Cache-Control","no-store");return new Response(r.body,{status:r.status,headers:h});};
  if(origin && !origins.has(origin)) return respond(json({error:"Origin not allowed"},403));
  if(req.method==="OPTIONS") return respond(new Response(null,{status:204}));
  if(!env.COMMUNITY_DB || !env.COMMUNITY_SALT) return respond(json({error:"Community service is not configured"},503));
  const db=env.COMMUNITY_DB, path=url.pathname;
  try {
   if(path.startsWith("/park/"))return respond(await parkRoute(req,env));
   if(path.startsWith("/auth/")){const response=await authRoute(req,env);return respond(response||json({error:"Not found"},404));}
   if(req.method==="GET" && path==="/health") return respond(json({ok:true}));
   if(req.method==="GET" && path==="/posts") {
    const {results}=await db.prepare("SELECT id, nickname, message, created_at FROM community_posts WHERE hidden=0 ORDER BY created_at DESC LIMIT 40").all();
    return respond(json({posts:results}));
   }
   const match=path.match(/^\/tracks\/([a-zA-Z0-9_-]{1,100})\/(comments|requests)$/);
   if(req.method==="GET" && match) {
    const [,id,kind]=match;
    if(kind==="comments"){
     const {results}=await db.prepare("SELECT id,nickname,message,created_at FROM community_comments WHERE track_id=? AND hidden=0 ORDER BY created_at DESC LIMIT 50").bind(id).all();
     return respond(json({comments:results}));
    }
    const row=await db.prepare("SELECT count(*) AS count FROM community_requests WHERE track_id=? AND queued=0").bind(id).first();
    return respond(json({count:row.count}));
   }
   if(req.method!=="POST") return respond(json({error:"Not found"},404));
   if(Number(req.headers.get("Content-Length")||0)>4096) return respond(json({error:"Request too large"},413));
   const bodyText=await req.text();
   if(bodyText.length>4096) return respond(json({error:"Request too large"},413));
   let body;try{body=JSON.parse(bodyText);}catch{return respond(json({error:"Invalid JSON"},400));}
   if(!body || typeof body!=="object") return respond(json({error:"Invalid request"},400));
   // Cloudflare supplies this header. Store only a salted digest for rate limiting.
   const ip=req.headers.get("CF-Connecting-IP");
   if(!ip) return respond(json({error:"Client identity unavailable"},503));
   const actor=await digest(env.COMMUNITY_SALT+":"+ip), minute=Math.floor(Date.now()/60000);
   const rate=await db.prepare("INSERT INTO community_rate(actor,minute,hits) VALUES(?,?,1) ON CONFLICT(actor,minute) DO UPDATE SET hits=hits+1 RETURNING hits").bind(actor,minute).first();
   if(rate.hits>12) return respond(json({error:"Please slow down and try again in a minute."},429));
   if(Math.random()<0.02) await db.prepare("DELETE FROM community_rate WHERE minute<?").bind(minute-60).run();
   if(path==="/posts" || match?.[2]==="comments"){
    const user=await sessionUser(req,env);
    if(req.headers.has("Authorization")&&!user)return respond(json({error:"Sign in again"},401));
    const nickname=user?.nickname||clean(body.nickname,24)||"Anonymous", message=clean(body.message,path==="/posts"?500:400);
    if(!message) return respond(json({error:"Write a message first"},400));
    const id=crypto.randomUUID(), now=Date.now();
    if(path==="/posts") await db.prepare("INSERT INTO community_posts(id,nickname,message,created_at) VALUES(?,?,?,?)").bind(id,nickname,message,now).run();
    else {
     if(!await trackExists(match[1])) return respond(json({error:"Track not found"},404));
     await db.prepare("INSERT INTO community_comments(id,track_id,nickname,message,created_at) VALUES(?,?,?,?,?)").bind(id,match[1],nickname,message,now).run();
    }
    return respond(json({ok:true},201));
   }
   if(match?.[2]==="requests"){
    const id=match[1];
    if(!await trackExists(id)) return respond(json({error:"Track not found"},404));
    // Qualification and queue insertion run in one D1 batch transaction.
    const results=await db.batch([
     db.prepare("INSERT OR IGNORE INTO community_requests(track_id,actor,created_at,queued) VALUES(?,?,?,0)").bind(id,actor,Date.now()),
     db.prepare("INSERT OR IGNORE INTO community_queue(track_id,qualified_at) SELECT track_id,? FROM community_requests WHERE track_id=? AND queued=0 GROUP BY track_id HAVING count(*)>=5").bind(Date.now(),id),
     db.prepare("UPDATE community_requests SET queued=1 WHERE track_id=? AND queued=0 AND EXISTS(SELECT 1 FROM community_queue WHERE track_id=?)").bind(id,id),
     db.prepare("SELECT count(*) AS count FROM community_requests WHERE track_id=?").bind(id),
     db.prepare("SELECT track_id FROM community_queue WHERE track_id=?").bind(id)
    ]);
    return respond(json({count:results[3].results[0].count,queued:!!results[4].results.length}));
   }
   // Private moderation uses a separate secret. Never expose it to the browser app.
   if(path==="/admin/hide" && env.MODERATION_TOKEN && req.headers.get("Authorization")==="Bearer "+env.MODERATION_TOKEN) {
    const table=body.kind==="post"?"community_posts":body.kind==="comment"?"community_comments":null;
    if(!table) return respond(json({error:"Invalid kind"},400));
    await db.prepare("UPDATE "+table+" SET hidden=1 WHERE id=?").bind(clean(body.id,100)).run();
    return respond(json({ok:true}));
   }
   return respond(json({error:"Not found"},404));
  } catch { return respond(json({error:"Community service temporarily unavailable"},503)); }
 }
};

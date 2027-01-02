import {authRoute} from "./community-auth.mjs";
import {parkRoute} from "./community-park.mjs";
const origins=new Set(["https://jonahcorona585.github.io","https://585radio.pages.dev","https://585hiphop.com","https://www.585hiphop.com","http://localhost:8080","http://localhost:8788"]);
let saltPromise;
async function rateSalt(db){
 if(!saltPromise)saltPromise=(async()=>{
  await db.prepare("CREATE TABLE IF NOT EXISTS community_config (key TEXT PRIMARY KEY,value TEXT NOT NULL)").run();
  const candidate=(crypto.randomUUID()+crypto.randomUUID()).replace(/-/g,"");
  await db.prepare("INSERT OR IGNORE INTO community_config(key,value) VALUES('rate_salt',?)").bind(candidate).run();
  return (await db.prepare("SELECT value FROM community_config WHERE key='rate_salt'").first()).value;
 })().catch(e=>{saltPromise=null;throw e;});
 return saltPromise;
}
export async function communityRoute(req,env){
 const origin=req.headers.get("Origin"),url=new URL(req.url);
 const headers={"Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization"};
 if(origin&&origins.has(origin))headers["Access-Control-Allow-Origin"]=origin;
 const wrap=r=>{const h=new Headers(r.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(r.body,{status:r.status,headers:h});};
 if(origin&&!origins.has(origin)&&!(origin==="https://appleid.apple.com"&&url.pathname==="/auth/apple/callback"&&req.method==="POST"))return wrap(Response.json({error:"Origin not allowed"},{status:403}));
 if(req.method==="OPTIONS")return wrap(new Response(null,{status:204}));
 if(!env.DB)return wrap(Response.json({error:"Community unavailable"},{status:503}));
 try{
  const settings={...env,COMMUNITY_DB:env.DB,COMMUNITY_SALT:env.COMMUNITY_SALT||await rateSalt(env.DB),PUBLIC_API_BASE:"https://585-radio-api.jonahsanchez83.workers.dev",PUBLIC_SITE:"https://jonahcorona585.github.io/the-algorithmic-drudge/"};
  const r=url.pathname.startsWith("/auth/")?await authRoute(req,settings):await parkRoute(req,settings);
  return wrap(r||Response.json({error:"Not found"},{status:404}));
 }catch{return wrap(Response.json({error:"Community temporarily unavailable"},{status:503}));}
}


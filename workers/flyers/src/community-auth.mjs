import {randomHex,digest,accountUser,emailRoute,linkTicket,consumeLink,socialUser,adoptGuest} from "./radio-accounts.mjs";
import {appleEnabled,appleSecret,verifyApple} from "./apple-auth.mjs";
const enc=new TextEncoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const reply=(d,s=200)=>Response.json(d,{status:s,headers:{"Cache-Control":"no-store"}});
const providers={
 google:{authorize:"https://accounts.google.com/o/oauth2/v2/auth",token:"https://oauth2.googleapis.com/token",profile:"https://openidconnect.googleapis.com/v1/userinfo",scope:"openid profile",id:"GOOGLE_CLIENT_ID",secret:"GOOGLE_CLIENT_SECRET"},
 facebook:{authorize:"https://www.facebook.com/dialog/oauth",token:"https://graph.facebook.com/oauth/access_token",profile:"https://graph.facebook.com/me?fields=id,name",scope:"public_profile",id:"FACEBOOK_CLIENT_ID",secret:"FACEBOOK_CLIENT_SECRET"},
 apple:{authorize:"https://appleid.apple.com/auth/authorize",token:"https://appleid.apple.com/auth/token",id:"APPLE_CLIENT_ID"}
};
const enabled=(e,n)=>n==="apple"?appleEnabled(e):!!(providers[n]&&e[providers[n].id]&&e[providers[n].secret]);
const cookie=(v,age,apple=false)=>"__Host-585oauth="+v+"; Path=/; Secure; HttpOnly; SameSite="+(apple?"None":"Lax")+"; Max-Age="+age;
const redirect=(url,extra={})=>new Response(null,{status:302,headers:{Location:url,"Cache-Control":"no-store",...extra}});
export async function sessionUser(req,env){return env.COMMUNITY_DB?accountUser(req,env.COMMUNITY_DB):null;}
export async function authRoute(req,env){
 const url=new URL(req.url),path=url.pathname,db=env.COMMUNITY_DB;
 if(!path.startsWith("/auth/"))return null;
 if(path.startsWith("/auth/email/"))return emailRoute(req,env);
 if(path==="/auth/link/ticket")return linkTicket(req,env);
 if(path==="/auth/battle-mode"){
  const user=await accountUser(req,db);if(!user)return reply({error:"Sign in first"},401);
  if(req.method==="GET"){const r=await db.prepare("SELECT enabled FROM radio_battle_ready WHERE user_id=?").bind(user.user_id).first();return reply({enabled:!!r?.enabled});}
  if(req.method!=="POST")return reply({error:"Method not allowed"},405);
  let b;try{b=await req.json();}catch{return reply({error:"Invalid request"},400);}
  if(typeof b.enabled!=="boolean")return reply({error:"Invalid setting"},400);
  await db.prepare("INSERT INTO radio_battle_ready(user_id,enabled) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled").bind(user.user_id,b.enabled?1:0).run();
  return reply({enabled:b.enabled});
 }
 if(path==="/auth/adopt-guest")return adoptGuest(req,env);
 if(path==="/auth/providers"&&req.method==="GET")return reply({providers:Object.keys(providers).filter(n=>enabled(env,n)),email:true});
 if(path==="/auth/me"&&req.method==="GET"){const user=await sessionUser(req,env);return reply({user},user?200:401);}
 if(path==="/auth/refresh"&&req.method==="POST"){
  const t=(req.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!t)return reply({error:"Sign in first"},401);
  const now=Date.now(),expires=now+30*86400000;
  const row=await db.prepare("UPDATE community_sessions SET expires_at=? WHERE token_hash=? AND expires_at>? RETURNING user_id").bind(expires,await digest(t),now).first();
  return row?reply({ok:true,expires_at:expires}):reply({error:"Sign in first"},401);
 }
 if(path==="/auth/logout"&&req.method==="POST"){
  const t=(req.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(t)await db.prepare("DELETE FROM community_sessions WHERE token_hash=?").bind(await digest(t)).run();return reply({ok:true});
 }
 if(path==="/auth/exchange"&&req.method==="POST"){
  if(!req.headers.get("Origin"))return reply({error:"Invalid exchange"},400);
  let code;try{code=(await req.json()).code;}catch{return reply({error:"Invalid exchange"},400);}
  if(!/^[a-f0-9]{64}$/.test(code||""))return reply({error:"Invalid exchange"},400);
  const row=await db.prepare("DELETE FROM community_exchanges WHERE code_hash=? AND expires_at>? RETURNING user_id,nickname").bind(await digest(code),Date.now()).first();
  if(!row)return reply({error:"Expired exchange"},401);
  const token=randomHex();await db.prepare("INSERT INTO community_sessions(token_hash,user_id,nickname,expires_at) VALUES(?,?,?,?)").bind(await digest(token),row.user_id,row.nickname,Date.now()+30*86400000).run();
  return reply({token,user:{id:row.user_id,nickname:row.nickname}});
 }
 const m=path.match(/^\/auth\/(google|facebook|apple)\/(start|callback)$/);
 if(!m)return reply({error:"Not found"},404);
 const [,name,action]=m,p=providers[name];
 if(!enabled(env,name))return reply({error:"This sign-in provider is not configured"},503);
 if((action==="start"&&req.method!=="GET")||(action==="callback"&&req.method!==(name==="apple"?"POST":"GET")))return reply({error:"Method not allowed"},405);
 const callback=(env.PUBLIC_API_BASE||url.origin)+"/auth/"+name+"/callback",site=env.PUBLIC_SITE;
 if(site!=="https://jonahcorona585.github.io/the-algorithmic-drudge/")return reply({error:"Invalid site configuration"},503);
 if(action==="start"){
  const ip=req.headers.get("CF-Connecting-IP");if(!ip||!env.COMMUNITY_SALT)return reply({error:"Sign-in unavailable"},503);
  const rate=await db.prepare("INSERT INTO community_rate(actor,minute,hits) VALUES(?,?,1) ON CONFLICT(actor,minute) DO UPDATE SET hits=hits+1 RETURNING hits").bind(await digest(env.COMMUNITY_SALT+":"+ip),Math.floor(Date.now()/60000)).first();
  if(rate.hits>12)return reply({error:"Too many attempts"},429);
  const ticket=url.searchParams.get("link"),link=ticket?await consumeLink(db,ticket,name):null;
  if(ticket&&!link)return reply({error:"Expired link request"},400);
  const state=randomHex(),verifier=randomHex(),stateHash=await digest(state);
  await db.prepare("INSERT INTO community_oauth(state_hash,provider,verifier,expires_at) VALUES(?,?,?,?)").bind(stateHash,name,verifier,Date.now()+600000).run();
  if(link)await db.prepare("INSERT INTO radio_auth_pending_links(state_hash,user_id,expires_at) VALUES(?,?,?)").bind(stateHash,link.user_id,Date.now()+600000).run();
  const dest=new URL(p.authorize);
  dest.search=new URLSearchParams({client_id:env[p.id],redirect_uri:callback,response_type:"code",scope:p.scope||"name email",state}).toString();
  if(name==="google"){dest.searchParams.set("code_challenge",b64(await crypto.subtle.digest("SHA-256",enc.encode(verifier))));dest.searchParams.set("code_challenge_method","S256");}
  if(name==="apple"){dest.searchParams.set("response_mode","form_post");dest.searchParams.set("nonce",verifier);}
  return redirect(dest.toString(),{"Set-Cookie":cookie(state,600,name==="apple")});
 }
 let params=url.searchParams;if(name==="apple"){try{params=await req.formData();}catch{return reply({error:"Invalid Apple response"},400);}}
 const state=params.get("state"),code=params.get("code"),saved=(req.headers.get("Cookie")||"").match(/(?:^|; )__Host-585oauth=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!state||state!==saved||!code)return reply({error:"Sign-in cancelled or expired"},400);
 const stateHash=await digest(state);
 const row=await db.prepare("DELETE FROM community_oauth WHERE state_hash=? AND provider=? AND expires_at>? RETURNING verifier").bind(stateHash,name,Date.now()).first();
 if(!row)return reply({error:"Sign-in expired"},400);
 const link=await db.prepare("DELETE FROM radio_auth_pending_links WHERE state_hash=? AND expires_at>? RETURNING user_id").bind(stateHash,Date.now()).first();
 const form=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:callback,client_id:env[p.id]}),headers={"Content-Type":"application/x-www-form-urlencoded"};
 if(name==="google")form.set("code_verifier",row.verifier);
 form.set("client_secret",name==="apple"?await appleSecret(env):env[p.secret]);
 const exchange=await fetch(p.token,{method:"POST",headers,body:form});
 if(!exchange.ok)return reply({error:"Provider sign-in failed"},502);
 const tok=await exchange.json();let id,nickname="Listener";
 if(name==="apple"){
  const claims=await verifyApple(tok.id_token,env,row.verifier);if(!claims)return reply({error:"Apple identity could not be verified"},401);
  id=claims.sub;
  try{const u=JSON.parse(params.get("user")||"{}");nickname=[u.name?.firstName,u.name?.lastName].filter(Boolean).join(" ").trim()||nickname;}catch{}
 }else{
  if(!tok.access_token)return reply({error:"Provider returned no token"},502);
  const profile=await fetch(p.profile,{headers:{Authorization:"Bearer "+tok.access_token}});
  if(!profile.ok)return reply({error:"Provider profile unavailable"},502);
  const u=await profile.json();id=u.sub||u.id;nickname=String(u.name||"Listener");
 }
 if(!id)return reply({error:"Provider identity unavailable"},502);
 nickname=nickname.replace(/[\u0000-\u001f<>]/g,"").trim().slice(0,22)||"Listener";
 const user=await socialUser(db,name,String(id),nickname,link?.user_id);
 if(!user)return reply({error:"This sign-in is already linked to another account"},409);
 const one=randomHex();await db.prepare("INSERT INTO community_exchanges(code_hash,user_id,nickname,expires_at) VALUES(?,?,?,?)").bind(await digest(one),user.user_id,user.nickname,Date.now()+60000).run();
 return redirect(site+"#radio-login="+one,{"Set-Cookie":cookie("",0,name==="apple")});
}

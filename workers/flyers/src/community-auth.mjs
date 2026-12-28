import {rememberPhoto} from "./community-park.mjs";
// OAuth providers are available only when their credentials are configured.
const encoder=new TextEncoder();
const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(s))),x=>x.toString(16).padStart(2,"0")).join("");}
const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const answer=(data,status=200)=>Response.json(data,{status});
const providers={
 google:{authorize:"https://accounts.google.com/o/oauth2/v2/auth",token:"https://oauth2.googleapis.com/token",profile:"https://openidconnect.googleapis.com/v1/userinfo",scope:"openid profile",id:"GOOGLE_CLIENT_ID",secret:"GOOGLE_CLIENT_SECRET"},
 facebook:{authorize:"https://www.facebook.com/dialog/oauth",token:"https://graph.facebook.com/oauth/access_token",profile:"https://graph.facebook.com/me?fields=id,name,picture",scope:"public_profile",id:"FACEBOOK_CLIENT_ID",secret:"FACEBOOK_CLIENT_SECRET"},
 x:{authorize:"https://twitter.com/i/oauth2/authorize",token:"https://api.x.com/2/oauth2/token",profile:"https://api.x.com/2/users/me?user.fields=profile_image_url",scope:"users.read tweet.read",id:"X_CLIENT_ID",secret:"X_CLIENT_SECRET"}
};
const enabled=(env,p)=>!!(p && env[p.id] && env[p.secret] && env.COMMUNITY_DB);
const cookie=(value,age)=>"__Host-585oauth="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age;
function redirect(url,extra={}){return new Response(null,{status:302,headers:{Location:url,...extra}});}
function token(req){return (req.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1];}
export async function sessionUser(req,env){
 const t=token(req);if(!t||!env.COMMUNITY_DB)return null;
 return await env.COMMUNITY_DB.prepare("SELECT user_id,nickname FROM community_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(t),Date.now()).first();
}
export async function authRoute(req,env){
 const url=new URL(req.url),path=url.pathname,db=env.COMMUNITY_DB;
 if(!path.startsWith("/auth/"))return null;
 if(path==="/auth/providers" && req.method==="GET")return answer({providers:Object.keys(providers).filter(k=>enabled(env,providers[k]))});
 if(path==="/auth/me" && req.method==="GET"){const user=await sessionUser(req,env);return answer({user},user?200:401);}
 if(path==="/auth/logout" && req.method==="POST"){
  const t=token(req);if(t&&db)await db.prepare("DELETE FROM community_sessions WHERE token_hash=?").bind(await hash(t)).run();return answer({ok:true});
 }
 if(path==="/auth/exchange" && req.method==="POST"){
  if(!db||!req.headers.get("Origin"))return answer({error:"Invalid exchange"},400);
  let code;try{code=(await req.json()).code;}catch{return answer({error:"Invalid exchange"},400);}
  if(typeof code!=="string"||!/^[a-f0-9]{64}$/.test(code))return answer({error:"Invalid exchange"},400);
  const row=await db.prepare("DELETE FROM community_exchanges WHERE code_hash=? AND expires_at>? RETURNING user_id,nickname").bind(await hash(code),Date.now()).first();
  if(!row)return answer({error:"Expired exchange"},401);
  const t=rand();await db.prepare("INSERT INTO community_sessions(token_hash,user_id,nickname,expires_at) VALUES(?,?,?,?)").bind(await hash(t),row.user_id,row.nickname,Date.now()+7*86400000).run();
  return answer({token:t,user:{id:row.user_id,nickname:row.nickname}});
 }
 const m=path.match(/^\/auth\/(google|facebook|x)\/(start|callback)$/);
 if(!m||req.method!=="GET")return answer({error:"Not found"},404);
 const [,name,action]=m,p=providers[name];
 if(!enabled(env,p))return answer({error:"Provider not configured"},503);
 const callback=(env.PUBLIC_API_BASE||url.origin)+"/auth/"+name+"/callback";
 const site=env.PUBLIC_SITE||"https://585radio.pages.dev/";
 if(!["https://585radio.pages.dev/","https://jonahcorona585.github.io/the-algorithmic-drudge/"].includes(site))return answer({error:"Invalid site configuration"},503);
 if(action==="start"){
  const ip=req.headers.get("CF-Connecting-IP");
  if(!ip||!env.COMMUNITY_SALT)return answer({error:"Sign-in unavailable"},503);
  const rate=await db.prepare("INSERT INTO community_rate(actor,minute,hits) VALUES(?,?,1) ON CONFLICT(actor,minute) DO UPDATE SET hits=hits+1 RETURNING hits").bind(await hash(env.COMMUNITY_SALT+":"+ip),Math.floor(Date.now()/60000)).first();
  if(rate.hits>12)return answer({error:"Too many attempts"},429);
  await db.batch(["community_oauth","community_exchanges","community_sessions"].map(t=>db.prepare("DELETE FROM "+t+" WHERE expires_at<=?").bind(Date.now())));
  const state=rand(),verifier=rand(),challenge=b64url(await crypto.subtle.digest("SHA-256",encoder.encode(verifier)));
  await db.prepare("INSERT INTO community_oauth(state_hash,provider,verifier,expires_at) VALUES(?,?,?,?)").bind(await hash(state),name,verifier,Date.now()+600000).run();
  const dest=new URL(p.authorize);dest.search=new URLSearchParams({client_id:env[p.id],redirect_uri:callback,response_type:"code",scope:p.scope,state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
  if(name==="facebook"){dest.searchParams.delete("code_challenge");dest.searchParams.delete("code_challenge_method");}
  return redirect(dest.toString(),{"Set-Cookie":cookie(state,600)});
 }
 const state=url.searchParams.get("state"),code=url.searchParams.get("code");
 const saved=(req.headers.get("Cookie")||"").match(/(?:^|; )__Host-585oauth=([a-f0-9]{64})(?:;|$)/)?.[1];
 if(!state||state!==saved||!code)return answer({error:"Sign-in was cancelled or expired"},400);
 const row=await db.prepare("DELETE FROM community_oauth WHERE state_hash=? AND provider=? AND expires_at>? RETURNING verifier").bind(await hash(state),name,Date.now()).first();
 if(!row)return answer({error:"Sign-in expired"},400);
 const form=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:callback,client_id:env[p.id],code_verifier:row.verifier});
 const headers={"Content-Type":"application/x-www-form-urlencoded"};
 if(name==="facebook")form.delete("code_verifier");
 if(name==="x")headers.Authorization="Basic "+btoa(env[p.id]+":"+env[p.secret]);else form.set("client_secret",env[p.secret]);
 const exchange=await fetch(p.token,{method:"POST",headers,body:form});
 if(!exchange.ok)return answer({error:"Provider sign-in failed"},502);
 const tok=await exchange.json();if(!tok.access_token)return answer({error:"Provider returned no token"},502);
 const profile=await fetch(p.profile,{headers:{Authorization:"Bearer "+tok.access_token}});
 if(!profile.ok)return answer({error:"Provider profile unavailable"},502);
 const raw=await profile.json(),u=name==="x"?raw.data:raw,id=u?.sub||u?.id;
 if(!id)return answer({error:"Provider profile unavailable"},502);
 const uid=await hash(name+":"+id),nickname=String(u.name||u.username||"Listener").trim().slice(0,24)||"Listener",one=rand();
 const photo=name==="google"?u.picture:name==="facebook"?u.picture?.data?.url:u.profile_image_url;
 if(photo){try{await rememberPhoto(db,uid,name,photo);}catch{/* Login remains available if park storage is unavailable. */}}
 await db.prepare("INSERT INTO community_exchanges(code_hash,user_id,nickname,expires_at) VALUES(?,?,?,?)").bind(await hash(one),uid,nickname,Date.now()+60000).run();
 return redirect(site+"#radio-login="+one,{"Set-Cookie":cookie("",0)});
}

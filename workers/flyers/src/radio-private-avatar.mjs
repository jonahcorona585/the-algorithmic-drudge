import {resolveMember} from "./radio-points.mjs";
import {verifier,iv,ciphertext} from "./private-avatar-pack.mjs";
const enc=new TextEncoder();
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Authorization"};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const defaults={outfit:"auto",pose:"auto",visibility:"public"};
const settingsOf=x=>({outfit:["auto","wheat","winter","natural","warm"].includes(x?.outfit)?x.outfit:"auto",pose:["auto","stand","seat"].includes(x?.pose)?x.pose:"auto",visibility:x?.visibility==="private"?"private":"public"});
const base=new Set(["wheat","winter-blue","winter-red","natural-blue","natural-red","warm-blue","warm-red"]);
const variants=new Set([...base].flatMap(x=>[x+"-stand",x+"-seat"]));
async function publish(db,key,variant,settings){
 if(settings.visibility==="private")return db.prepare("DELETE FROM radio_avatar_publications WHERE owner_key=?").bind(key).run();
 return db.prepare("INSERT INTO radio_avatar_publications(owner_key,variant,pose,version) VALUES(?,?,?,1) ON CONFLICT(owner_key) DO UPDATE SET variant=excluded.variant,pose=excluded.pose,version=version+1 WHERE variant<>excluded.variant OR pose<>excluded.pose").bind(key,variant,settings.pose).run();
}
export async function privateAvatarRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB,bucket=env.UPLOADS;if(!db||!bucket)return reply({error:"Avatar storage unavailable"},503);
 const url=new URL(req.url);let body={};
 if(req.method==="POST"){
  if(Number(req.headers.get("Content-Length")||0)>2048)return reply({error:"Request too large"},413);
  try{const s=await req.text();if(s.length>2048)throw Error();body=JSON.parse(s);}catch{return reply({error:"Invalid request"},400);}
 }else if(req.method!=="GET")return reply({error:"Method not allowed"},405);
 const member=await resolveMember(req,db,body.avatar_id||url.searchParams.get("member"));
 if(!member)return reply({error:"Sign in and enter the park first"},401);
 if(req.method==="POST"&&body.action==="claim"){
  const code=body.code;
  if(typeof code!=="string"||!/^[a-f0-9]{64}$/.test(code)||await digest(code)!==verifier)return reply({error:"Invalid private claim code"},403);
  const objectKey="private-avatars/personal-starter-v1.json";
  if(!await bucket.head(objectKey)){
   const key=await crypto.subtle.importKey("raw",hex(code),"AES-GCM",false,["decrypt"]);
   const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(iv)},key,un64(ciphertext));
   await bucket.put(objectKey,clear,{httpMetadata:{contentType:"application/json"}});
  }
  const existing=await db.prepare("SELECT id FROM radio_private_avatar WHERE owner_key=?").bind(member.key).first();
  if(existing&&existing.id!=="personal-starter")return reply({error:"This account already has an avatar"},409);
  const claimed=await db.prepare("INSERT INTO radio_private_avatar(id,owner_key,object_key,settings) VALUES('personal-starter',?,?,?) ON CONFLICT(id) DO UPDATE SET owner_key=excluded.owner_key WHERE radio_private_avatar.owner_key LIKE 'g:%' OR radio_private_avatar.owner_key=excluded.owner_key RETURNING owner_key").bind(member.key,objectKey,JSON.stringify(defaults)).first();
  if(!claimed)return reply({error:"This avatar is already linked to another account"},409);
 }
 const row=await db.prepare("SELECT id,object_key,settings FROM radio_private_avatar WHERE owner_key=?").bind(member.key).first();
 if(!row)return reply({error:"No custom avatar linked"},404);
 let settings=settingsOf(JSON.parse(row.settings));
 if(req.method==="POST"){
  if(body.action==="settings"){
   settings=settingsOf(body.settings);
   await db.prepare("UPDATE radio_private_avatar SET settings=? WHERE owner_key=?").bind(JSON.stringify(settings),member.key).run();
   if(settings.visibility==="private")await publish(db,member.key,"wheat",settings);
   return reply({settings});
  }
  if(body.action==="publish"){
   if(!base.has(body.variant))return reply({error:"Unknown outfit"},400);
   await publish(db,member.key,body.variant,settings);return reply({settings});
  }
  if(body.action==="claim")return reply({settings});
  return reply({error:"Unknown action"},400);
 }
 const variant=url.searchParams.get("variant");
 if(!variant)return reply({settings});
 if(!variants.has(variant))return reply({error:"Unknown pose"},400);
 const object=await bucket.get(row.object_key);if(!object)return reply({error:"Avatar unavailable"},503);
 const pack=await object.json();if(!pack[variant])return reply({error:"Pose unavailable"},404);
 return new Response(un64(pack[variant]),{headers:{...headers,"Content-Type":"image/webp"}});
}
export async function publicAvatarRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="GET")return reply({error:"Method not allowed"},405);
 const u=new URL(req.url),id=u.searchParams.get("member"),requested=u.searchParams.get("pose");
 if(!/^[a-f0-9-]{36}$/.test(id||"")||!["stand","seat"].includes(requested))return reply({error:"Invalid avatar"},400);
 const row=await env.DB.prepare("SELECT p.variant,p.pose,a.object_key FROM park_avatars v JOIN radio_avatar_publications p ON p.owner_key='u:'||v.user_id JOIN radio_private_avatar a ON a.owner_key=p.owner_key WHERE v.avatar_id=? AND v.last_seen>?").bind(id,Date.now()-90000).first();
 if(!row||!base.has(row.variant))return reply({error:"Avatar unavailable"},404);
 const pose=["stand","seat"].includes(row.pose)?row.pose:requested;
 const object=await env.UPLOADS.get(row.object_key);if(!object)return reply({error:"Avatar unavailable"},503);
 const pack=await object.json(),data=pack[row.variant+"-"+pose];if(!data)return reply({error:"Pose unavailable"},404);
 return new Response(un64(data),{headers:{...headers,"Content-Type":"image/webp"}});
}

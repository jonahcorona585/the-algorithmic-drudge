import {resolveMember} from "./radio-points.mjs";
import {verifier,iv,ciphertext} from "./private-avatar-pack.mjs";
const enc=new TextEncoder(),dec=new TextDecoder();
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Authorization"};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const defaults={outfit:"auto",pose:"auto"};
const settingsOf=x=>({outfit:["auto","wheat","winter","natural","warm"].includes(x?.outfit)?x.outfit:"auto",pose:["auto","stand","seat"].includes(x?.pose)?x.pose:"auto"});
const variants=new Set(["wheat","winter-blue","winter-red","natural-blue","natural-red","warm-blue","warm-red"].flatMap(x=>[x+"-stand",x+"-seat"]));
let ready;
async function schema(db){
 if(!ready)ready=db.prepare("CREATE TABLE IF NOT EXISTS radio_private_avatar (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL UNIQUE, object_key TEXT NOT NULL, settings TEXT NOT NULL)").run().catch(e=>{ready=null;throw e;});
 return ready;
}
export async function privateAvatarRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB,bucket=env.UPLOADS;if(!db||!bucket)return reply({error:"Avatar storage unavailable"},503);
 await schema(db);
 const url=new URL(req.url);
 let body={};
 if(req.method==="POST"){
  if(Number(req.headers.get("Content-Length")||0)>2048)return reply({error:"Request too large"},413);
  try{const s=await req.text();if(s.length>2048)throw Error();body=JSON.parse(s);}catch{return reply({error:"Invalid request"},400);}
 }else if(req.method!=="GET")return reply({error:"Method not allowed"},405);
 const member=await resolveMember(req,db,body.avatar_id||url.searchParams.get("member"));
 if(!member)return reply({error:"Join the park first"},401);
 if(req.method==="POST"&&body.action==="claim"){
  const code=body.code;
  if(typeof code!=="string"||!/^[a-f0-9]{64}$/.test(code)||await digest(code)!==verifier)return reply({error:"Invalid private claim code"},403);
  try{
   const key=await crypto.subtle.importKey("raw",hex(code),"AES-GCM",false,["decrypt"]);
   const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(iv)},key,un64(ciphertext));
   const objectKey="private-avatars/personal-starter-v1.json";
   if(!await bucket.head(objectKey))await bucket.put(objectKey,clear,{httpMetadata:{contentType:"application/json"}});
   const existing=await db.prepare("SELECT id FROM radio_private_avatar WHERE owner_key=?").bind(member.key).first();
   if(existing&&existing.id!=="personal-starter")return reply({error:"This account already has an avatar"},409);
   await db.prepare("INSERT INTO radio_private_avatar(id,owner_key,object_key,settings) VALUES('personal-starter',?,?,?) ON CONFLICT(id) DO UPDATE SET owner_key=excluded.owner_key").bind(member.key,objectKey,JSON.stringify(defaults)).run();
  }catch{return reply({error:"Unable to unlock avatar"},503);}
 }
 const row=await db.prepare("SELECT id,object_key,settings FROM radio_private_avatar WHERE owner_key=?").bind(member.key).first();
 if(!row)return reply({error:"No private avatar linked"},404);
 if(req.method==="POST"){
  if(body.action==="settings"){
   const settings=settingsOf(body.settings);
   await db.prepare("UPDATE radio_private_avatar SET settings=? WHERE owner_key=?").bind(JSON.stringify(settings),member.key).run();
   return reply({settings});
  }
  if(body.action==="claim")return reply({settings:settingsOf(JSON.parse(row.settings))});
  return reply({error:"Unknown action"},400);
 }
 const variant=url.searchParams.get("variant");
 if(!variant)return reply({settings:settingsOf(JSON.parse(row.settings))});
 if(!variants.has(variant))return reply({error:"Unknown pose"},400);
 const object=await bucket.get(row.object_key);if(!object)return reply({error:"Avatar unavailable"},503);
 const pack=await object.json();if(!pack[variant])return reply({error:"Pose unavailable"},404);
 return new Response(un64(pack[variant]),{headers:{...headers,"Content-Type":"image/webp","Content-Disposition":"inline"}});
}

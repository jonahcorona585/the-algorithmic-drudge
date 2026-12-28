import {resolveMember,registerMember,award,ensurePoints} from "./radio-points.mjs";
const catalog=[
 {id:"amber-frame",type:"frame",name:"Amber frame",cost:25},
 {id:"ice-frame",type:"frame",name:"Ice frame",cost:25},
 {id:"violet-frame",type:"frame",name:"Violet frame",cost:25},
 {id:"amber-bubble",type:"bubble",name:"Amber chat bubble",cost:40},
 {id:"ice-bubble",type:"bubble",name:"Ice chat bubble",cost:40},
 {id:"park-patron",type:"badge",name:"Park Patron badge",cost:75}
];
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","Vary":"Authorization"};
const reply=(d,s=200)=>Response.json(d,{status:s,headers});
const dayStart=()=>Math.floor(Date.now()/86400000)*86400000;
const balanceSql="COALESCE((SELECT points FROM radio_members WHERE actor_key=?),0)-COALESCE((SELECT SUM(cost-payout) FROM radio_reward_redemptions WHERE actor_key=?),0)";
async function state(db,m){
 const balance=await db.prepare("SELECT "+balanceSql+" AS balance").bind(m.key,m.key).first();
 const owned=await db.prepare("SELECT item FROM radio_reward_redemptions WHERE actor_key=? AND kind='item'").bind(m.key).all();
 const equip=await db.prepare("SELECT frame,bubble,badge FROM radio_reward_equips WHERE actor_key=?").bind(m.key).first();
 const spins=await db.prepare("SELECT COUNT(*) AS n FROM radio_reward_redemptions WHERE actor_key=? AND kind='spin' AND created_at>=?").bind(m.key,dayStart()).first();
 const check=await db.prepare("SELECT 1 AS yes FROM radio_point_events WHERE event_key=?").bind("daily:"+m.key+":"+dayStart()).first();
 return {balance:Math.max(0,Number(balance?.balance)||0),owned:(owned.results||[]).map(r=>r.item),equipped:equip||{frame:"",bubble:"",badge:""},checkedIn:!!check,spinsLeft:Math.max(0,3-Number(spins?.n||0)),catalog};
}
export async function rewardsRoute(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 const db=env.DB;if(!db)return reply({error:"Rewards unavailable"},503);
 let body={};if(req.method==="POST"){
  try{const s=await req.text();if(s.length>2048)throw Error();body=JSON.parse(s);}catch{return reply({error:"Invalid request"},400);}
 }else if(req.method!=="GET")return reply({error:"Method not allowed"},405);
 const m=await resolveMember(req,db,body.avatar_id||new URL(req.url).searchParams.get("member"));
 if(!m)return reply({error:"Join the park first"},401);
 await ensurePoints(db);await registerMember(db,m);
 if(req.method==="GET")return reply(await state(db,m));
 if(body.action==="checkin"){
  await award(db,m,"daily:"+m.key+":"+dayStart(),"daily",5);
 }else if(body.action==="buy"||body.action==="spin"){
  if(typeof body.request_id!=="string"||!/^[a-f0-9-]{36}$/.test(body.request_id))return reply({error:"Invalid request ID"},400);
  const id=m.key+":"+body.request_id;
  const previous=await db.prepare("SELECT item,payout FROM radio_reward_redemptions WHERE id=?").bind(id).first();
  if(previous)return reply({...await state(db,m),result:previous});
  const item=body.action==="buy"?catalog.find(i=>i.id===body.item):null;
  if(body.action==="buy"&&!item)return reply({error:"Unknown reward"},400);
  const cost=item?item.cost:10;
  const random=crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
  const payout=item?0:random<.5?0:random<.9?15:30;
  const kind=item?"item":"spin",label=item?item.id:"arcade-spin";
  const q="INSERT OR IGNORE INTO radio_reward_redemptions(id,actor_key,kind,item,cost,payout,created_at) SELECT ?,?,?,?,?,?,? WHERE ("+balanceSql+")>=? AND "+(item?"NOT EXISTS(SELECT 1 FROM radio_reward_redemptions WHERE actor_key=? AND kind='item' AND item=?)":"(SELECT COUNT(*) FROM radio_reward_redemptions WHERE actor_key=? AND kind='spin' AND created_at>=?)<3")+" RETURNING item,payout";
  const row=await db.prepare(q).bind(id,m.key,kind,label,cost,payout,Date.now(),m.key,m.key,cost,m.key,item?item.id:dayStart()).first();
  if(!row)return reply({error:"Not enough points, already owned, or daily spin limit reached",...await state(db,m)},409);
  return reply({...await state(db,m),result:row});
 }else if(body.action==="equip"){
  const item=catalog.find(i=>i.id===body.item);
  const type=item?.type||body.type;
  if(!["frame","bubble","badge"].includes(type))return reply({error:"Invalid reward type"},400);
  if(item&&!await db.prepare("SELECT 1 AS yes FROM radio_reward_redemptions WHERE actor_key=? AND kind='item' AND item=?").bind(m.key,item.id).first())return reply({error:"Unlock this reward first"},403);
  if(!item&&body.item)return reply({error:"Unknown reward"},400);
  await db.prepare("INSERT INTO radio_reward_equips(actor_key,"+type+") VALUES(?,?) ON CONFLICT(actor_key) DO UPDATE SET "+type+"=excluded."+type).bind(m.key,item?.id||"").run();
 }else return reply({error:"Unknown action"},400);
 return reply(await state(db,m));
}

import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "./worker.js";
const db=new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
class S{
 constructor(sql,args=[]){this.sql=sql;this.args=args;}
 bind(...args){return new S(this.sql,args);}
 async first(){return db.prepare(this.sql).get(...this.args);}
 async all(){return {results:db.prepare(this.sql).all(...this.args)};}
 async run(){return db.prepare(this.sql).run(...this.args);}
}
const binding={prepare:q=>new S(q),batch:async ss=>{for(const s of ss)await s.run();return [];}};
const env={COMMUNITY_DB:binding,COMMUNITY_SALT:"test",GOOGLE_CLIENT_ID:"id",GOOGLE_CLIENT_SECRET:"secret"};
async function req(path,body,token){
 const headers={"CF-Connecting-IP":"127.0.0.1",Origin:"https://585radio.pages.dev"};
 if(token)headers.Authorization="Bearer "+token;
 if(body)headers["Content-Type"]="application/json";
 return worker.fetch(new Request("https://worker.example"+path,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined}),env);
}
globalThis.fetch=async url=>{
 const s=String(url);
 if(s.includes("oauth2.googleapis"))return Response.json({access_token:"test"});
 if(s.includes("userinfo"))return Response.json({sub:"123",name:"Listener",picture:"https://lh3.googleusercontent.com/photo"});
 if(s.includes("lh3.googleusercontent.com"))return new Response(new Uint8Array([1,2,3]),{headers:{"Content-Type":"image/jpeg"}});
 throw Error("Unexpected fetch");
};
let r=await req("/auth/google/start");
const state=new URL(r.headers.get("location")).searchParams.get("state");
r=await worker.fetch(new Request("https://worker.example/auth/google/callback?state="+state+"&code=test",{headers:{Cookie:"__Host-585oauth="+state}}),env);
assert.equal(r.status,302);
const code=new URL(r.headers.get("location")).hash.split("=")[1];
r=await req("/auth/exchange",{code});const {token}=await r.json();assert.ok(token);
assert.equal((await req("/park/avatar",{action:"join",consent:false},token)).status,400);
assert.equal((await req("/park/avatar",{action:"join",consent:true},token)).status,200);
let list=await (await req("/park/avatars")).json();assert.equal(list.avatars.length,1);assert.equal(list.avatars[0].photo,undefined);
assert.equal((await req("/park/photo/"+list.avatars[0].avatar_id)).status,200);
assert.equal((await req("/park/avatar",{action:"remove"},token)).status,200);
list=await (await req("/park/avatars")).json();assert.equal(list.avatars.length,0);
console.log("Park avatar consent and removal tests passed");

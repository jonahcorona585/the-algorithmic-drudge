import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "./worker.js";
const db=new DatabaseSync(":memory:");db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
class S{constructor(sql,args=[]){this.sql=sql;this.args=args}bind(...args){return new S(this.sql,args)}async first(){return db.prepare(this.sql).get(...this.args)}async run(){return db.prepare(this.sql).run(...this.args)}}
const binding={prepare:q=>new S(q),batch:async ss=>{for(const s of ss)await s.run();return []}};
const env={COMMUNITY_DB:binding,COMMUNITY_SALT:"salt",GOOGLE_CLIENT_ID:"id",GOOGLE_CLIENT_SECRET:"secret"};
async function req(path,opts={}){return worker.fetch(new Request("https://worker.example"+path,{...opts,headers:{"CF-Connecting-IP":"127.0.0.1",...(opts.headers||{})}}),env)}
let r=await req("/auth/google/start");assert.equal(r.status,302);let u=new URL(r.headers.get("location"));assert.equal(u.searchParams.get("code_challenge_method"),"S256");const state=u.searchParams.get("state");
globalThis.fetch=async url=>String(url).includes("oauth2.googleapis")?Response.json({access_token:"test"}):Response.json({sub:"123",name:"Test Listener"});
r=await req("/auth/google/callback?state="+state+"&code=test",{headers:{Cookie:"__Host-585oauth="+state}});assert.equal(r.status,302);
const code=new URL(r.headers.get("location")).hash.split("=")[1];
r=await req("/auth/exchange",{method:"POST",headers:{Origin:"https://585radio.pages.dev","Content-Type":"application/json"},body:JSON.stringify({code})});assert.equal(r.status,200);const {token}=await r.json();assert.ok(token);
r=await req("/auth/me",{headers:{Authorization:"Bearer "+token}});assert.equal((await r.json()).user.nickname,"Test Listener");
console.log("OAuth mock flow passed");

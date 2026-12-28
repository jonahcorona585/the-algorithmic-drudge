import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "./worker.js";
const db=new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
class Statement {
 constructor(sql,args=[]){this.sql=sql;this.args=args;}
 bind(...args){return new Statement(this.sql,args);}
 async first(){return db.prepare(this.sql).get(...this.args);}
 async all(){return {results:db.prepare(this.sql).all(...this.args)};}
 async run(){return db.prepare(this.sql).run(...this.args);}
}
const binding={prepare:s=>new Statement(s),batch:async statements=>{
 db.exec("BEGIN");try{const out=[];for(const s of statements){const stmt=db.prepare(s.sql);if(/^SELECT/i.test(s.sql.trim()))out.push({results:stmt.all(...s.args)});else{stmt.run(...s.args);out.push({results:[]});}}db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}
}};
globalThis.fetch=async()=>Response.json({tracks:[{id:"track1"}]});
const env={COMMUNITY_DB:binding,COMMUNITY_SALT:"test-salt",MODERATION_TOKEN:"test-token"};
async function request(path,method="GET",body,ip="127.0.0.1",origin="https://585radio.pages.dev"){
 const headers={"Origin":origin,"CF-Connecting-IP":ip,"Content-Type":"application/json"};
 const r=await worker.fetch(new Request("https://example.test"+path,{method,headers,body:body?JSON.stringify(body):undefined}),env);
 return [r.status,await r.json()];
}
assert.equal((await request("/health"))[0],200);
assert.equal((await request("/posts","POST",{message:"Hello Rochester"}))[0],201);
assert.equal((await request("/posts"))[1].posts[0].nickname,"Anonymous");
assert.equal((await request("/tracks/track1/comments","POST",{message:"Great track"}))[0],201);
assert.equal((await request("/tracks/track1/comments"))[1].comments.length,1);
assert.equal((await request("/tracks/missing/comments","POST",{message:"Test"}))[0],404);
for(let i=1;i<=5;i++){const [,data]=await request("/tracks/track1/requests","POST",{},"127.0.0."+i);assert.equal(data.count,i);assert.equal(data.queued,i===5);}
assert.equal((await request("/tracks/track1/requests","POST",{},"127.0.0.1"))[1].count,5);
assert.equal((await request("/posts","GET",undefined,"127.0.0.1","https://evil.example"))[0],403);
console.log("Community service tests passed");

import assert from "node:assert/strict";
import {communityRoute} from "../src/community-route.mjs";
const db={async batch(){return [];},prepare(sql){return {bind(){return this;},async run(){return {};},async first(){return {value:"test-salt"};}};}};
const env={DB:db};
let r=await communityRoute(new Request("https://example.test/auth/providers",{headers:{Origin:"https://jonahcorona585.github.io"}}),env);
assert.equal(r.status,200);
assert.equal(r.headers.get("Access-Control-Allow-Origin"),"https://jonahcorona585.github.io");
assert.deepEqual(await r.json(),{providers:[],email:true});
r=await communityRoute(new Request("https://example.test/auth/providers",{headers:{Origin:"https://untrusted.example"}}),env);
assert.equal(r.status,403);
r=await communityRoute(new Request("https://example.test/park/status",{headers:{Origin:"https://jonahcorona585.github.io"}}),env);
assert.equal(r.status,401);
r=await communityRoute(new Request("https://example.test/auth/providers",{headers:{Origin:"https://jonahcorona585.github.io"}}),{...env,GOOGLE_CLIENT_ID:"test",GOOGLE_CLIENT_SECRET:"test"});
assert.deepEqual(await r.json(),{providers:["google"],email:true});
console.log("Community route tests passed.");


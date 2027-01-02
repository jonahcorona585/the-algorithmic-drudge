import assert from 'node:assert/strict';
import {communityRoute} from '../src/community-route.mjs';
const url='https://585-radio-api.jonahsanchez83.workers.dev';
const origins=['https://585radio.pages.dev','https://585hiphop.com','https://www.585hiphop.com','https://jonahcorona585.github.io','http://localhost:8080','http://localhost:8788'];
const denied=['http://585hiphop.com','https://585hiphop.com:444','https://585hiphop.com.evil.example','https://evil585hiphop.com','https://www.585hiphop.com.evil.example','https://untrusted.example','null','https://appleid.apple.com'];
const dbGuard={get DB(){throw Error('OPTIONS must not access DB')}};
function req(path,origin,method='OPTIONS',headers='content-type,authorization'){
 const h={'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':headers};
 if(origin!==null)h.Origin=origin;
 return new Request(url+path,{method,headers:h});
}
for(const path of ['/auth/email/login','/auth/exchange','/auth/refresh','/auth/me','/park/status']){
 for(const origin of origins){
  const r=await communityRoute(req(path,origin),dbGuard);
  assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
  assert.equal(r.headers.get('Vary'),'Origin');assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.equal(r.headers.get('Access-Control-Allow-Headers'),'Content-Type,Authorization');assert.equal(r.headers.get('Access-Control-Allow-Methods'),'GET,POST,OPTIONS');
  assert.equal(r.headers.has('Access-Control-Allow-Credentials'),false);
 }
 for(const origin of denied){const r=await communityRoute(req(path,origin),dbGuard);assert.equal(r.status,403);assert.equal(r.headers.has('Access-Control-Allow-Origin'),false);}
 const noOrigin=await communityRoute(req(path,null),dbGuard);assert.equal(noOrigin.status,204);assert.equal(noOrigin.headers.has('Access-Control-Allow-Origin'),false);
}
// Apple callback exception remains deliberately POST-only; no real provider exchange or database used.
const apple=await communityRoute(req('/auth/apple/callback','https://appleid.apple.com','POST'),{});
assert.equal(apple.status,503);assert.equal(apple.headers.has('Access-Control-Allow-Origin'),false);
const appleGet=await communityRoute(req('/auth/apple/callback','https://appleid.apple.com','GET'),{});assert.equal(appleGet.status,403);
const fakeDb={prepare(){return {bind(){return this},async run(){return {}},async first(){return {value:'test-salt'}}}}};
for(const origin of origins){
 const r=await communityRoute(req('/auth/providers',origin,'GET'),{DB:fakeDb,COMMUNITY_SALT:'fixture'});assert.equal(r.status,200);assert.deepEqual(await r.json(),{providers:[],email:true});assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
}
console.log('PASS exact 6 trusted origins across 5 auth/park endpoints; 40 hostile origins rejected; no DB access for OPTIONS; no wildcard or credentials; existing Apple callback and provider fixture behavior preserved');

import {randomHex} from "./radio-accounts.mjs";
const enc=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
export const appleEnabled=e=>!!(e.APPLE_CLIENT_ID&&e.APPLE_TEAM_ID&&e.APPLE_KEY_ID&&e.APPLE_PRIVATE_KEY);
export async function appleSecret(e){
 const pem=e.APPLE_PRIVATE_KEY.replace(/\\n/g,"\n").replace(/-----[^-]+-----|\s/g,"");
 const key=await crypto.subtle.importKey("pkcs8",un64(pem),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const now=Math.floor(Date.now()/1000),head=b64(enc.encode(JSON.stringify({alg:"ES256",kid:e.APPLE_KEY_ID}))),body=b64(enc.encode(JSON.stringify({iss:e.APPLE_TEAM_ID,iat:now,exp:now+300,aud:"https://appleid.apple.com",sub:e.APPLE_CLIENT_ID})));
 return head+"."+body+"."+b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,enc.encode(head+"."+body)));
}
export async function verifyApple(token,env,nonce){
 try{
  const [h,p,s,...rest]=token.split(".");if(rest.length||!s)return null;
  const header=JSON.parse(new TextDecoder().decode(un64(h))),claims=JSON.parse(new TextDecoder().decode(un64(p)));
  if(header.alg!=="RS256"||!header.kid||claims.iss!=="https://appleid.apple.com"||claims.aud!==env.APPLE_CLIENT_ID||claims.exp<=Date.now()/1000||claims.nonce!==nonce||!claims.sub)return null;
  const r=await fetch("https://appleid.apple.com/auth/keys");if(!r.ok)return null;
  const jwk=(await r.json()).keys.find(k=>k.kid===header.kid&&k.kty==="RSA");if(!jwk)return null;
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  return await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,un64(s),enc.encode(h+"."+p))?claims:null;
 }catch{return null;}
}

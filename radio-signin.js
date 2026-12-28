(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const by=id=>document.getElementById(id),status=by("status"),form=by("login"),google=by("google");
const key="585-community-token";
function read(){for(const s of [localStorage,sessionStorage])try{const v=s.getItem(key);if(v)return v;}catch{}return "";}
function save(token){for(const s of [localStorage,sessionStorage])try{s.setItem(key,token);}catch{}}
async function request(path,body,token=""){
 const headers={};if(body)headers["Content-Type"]="application/json";if(token)headers.Authorization="Bearer "+token;
 const r=await fetch(api+path,{method:body?"POST":"GET",headers,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json();if(!r.ok){const e=Error(data.error||"Sign-in unavailable.");e.status=r.status;throw e;}return data;
}
request("/auth/providers").then(d=>{
 const enabled=d.providers.includes("google");google.disabled=!enabled;
 by("google-status").textContent=enabled?"":"Google sign-in is not configured yet.";
}).catch(()=>{by("google-status").textContent="Google sign-in is currently unavailable.";});
google.onclick=()=>{location.assign(api+"/auth/google/start");};
form.onsubmit=async e=>{
 e.preventDefault();by("submit").disabled=true;status.textContent="";
 try{
  const d=await request("/auth/email/login",{email:by("email").value,password:by("password").value});
  if(!d.token)throw Error("Sign-in could not be completed.");
  save(d.token);by("password").value="";location.replace("./?joinPark=1");
 }catch(e){status.textContent=e.message;}finally{by("submit").disabled=false;}
};
const token=read();
if(token)request("/auth/me",null,token).then(async d=>{
 try{await request("/auth/refresh",{},token);}catch{}
 form.hidden=true;google.hidden=true;by("google-status").hidden=true;by("signed").hidden=false;
 status.textContent="Signed in as "+(d.user?.nickname||"your account")+".";
}).catch(e=>{if(e.status!==401)status.textContent="Could not verify your saved session. Try again when connected.";});
})();

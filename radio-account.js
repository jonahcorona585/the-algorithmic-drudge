(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const presence=document.querySelector(".park-presence");if(!presence)return;
const signup=document.getElementById("radio-signup");
const button=document.getElementById("radio-account-entry")||el("button","Sign in");
button.type="button";if(!button.id){button.className="radio-small-action";presence.append(button);}
const battle=el("button","Battle mode off");battle.type="button";battle.className="radio-small-action radio-battle-toggle";presence.append(battle);
const dialog=el("dialog");dialog.className="park-dialog radio-account-dialog";document.body.append(dialog);
const title=el("h2"),intro=el("p"),tabs=el("div"),loginTab=el("button","Sign in"),registerTab=el("button","Sign up"),
 providers=el("div"),divider=el("p","Or use email"),form=el("form"),email=el("input"),password=el("input"),recovery=el("input"),
 submit=el("button"),forgot=el("button","Forgot password?"),status=el("p"),close=el("button","Close");
const manage=el("div"),change=el("button","Create / edit player"),link=el("button","Link email login"),logout=el("button","Sign out"),
 ack=el("button","I saved my recovery code"),codebox=el("code");
for(const b of [loginTab,registerTab,forgot,close,change,link,logout,ack])b.type="button";
submit.type="submit";tabs.className="account-tabs";providers.className="account-providers";form.className="account-form";
divider.className="account-divider";forgot.className="account-text-action";status.setAttribute("role","status");
email.type="email";email.placeholder="Email address";email.autocomplete="email";email.required=true;email.setAttribute("aria-label","Email address");
password.type="password";password.minLength=12;password.maxLength=128;password.placeholder="Password (12+ characters)";password.required=true;password.setAttribute("aria-label","Password");
recovery.type="password";recovery.placeholder="Recovery code";recovery.autocomplete="off";recovery.setAttribute("aria-label","Recovery code");
tabs.append(loginTab,registerTab);form.append(email,password,recovery,submit,forgot);manage.append(change,link,logout);
dialog.append(title,intro,tabs,providers,divider,form,manage,codebox,ack,status,close);
codebox.hidden=ack.hidden=true;
const account=()=>window.__585ParkAccount;
let mode="login",sequence=0;
async function req(path,body,auth=true){
 const h={};if(body)h["Content-Type"]="application/json";if(auth&&account()?.token())h.Authorization="Bearer "+account().token();
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Account unavailable");return d;
}
function fields(next=mode){
 mode=next;const signed=!!account()?.token(),normal=!signed&&["login","register"].includes(mode);
 title.textContent=signed?"My radio account":mode==="register"?"Create your account":mode==="reset"?"Reset password":"Sign in to 585 Radio";
 intro.textContent=signed?"Manage your player and sign-in methods.":mode==="register"?"Join downtown, chat and save your player.":"";
 intro.hidden=!intro.textContent;tabs.hidden=!normal;
 loginTab.setAttribute("aria-pressed",String(mode==="login"));registerTab.setAttribute("aria-pressed",String(mode==="register"));
 form.hidden=signed&&mode!=="link";manage.hidden=!signed;change.hidden=link.hidden=logout.hidden=!signed;
 providers.hidden=mode==="reset"||mode==="link";divider.hidden=!normal||!providers.childElementCount;
 recovery.hidden=mode!=="reset";recovery.required=!recovery.hidden;
 password.autocomplete=mode==="login"?"current-password":"new-password";
 submit.textContent=({login:"Sign in",register:"Create account",reset:"Reset password",link:"Link email"})[mode];
 forgot.hidden=mode!=="login";
}
async function open(requested="login"){
 const n=++sequence;status.textContent="";codebox.hidden=ack.hidden=true;close.hidden=false;form.hidden=false;
 providers.replaceChildren();fields(account()?.token()?"manage":typeof requested==="string"&&requested==="register"?"register":"login");
 if(!dialog.open)dialog.showModal();
 try{
  const d=await req("/auth/providers",null,false);if(n!==sequence)return;
  for(const [id,label] of [["google","Google"],["apple","Apple"],["facebook","Facebook"]]){
   if(!d.providers.includes(id))continue;
   const b=el("button",(account()?.token()?"Link ":"Continue with ")+label);b.type="button";
   b.onclick=async()=>{b.disabled=true;try{let url=api+"/auth/"+id+"/start";if(account()?.token()){const t=await req("/auth/link/ticket",{provider:id});url+="?link="+encodeURIComponent(t.ticket);}location.assign(url);}catch(e){status.textContent=e.message;b.disabled=false;}};
   providers.append(b);
  }
  divider.hidden=!["login","register"].includes(mode)||!providers.childElementCount;
 }catch(e){status.textContent=e.message;}
}
button.onclick=()=>open("login");if(signup)signup.onclick=()=>open("register");
loginTab.onclick=()=>{status.textContent="";fields("login");};registerTab.onclick=()=>{status.textContent="";fields("register");};
forgot.onclick=()=>{status.textContent="";fields("reset");};link.onclick=()=>{status.textContent="";fields("link");};
close.onclick=()=>dialog.close();dialog.addEventListener("cancel",e=>{if(!codebox.hidden)e.preventDefault();});
form.onsubmit=async e=>{
 e.preventDefault();submit.disabled=true;status.textContent="";
 try{
  const action=mode,d=await req("/auth/email/"+action,{email:email.value,password:password.value,recovery_code:recovery.value},action==="link");
  password.value="";recovery.value="";
  if(action!=="link")await account().accept(d);
  if(d.recovery_code){
   codebox.textContent=d.recovery_code;codebox.hidden=ack.hidden=false;form.hidden=tabs.hidden=providers.hidden=divider.hidden=manage.hidden=close.hidden=true;
   status.textContent="Save this recovery code somewhere safe. It is shown only once.";
  }else dialog.close();
 }catch(e){status.textContent=e.message;}finally{submit.disabled=false;update();}
};
ack.onclick=()=>{codebox.textContent="";codebox.hidden=ack.hidden=true;close.hidden=false;dialog.close();};
logout.onclick=async()=>{await account().signout();dialog.close();update();};
change.onclick=()=>{dialog.close();account().openPark();};
let updateSequence=0;
async function update(){
 const n=++updateSequence,signed=!!account()?.token();button.textContent=signed?"My account":"Sign in";
 if(signup)signup.hidden=signed;
 battle.disabled=!signed;battle.textContent="Battle mode off";battle.setAttribute("aria-pressed","false");
 if(!signed)return;
 try{const on=await account().getBattle();if(n===updateSequence)paint(on);}catch{}
}
function paint(on){battle.textContent="Battle mode "+(on?"on 🎤":"off");battle.setAttribute("aria-pressed",String(on));battle.title="Toggle your battle-ready microphone in the park";}
battle.onclick=async()=>{battle.disabled=true;try{paint(await account().setBattle(battle.getAttribute("aria-pressed")!=="true"));}catch(e){await open();status.textContent=e.message;}finally{battle.disabled=false;}};
window.addEventListener("585:account-open",e=>open(e.detail||"login"));
window.addEventListener("585:park-identity",update);
window.addEventListener("585:account-warning",e=>{if(!dialog.open)open();status.textContent=e.detail;});
update();
})();

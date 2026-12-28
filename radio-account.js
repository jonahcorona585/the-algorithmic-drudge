(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev";
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const presence=document.querySelector(".park-presence");if(!presence)return;
const button=el("button","Account");button.type="button";button.className="radio-small-action";presence.append(button);
const battle=el("button","Battle mode off");battle.type="button";battle.className="radio-small-action radio-battle-toggle";presence.append(battle);
const dialog=el("dialog");dialog.className="park-dialog radio-account-dialog";document.body.append(dialog);
const title=el("h2","Radio account"),intro=el("p"),providers=el("div"),form=el("form"),mode=el("select"),name=el("input"),email=el("input"),password=el("input"),recovery=el("input"),submit=el("button","Continue"),status=el("p"),close=el("button","Close");
providers.className="account-providers";form.className="account-form";status.setAttribute("role","status");close.type="button";submit.type="submit";
name.placeholder="Park name";name.maxLength=22;name.autocomplete="nickname";email.type="email";email.placeholder="Email address";email.autocomplete="email";
password.type="password";password.minLength=12;password.maxLength=128;password.placeholder="Password (12+ characters)";
recovery.type="password";recovery.placeholder="Recovery code";recovery.autocomplete="off";
for(const [v,t] of [["login","Sign in with email"],["register","Create an account"],["reset","Reset password with recovery code"],["link","Link email login"]]){const o=el("option",t);o.value=v;mode.append(o);}
mode.setAttribute("aria-label","Account action");name.setAttribute("aria-label","Park name");email.setAttribute("aria-label","Email address");password.setAttribute("aria-label","Password");recovery.setAttribute("aria-label","Recovery code");
form.append(mode,name,email,password,recovery,submit);
const manage=el("div"),logout=el("button","Sign out"),change=el("button","Create / edit player"),ack=el("button","I saved my recovery code"),codebox=el("code");
for(const b of [logout,change,ack])b.type="button";
ack.hidden=true;codebox.hidden=true;manage.append(change,logout);
dialog.append(title,intro,providers,form,manage,codebox,ack,status,close);
const account=()=>window.__585ParkAccount;
async function req(path,body,auth=true){
 const h={};if(body)h["Content-Type"]="application/json";if(auth&&account()?.token())h.Authorization="Bearer "+account().token();
 const r=await fetch(api+path,{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Account unavailable");return d;
}
function fields(){
 const signed=!!account()?.token();
 for(const o of mode.options)o.disabled=signed?o.value!=="link":o.value==="link";
 if(signed&&mode.value!=="link")mode.value="link";
 if(!signed&&mode.value==="link")mode.value="login";
 name.hidden=mode.value!=="register";name.required=!name.hidden;
 recovery.hidden=mode.value!=="reset";recovery.required=!recovery.hidden;
 email.required=password.required=true;password.autocomplete=mode.value==="login"?"current-password":"new-password";
 title.textContent=signed?"Radio account":({login:"Sign in to 585 Radio",register:"Create your 585 Radio account",reset:"Recover your account"})[mode.value]||"Radio account";
 submit.textContent=({login:"Sign in",register:"Create account",reset:"Reset password",link:"Link email"})[mode.value];
 form.hidden=false;manage.hidden=!signed;change.hidden=!signed;
}
async function open(requested="login"){
 const action=typeof requested==="string"?requested:"login";
 status.textContent="";codebox.hidden=ack.hidden=true;providers.hidden=false;close.hidden=false;mode.value=account()?.token()?"link":action==="register"?"register":"login";fields();
 intro.textContent=account()?.token()?"Signed in as "+(account().name()||"your account")+". Manage your sign-in methods here.":"Create an account or sign in to chat, save your player and keep your points wallet.";
 providers.replaceChildren();dialog.showModal();
 try{
  const d=await req("/auth/providers",null,false);
  for(const [id,label] of [["google","Google"],["facebook","Facebook"],["apple","Apple"]]){
   const b=el("button",d.providers.includes(id)?(account()?.token()?"Link ":"Continue with ")+label:label+" · unavailable");b.type="button";b.disabled=!d.providers.includes(id);
   b.onclick=async()=>{b.disabled=true;try{let url=api+"/auth/"+id+"/start";if(account()?.token()){const t=await req("/auth/link/ticket",{provider:id});url+="?link="+encodeURIComponent(t.ticket);}location.assign(url);}catch(e){status.textContent=e.message;b.disabled=false;}};
   providers.append(b);
  }
 }catch(e){status.textContent=e.message;}
}
button.onclick=()=>open();
const signup=document.getElementById("radio-signup");if(signup)signup.onclick=()=>open("register");
close.onclick=()=>dialog.close();mode.onchange=fields;
dialog.addEventListener("cancel",e=>{if(!codebox.hidden)e.preventDefault();});
form.onsubmit=async e=>{
 e.preventDefault();submit.disabled=true;status.textContent="";
 try{
  const action=mode.value,d=await req("/auth/email/"+action,{email:email.value,password:password.value,nickname:name.value,recovery_code:recovery.value},action==="link");
  password.value="";recovery.value="";
  if(action!=="link")await account().accept(d);
  if(d.recovery_code){
   codebox.textContent=d.recovery_code;codebox.hidden=ack.hidden=false;form.hidden=true;providers.hidden=true;manage.hidden=true;close.hidden=true;
   status.textContent="Save this recovery code somewhere safe. It is shown only once.";
  }else{dialog.close();providers.hidden=false;}
 }catch(e){status.textContent=e.message;}finally{submit.disabled=false;update();}
};
ack.onclick=()=>{codebox.textContent="";codebox.hidden=ack.hidden=true;close.hidden=false;providers.hidden=false;dialog.close();};
logout.onclick=async()=>{await account().signout();dialog.close();update();};
change.onclick=()=>{dialog.close();account().openPark();};
let sequence=0;
async function update(){
 const n=++sequence,signed=!!account()?.token();button.textContent=signed?"My account":"Account";
 if(signup)signup.hidden=signed;
 battle.disabled=!signed;battle.textContent="Battle mode off";battle.setAttribute("aria-pressed","false");
 if(!signed)return;
 try{const on=await account().getBattle();if(n!==sequence)return;paint(on);}catch{}
}
function paint(on){battle.textContent="Battle mode "+(on?"on 🎤":"off");battle.setAttribute("aria-pressed",String(on));battle.title="Toggle your battle-ready microphone in the park";}
battle.onclick=async()=>{
 battle.disabled=true;
 try{const on=battle.getAttribute("aria-pressed")==="true";paint(await account().setBattle(!on));}
 catch(e){status.textContent=e.message;button.click();}
 finally{battle.disabled=false;}
};
window.addEventListener("585:account-open",e=>open(e.detail||"login"));
window.addEventListener("585:park-identity",update);
window.addEventListener("585:account-warning",e=>{if(!dialog.open)open();status.textContent=e.detail;});
update();
})();


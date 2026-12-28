/* Track comments and sharing for 585 Radio. */
(()=>{
 const API=(window.RADIO_COMMUNITY_API||"").replace(/\/$/,"");
 let token="";try{token=sessionStorage.getItem("585-community-token")||"";}catch{}
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 async function call(path,body){
  if(!API)throw Error("Comments are unavailable right now.");
  const headers={};if(token)headers.Authorization="Bearer "+token;if(body)headers["Content-Type"]="application/json";
  const r=await fetch(API+path,body?{method:"POST",headers,body:JSON.stringify(body)}:{headers});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Comments are unavailable");return d;
 }
 async function share(title,url){
  try{if(navigator.share){await navigator.share({title,url});return;}await navigator.clipboard.writeText(url);alert("Link copied.");}
  catch(e){if(e.name!=="AbortError")prompt("Copy this link",url);}
 }
 function formFor(label,submit){
  const f=el("form",null,"cp-form"),name=el("input"),msg=el("textarea"),btn=el("button","Post"),status=el("p","","cp-note");
  name.placeholder="Nickname (optional)";name.maxLength=24;msg.placeholder=label;msg.maxLength=400;msg.required=true;
  f.append(name,msg,btn,status);
  f.onsubmit=async e=>{e.preventDefault();btn.disabled=true;try{await submit({nickname:name.value,message:msg.value});f.reset();status.textContent="Posted.";}catch(err){status.textContent=err.message;}finally{btn.disabled=false;}};
  return f;
 }
 const style=el("style");style.textContent=`
  .cp-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
  .cp-actions button,.cp-small{font-size:12px;padding:8px 14px}
  .cp-note{font-size:13px;color:#bebbc0}
  .cp-comments{margin-top:12px}
  .cp-comments [hidden]{display:none!important}
  .cp-comments textarea{background:#101012;color:white;border:1px solid #555;border-radius:9px;padding:12px;font:inherit;width:100%;min-height:70px;resize:vertical}
 `;document.head.append(style);
 function attachTracks(){
  document.querySelectorAll(".talent-track").forEach(card=>{
   if(card.querySelector(".cp-comments"))return;
   const id=card.querySelector("[data-id]")?.dataset.id;
   if(!id||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return;
   const wrap=el("div",null,"cp-comments"),open=el("button","Comments","cp-small"),shareBtn=el("button","Share track","cp-small"),panel=el("div"),actions=el("div",null,"cp-actions"),status=el("p","","cp-note");
   panel.hidden=true;if(card.querySelector(".track-comments"))open.style.display="none";actions.append(open,shareBtn);wrap.append(actions,status,panel);card.append(wrap);
   shareBtn.onclick=()=>share("585 Radio track",location.origin+location.pathname+"?track="+encodeURIComponent(id)+"#rotation");
   async function comments(){
    panel.replaceChildren();
    try{
     const d=await call("/tracks/"+id+"/comments"),list=el("div");
     for(const c of d.comments||[]){const row=el("div",null,"cp-card");row.append(el("strong",c.nickname),el("p",c.message));list.append(row);}
     panel.append(list,formFor("Write an anonymous comment",async body=>{await call("/tracks/"+id+"/comments",body);await comments();}));
    }catch(e){panel.append(el("p",e.message,"cp-note"));}
   }
   open.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)comments();};
  });
 }
 const list=document.getElementById("talent-list");
 if(list){new MutationObserver(attachTracks).observe(list,{childList:true,subtree:true});attachTracks();}
})();

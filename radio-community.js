/* Community panel for 585 Radio. Set COMMUNITY_API after deploying the service. */
(()=> {
 const API=(window.RADIO_COMMUNITY_API||"").replace(/\/$/,""); let token="";try{token=sessionStorage.getItem("585-community-token")||"";}catch{}
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 async function call(path,body){
  if(!API)throw Error("Community service is awaiting setup.");
  const headers={};if(token)headers.Authorization="Bearer "+token;if(body)headers["Content-Type"]="application/json";const r=await fetch(API+path,body?{method:"POST",headers,body:JSON.stringify(body)}:{headers});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Community service unavailable");return d;
 }
 const style=el("style");style.textContent=`
 #platform-dialog{width:min(960px,94vw);max-height:88vh;overflow:auto;border:1px solid #555;border-radius:20px;background:#191a1d;color:#f6f2e9;padding:0}#platform-dialog [hidden]{display:none!important}#platform-dialog::backdrop{background:#000b}#platform-dialog #platform{margin:0} #platform{margin:45px 0;padding:clamp(18px,3vw,38px);background:#191a1d;border:1px solid #42434a;border-radius:20px}
 .cp-kicker{font:700 12px/1.4 monospace;color:#ff815a;letter-spacing:.14em}
 .cp-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(190px,1fr);gap:24px}
 .cp-card{border:1px solid #414146;border-radius:12px;padding:16px;margin:12px 0;background:#222328;overflow-wrap:anywhere}
 .cp-card p{white-space:pre-wrap;margin:8px 0}
 .cp-note{font-size:13px;color:#bebbc0}
 .cp-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
 .cp-actions button,.cp-small{font-size:12px;padding:8px 14px}
 .cp-form textarea{background:#101012;color:white;border:1px solid #555;border-radius:9px;padding:12px;font:inherit;width:100%;min-height:70px;resize:vertical}
 .cp-ad{border-left:3px solid #ff7544;background:#2a2220}
 .cp-comments{margin-top:12px}
 @media(max-width:720px){.cp-grid{grid-template-columns:1fr}}
 `;document.head.append(style);
 async function share(title,url){
  try{if(navigator.share){await navigator.share({title,url});return;}await navigator.clipboard.writeText(url);alert("Link copied.");}
  catch(e){if(e.name!=="AbortError")prompt("Copy this link",url);}
 }
 function formFor(label,submit){
  const f=el("form",null,"cp-form"),name=el("input"),msg=el("textarea"),btn=el("button","Post"),status=el("p","","cp-note");
  name.placeholder="Nickname (optional)";name.maxLength=24;msg.placeholder=label;msg.maxLength=label.includes("comment")?400:500;msg.required=true;
  f.append(name,msg,btn,status);
  f.onsubmit=async e=>{e.preventDefault();btn.disabled=true;try{await submit({nickname:name.value,message:msg.value});f.reset();status.textContent="Posted.";}catch(err){status.textContent=err.message;}finally{btn.disabled=false;}};
  return f;
 }
 const dialog=el("dialog");dialog.id="platform-dialog";dialog.setAttribute("aria-label","The Platform community"); const section=el("section");section.id="platform";
 section.append(el("div","585 RADIO / COMMUNITY","cp-kicker"),el("h2","The Platform"),el("p","Local voices, new music and conversations from the 585.","cp-note"));
 const grid=el("div",null,"cp-grid"),feed=el("div"),side=el("aside"),posts=el("div");
 const composer=formFor("What's happening in the 585?",async body=>{await call("/posts",body);await refresh();}); if(!API){composer.querySelectorAll("input,textarea,button").forEach(x=>x.disabled=true);} if(!API)feed.append(el("p","Community posting and comments are awaiting service setup.","cp-note"));feed.append(composer,posts);
 const ad=el("div",null,"cp-card cp-ad");ad.append(el("div","ADVERTISEMENT","cp-kicker"),el("p","Promote your business or music on 585 Radio."));const link=el("a","Explore placements ↗");link.href="#advertise";link.onclick=()=>{const d=document.getElementById("advertise");if(d?.tagName==="DETAILS")d.open=true;};ad.append(link);
 const station=el("button","Share 585 Radio","cp-small");station.onclick=()=>share("585 Radio",location.origin+location.pathname);
 side.append(ad,station);grid.append(feed,side);section.append(grid); const mobile=el("button","Platform","cp-small");mobile.onclick=()=>dialog.showModal();document.querySelector("header")?.append(mobile);
 const close=el("button","Close ×","cp-small");close.onclick=()=>dialog.close();section.prepend(close);dialog.append(section);document.body.append(dialog);
 const openFromHash=()=>{if(location.hash==="#platform"&&!dialog.open)dialog.showModal();};window.addEventListener("hashchange",openFromHash);openFromHash();
 document.querySelectorAll("header nav").forEach(n=>{const a=el("a","Platform");a.href="#platform";a.onclick=e=>{e.preventDefault();dialog.showModal();};n.append(a);});


 const account=el("div",null,"cp-actions");section.insertBefore(account,grid);
 async function accountUI(){
  if(!API){account.append(el("span","Sign-in is awaiting service setup.","cp-note"));return;}
  try{
   const code=new URLSearchParams(location.hash.slice(1)).get("radio-login");
   if(code){history.replaceState(null,"",location.pathname+location.search+"#platform");const old=token;token="";try{const d=await call("/auth/exchange",{code});token=d.token;sessionStorage.setItem("585-community-token",token);if(!dialog.open)dialog.showModal();}catch(e){token=old;throw e;}}
   if(token){
    const d=await call("/auth/me");account.replaceChildren(el("span","Signed in as "+d.user.nickname,"cp-note"));
    const input=document.getElementById("radio-chat-name");if(input)input.value=d.user.nickname;
    const out=el("button","Sign out","cp-small");out.onclick=async()=>{try{await call("/auth/logout",{});}finally{token="";sessionStorage.removeItem("585-community-token");location.reload();}};account.append(out);return;
   }
   const d=await call("/auth/providers");account.replaceChildren(el("span","Sign in with","cp-note"));
   for(const p of d.providers||[]){const b=el("a",p==="x"?"X":p[0].toUpperCase()+p.slice(1),"cta");b.href=API+"/auth/"+p+"/start";account.append(b);}
   if(!d.providers?.length)account.append(el("span","Social sign-in is not configured yet.","cp-note"));
  }catch(e){token="";try{sessionStorage.removeItem("585-community-token");}catch{}account.replaceChildren(el("span",e.message,"cp-note"));}
 }
 accountUI();

 const tabs=el("div",null,"cp-actions"),views=el("div");section.insertBefore(tabs,grid);section.append(views);views.hidden=true;
 async function switchView(name){
  grid.hidden=name!=="Feed";views.hidden=name==="Feed";views.replaceChildren();
  if(name==="Feed")return;
  if(name==="Cypher"){views.append(el("h3","The 585 Cypher"),el("p","Submit an original verse through the station upload form. Weekly competitions are planned."));const a=el("a","Go to music upload ↗");a.href="#upload";a.onclick=()=>dialog.close();views.append(a);return;}
  try{
   const base=window.TALENT_CONFIG?.apiBase||"",r=await fetch(base+"/api/talent/tracks");if(!r.ok)throw Error("Catalog unavailable");const d=await r.json(),tracks=d.tracks||[];
   if(name==="Artists"){
    views.append(el("h3","Artist directory"));
    for(const artist of [...new Set(tracks.map(t=>t.artist).filter(Boolean))].sort()){
     const card=el("div",null,"cp-card");card.append(el("strong",artist),el("p",tracks.filter(t=>t.artist===artist).length+" tracks"));views.append(card);
    }
   }else{
    views.append(el("h3","585 Top Five"));
    for(const [i,t] of [...tracks].sort((a,b)=>Number(b.up_votes||0)-Number(a.up_votes||0)).slice(0,5).entries()){
     const card=el("div",null,"cp-card");card.append(el("strong",(i+1)+". "+t.title),el("p",t.artist+" · "+Number(t.up_votes||0)+" upvotes"));views.append(card);
    }
   }
   if(!tracks.length)views.append(el("p","No tracks yet."));
  }catch(e){views.append(el("p",e.message,"cp-note"));}
 }
 for(const name of ["Feed","Artists","Cypher","Charts"]){const b=el("button",name,"cp-small");b.onclick=()=>switchView(name);tabs.append(b);}

 async function refresh(){
  try{const data=await call("/posts");posts.replaceChildren();for(const p of data.posts||[]){
   const card=el("article",null,"cp-card");card.append(el("strong",p.nickname),el("p",p.message),el("div",new Date(p.created_at).toLocaleString(),"cp-note"));
   const btn=el("button","Share","cp-small");btn.onclick=()=>share("585 Radio community",location.origin+location.pathname+"#platform");card.append(btn);posts.append(card);
  }if(!data.posts?.length)posts.append(el("p","The community feed is ready for its first post.","cp-note"));}
  catch(e){posts.replaceChildren(el("p",e.message,"cp-note"));}
 }
 refresh();
 function attachTracks(){
  document.querySelectorAll(".talent-track").forEach(card=>{
   if(card.querySelector(".cp-comments"))return;
   const id=card.querySelector("[data-id]")?.dataset.id;if(!id||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return;
   const wrap=el("div",null,"cp-comments"),open=el("button","Comments","cp-small"),shareBtn=el("button","Share track","cp-small"),panel=el("div"),actions=el("div",null,"cp-actions"),status=el("p","","cp-note");
   panel.hidden=true; if(card.querySelector(".track-comments"))open.style.display="none"; actions.append(open,shareBtn);wrap.append(actions,status,panel);card.append(wrap);
   shareBtn.onclick=()=>share("585 Radio track",location.origin+location.pathname+"?track="+encodeURIComponent(id)+"#rotation");
   async function comments(){
    panel.replaceChildren();
    try{const d=await call("/tracks/"+id+"/comments");const list=el("div");for(const c of d.comments||[]){const row=el("div",null,"cp-card");row.append(el("strong",c.nickname),el("p",c.message));list.append(row);}panel.append(list,formFor("Write an anonymous comment",async body=>{await call("/tracks/"+id+"/comments",body);await comments();}));}
    catch(e){panel.append(el("p",e.message,"cp-note"));}
   }
   open.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)comments();};
  });
 }
 const list=document.getElementById("talent-list");if(list){new MutationObserver(attachTracks).observe(list,{childList:true,subtree:true});attachTracks();}
})();


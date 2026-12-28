/* Community panel for 585 Radio. Set COMMUNITY_API after deploying the service. */
(()=> {
 const API=(window.RADIO_COMMUNITY_API||"").replace(/\/$/,"");
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 async function call(path,body){
  if(!API)throw Error("Community service is awaiting setup.");
  const r=await fetch(API+path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Community service unavailable");return d;
 }
 const style=el("style");style.textContent=`
 #platform{margin:45px 0;padding:clamp(18px,3vw,38px);background:#191a1d;border:1px solid #42434a;border-radius:20px}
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
 const section=el("section");section.id="platform";
 section.append(el("div","585 RADIO / COMMUNITY","cp-kicker"),el("h2","The Platform"),el("p","Local voices, new music and conversations from the 585.","cp-note"));
 const grid=el("div",null,"cp-grid"),feed=el("div"),side=el("aside"),posts=el("div");
 feed.append(formFor("What's happening in the 585?",async body=>{await call("/posts",body);await refresh();}),posts);
 const ad=el("div",null,"cp-card cp-ad");ad.append(el("div","ADVERTISEMENT","cp-kicker"),el("p","Promote your business or music on 585 Radio."));const link=el("a","Explore placements ↗");link.href="#advertise";link.onclick=()=>{const d=document.getElementById("advertise");if(d?.tagName==="DETAILS")d.open=true;};ad.append(link);
 const station=el("button","Share 585 Radio","cp-small");station.onclick=()=>share("585 Radio",location.origin+location.pathname);
 side.append(ad,station);grid.append(feed,side);section.append(grid);
 const main=document.querySelector("main");if(main)main.append(section);
 document.querySelectorAll("header nav").forEach(n=>{const a=el("a","Platform");a.href="#platform";n.append(a);});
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
   const wrap=el("div",null,"cp-comments"),open=el("button","Comments","cp-small"),request=el("button","Request song","cp-small"),shareBtn=el("button","Share track","cp-small"),panel=el("div"),actions=el("div",null,"cp-actions"),status=el("p","","cp-note");
   panel.hidden=true;actions.append(open,request,shareBtn);wrap.append(actions,status,panel);card.append(wrap);
   shareBtn.onclick=()=>share("585 Radio track",location.origin+location.pathname+"?track="+encodeURIComponent(id)+"#rotation");
   request.onclick=async()=>{request.disabled=true;try{const d=await call("/tracks/"+id+"/requests",{});status.textContent=d.queued?"Qualified for the request queue.":d.count+"/5 requests.";}catch(e){status.textContent=e.message;}finally{request.disabled=false;}};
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

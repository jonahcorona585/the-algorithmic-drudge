(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/battles";
const $=id=>document.getElementById(id),notice=t=>{$("notice").textContent=t||"";};
let battles=[],selected=null,clockOffset=0,busy=false,lastAudio="";
function identity(){try{const token=sessionStorage.getItem("585-community-token")||localStorage.getItem("585-community-token"),id=sessionStorage.getItem("585-park-avatar-id");return token&&id?{token,id}:null;}catch{return null;}}
async function request(url,options={}){const r=await fetch(url,{cache:"no-store",...options});const d=await r.json();if(!r.ok)throw Error(d.error||"Arena unavailable.");return d;}
function headers(json=false){const i=identity(),h={};if(i)h.Authorization="Bearer "+i.token;if(json)h["Content-Type"]="application/json";return h;}
function fallback(style,side){
 const m=/^style:([1-8])$/.exec(style||""),n=m?(Number(m[1])-1)%4:side==="a"?0:2;
 return "park-cast/performers/"+(n<2?"male":"female")+"-"+(n%2+1)+"-stand.webp";
}
function avatar(img,b,side){
 const id=side==="a"?b.a_avatar:(b.b_avatar||b.target_avatar);
 const def=id?fallback(b[side+"_style"],side):"park-cast/battle-04.webp";
 img.onerror=()=>{img.onerror=null;img.src=def;};
 img.src=id?api+"/"+encodeURIComponent(b.id)+"/avatar/"+side:def;
}
function image(b,side){const im=document.createElement("img");im.alt="";avatar(im,b,side);return im;}
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function when(t){return t?new Date(t).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"TBD";}
function phase(b){return b.state==="finished"?"Final":b.state==="voting"?(b.round>1?"Revote":"Voting"):b.accepted_at?"Submit clips":"Open challenge";}
function preview(){
 selected=null;lastAudio="";$("fighter-a").onerror=$("fighter-b").onerror=null;
 $("fighter-a").src="park-cast/battle-01.webp";$("fighter-b").src="park-cast/battle-04.webp";
 $("name-a").textContent="Challenger";$("name-b").textContent="Opponent";
 $("match-state").textContent="Faceoff preview";$("match-title").textContent="Step into the arena";
 $("timer").textContent="Accept a challenge to start the 24-hour submission window.";
 $("match-actions").hidden=true;$("entry-form").hidden=true;
 for(const s of ["a","b"]){$("audio-"+s).pause();$("audio-"+s).removeAttribute("src");$("audio-"+s).load();}
}
function show(b){
 if(!b){preview();return;}selected=b;avatar($("fighter-a"),b,"a");avatar($("fighter-b"),b,"b");
 $("name-a").textContent=b.a_name;$("name-b").textContent=b.b_name||b.target_name||"Open spot";
 $("match-state").textContent=phase(b);
 const winner=b.winner==="a"?b.a_name:b.b_name;
 $("match-title").textContent=b.state==="finished"?winner+" wins"+(b.result_reason==="forfeit"?" · Forfeit":""):b.a_name+" vs "+(b.b_name||b.target_name||"an open challenger");
 const i=identity(),side=i?.id===b.a_avatar?"a":i?.id===b.b_avatar?"b":null;
 $("match-actions").hidden=false;$("accept").hidden=b.state!=="open"||!!b.accepted_at||!i||side==="a"||!!(b.target_avatar&&b.target_avatar!==i.id);
 $("cancel").hidden=b.state!=="open"||!!b.accepted_at||side!=="a";$("share").hidden=false;
 $("audio-grid").hidden=!(b.state==="voting"||(b.state==="finished"&&b.result_reason!=="forfeit"));
 $("vote-a").hidden=$("vote-b").hidden=b.state!=="voting";
 $("votes").textContent=b.state==="voting"||b.state==="finished"?b.a_name+" "+b.votes_a+" · "+(b.b_name||"Opponent")+" "+b.votes_b+" votes":b.accepted_at?"Clips submitted: "+Number(!!b.a_submitted_at)+"/1 challenger · "+Number(!!b.b_submitted_at)+"/1 opponent":"Waiting for an opponent to accept.";
 $("entry-form").hidden=!(b.state==="open"&&b.accepted_at&&side&&!(side==="a"?b.a_submitted_at:b.b_submitted_at));
 const key=b.id+":"+b.state+":"+b.result_reason;
 if(key!==lastAudio){
  lastAudio=key;
  for(const s of ["a","b"]){const a=$("audio-"+s);a.pause();a.removeAttribute("src");if(b.state==="voting"||(b.state==="finished"&&b.result_reason!=="forfeit"))a.src=api+"/"+b.id+"/audio/"+s;else a.load();}
 }
 for(const s of ["a","b"])$("audio-"+s).setAttribute("aria-label",(s==="a"?b.a_name:b.b_name||"Opponent")+" track");
 updateTimer();updateVotes();
}
function updateTimer(){
 const b=selected;if(!b)return;
 if(b.state==="finished"){$("timer").textContent=b.celebrate_until>Date.now()-clockOffset?"Winner spotlight until "+when(b.celebrate_until):"Final result";return;}
 if(b.state==="open"&&!b.accepted_at){$("timer").textContent="Waiting for an opponent to accept.";return;}
 const end=b.state==="open"?b.submit_until:b.ends_at;
 const seconds=Math.max(0,Math.ceil((end-Date.now()+clockOffset)/1000)),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
 const clock=[h,m,s].map(n=>String(n).padStart(2,"0")).join(":");
 $("timer").textContent=b.state==="open"?"Submit by "+when(b.submit_until)+" · "+clock+" · Voting starts "+when(b.starts_at):
  (b.round>1?"One-hour revote":"Voting")+" closes "+when(b.ends_at)+" · "+clock;
}
function updateVotes(){
 const b=selected;if(!b)return;
 let voted=false;try{voted=!!localStorage.getItem("585-battle-vote:"+b.id+":"+b.round);}catch{}
 const i=identity(),contestant=i&&(i.id===b.a_avatar||i.id===b.b_avatar);
 $("vote-a").disabled=$("vote-b").disabled=!!(voted||contestant);
}
function board(featured){
 const box=$("board");box.replaceChildren();$("board-count").textContent=battles.length+" listed";
 for(const b of battles){
  const button=el("button",null,"battle-poster");button.type="button";
  const copy=el("span",null,"poster-copy");copy.append(el("strong",b.a_name+" vs "+(b.b_name||b.target_name||"Open opponent")),el("small",phase(b)+(b.accepted_at&&b.state==="open"?" · Vote "+when(b.starts_at):"")));
  button.append(image(b,"a"),copy,image(b,"b"));button.onclick=()=>{show(b);notice("");document.querySelector(".faceoff").scrollIntoView({behavior:"smooth",block:"nearest"});};box.append(button);
 }
 if(!battles.length)box.append(el("p","No challenges yet.","muted"));
 $("featured-box").hidden=!featured.length;const f=$("featured");f.replaceChildren();
 for(const b of featured){
  const side=b.winner||"a",card=el("div",null,"winner-card"),copy=el("span",null,"poster-copy"),btn=el("button","View");btn.type="button";
  copy.append(el("strong",(side==="a"?b.a_name:b.b_name)+" wins"),el("small","Spotlight until "+when(b.celebrate_until)));
  btn.onclick=()=>show(b);card.append(image(b,side),copy,btn);f.append(card);
 }
}
async function refresh(){
 if(busy)return;busy=true;
 try{
  const [list,avatars]=await Promise.all([request(api),request(api+"/avatars")]);
  battles=list.battles||[];clockOffset=Date.now()-list.server_time;board(list.featured||[]);
  const target=$("target"),old=target.value;target.replaceChildren(new Option("Open challenge",""));
  for(const a of avatars.avatars||[])if(a.battle_ready&&a.avatar_id!==identity()?.id)target.add(new Option(a.nickname,a.avatar_id));
  if([...target.options].some(o=>o.value===old))target.value=old;
  const id=selected?.id||new URLSearchParams(location.search).get("battle");
  if(id){let b=battles.find(x=>x.id===id);if(!b)try{b=(await request(api+"/"+encodeURIComponent(id))).battle;}catch{}if(b)show(b);else preview();}
  else if(battles.length)show(battles[0]);else preview();
 }catch(e){notice(e.message);}finally{busy=false;}
}
async function action(body){return request(api,{method:"POST",headers:headers(true),body:JSON.stringify(body)});}
async function vote(choice){
 if(!selected)return;const b=selected;
 try{await action({action:"vote",id:b.id,choice,avatar_id:identity()?.id});try{localStorage.setItem("585-battle-vote:"+b.id+":"+b.round,choice);}catch{}notice("Vote recorded.");await refresh();}
 catch(e){notice(e.message);}
}
$("vote-a").onclick=()=>vote("a");$("vote-b").onclick=()=>vote("b");
$("audio-a").onplay=()=>$("audio-b").pause();$("audio-b").onplay=()=>$("audio-a").pause();
$("accept").onclick=async()=>{if(!identity()){notice("Enter the park first.");return;}try{await action({action:"accept",id:selected.id,avatar_id:identity().id});notice("Challenge accepted. Your submission window is open.");await refresh();}catch(e){notice(e.message);}};
$("cancel").onclick=async()=>{if(!selected||!confirm("Cancel this open challenge?"))return;try{await action({action:"cancel",id:selected.id,avatar_id:identity()?.id});preview();notice("Challenge cancelled.");await refresh();}catch(e){notice(e.message);}};
$("share").onclick=async()=>{if(!selected)return;const u=new URL("battle-arena.html",location.href);u.searchParams.set("battle",selected.id);try{await navigator.clipboard.writeText(u.href);notice("Battle link copied.");}catch{notice(u.href);}};
$("join").onclick=()=>{if(window.parent!==window)window.parent.dispatchEvent(new CustomEvent("585:open-park-chat"));else location.href="./?joinPark=1#battles";};
$("challenge-form").onsubmit=async e=>{
 e.preventDefault();const i=identity();if(!i){notice("Enter the park first.");return;}
 $("create").disabled=true;try{const r=await action({action:"create",target:$("target").value,avatar_id:i.id});await refresh();show((await request(api+"/"+r.id)).battle);notice("Challenge posted.");}catch(e){notice(e.message);}finally{$("create").disabled=false;}
};
async function wav(file,offset){
 if(file.size>64*1024*1024)throw Error("Choose an audio file under 64 MB.");
 const AC=window.AudioContext||window.webkitAudioContext,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!AC||!Offline)throw Error("Audio conversion is unavailable in this browser.");
 const ctx=new AC();let decoded;
 try{decoded=await ctx.decodeAudioData(await file.arrayBuffer());}finally{await ctx.close();}
 if(!Number.isFinite(offset)||offset<0||offset+60>decoded.duration+.025)throw Error("Choose a full 60 seconds within the audio file.");
 const rate=44100,channels=Math.min(2,decoded.numberOfChannels),frames=rate*60;
 const out=new Offline(channels,frames,rate),src=out.createBufferSource();src.buffer=decoded;src.connect(out.destination);src.start(0,offset,60);
 const audio=await out.startRendering(),bytes=new ArrayBuffer(44+frames*channels*2),v=new DataView(bytes);
 const tag=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
 tag(0,"RIFF");v.setUint32(4,bytes.byteLength-8,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);
 v.setUint16(32,channels*2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,frames*channels*2,true);
 const tracks=Array.from({length:channels},(_,i)=>audio.getChannelData(i));let p=44;
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const x=Math.max(-1,Math.min(1,tracks[c][i]||0));v.setInt16(p,x<0?x*32768:x*32767,true);p+=2;}
 return new Blob([bytes],{type:"audio/wav"});
}
$("entry-form").onsubmit=async e=>{
 e.preventDefault();const i=identity(),file=$("file").files[0];if(!i||!selected||!file)return;
 $("submit").disabled=true;notice("Preparing your one-minute clip…");
 try{const blob=await wav(file,Number($("offset").value)),f=new FormData();
  f.set("action","submit");f.set("id",selected.id);f.set("avatar_id",i.id);f.set("audio",blob,"battle.wav");
  await request(api,{method:"POST",headers:headers(),body:f});$("entry-form").reset();notice("Clip submitted.");await refresh();
 }catch(e){notice(e.message);}finally{$("submit").disabled=false;}
};
$("refresh").onclick=()=>{notice("");refresh();};
setInterval(updateTimer,1000);setInterval(()=>{if(!document.hidden&&(!window.frameElement||window.frameElement.getBoundingClientRect().width))refresh();},15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
preview();refresh();
})();

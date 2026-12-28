(()=>{
"use strict";
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/battles";
const $=id=>document.getElementById(id),notice=t=>{$("notice").textContent=t||"";};
let battles=[],selected=null,mode="create",busy=false,active=true,clockOffset=0;
let readyTimer=0;
function ready(){
 const stage=document.querySelector(".faceoff");stage.classList.remove("is-ready");
 void stage.offsetWidth;stage.classList.add("is-ready");clearTimeout(readyTimer);
 readyTimer=setTimeout(()=>stage.classList.remove("is-ready"),2500);
}
const hash=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h;};
const cast=id=>"park-cast/battle-"+String(hash(id||"preview")%8+1).padStart(2,"0")+".webp";
function identity(){
 try{
  const g=JSON.parse(sessionStorage.getItem("585-park-guest")||"null");
  if(g?.token&&g.avatar_id)return {token:g.token,id:g.avatar_id};
  const token=sessionStorage.getItem("585-community-token"),id=sessionStorage.getItem("585-park-avatar-id");
  return token&&id?{token,id}:null;
 }catch{return null;}
}
async function request(url,options={}){
 const r=await fetch(url,{cache:"no-store",...options});const d=await r.json();
 if(!r.ok)throw Error(d.error||"Arena unavailable.");return d;
}
function headers(json=false){
 const i=identity(),h={};if(i)h.Authorization="Bearer "+i.token;if(json)h["Content-Type"]="application/json";return h;
}
function preview(){
 selected=null;mode="create";$("fighter-a").src="park-cast/battle-01.webp";$("fighter-b").src="park-cast/battle-04.webp";
 $("submit").textContent="Post challenge";$("reset-entry").hidden=true;ready();
 $("name-a").textContent="Challenger";$("name-b").textContent="Opponent";
 $("match-state").textContent="Faceoff preview";$("match-title").textContent="Step into the arena";
 $("timer").textContent="Two one-minute tracks. Visitors decide the winner.";$("match-actions").hidden=true;
 document.querySelectorAll("audio").forEach(a=>{a.pause();a.removeAttribute("src");a.load();});
}
function show(b){
 if(!b){preview();return;}const changed=selected?.id!==b.id;selected=b;
 if(changed){mode="create";$("submit").textContent="Post challenge";$("reset-entry").hidden=true;ready();}
 $("fighter-a").src=cast(b.a_avatar);$("fighter-b").src=b.b_avatar?cast(b.b_avatar):"park-cast/battle-04.webp";
 $("name-a").textContent=b.a_name;$("name-b").textContent=b.b_name||b.target_name||"Open spot";
 $("match-actions").hidden=false;$("side-b").hidden=b.state==="open";
 const i=identity();$("accept").hidden=b.state!=="open"||i?.id===b.a_avatar||!!(b.target_avatar&&b.target_avatar!==i?.id);
 $("cancel").hidden=b.state!=="open"||i?.id!==b.a_avatar;
 $("share").hidden=false;$("vote-a").hidden=$("vote-b").hidden=b.state!=="voting";
 $("match-state").textContent=b.state==="open"?"Open challenge":b.state==="finished"?"Result announced":b.round>1?"One-hour revote · Round "+b.round:"Voting · Round 1";
 $("match-title").textContent=b.state==="finished"?(b.winner==="a"?b.a_name:b.b_name)+" wins · "+(b.winner==="a"?b.b_name:b.a_name)+" loses":b.a_name+" vs "+(b.b_name||b.target_name||"an open challenger");
 $("votes").textContent=b.state==="open"?"Waiting for the second track.":b.a_name+" "+b.votes_a+" · "+b.b_name+" "+b.votes_b+" votes";
 if(changed){
  for(const side of ["a","b"]){const el=$("audio-"+side);el.pause();el.removeAttribute("src");if(side==="a"||b.b_avatar)el.src=api+"/"+b.id+"/audio/"+side;else el.load();}
 }
 $("audio-a").setAttribute("aria-label",b.a_name+" track");$("audio-b").setAttribute("aria-label",(b.b_name||"Opponent")+" track");
 updateTimer();updateVotes();
}
function updateTimer(){
 if(!selected)return;const b=selected;
 if(b.state==="finished"){$("timer").textContent="Final result · "+b.a_name+" "+b.votes_a+" / "+b.b_name+" "+b.votes_b;return;}
 if(b.state==="open"){$("timer").textContent="Waiting for an opponent to submit a 60-second track.";return;}
 const seconds=Math.max(0,Math.ceil((b.ends_at-Date.now()-clockOffset)/1000));
 const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
 $("timer").textContent=seconds?"Voting closes in "+[h,m,s].map(n=>String(n).padStart(2,"0")).join(":"):"Counting votes…";
 if(!seconds&&!busy)refresh();
}
function voteKey(b){return "585-battle-vote:"+b.id+":"+b.round;}
function updateVotes(){
 if(!selected)return;let voted=false;try{voted=!!localStorage.getItem(voteKey(selected));}catch{}
 const mine=identity()?.id,contestant=!!mine&&(mine===selected.a_avatar||mine===selected.b_avatar);
 $("vote-a").disabled=$("vote-b").disabled=voted||contestant;
}
function board(){
 const box=$("board");box.replaceChildren();$("board-count").textContent=battles.length+" listed";
 const p=document.createElement("button");p.type="button";p.className="battle-row";p.textContent="Preview faceoff";p.onclick=()=>{preview();notice("");};box.append(p);
 for(const b of battles){
  const el=document.createElement("button");el.type="button";el.className="battle-row";
  const name=document.createElement("span"),state=document.createElement("small");
  name.textContent=b.a_name+" vs "+(b.b_name||b.target_name||"Open challenge");
  state.textContent=b.state==="open"?"Open":b.state==="finished"?"Final":b.round>1?"Revote":"Voting";
  el.append(name,state);el.onclick=()=>{show(b);notice("");};box.append(el);
 }
}
async function refresh(){
 if(busy)return;busy=true;
 try{
  const [list,avatars]=await Promise.all([request(api),request(api+"/avatars")]);
  battles=list.battles||[];clockOffset=Date.now()-list.server_time;board();
  const target=$("target"),old=target.value;target.replaceChildren(new Option("Open challenge",""));
  for(const a of avatars.avatars||[])if(a.avatar_id!==identity()?.id)target.add(new Option(a.nickname,a.avatar_id));
  if([...target.options].some(o=>o.value===old))target.value=old;
  const id=selected?.id||new URLSearchParams(location.search).get("battle");
  if(id){let b=battles.find(x=>x.id===id);if(!b)try{b=(await request(api+"/"+encodeURIComponent(id))).battle;}catch{};if(b)show(b);else if(selected)preview();}
 }catch(e){notice(e.message);}finally{busy=false;}
}
async function vote(choice){
 if(!selected||selected.state!=="voting")return;const b=selected;
 try{
  await request(api,{method:"POST",headers:headers(true),body:JSON.stringify({action:"vote",id:b.id,choice,avatar_id:identity()?.id})});
  try{localStorage.setItem(voteKey(b),choice);}catch{}notice("Vote recorded.");await refresh();
 }catch(e){notice(e.message);await refresh();}
}
$("vote-a").onclick=()=>vote("a");$("vote-b").onclick=()=>vote("b");
$("audio-a").onplay=()=>$("audio-b").pause();$("audio-b").onplay=()=>$("audio-a").pause();
$("accept").onclick=()=>{
 if(!identity()){notice("Join MLK Park chat first.");return;}
 mode="accept";$("submit").textContent="Submit opponent track";$("entry-form").scrollIntoView({behavior:"smooth",block:"center"});
 $("reset-entry").hidden=false;
 notice("Submitting for "+selected.a_name+"'s challenge.");
};
$("reset-entry").onclick=()=>{mode="create";$("submit").textContent="Post challenge";$("reset-entry").hidden=true;notice("");};
$("cancel").onclick=async()=>{
 if(!selected||!confirm("Cancel this open challenge and remove its uploaded audio?"))return;
 try{await request(api,{method:"POST",headers:headers(true),body:JSON.stringify({action:"cancel",id:selected.id,avatar_id:identity()?.id})});preview();notice("Challenge cancelled.");await refresh();}
 catch(e){notice(e.message);}
};
$("share").onclick=async()=>{
 if(!selected)return;const url=new URL("battle-arena.html",location.href);url.searchParams.set("battle",selected.id);
 try{await navigator.clipboard.writeText(url.href);notice("Battle link copied.");}catch{notice(url.href);}
};
$("join").onclick=()=>{
 if(window.parent!==window){window.parent.dispatchEvent(new CustomEvent("585:open-park-chat"));}
 else location.href="./?joinPark=1#battles";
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
 e.preventDefault();const i=identity(),file=$("file").files[0];
 if(!i){notice("Join MLK Park chat before submitting.");return;}if(!file)return;
 const action=mode,id=selected?.id; if(action==="accept"&&!id){notice("Select an open challenge.");return;}
 $("submit").disabled=true;notice("Preparing your one-minute excerpt…");
 try{
  const blob=await wav(file,Number($("offset").value));const f=new FormData();
  f.set("action",action);f.set("avatar_id",i.id);if(action==="accept")f.set("id",id);else f.set("target",$("target").value);
  f.set("audio",blob,"battle.wav");notice("Uploading your track…");
  const result=await request(api,{method:"POST",headers:headers(),body:f});
  $("entry-form").reset();mode="create";$("submit").textContent="Post challenge";$("reset-entry").hidden=true;
  await refresh();const d=await request(api+"/"+result.id);show(d.battle);notice("Your track is posted.");
 }catch(err){notice(err.message);}finally{$("submit").disabled=false;}
};
$("refresh").onclick=()=>{notice("");refresh();};
document.querySelectorAll("audio").forEach(a=>a.preload="none");
setInterval(updateTimer,1000);setInterval(()=>{if(!document.hidden&&(!window.frameElement||window.frameElement.getBoundingClientRect().width))refresh();},30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
preview();refresh();
})();

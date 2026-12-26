(() => {
 const $ = id => document.getElementById(id);
 const DATA = new URL("../data/latest.json", import.meta.url).href;
 const AUDIO = new URL("../data/rochester-anchor.mp3", import.meta.url).href;
 const photo = $("anchor-photo"), video = $("anchor-video"), audio = $("anchor-audio");
 const avatar = $("anchor-avatar"), button = $("broadcast-toggle"), status = $("broadcast-status");
 let edition = "", audioUrl = null, refreshTimer = null;
 const safe = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const formatDate = value => {const d=new Date(value||"");return Number.isNaN(d.getTime())?"LATEST UPDATE":d.toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});};
 function renderStories(segments){
  $("video-story-list").innerHTML=segments.map((story,i)=>{
   const links=(story.sources||[]).map(source=>'<a href="'+safe(source.url)+'" target="_blank" rel="noopener noreferrer">'+safe(source.publisher||"SOURCE")+' · ORIGINAL REPORT ↗</a>').join(" &nbsp; · &nbsp; ");
   return '<article class="generated-story"><span>ROCHESTER HEADLINE '+String(i+1).padStart(2,"0")+'</span><h3>'+safe(story.title)+'</h3><p>'+safe(story.summary||"Open the original report for details.")+'</p><div>'+links+'</div></article>';
  }).join("");
  $("story-source-count").textContent=segments.length+" STORIES · SOURCE LINKS INCLUDED";
 }
 async function loadAudio(){
  const response=await fetch(AUDIO+"?edition="+encodeURIComponent(edition)+"&t="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("Anchor narration returned HTTP "+response.status);
  const blob=await response.blob();if(blob.size<10000)throw new Error("Anchor narration is empty or incomplete.");
  if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(blob);audio.src=audioUrl;audio.hidden=false;
  button.disabled=false;button.textContent="▶ PLAY 585 ROC NEWS";
  status.textContent="Natural neural narration is ready. Press play to hear this Rochester edition.";
 }
 async function refreshEdition(){
  const response=await fetch(DATA+"?t="+Date.now(),{cache:"no-store"});if(!response.ok)throw new Error("Rochester news feed returned HTTP "+response.status);
  const payload=await response.json(),briefing=payload.video_briefing;
  if(!briefing||!Array.isArray(briefing.segments)||!briefing.segments.length)throw new Error("The latest hourly anchor script is not ready.");
  const segments=briefing.segments.filter(story=>Array.isArray(story.sources)&&story.sources.some(source=>source.url));
  if(!segments.length)throw new Error("No source-linked Rochester stories are ready.");
  const next=briefing.generated_at||payload.generated_at||"",changed=next!==edition;edition=next;
  $("briefing-updated").textContent="ROCHESTER DESK · "+formatDate(payload.generated_at).toUpperCase();
  $("anchor-edition").textContent="EDITION · "+formatDate(next).toUpperCase();
  $("anchor-headline").textContent=segments[0].title;$("anchor-summary").textContent=segments[0].summary||"See the original source report.";
  $("anchor-kicker").textContent="THE LATEST FROM 585 ROC NEWS · "+segments.length+" STORIES";renderStories(segments);
  if(changed||!audio.src)await loadAudio();
 }
 button.addEventListener("click",async()=>{
  if(button.disabled||!audio.src)return;
  if(audio.paused){
   try{await audio.play();button.textContent="Ⅱ PAUSE 585 ROC NEWS";status.textContent="585 ROC News is on air. The lightweight presenter motion is active; no heavy video rendering runs in your browser.";avatar.classList.add("agent-audio-speaking");}
   catch(error){status.textContent="Playback could not start: "+(error?.message||error);}
  }else{audio.pause();button.textContent="▶ RESUME 585 ROC NEWS";status.textContent="Broadcast paused.";avatar.classList.remove("agent-audio-speaking");}
 });
 audio.addEventListener("play",()=>avatar.classList.add("agent-audio-speaking"));
 audio.addEventListener("pause",()=>avatar.classList.remove("agent-audio-speaking"));
 audio.addEventListener("ended",()=>{avatar.classList.remove("agent-audio-speaking");button.textContent="↻ REPLAY 585 ROC NEWS";status.textContent="This Rochester edition has finished.";});
 window.addEventListener("pagehide",()=>{if(refreshTimer)clearInterval(refreshTimer);if(audioUrl)URL.revokeObjectURL(audioUrl);});
 async function init(){
  photo.hidden=false;video.hidden=true;avatar.classList.add("anchor-agent-idle");
  try{await refreshEdition();refreshTimer=setInterval(()=>refreshEdition().catch(e=>{status.textContent="News refresh: "+e.message;}),5*60*1000);}
  catch(error){button.disabled=true;status.textContent="Rochester broadcast could not load: "+error.message;}
 }
 init();
})();
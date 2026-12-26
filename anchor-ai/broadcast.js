(() => {
 const $ = id => document.getElementById(id);
 const DATA = new URL("../data/latest.json", import.meta.url).href;
 const AUDIO = new URL("../data/rochester-anchor.mp3", import.meta.url).href;
 const photo = $("anchor-photo"), video = $("anchor-video"), audio = $("anchor-audio");
 const avatar = $("anchor-avatar"), button = $("broadcast-toggle"), status = $("broadcast-status");
 let edition = "", audioUrl = null, refreshTimer = null, audioContext = null, analyser = null, mediaSource = null, motionFrame = 0;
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
  if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(blob);audio.src=audioUrl;audio.load();audio.hidden=false;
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
 function stopReactiveMotion(){
  if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;
  avatar.classList.remove("agent-audio-speaking","agent-audio-reactive");
  photo.style.animation="";photo.style.transform="";photo.style.filter="";
 }
 function startReactiveMotion(){
  if(!("AudioContext" in window)||!audio.src){avatar.classList.add("agent-audio-speaking");return;}
  try{
   if(!audioContext){
    audioContext=new AudioContext();analyser=audioContext.createAnalyser();analyser.fftSize=256;
    mediaSource=audioContext.createMediaElementSource(audio);mediaSource.connect(analyser);analyser.connect(audioContext.destination);
   }
   audioContext.resume().catch(()=>{});
   avatar.classList.add("agent-audio-speaking","agent-audio-reactive");
   photo.style.animation="none";
   const samples=new Uint8Array(analyser.frequencyBinCount);
   const tick=()=>{
    if(audio.paused||audio.ended){stopReactiveMotion();return;}
    analyser.getByteFrequencyData(samples);
    let sum=0;for(let i=2;i<Math.min(18,samples.length);i++)sum+=samples[i];
    const energy=Math.min(1,(sum/Math.max(1,Math.min(16,samples.length-2))/255)*2.1);
    photo.style.transform="translate3d(0,"+(-1-energy*4.5).toFixed(2)+"px,0) scale("+(1.025+energy*.018).toFixed(4)+")";
    photo.style.filter="brightness("+(1.025+energy*.09).toFixed(3)+") contrast(1.045)";
    motionFrame=requestAnimationFrame(tick);
   };
   if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=requestAnimationFrame(tick);
  }catch(error){avatar.classList.add("agent-audio-speaking");status.textContent="Audio is playing; enhanced motion is unavailable in this browser.";}
 }
 button.addEventListener("click",async()=>{
  if(button.disabled||!audio.src)return;
  if(audio.paused){
   try{if(audioContext&&audioContext.state==="suspended")await audioContext.resume();await audio.play();button.textContent="Ⅱ PAUSE 585 ROC NEWS";status.textContent="585 ROC News is on air. Presenter movement responds to the narration's audio levels.";startReactiveMotion();}
   catch(error){status.textContent="Playback could not start: "+(error?.message||error);button.textContent="▶ RETRY 585 ROC NEWS";}
  }else{audio.pause();button.textContent="▶ RESUME 585 ROC NEWS";status.textContent="Broadcast paused.";stopReactiveMotion();}
 });
 audio.addEventListener("play",()=>startReactiveMotion());
 audio.addEventListener("pause",()=>stopReactiveMotion());
 audio.addEventListener("ended",()=>{stopReactiveMotion();button.textContent="↻ REPLAY 585 ROC NEWS";status.textContent="This Rochester edition has finished.";});
 audio.addEventListener("waiting",()=>{status.textContent="Buffering this Rochester edition…";});
 audio.addEventListener("error",()=>{stopReactiveMotion();status.textContent="The broadcast audio could not be decoded or loaded. Reload the edition to retry.";button.textContent="↻ RELOAD 585 ROC NEWS";});
 window.addEventListener("pagehide",()=>{if(refreshTimer)clearInterval(refreshTimer);stopReactiveMotion();if(audioUrl)URL.revokeObjectURL(audioUrl);if(audioContext)audioContext.close().catch(()=>{});});
 async function init(){
  photo.hidden=false;video.hidden=true;avatar.classList.add("anchor-agent-idle");
  try{await refreshEdition();refreshTimer=setInterval(()=>refreshEdition().catch(e=>{status.textContent="News refresh: "+e.message;}),5*60*1000);}
  catch(error){button.disabled=true;status.textContent="Rochester broadcast could not load: "+error.message;}
 }
 init();
})();
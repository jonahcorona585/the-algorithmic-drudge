let Engine = null, checkBrowser = null;

(() => {
 const $ = id => document.getElementById(id);
 const DATA = new URL("../data/latest.json", import.meta.url).href;
 const AUDIO = new URL("../data/rochester-anchor.mp3", import.meta.url).href;
 const PORTRAIT = new URL("./anchor-portrait.jpg", import.meta.url).href;
 const video = $("anchor-video"), photo = $("anchor-photo"), audio = $("anchor-audio"), avatar = $("anchor-avatar");
 const button = $("broadcast-toggle"), status = $("broadcast-status");
 let engine = null, engineReady = false, rendering = false, broadcastOptIn = false;
 let edition = "", audioEdition = "", audioBlob = null, audioUrl = null, videoUrl = null;
 let renderedEdition = "", refreshTimer = null;

 const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
 }[c]));
 const formatDate = value => {
  if (!value) return "LATEST UPDATE";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "LATEST UPDATE" : date.toLocaleString([], {
   month:"short",day:"numeric",hour:"numeric",minute:"2-digit"
  });
 };

 function renderStories(segments) {
  $("video-story-list").innerHTML = segments.map((story, i) => {
   const links = (story.sources || []).map(source =>
    '<a href="' + safe(source.url) + '" target="_blank" rel="noopener noreferrer">' +
    safe(source.publisher || "SOURCE") + ' · ORIGINAL REPORT ↗</a>'
   ).join(" &nbsp; · &nbsp; ");
   return '<article class="generated-story"><span>ROCHESTER HEADLINE ' +
    String(i + 1).padStart(2, "0") + '</span><h3>' + safe(story.title) +
    '</h3><p>' + safe(story.summary || "Open the original report for details.") +
    '</p><div>' + links + '</div></article>';
  }).join("");
  $("story-source-count").textContent = segments.length + " STORIES · SOURCE LINKS INCLUDED";
 }

 function showEdition(payload) {
  const briefing = payload.video_briefing;
  if (!briefing || !Array.isArray(briefing.segments) || !briefing.segments.length) {
   throw new Error("The latest hourly anchor script is not ready yet. The newsroom will not invent headlines.");
  }
  const segments = briefing.segments.filter(story =>
   Array.isArray(story.sources) && story.sources.some(source => source.url)
  );
  if (!segments.length) throw new Error("No source-linked Rochester stories are ready for this edition.");
  const nextEdition = briefing.generated_at || payload.generated_at || "";
  const changed = nextEdition !== edition;
  edition = nextEdition;
  $("briefing-updated").textContent = "ROCHESTER DESK · " + formatDate(payload.generated_at).toUpperCase();
  $("anchor-edition").textContent = "EDITION · " + formatDate(nextEdition).toUpperCase();
  $("anchor-headline").textContent = segments[0].title;
  $("anchor-summary").textContent = segments[0].summary || "See the original source report.";
  $("anchor-kicker").textContent = "THE LATEST FROM 585 ROC NEWS · " + segments.length + " STORIES";
  renderStories(segments);
  return changed;
 }

 async function loadAnchorAudio() {
  const response = await fetch(AUDIO + "?edition=" + encodeURIComponent(edition) + "&t=" + Date.now(), {cache:"no-store"});
  if (!response.ok) throw new Error("Anchor narration returned HTTP " + response.status);
  const blob = await response.blob();
  if (blob.size < 10000) throw new Error("Anchor narration file is empty or incomplete.");
  audioBlob = blob;
  audioEdition = edition;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = URL.createObjectURL(blob);
  audio.src = audioUrl;
  audio.hidden = false;
  button.disabled = false;
  button.textContent = "▶ START AI NEWS AGENT";
  status.textContent = "Rochester narration is ready. Start the animated AI news agent to render her speaking video.";
 }

 function makeAnchorGestures(duration) {
  const length = Number.isFinite(duration) && duration > 0 ? duration : Math.max(30, (audioBlob?.size || 0) / 16000);
  const types = ["nod", "tilt", "nod", "look_right", "nod", "look_left"];
  const gestures = [];
  for (let t = 9, i = 0; t < length - 3; t += 18, i++) {
   gestures.push({t, type:types[i % types.length], dur:0.8, amp:i % 3 === 0 ? 3.2 : 2.4});
  }
  return gestures;
 }

 function setEngineStatus(message) {
  if (message.startsWith("rendering frame")) {
   const match = message.match(/(\d+)\s*\/\s*(\d+)/);
   if (match) {
    const pct = Math.floor(Number(match[1]) / Number(match[2]) * 100);
    status.textContent = "Rendering AI anchor video · " + pct + "% (" + match[1] + " of " + match[2] + " frames)";
    return;
   }
  }
  status.textContent = "AI presenter · " + message;
 }

 async function initEngine() {
  if (engineReady) return;
  status.textContent = "Loading the AI presenter engine and checking browser support…";
  try {
   if (!Engine || !checkBrowser) ({Engine, checkBrowser} = await import("./engine.js"));
  } catch (error) {
   throw new Error("The AI animation engine could not load its browser libraries. Check the connection and reload the page. Details: " + (error?.message || error));
  }
  const missing = checkBrowser();
  if (missing.length) throw new Error("This browser is missing " + missing.join(", ") + ". Use recent desktop Chrome or Edge with WebGPU.");
  button.disabled = true;
  status.textContent = "Starting the free browser-based AI presenter. First use downloads about 168 MB of models; later visits use the browser cache.";
  engine = new Engine({
   base: new URL("./", import.meta.url).href,
   onStatus: setEngineStatus,
   onDownload: (done, total, cached) => {
    if (cached) status.textContent = "AI model files are already cached in this browser.";
    else if (total > 0) status.textContent = "Downloading open-source AI models · " + Math.floor(done / total * 100) + "%";
   }
  });
  await engine.init();
  const response = await fetch(PORTRAIT, {cache:"force-cache"});
  if (!response.ok) throw new Error("Presenter portrait returned HTTP " + response.status);
  const portraitBlob = await response.blob();
  await engine.register(new File([portraitBlob], "585-roc-news-presenter.jpg", {type:"image/jpeg"}));
  engineReady = true;
 }

 async function renderCurrentEdition() {
  if (rendering) return;
  rendering = true;
  avatar.classList.add("agent-rendering");
  button.disabled = true;
  const renderEdition = edition;
  try {
   if (!audioBlob || audioEdition !== renderEdition) await loadAnchorAudio();
   await initEngine();
   status.textContent = "Preparing the Rochester narration for the AI presenter…";
   const audioFile = new File([audioBlob], "rochester-anchor.mp3", {type:audioBlob.type || "audio/mpeg"});
   const mp4 = await engine.speak(audioFile, {
    emotion:"neutral", headMotion:1.0, seed:1,
    gestures:makeAnchorGestures(Number.isFinite(audio.duration) ? audio.duration : NaN),
    onFrame:(frame,total) => {
     const pct = Math.floor((frame + 1) / total * 100);
     status.textContent = "Rendering AI anchor video · " + pct + "% (" + (frame + 1) + " of " + total + " frames)";
    }
   });
   if (renderEdition !== edition) return;
   if (videoUrl) URL.revokeObjectURL(videoUrl);
   videoUrl = URL.createObjectURL(mp4);
   video.src = videoUrl;
   video.hidden = false;
   photo.hidden = true;
   avatar.classList.remove("agent-rendering", "anchor-agent-idle");
   video.load();
   renderedEdition = renderEdition;
   button.disabled = false;
   button.textContent = "▶ PLAY AI NEWS AGENT";
   status.textContent = "Photorealistic presenter video is ready. Switching to synchronized playback…";
   try {
    // Wait for the encoded MP4 metadata before reading its duration or seeking.
    // The generated MP4 contains this exact narration track, so switching at the
    // matching timestamp keeps the presenter's lips and voice in sync.
    if (video.readyState < 1) {
     await new Promise((resolve, reject) => {
      const onReady = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("The generated presenter video could not be decoded.")); };
      const cleanup = () => {
       video.removeEventListener("loadedmetadata", onReady);
       video.removeEventListener("error", onError);
      };
      video.addEventListener("loadedmetadata", onReady, {once:true});
      video.addEventListener("error", onError, {once:true});
     });
    }
    const spokenTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const seekTime = spokenTime > 0 && spokenTime < Math.max(0, video.duration - 0.25) ? spokenTime : 0;
    audio.pause();
    if (seekTime > 0) video.currentTime = seekTime;
    await video.play();
    button.textContent = "Ⅱ PAUSE AI NEWS AGENT";
    status.textContent = "585 ROC News presenter is speaking in sync with the broadcast audio.";
   } catch (_) {
    status.textContent = "Video is ready. Press play on the video to hear the narration.";
   }
  } catch (error) {
   avatar.classList.remove("agent-rendering");
   status.textContent = "Presenter video could not be rendered: " + (error?.message || "unknown error") + ". The animated on-page presenter and narration remain available; full lip-sync needs the supported browser graphics pipeline.";
   button.disabled = false;
   button.textContent = "↻ RETRY AI NEWS AGENT";
  } finally {
   rendering = false;
   if (broadcastOptIn && renderedEdition !== edition) renderCurrentEdition();
  }
 }

 button.addEventListener("click", async () => {
  if (rendering) return;
  if (videoUrl && renderedEdition === edition) {
   if (video.paused) {
    broadcastOptIn = true;
    if (video.ended) video.currentTime = 0;
    try { await video.play(); button.textContent = "Ⅱ STOP / PAUSE BROADCAST"; }
    catch (_) { status.textContent = "Press play on the video to start playback."; }
   } else {
    video.pause();
    broadcastOptIn = false;
    button.textContent = "▶ PLAY THIS HOUR'S AI BROADCAST";
    status.textContent = "Playback paused. Automatic next-hour video generation is off.";
   }
   return;
  }
  broadcastOptIn = true;
  // Start the narration immediately from the user's click. AI lip-sync rendering can
  // take several minutes on a first visit, so never leave the anchor silent while it loads.
  try {
   if (audio.paused || audio.ended) {
    if (audio.ended) audio.currentTime = 0;
    await audio.play();
    avatar.classList.add("agent-audio-speaking");
    status.textContent = "585 ROC News narration is playing. The presenter animation is preparing in the background…";
   }
  } catch (error) {
   status.textContent = "Audio playback was blocked: " + (error?.message || error) + ". Use the audio player's play control.";
  }
  renderCurrentEdition();
 });

 audio.addEventListener("play", () => avatar.classList.add("agent-audio-speaking"));
 audio.addEventListener("pause", () => avatar.classList.remove("agent-audio-speaking"));
 audio.addEventListener("ended", () => avatar.classList.remove("agent-audio-speaking"));

 video.addEventListener("ended", () => {
  button.textContent = "▶ REPLAY AI NEWS AGENT";
  status.textContent = "This Rochester edition has finished.";
 });
 video.addEventListener("error", () => {
  if (video.src) status.textContent = "The generated MP4 could not be played by this browser. The original narration remains available below.";
 });

 async function refreshEdition() {
  const response = await fetch(DATA + "?t=" + Date.now(), {cache:"no-store"});
  if (!response.ok) throw new Error("Rochester news feed returned HTTP " + response.status);
  const payload = await response.json();
  const changed = showEdition(payload);
  if (changed) {
   try {
    await loadAnchorAudio();
   } catch (error) {
    // Keep the newsroom and retry control alive if the narration file is temporarily missing.
    button.disabled = false;
    button.textContent = "↻ RETRY AI NEWS AGENT";
    status.textContent = "The Rochester headlines loaded, but narration could not be fetched: " + (error?.message || error) + ". Press retry after the audio feed is restored.";
   }
   if (broadcastOptIn && engineReady && !rendering) renderCurrentEdition();
  }
 }

 window.addEventListener("pagehide", () => {
  if (refreshTimer) clearInterval(refreshTimer);
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  if (videoUrl) URL.revokeObjectURL(videoUrl);
 });
 async function init() {
  try {
   photo.hidden = false;
   video.hidden = true;
   avatar.classList.add("anchor-agent-idle");
   await refreshEdition();
   refreshTimer = setInterval(() => {
    refreshEdition().catch(error => {
     if (!rendering) status.textContent = "Hourly news refresh: " + error.message;
    });
   }, 5 * 60 * 1000);
  } catch (error) {
   status.textContent = "Rochester broadcast could not load: " + error.message;
   button.disabled = true;
  }
 }
 init();
})();

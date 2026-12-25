const DATA_URL = "data/latest.json";
let activeCategory = "All";
let cached = null;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel = value => { if(!value) return "TIME NOT AVAILABLE"; const d=new Date(value); return Number.isNaN(d.getTime())?"TIME NOT AVAILABLE":d.toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}); };
function render(){
 if(!cached) return;
 const news=(cached.news||[]).filter(x=>activeCategory==="All"||x.category===activeCategory);
 document.querySelector("#updated").textContent="LAST RESEARCH RUN: "+dateLabel(cached.generated_at).toUpperCase();
 document.querySelector("#ticker").textContent=(cached.signal||"Monitoring developing stories across the news cycle.");
 document.querySelector("#forecast-window").textContent=cached.forecast_window||"NEXT 60 MINUTES";
 const forecasts=document.querySelector("#forecasts");
 forecasts.innerHTML=(cached.forecasts||[]).length?(cached.forecasts||[]).map(f=>`<article class="forecast-card"><div class="meta">AI FORECAST · ${esc(f.category||"GENERAL")}</div><h3>${esc(f.headline)}</h3><p>${esc(f.rationale||"A developing signal worth watching.")}</p><div class="confidence"><span>${Math.round(Number(f.confidence||0))}% EST. CONFIDENCE</span>Target: ${esc(dateLabel(f.target_time))}</div><div class="evidence">${(f.sources||[]).slice(0,3).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title||"Evidence")}</a>`).join(" · ")}</div></article>`).join(""):'<div class="empty">No validated forecasts yet. Add an AI API key to enable the forecast desk. We will not invent future events.</div>';
 const list=document.querySelector("#news");
 list.innerHTML=news.length?news.map(n=>`<article class="news-card"><div class="meta">${esc(n.category||"NEWS")}</div><h3><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></h3><p>${esc(n.summary||"")}</p><div class="source">${esc(n.source||"Source")} · ${esc(dateLabel(n.published_at))}</div></article>`).join(""):'<div class="empty">No stories in this category in the latest feed snapshot.</div>';
 if(window.renderNewsAds) window.renderNewsAds();
}
async function load(){
 try{const r=await fetch(DATA_URL+"?t="+Date.now());if(!r.ok)throw new Error("No published news snapshot");cached=await r.json();render();}
 catch(e){document.querySelector("#news").innerHTML='<div class="empty">The first news research run has not published yet. The automated pipeline will populate this page.</div>';document.querySelector("#forecasts").innerHTML='<div class="empty">Forecasts will appear after the first successful research run and AI configuration.</div>';document.querySelector("#updated").textContent="AWAITING FIRST RESEARCH RUN";}
}
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".nav button").forEach(x=>x.classList.remove("active"));b.classList.add("active");activeCategory=b.dataset.category;render();}));
load();setInterval(load,5*60*1000);
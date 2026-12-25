const DATA_URL = "data/latest.json";
let activeCategory="All",cached=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=value=>{if(!value)return "TIME NOT AVAILABLE";const d=new Date(value);return Number.isNaN(d.getTime())?"TIME NOT AVAILABLE":d.toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});};
function render(){
 if(!cached)return;
 const forecasts=(cached.forecasts||[]).filter(f=>activeCategory==="All"||f.category===activeCategory);
 document.querySelector("#updated").textContent="LAST RESEARCH RUN: "+dateLabel(cached.generated_at).toUpperCase();
 document.querySelector("#ticker").textContent=cached.signal||"Researching signals to forecast what happens next.";
 document.querySelector("#forecast-window").textContent=cached.forecast_window||"NEXT 60 MINUTES";
 const desk=document.querySelector("#forecasts");
 desk.innerHTML=forecasts.length?forecasts.map(f=>'<article class="forecast-card"><div class="meta">ORIGINAL AI FORECAST · '+esc(f.category||"GENERAL")+' · NOT CONFIRMED NEWS</div><h3>'+esc(f.headline)+'</h3>'+(f.dek?'<p class="forecast-dek">'+esc(f.dek)+'</p>':"")+'<div class="forecast-body">'+esc(f.article||"")+'</div><div class="confidence"><span>'+Math.round(Number(f.confidence||0))+'% EDITORIAL CONFIDENCE</span>Expected window: '+esc(dateLabel(f.target_time))+'</div><div class="evidence">RESEARCH SIGNALS: '+(f.sources||[]).slice(0,3).map(s=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.title||"Source")+'</a>').join(" · ")+'</div></article>').join(""):'<div class="empty">No original forecast articles are available for this cycle. Research feeds are inputs only and are not republished here. AI article generation must be configured to publish forecasts.</div>';
 const latest=document.querySelector("#news");
 if(latest)latest.innerHTML='<div class="empty">The Grudge Report publishes its own forward-looking forecast articles. External news feeds are research inputs, not articles for republication.</div>';
 if(window.renderNewsAds)window.renderNewsAds();
}
async function load(){
 try{const r=await fetch(DATA_URL+"?t="+Date.now());if(!r.ok)throw new Error("No forecast snapshot");cached=await r.json();render();}
 catch(e){document.querySelector("#forecasts").innerHTML='<div class="empty">The forecast desk is awaiting its first successful research and AI publishing run. External source articles are never displayed as our content.</div>';document.querySelector("#updated").textContent="AWAITING FORECAST RUN";}
}
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".nav button").forEach(x=>x.classList.remove("active"));b.classList.add("active");activeCategory=b.dataset.category;render();}));
load();setInterval(load,5*60*1000);

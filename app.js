const DATA_URL=new URL("./data/latest.json",document.currentScript?.src||document.baseURI).href;
const DEFAULT_CATEGORY="Rochester NY";
let activeCategory=DEFAULT_CATEGORY,newsData=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=value=>{if(!value)return "DATE NOT PROVIDED";const d=new Date(value);return Number.isNaN(d.getTime())?"DATE NOT PROVIDED":d.toLocaleString([],{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});};
function render(){
 if(!newsData)return;
 const stories=(newsData.articles||[]).filter(x=>x.category===activeCategory);
 const title=activeCategory==="Rochester NY"?"Rochester, NY News":activeCategory+" News";
 document.querySelector("#section-title").textContent=title;
 document.querySelector("#section-description").textContent=activeCategory==="Rochester NY"?"The latest reported news from Rochester and the surrounding region.":"Latest source-linked reporting in "+activeCategory+".";
 document.querySelector("#updated").textContent="FEED CHECKED: "+dateLabel(newsData.generated_at).toUpperCase();
 const root=document.querySelector("#forecasts");
 if(!stories.length){root.innerHTML='<div class="empty">No current stories were returned by the selected publishers. Check back soon or open another section.</div>';return;}
 root.innerHTML=stories.map(s=>{
  const image=s.image_url&&/^https:\/\//i.test(s.image_url)?'<a class="article-thumbnail" href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer" aria-label="Open original report image"><img src="'+esc(s.image_url)+'" alt="'+esc(s.title)+'" loading="lazy" onerror="this.closest(\'.article-thumbnail\').remove()"></a>':"";
  const summary=s.summary?'<p class="news-summary"><span class="feed-label">PUBLISHER FEED DESCRIPTION</span>'+esc(s.summary)+'</p>':"";
  return '<article class="news-card"><div class="meta">'+esc(s.category.toUpperCase())+' · '+esc(s.publisher||"SOURCE")+' · '+esc(dateLabel(s.published_at))+'</div><h2><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.title)+'</a></h2>'+summary+image+'<div class="source-link"><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">READ ORIGINAL REPORT ↗</a></div></article>';
 }).join("");
 if(window.renderNewsAds)window.renderNewsAds();
}
document.querySelectorAll(".nav button[data-category]").forEach(button=>button.addEventListener("click",()=>{
 activeCategory=button.dataset.category;
 document.querySelectorAll(".nav button").forEach(b=>{const selected=b===button;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
 render();
}));
async function load(){
 try{
  const response=await fetch(DATA_URL+"?t="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("News feed unavailable ("+response.status+")");
  const payload=await response.json();
  if(!payload||!Array.isArray(payload.articles))throw new Error("News data is not in the expected format.");
  newsData=payload;render();
 }catch(error){console.error("585 News feed error:",error);document.querySelector("#forecasts").innerHTML='<div class="empty">The latest publisher feeds could not be loaded. Please refresh shortly. No replacement or invented stories are shown.</div>';document.querySelector("#updated").textContent="SOURCE FEED TEMPORARILY UNAVAILABLE";}
}
load();setInterval(load,10*60*1000);
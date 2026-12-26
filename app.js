const DATA_URL=new URL("./data/latest.json",document.currentScript?.src||document.baseURI).href;
const DEFAULT_CATEGORY="Rochester NY";
let activeCategory=DEFAULT_CATEGORY,newsData=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=value=>{if(!value)return "DATE NOT PROVIDED";const d=new Date(value);return Number.isNaN(d.getTime())?"DATE NOT PROVIDED":d.toLocaleString([],{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});};
function articleId(){return location.hash.startsWith("#/article/")?decodeURIComponent(location.hash.slice(10)):"";}
function renderArticle(article,isBrief=false){
 const root=document.querySelector("#forecasts");
 const refs=isBrief?[{publisher:article.publisher,title:article.title,url:article.url}]:article.sources||[];
 const sources=refs.map(s=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.publisher||"Original publisher")+': '+esc(s.title)+'</a></li>').join("");
 const body=article.body||article.summary||"The publisher's feed did not provide a longer description for this report.";
 root.innerHTML='<article class="full-article"><button class="back-to-news" type="button" id="back-to-news">← BACK TO NEWS</button><div class="meta">'+esc((article.category||"NEWS").toUpperCase())+' · '+(isBrief?"PUBLISHER SOURCE BRIEF":"585 NEWS ORIGINAL")+' · '+esc(dateLabel(article.published_at||article.created_at))+'</div><h1>'+esc(article.title)+'</h1><p class="article-dek">'+esc(article.dek||article.summary||"")+'</p><div class="article-byline">'+(isBrief?"Publisher-supplied news brief · ":"By 585 News Desk · ")+' '+esc(dateLabel(article.created_at||article.published_at))+'</div>'+(article.image_url?'<img class="article-hero" src="'+esc(article.image_url)+'" alt="'+esc(article.title)+'">':"")+'<div class="article-body">'+String(body).split(/\n\s*\n/).map(p=>'<p>'+esc(p).replace(/\n/g," ")+'</p>').join("")+'</div><section class="article-sources"><h2>REPORTING & SOURCES</h2><p>'+(isBrief?"This brief uses the publisher-supplied feed description. Open the original report for the full story.":"This original 585 News summary is based on the reporting linked below. Consult the publishers for the full original reports and updates.")+'</p><ol>'+sources+'</ol></section><p class="article-disclosure">'+(isBrief?"This is a short source-feed brief, not a full AI-generated 585 News article. The full report remains with its publisher.":"This article was AI-assisted from the cited reporting. It summarizes the source material and does not claim independent eyewitness reporting.")+'</p></article>';
 document.querySelector("#section-title").textContent="585 News Article";
 document.querySelector("#section-description").textContent="Read this report on 585 News.";
 document.querySelector("#updated").textContent="585 NEWS · ARTICLE READER";
 document.querySelector("#back-to-news").addEventListener("click",()=>{history.pushState(null,"",location.pathname+location.search);render();});
 window.scrollTo(0,0);
}
function render(){
 if(!newsData)return;
 const selected=articleId();
 if(selected){
  const article=(newsData.articles||[]).find(x=>x.id===selected);
  if(article){renderArticle(article,false);return;}
  if(selected.startsWith("source-")){
   const i=Number(selected.slice(7)),source=(newsData.sources||[])[i];
   if(source){renderArticle(source,true);return;}
  }
 }
 const generated=(newsData.articles||[]).filter(x=>x.category===activeCategory);
 const briefs=(newsData.sources||[]).filter(x=>x.category===activeCategory);
 const stories=generated.length?generated:briefs;
 const usingBriefs=!generated.length;
 const title=activeCategory==="Rochester NY"?"Rochester, NY News":activeCategory+" News";
 document.querySelector("#section-title").textContent=title;
 document.querySelector("#section-description").textContent=usingBriefs?"Current publisher reports while the original-article writer is being connected.":"Original 585 News articles based on current reporting in "+activeCategory+".";
 document.querySelector("#updated").textContent=(usingBriefs?"SOURCE BRIEFS · ":"585 NEWS ARTICLES · ")+dateLabel(newsData.generated_at).toUpperCase();
 const root=document.querySelector("#forecasts");
 if(!stories.length){root.innerHTML='<div class="empty">No current reporting was returned for this section. The hourly research desk will check again.</div>';return;}
 root.innerHTML=stories.map(s=>{
  const image=s.image_url&&/^https:\/\//i.test(s.image_url)?'<div class="article-thumbnail"><img src="'+esc(s.image_url)+'" alt="'+esc(s.title)+'" loading="lazy" onerror="this.closest(\'.article-thumbnail\').remove()"></div>':"";
  const id=usingBriefs?"source-"+(newsData.sources||[]).indexOf(s):s.id;
  const dek=usingBriefs?(s.summary||"Open this 585 News brief for publisher details and the original report."):s.dek;
  return '<article class="news-card"><div class="meta">'+esc((s.category||"NEWS").toUpperCase())+' · '+(usingBriefs?esc(s.publisher||"SOURCE")+" · PUBLISHER BRIEF":"585 NEWS ORIGINAL")+' · '+esc(dateLabel(s.published_at||s.created_at))+'</div><h2><a class="internal-article-link" href="#/article/'+encodeURIComponent(id)+'">'+esc(s.title)+'</a></h2><p class="news-summary">'+esc(dek)+'</p>'+image+'<a class="read-article" href="#/article/'+encodeURIComponent(id)+'">'+(usingBriefs?"READ 585 NEWS BRIEF →":"READ 585 NEWS ARTICLE →")+'</a></article>';
 }).join("");
 if(window.renderNewsAds)window.renderNewsAds();
}
document.querySelectorAll(".nav button[data-category]").forEach(button=>button.addEventListener("click",()=>{
 activeCategory=button.dataset.category;
 document.querySelectorAll(".nav button").forEach(b=>{const selected=b===button;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
 if(articleId())history.pushState(null,"",location.pathname+location.search);
 render();
}));
window.addEventListener("hashchange",render);
window.addEventListener("popstate",render);
async function load(){
 try{
  const response=await fetch(DATA_URL+"?t="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("News feed unavailable ("+response.status+")");
  const payload=await response.json();
  if(!payload||!Array.isArray(payload.articles)||!Array.isArray(payload.sources))throw new Error("News data is not in the expected format.");
  newsData=payload;render();
 }catch(error){console.error("585 News feed error:",error);document.querySelector("#forecasts").innerHTML='<div class="empty">The latest 585 News articles could not be loaded. Please refresh shortly.</div>';document.querySelector("#updated").textContent="NEWS SERVICE TEMPORARILY UNAVAILABLE";}
}
load();setInterval(load,10*60*1000);
const DATA_URL=new URL("./data/latest.json",document.currentScript?.src||document.baseURI).href;
let newsData=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=value=>{if(!value)return "DATE NOT PROVIDED";const d=new Date(value);return Number.isNaN(d.getTime())?"DATE NOT PROVIDED":d.toLocaleString([],{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});};
function articleId(){return location.hash.startsWith("#/article/")?decodeURIComponent(location.hash.slice(10)):"";}
function renderArticle(article,isBrief=false){
 const root=document.querySelector("#forecasts");
 const refs=isBrief?[{publisher:article.publisher,title:article.title,url:article.url}]:article.sources||[];
 const sources=refs.map(s=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.publisher||"Original publisher")+': '+esc(s.title)+'</a></li>').join("");
 const body=article.body||article.summary||"The publisher's feed did not provide a longer description for this report.";
 root.innerHTML='<article class="full-article"><button class="back-to-news" type="button" id="back-to-news">← BACK TO ROCHESTER NEWS</button><div class="meta">ROCHESTER NY · '+(isBrief?"PUBLISHER SOURCE BRIEF":(article.writer_mode==="automated-source-digest"?"585 NEWS SOURCE DIGEST":"585 NEWS ORIGINAL"))+' · '+esc(dateLabel(article.publisher_feed_date||article.published_at||article.created_at))+'</div><h1>'+esc(article.title)+'</h1><p class="article-dek">'+esc(article.dek||article.summary||"")+'</p><div class="article-byline">'+(isBrief?"Publisher-supplied news brief · ":(article.writer_mode==="automated-source-digest"?"Automated source-grounded digest · ":"By 585 News Desk · "))+' '+esc(dateLabel(article.created_at||article.published_at))+'</div>'+(article.image_url?'<img class="article-hero" src="'+esc(article.image_url)+'" alt="'+esc(article.title)+'">':"")+'<div class="article-body">'+String(body).split(/\n\s*\n/).map(p=>'<p>'+esc(p).replace(/\n/g," ")+'</p>').join("")+'</div><section class="article-sources"><h2>REPORTING & SOURCES</h2><ol>'+sources+'</ol></section><p class="article-disclosure">585 News is focused on Rochester-area coverage. This article is a source-grounded digest of cited publisher reporting and does not claim independent eyewitness reporting.</p></article>';
 document.querySelector("#section-title").textContent="Rochester News Article";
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
  if(selected.startsWith("source-")){const i=Number(selected.slice(7)),source=(newsData.sources||[]).filter(x=>x.category==="Rochester NY")[i];if(source){renderArticle(source,true);return;}}
 }
 const generated=(newsData.articles||[]).filter(x=>x.category==="Rochester NY");
 const briefs=(newsData.sources||[]).filter(x=>x.category==="Rochester NY");
 const stories=generated.length?generated:briefs,usingBriefs=!generated.length;
 document.querySelector("#section-title").textContent="Rochester, NY News";
 document.querySelector("#section-description").textContent=usingBriefs?"Latest Rochester-area publisher reports. The automated source-digest writer is preparing internal 585 News articles.":(generated.some(x=>x.writer_mode==="automated-source-digest")?"Automated source-grounded 585 News digests, with original publisher links.":"Original 585 News articles based on current Rochester-area reporting.");
 document.querySelector("#updated").textContent=(usingBriefs?"ROCHESTER SOURCE BRIEFS · ":"585 NEWS ARTICLES · ")+dateLabel(newsData.generated_at).toUpperCase();
 const root=document.querySelector("#forecasts");
 if(!stories.length){root.innerHTML='<div class="empty">No current Rochester reporting was returned. The local news desk will check again.</div>';return;}
 root.innerHTML=stories.map(s=>{
  const image=s.image_url&&/^https:\/\//i.test(s.image_url)?'<div class="article-thumbnail"><img src="'+esc(s.image_url)+'" alt="'+esc(s.title)+'" loading="lazy" onerror="this.closest(\'.article-thumbnail\').remove()"></div>':"";
  const id=usingBriefs?"source-"+briefs.indexOf(s):s.id;
  const dek=usingBriefs?(s.summary||"Open this 585 News brief for publisher details and the original report."):s.dek;
  const bodyPreview=!usingBriefs?String(s.body||"").replace(/\\s+/g," ").trim().split(" ").slice(0,48).join(" "):"";
  return '<article class="news-card">'+image+'<div class="meta">ROCHESTER NY · '+(usingBriefs?esc(s.publisher||"SOURCE")+" · PUBLISHER BRIEF":"585 NEWS "+(s.writer_mode==="automated-source-digest"?"SOURCE DIGEST":"ORIGINAL ARTICLE"))+' · '+esc(dateLabel(s.publisher_feed_date||s.published_at||s.created_at))+'</div><h2><a class="internal-article-link" href="#/article/'+encodeURIComponent(id)+'">'+esc(s.title)+'</a></h2><p class="news-summary">'+esc(dek)+'</p>'+(bodyPreview?'<p class="news-preview">'+esc(bodyPreview)+'…</p>':"")+'<a class="read-article" href="#/article/'+encodeURIComponent(id)+'">'+(usingBriefs?"READ 585 NEWS BRIEF →":(s.writer_mode==="automated-source-digest"?"READ FULL 585 NEWS DIGEST →":"READ FULL 585 NEWS ARTICLE →"))+'</a></article>';
 }).join("");
 if(window.renderNewsAds)window.renderNewsAds();
}
window.addEventListener("hashchange",render);window.addEventListener("popstate",render);
async function load(){
 try{
  const response=await fetch(DATA_URL+"?t="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("News feed unavailable ("+response.status+")");
  const payload=await response.json();
  if(!payload||!Array.isArray(payload.articles)||!Array.isArray(payload.sources))throw new Error("News data is not in the expected format.");
  newsData={...payload,articles:payload.articles.filter(x=>x.category==="Rochester NY"),sources:payload.sources.filter(x=>x.category==="Rochester NY")};render();
 }catch(error){console.error("585 News feed error:",error);document.querySelector("#forecasts").innerHTML='<div class="empty">The latest 585 News articles could not be loaded. Please refresh shortly.</div>';document.querySelector("#updated").textContent="NEWS SERVICE TEMPORARILY UNAVAILABLE";}
}
load();setInterval(load,2*60*1000);
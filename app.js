const DATA_URL = new URL("./data/latest.json", document.currentScript?.src || document.baseURI).href;
let activeCategory="Politics",cached=null;
const CATEGORY_ALIASES={tech:"Technology",politics:"Politics",world:"World",business:"Business",crime:"Crime",entertainment:"Entertainment",science:"Science",sports:"Sports","new york":"New York",rochester:"Rochester NY","rochester ny":"Rochester NY"};
function normalizeCategory(value){const key=String(value||"").trim().toLowerCase();return CATEGORY_ALIASES[key]||String(value||"").trim();}
const LOTTERY=[["Mega Millions","5 numbers · 1–70 + Mega Ball 1–24","https://nylottery.ny.gov/draw-game/?game=megamillions",5,70,1,24],["Powerball","5 numbers · 1–69 + Powerball 1–26","https://nylottery.ny.gov/draw-game/?game=powerball",5,69,1,26],["New York LOTTO","6 numbers · check official rules","https://nylottery.ny.gov/draw-game/?game=lotto",6,59,0,0],["Millionaire for Life","Check official game rules and number ranges","https://nylottery.ny.gov/draw-game/?game=millionaireforlife",5,58,1,5],["Take 5","5 numbers · 1–39","https://nylottery.ny.gov/draw-game/?game=take5",5,39,0,0],["NUMBERS","3 digits · 000–999","https://nylottery.ny.gov/draw-game/?game=numbers",3,9,0,0],["Win4","4 digits · 0000–9999","https://nylottery.ny.gov/draw-game/?game=win4",4,9,0,0],["Quick Draw","10 numbers · 1–80 (selection suggestion)","https://nylottery.ny.gov/draw-game/?game=quickdraw",10,80,0,0],["Pick 10","10 numbers · 1–80","https://nylottery.ny.gov/draw-game/?game=pick10",10,80,0,0]];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=value=>{if(!value)return "TIME NOT AVAILABLE";const d=new Date(value);return Number.isNaN(d.getTime())?"TIME NOT AVAILABLE":d.toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});};
function forecastImage(f){
 const src=typeof f.image_url==="string"&&/^https:\/\//i.test(f.image_url)?f.image_url:(typeof f.image==="string"&&/^assets\/generated\/[a-z0-9-]+\.png$/i.test(f.image)?f.image:"");
 if(!src)return "";
 const credit=f.image_credit?'<small class="image-credit">Image: '+esc(f.image_credit)+' · '+esc(f.image_license||"")+(f.image_source_url?' · <a href="'+esc(f.image_source_url)+'" target="_blank" rel="noopener">source/license</a>':"")+'</small>':"";
 return '<figure class="forecast-figure"><img class="forecast-image" src="'+esc(src)+'" alt="'+esc(f.image_alt||"Relevant editorial image")+'" loading="lazy" onerror="this.closest(\'figure\').remove()">'+credit+'</figure>';
}

// Resolve distinct, high-resolution Commons photographs across the full article feed.
const articleImageCache=new Map();
let imageResolveRun=0;
async function resolveUniqueArticleImages(){
 if(!cached||!Array.isArray(cached.forecasts))return;
 const run=++imageResolveRun,items=cached.forecasts,usedFiles=new Set(),usedUrls=new Set(),usedSubjects=[];
 const stop=new Set(["about","after","amid","among","another","before","being","could","their","there","these","those","through","under","using","while","would","what","when","where","which","with","from","into","over","more","latest","report","reports","forecast","predicted","prediction","outlook","analysis","update","updates","today","this","that","have","will","says","said","near","across","news","article","story","sports","sport","game","games","team","teams","matchup","versus","against","preview","scheduled","professional","league","basketball","football","baseball","hockey","city","state","county","official","photo","photograph","image"]);
 const tokensOf=s=>[...new Set(String(s||"").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu," ").split(/\s+/).filter(w=>w.length>3&&!stop.has(w)))];
 const identityOf=x=>String(x.sha1||x.pageid||x.title||x.url||"").trim().toLowerCase();
 const subjectTooSimilar=words=>usedSubjects.some(old=>{
  const overlap=words.filter(w=>old.includes(w)).length;
  const ratio=overlap/Math.max(1,Math.min(words.length,old.length));
  return overlap>=3&&ratio>=0.58;
 });
 // Keep source-supplied photos only when both their URL and their described subject are unique.
 for(const f of items){
  if(typeof f.image_url==="string"&&/^https:\/\//i.test(f.image_url)){
   const id=String(f.image_sha1||f.image_source_url||f.image_url).toLowerCase();
   const subject=tokensOf((f.image_alt||"")+" "+(f.research_theme||""));
   if(!usedUrls.has(f.image_url)&&!usedFiles.has(id)&&subject.length>=2&&!subjectTooSimilar(subject)){
    usedUrls.add(f.image_url);usedFiles.add(id);usedSubjects.push(subject);
   }else f.image_url="";
  }
 }
 render();
 let cursor=0,completed=0;
 async function worker(){
  while(run===imageResolveRun){
   const index=cursor++;if(index>=items.length)return;
   const f=items[index],key=String(f.headline||"article-"+index).trim().toLowerCase();
   if(f.image_url){completed++;continue;}
   const topic=String(f.headline||"")+" "+String(f.research_theme||"")+" "+String(f.dek||"");
   const topicWords=tokensOf(topic);
   if(topicWords.length<2){f.image_lookup_failed=true;completed++;continue;}
   const cachedMatch=articleImageCache.get(key);
   let chosen=cachedMatch&&!usedFiles.has(cachedMatch.identity)&&!usedUrls.has(cachedMatch.url)&&!subjectTooSimilar(cachedMatch.subjectWords||[])?cachedMatch:null;
   if(!chosen){
    try{
     const query=topicWords.slice(0,7).join(" ");
     const endpoint="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=50&gsrsearch="+encodeURIComponent(query)+"&prop=imageinfo&iiprop=url|extmetadata|sha1|size&iiurlwidth=1400&format=json&origin=*";
     const response=await fetch(endpoint,{cache:"no-store"});
     if(response.ok){
      const data=await response.json();
      const candidates=Object.values(data?.query?.pages||{}).map(p=>{
       const info=p.imageinfo?.[0]||{},meta=info.extmetadata||{},title=String(p.title||"");
       const plain=v=>String(v?.value||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
       const evidence=tokensOf(title+" "+plain(meta.ImageDescription)+" "+plain(meta.ObjectName));
       const matched=topicWords.filter(w=>evidence.some(t=>t===w||t.startsWith(w)||w.startsWith(t)));
       const license=plain(meta.LicenseShortName).toLowerCase();
       const permitted=["cc0","public domain","cc by","cc-by","cc by-sa","cc-by-sa"].some(v=>license.includes(v));
       return {pageid:p.pageid,title,sha1:info.sha1||"",url:info.thumburl||info.url,width:Number(info.width||0),height:Number(info.height||0),credit:plain(meta.Artist)||plain(meta.Credit)||"Wikimedia Commons contributor",license:plain(meta.LicenseShortName),source:info.descriptionurl||"",identity:identityOf({sha1:info.sha1,pageid:p.pageid,title,url:info.url}),evidence,matched:matched.length,subjectWords:evidence.filter(w=>!stop.has(w)) ,permitted};
      }).filter(x=>x.url&&/^https:\/\//i.test(x.url)&&x.identity&&x.permitted&&x.width>=960&&x.height>=540&&x.width/x.height>=0.75&&x.width/x.height<=2.2&&x.matched>=2&&!usedFiles.has(x.identity)&&!usedUrls.has(x.url)&&!subjectTooSimilar(x.subjectWords));
      candidates.sort((a,b)=>b.matched-a.matched||(b.width*b.height)-(a.width*a.height));
      chosen=candidates[0]||null;
     }
    }catch(error){console.warn("Article-specific photo lookup failed:",f.headline,error);}
   }
   if(run!==imageResolveRun)return;
   if(chosen){
    const subjectWords=chosen.subjectWords||tokensOf(chosen.title);
    usedFiles.add(chosen.identity);usedUrls.add(chosen.url);usedSubjects.push(subjectWords);
    articleImageCache.set(key,{...chosen,subjectWords});
    f.image_url=chosen.url;f.image_sha1=chosen.sha1;f.image_credit=chosen.credit;f.image_license=chosen.license;f.image_source_url=chosen.source;f.image_alt=chosen.title.replace(/^File:/,"").replace(/_/g," ");
    delete f.image_lookup_failed;
   }else{
    f.image_url="";f.image_lookup_failed=true;
    console.warn("No distinct, article-matched, openly licensed photo found:",f.headline);
   }
   completed++;
   if(completed%4===0||completed===items.length)render();
  }
 }
 await Promise.all(Array.from({length:6},()=>worker()));
 if(run===imageResolveRun)render();
}

function formatArticle(value){
 const normalized=String(value||"").replace(/\\n/g,"\n");
 return esc(normalized).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\n/g,"<br>");
}
function researchSourceHTML(f){
 const source=f?.research_source;
 if(!source||!/^https?:\/\//i.test(String(source.url||"")))return "";
 const label=source.title||source.publisher||"Original reporting";
 return '<p class="evidence">RESEARCH BASIS: <a href="'+esc(source.url)+'" target="_blank" rel="noopener">'+esc(label)+'</a>'+(source.publisher?' · '+esc(source.publisher):'')+'</p>';
}
function sportsScheduleHTML(data){
 const nowMs=Date.now();
 const priority={NBA:0,NFL:1,NHL:2,MLB:3,"NCAA Basketball":4,"College Football":5,"Premier League":6};
 const games=(data?.sports_schedule||[]).filter(g=>String(g.state||"").toLowerCase()==="pre"&&Number.isFinite(Date.parse(g.date))&&Date.parse(g.date)>nowMs).sort((a,b)=>(priority[a.league]??9)-(priority[b.league]??9)||Date.parse(a.date)-Date.parse(b.date));
 if(!games.length)return '<section class="sports-schedule"><h2>UPCOMING MATCHUPS</h2><p>No upcoming games are confirmed in the schedule feed right now. The desk will check again next hour.</p></section>';
 const rows=games.map(g=>{
  const d=new Date(g.date);
  const time=Number.isNaN(d.getTime())?"Time pending":new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(d);
  const channels=[...new Set((g.broadcasts||[]).flat())].join(", ")||"Broadcast not confirmed";
  const records=g.records||{};const awayRecord=records[g.away_abbr]||"Record unavailable";const homeRecord=records[g.home_abbr]||"Record unavailable";
  return '<article class="sports-game"><div class="meta">'+esc(g.league)+' · '+esc(time)+'</div><h3>'+esc(g.away)+' at '+esc(g.home)+'</h3><p class="sports-records">'+esc(g.away_abbr)+' '+esc(awayRecord)+' · '+esc(g.home_abbr)+' '+esc(homeRecord)+'</p><p>'+esc(g.venue||"Venue not listed")+' · '+esc(channels)+'</p><span class="sports-status">'+esc(g.status||"Scheduled")+'</span></article>';
 }).join("");
 return '<section class="sports-schedule"><div class="section-bar"><h2>REAL UPCOMING SPORTS MATCHUPS</h2><span>'+games.length+' SCHEDULED GAMES · LOCAL TIMES</span></div><div class="sports-game-grid">'+rows+'</div><p class="sports-note">Schedule and start times are fetched from ESPN’s public scoreboard and may change. Predictions below are pregame projections, not results.</p></section>';
}
function emptyState(engine){
 const messages={
  awaiting_api_key:"Research feeds were checked, but Forecast publishing is not configured yet. No forecasts are being presented as news.",
  error:"The local forecast engine did not complete this cycle. No forecast articles were published.",
  no_research:"No research inputs were available this cycle. No forecast articles were generated."
 };
 return '<div class="empty">'+esc(messages[engine]||"No original forecast articles are available for this cycle. Private research is not republished as news.")+'</div>';
}
function categoryTheme(f){
 const key=String(f?.category||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 return 'style="--category-color:var(--category-'+esc(key)+',#bd101c)"';
}
function render(){
 if(!cached)return;
 const nowMs=Date.now();
 const forecasts=(cached.forecasts||[]).filter(f=>{
  const isSports=normalizeCategory(f.category)==="Sports";
  const validPregame=Boolean(f.sports_event)&&String(f.sports_event.state||"").toLowerCase()==="pre"&&Number.isFinite(Date.parse(f.sports_event.date))&&Date.parse(f.sports_event.date)>nowMs;
  if(activeCategory==="Sports")return isSports;
  return normalizeCategory(f.category)===activeCategory;
 });
 document.querySelector("#updated").textContent="LAST RESEARCH RUN: "+dateLabel(cached.generated_at).toUpperCase();

 const desk=document.querySelector("#forecasts");
 const sectionTitle=activeCategory==="Sports"?"SPORTS MATCHUP PROJECTIONS":activeCategory.toUpperCase()+" FORECASTS";
 const heading='<div class="section-bar"><h2>'+esc(sectionTitle)+'</h2><span>'+forecasts.length+' FORECAST ARTICLE'+(forecasts.length===1?"":"S")+' · NEXT 60 MINUTES</span></div>';
 const sportsBlock=activeCategory==="Sports"?sportsScheduleHTML(cached):"";
 desk.innerHTML=sportsBlock+heading+(forecasts.length?forecasts.map(f=>'<article class="forecast-card" '+categoryTheme(f)+'><div class="meta">'+esc(f.label||"ALGORITHMIC FORECAST")+' · '+esc(f.category||"GENERAL")+' · FUTURE SCENARIO</div>'+forecastImage(f)+'<details class="article-expand"><summary><h3>'+esc(f.headline)+'</h3>'+(f.dek?'<p class="forecast-dek">'+esc(f.dek)+'</p>':"")+'</summary><div class="article-expanded-content"><div class="forecast-body">'+formatArticle(f.article||"")+'</div>'+researchSourceHTML(f)+'</div></details>'+'<div class="confidence"><span>'+(f.sports_event?'MODEL SIGNAL '+Math.round(Number(f.confidence||0))+'/100 · NOT WIN PROBABILITY':'EDITORIAL SIGNAL '+Math.round(Number(f.confidence||0))+'/100 · NOT A PROBABILITY')+'</span>Expected window: '+esc(dateLabel(f.target_time))+'</div></article>').join(""):'<div class="empty">No forecast article is available for '+esc(activeCategory)+' in the latest research cycle. This section will populate when relevant research signals are available; other sections remain accessible.</div>');
 renderRochester();
 renderStocks();
 const latest=document.querySelector("#news");
 if(latest)latest.innerHTML='<div class="empty">The Grudge Report publishes its own forward-looking forecast articles. External news feeds are research inputs, not articles for republication.</div>';
 if(window.renderNewsAds)window.renderNewsAds();
}
async function load(){
 try{const r=await fetch(DATA_URL+"?t="+Date.now(),{cache:"no-store"});if(!r.ok)throw new Error("Forecast data request failed ("+r.status+")");const payload=await r.json();if(!payload||!Array.isArray(payload.forecasts))throw new Error("Forecast data file is missing its articles array");cached=payload;render();resolveUniqueArticleImages();}
 catch(e){console.error("Grudge Report load/render error:",e);document.querySelector("#forecasts").innerHTML='<div class="empty"><strong>Forecast desk could not display its articles.</strong><br>'+esc(e?.message||"Unknown loading error")+' · Please refresh shortly.</div>';document.querySelector("#updated").textContent="FORECAST DATA LOAD ERROR";}
}
function selectCategory(button){
 if(!button||!button.dataset.category)return;
 activeCategory=normalizeCategory(button.dataset.category);
 document.querySelectorAll(".nav button[data-category]").forEach(x=>{const selected=x===button;x.classList.toggle("active",selected);x.setAttribute("aria-pressed",String(selected));});
 const desk=document.querySelector("#forecasts");
 if(!cached){if(desk)desk.innerHTML='<div class="loading">Loading the latest forecast articles…</div>';return;}
 try{render();resolveUniqueArticleImages();}catch(error){console.error("Category render failed:",error);if(desk)desk.innerHTML='<div class="empty"><strong>'+esc(activeCategory)+' forecasts could not be rendered.</strong><br>'+esc(error?.message||"Please refresh and try again.")+'</div>';}
}
document.querySelectorAll(".nav button[data-category]").forEach(button=>{
 button.setAttribute("aria-pressed",String(normalizeCategory(button.dataset.category)==="All"));
 button.addEventListener("click",()=>selectCategory(button));
});
load();setInterval(load,5*60*1000);

function seedRand(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
function picks(game){const today=new Date().toISOString().slice(0,10);const rand=seedRand([...game[0]+today].reduce((a,c)=>Math.imul(a^c.charCodeAt(0),16777619),2166136261));const count=game[3],max=game[4];let arr=[];while(arr.length<count){let n=Math.floor(rand()* (max+1));if(!arr.includes(n))arr.push(n);}return arr.sort((a,b)=>a-b);}
function renderLottery(){const el=document.querySelector("#lottery-games");if(!el)return;el.innerHTML=LOTTERY.map(g=>{const nums=picks(g);let extra=g[5]?'<div class="pick-extra">BONUS BALL: <b>'+Math.floor(seedRand(nums.reduce((a,b)=>a+b,0)+new Date().getUTCDate())()*g[6]+1)+'</b></div>':'';return '<article class="feature-card"><div class="meta">DAILY ENTERTAINMENT PICK</div><h2>'+esc(g[0])+'</h2><p>'+esc(g[1])+'</p><div class="number-picks">'+nums.map(n=>'<span>'+String(n).padStart(g[0]==="NUMBERS"?1:2,"0")+'</span>').join("")+'</div>'+extra+'</article>';}).join("");}
const SIGNS=[["Aries","Mar 21–Apr 19"],["Taurus","Apr 20–May 20"],["Gemini","May 21–Jun 20"],["Cancer","Jun 21–Jul 22"],["Leo","Jul 23–Aug 22"],["Virgo","Aug 23–Sep 22"],["Libra","Sep 23–Oct 22"],["Scorpio","Oct 23–Nov 21"],["Sagittarius","Nov 22–Dec 21"],["Capricorn","Dec 22–Jan 19"],["Aquarius","Jan 20–Feb 18"],["Pisces","Feb 19–Mar 20"]];
const HOROSCOPE_LINES=["A direct conversation can clear up a lingering misunderstanding. Ask one thoughtful question before deciding where you stand; a useful answer may arrive from someone who has been quiet.","A practical choice deserves your attention today. Review the details, compare the real costs, and resist the urge to buy something simply because it looks like a bargain.","A message, meeting, or chance encounter could reconnect you with an unfinished idea. Write down the next step while the inspiration is fresh, then give it a realistic deadline.","Your energy may be better spent simplifying than adding another commitment. Protect a little quiet time and let one priority take the lead.","A creative risk could pay off if you prepare before making your move. Share the idea with someone candid, and use their questions to strengthen the plan.","Small tasks may compete for your attention. Choose the one that will remove the biggest obstacle, finish it, and let the rest wait until you have a clearer view.","A social invitation could bring a fresh perspective. Be open to meeting someone new, but keep your own schedule and boundaries in view.","An old disagreement may look different when you separate assumptions from what was actually said. Focus on the facts and leave room for a fair compromise.","A change in routine could reveal an opportunity close to home. Explore it with curiosity, but check the practical details before making a promise.","Progress may come through consistency rather than a dramatic breakthrough. Set a measurable target, make a start, and give yourself credit for steady effort.","A useful opportunity could come with a deadline or condition. Read the fine print, ask for clarity, and choose only what fits your longer-term priorities.","A slower pace can be productive when it gives you time to reset. Put one draining obligation on hold and make space for something that restores your focus."];
function renderHoroscopes(){const el=document.querySelector("#horoscope-grid");if(!el)return;const day=Math.floor(Date.now()/86400000);el.innerHTML=SIGNS.map((s,i)=>'<article class="zodiac-card"><div class="zodiac-symbol">'+["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"][i]+'</div><div><h2>'+s[0]+'</h2><small>'+s[1]+'</small><p>'+HOROSCOPE_LINES[(i+day)%HOROSCOPE_LINES.length]+'</p></div></article>').join("");}
function money(value){return Number.isFinite(Number(value))?"$"+Number(value).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}):"—";}
function projectedCell(label,value,change,low,high){
 const sign=Number(change)>0?"+":"";
 return '<div class="stock-projection"><small>'+label+'</small><strong>'+money(value)+'</strong><span class="'+(Number(change)>=0?"up":"down")+'">'+sign+Number(change||0).toFixed(2)+'%</span><em>Range '+money(low)+'–'+money(high)+'</em></div>';
}
function renderStocks(){
 const el=document.querySelector("#stock-grid");if(!el)return;
 const items=(cached?.stock_forecasts||[]);
 const asof=document.querySelector("#stocks-asof");
 if(asof)asof.textContent=cached?.stock_data_as_of?"LATEST AVAILABLE DAILY CLOSE · "+dateLabel(cached.stock_data_as_of).toUpperCase():"MARKET DATA NOT YET AVAILABLE";
 if(!items.length){el.innerHTML='<div class="empty">No verified daily price history was available for this update. The desk will retry on the next hourly run; no stock prices are being invented.</div>';return;}
 el.innerHTML=items.map(s=>'<article class="stock-card"><div class="stock-card-top"><div><span class="stock-symbol">'+esc(s.symbol)+'</span><h2>'+esc(s.name||s.symbol)+'</h2></div><div class="stock-latest"><small>LATEST CLOSE · '+esc(s.price_source||"FREE MARKET DATA")+'</small><strong>'+money(s.latest_close)+'</strong></div></div><div class="stock-projections">'+projectedCell("NEXT SESSION",s.projected_1d,s.change_1d_pct,s.low_1d,s.high_1d)+projectedCell("5 SESSIONS",s.projected_1w,s.change_1w_pct,s.low_1w,s.high_1w)+projectedCell("21 SESSIONS",s.projected_1m,s.change_1m_pct,s.low_1m,s.high_1m)+'</div><div class="stock-signal">TREND ALIGNMENT: <b>'+esc(s.trend_signal||"UNAVAILABLE")+'</b> · '+esc(s.price_date||"")+'</div></article>').join("");
}
function renderRochester(){const el=document.querySelector("#rochester-forecasts");if(!el||!cached)return;const items=(cached.forecasts||[]).filter(f=>normalizeCategory(f.category)==="Rochester NY");el.innerHTML=items.length?items.map(f=>'<article class="forecast-card" '+categoryTheme(f)+'><div class="meta">ROCHESTER · ALGORITHMIC FORECAST</div>'+forecastImage(f)+'<details class="article-expand"><summary><h3>'+esc(f.headline)+'</h3><p class="forecast-dek">'+esc(f.dek||"")+'</p></summary><div class="article-expanded-content"><div class="forecast-body">'+formatArticle(f.article||"")+'</div>'+researchSourceHTML(f)+'</div></details>'+'<div class="confidence">'+Math.round(Number(f.confidence||0))+'% HEURISTIC EDITORIAL SIGNAL · '+esc(dateLabel(f.target_time))+'</div></article>').join(""):'<div class="empty">No Rochester-specific future headline forecasts were produced in this cycle. The local research feeds are being monitored; no current news stories are substituted for predictions.</div>';}
document.querySelectorAll(".feature-nav button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".feature-nav button").forEach(x=>x.classList.remove("active"));b.classList.add("active");document.querySelectorAll(".page-panel").forEach(p=>p.classList.remove("active"));document.querySelector("#page-"+b.dataset.page)?.classList.add("active");if(window.renderNewsAds)window.renderNewsAds();}));
renderLottery();renderHoroscopes();

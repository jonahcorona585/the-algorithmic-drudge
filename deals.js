(() => {
 const categories=[
  ["all","ALL DEALS","✦"],["gas","GAS","⛽"],["groceries","GROCERIES","🛒"],["restaurants","RESTAURANTS","🍔"],["plates","GARBAGE PLATES","🍽️"],["beer","BEER & PUBS","🍺"],["tobacco","TOBACCO","🔞"],["movies","MOVIES","🎬"],["entertainment","ENTERTAINMENT","🎳"],["shopping","SHOPPING","🛍️"],["family","FAMILY & KIDS","🎟️"],["services","LOCAL SERVICES","🧰"],["free","FREE & CHEAP","🆓"]
 ];
 const $=id=>document.getElementById(id);
 let data={deals:[]},active="all",query="";
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=v=>v==null?"":String(v);
 function render(){
  $("deals-categories").innerHTML=categories.map(([id,label,icon])=>`<button type="button" class="${active===id?"selected":""}" data-category="${id}"><span>${icon}</span>${label}</button>`).join("");
  const list=(data.deals||[]).filter(d=>(active==="all"||d.category===active)&&[d.title,d.business,d.description,d.location,d.category].join(" ").toLowerCase().includes(query));
  const featured=(data.deals||[]).filter(d=>d.featured).slice(0,3);
  $("deals-featured").innerHTML=featured.length?`<div class="deals-featured-label">585 PICKS · WORTH A LOOK</div><div class="deals-featured-grid">${featured.map(card).join("")}</div>`:"";
  $("deals-results-title").textContent=active==="all"?"All Rochester deals":(categories.find(c=>c[0]===active)?.[1]||"Rochester deals");
  $("deals-count").textContent=list.length+" listings";
  $("deals-grid").innerHTML=list.length?list.map(card).join(""):'<div class="deals-empty">No listings match this filter yet. Check another category or submit a local deal.</div>';
 }
 function card(d){
  const badge=d.status==="verified"?"SOURCE VERIFIED":d.status==="estimate"?"ESTIMATE":"PRICE CHECK";
  return `<article class="deal-card"><div class="deal-card-top"><span class="deal-category-tag">${esc((categories.find(c=>c[0]===d.category)||[])[1]||d.category)}</span><span class="deal-status ${esc(d.status||"check")}">${badge}</span></div><h3>${esc(d.title)}</h3><div class="deal-business">${esc(d.business||"585 Deals")}</div><p>${esc(d.description)}</p><div class="deal-price-row">${d.price?'<strong>'+esc(d.price)+'</strong>':"<strong>CHECK PRICE</strong>"}${d.detail?'<span>'+esc(d.detail)+'</span>':""}</div><div class="deal-card-foot"><span>${esc(d.location||"Rochester, NY")}</span><a href="${esc(d.url||"#")}" target="_blank" rel="noopener noreferrer">VIEW OFFER ↗</a></div></article>`;
 }
 $("deals-categories").addEventListener("click",e=>{const b=e.target.closest("[data-category]");if(!b)return;active=b.dataset.category;render()});
 $("deals-search").addEventListener("input",e=>{query=e.target.value.trim().toLowerCase();render()});
 fetch("data/deals.json?v="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Deals data unavailable");return r.json()}).then(d=>{
  data=d;$("deals-updated").textContent="UPDATED "+(d.updatedAt||"DAILY");$("deals-date").textContent="Last checked: "+(d.updatedAt||"date unavailable")+" · Sources linked on every listing";render();
 }).catch(()=>{$("deals-grid").innerHTML='<div class="deals-empty">The deal board could not load right now. Please check back shortly.</div>'});
})();
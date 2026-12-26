(() => {
 const $=id=>document.getElementById(id);
 const categories=[
  ["gas","Gas & fuel"],["groceries","Grocery basket"],["restaurants","Restaurant specials"],["plates","Garbage plates"],["beer","Beer & pub specials"],["tobacco","Tobacco price & tax"],["movies","Movies"],["entertainment","Entertainment"],["family","Family & kids"],["shopping","Shopping"],["services","Local services"],["free","Free & low-cost"]
 ];
 let data={deals:[]},active="all",query="";
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const categoryName=id=>categories.find(c=>c[0]===id)?.[1]||id||"Local savings";
 function sourceLine(d){
  const type=d.sourceType==="official"?"OFFICIAL SOURCE":d.sourceType==="government"?"PUBLIC DATA":d.sourceType==="third-party"?"THIRD-PARTY MENU / LISTING":"SOURCE / PRICE CHECK";
  return `<div class="desk-source"><span>${type}</span><a href="${esc(d.url||"#")}" target="_blank" rel="noopener noreferrer">${esc(d.sourceName||"View source")} ↗</a><small>Checked ${esc(d.checkedAt||data.updatedAt||"date unavailable")}</small></div>`;
 }
 function reportItem(d){
  const status=d.status==="verified"?"PUBLISHED PRICE / OFFER":d.status==="estimate"?"ESTIMATE — NOT A LIVE QUOTE":"COMPARISON / CONFIRMATION NEEDED";
  return `<article class="desk-entry">
   <div class="desk-entry-meta"><span>${esc(categoryName(d.category))}</span><b>${esc(status)}</b></div>
   <div class="desk-entry-main"><div><h3>${esc(d.title)}</h3><p class="desk-business">${esc(d.business||"Rochester source")}${d.location?" · "+esc(d.location):""}</p><p class="desk-description">${esc(d.description)}</p>${d.detail?`<p class="desk-fineprint">${esc(d.detail)}</p>`:""}${d.offerPeriod?`<p class="desk-fineprint"><strong>WHEN:</strong> ${esc(d.offerPeriod)}</p>`:""}${d.restrictions?`<p class="desk-fineprint"><strong>TERMS:</strong> ${esc(d.restrictions)}</p>`:""}${d.phone?`<p class="desk-fineprint"><strong>PHONE:</strong> ${esc(d.phone)}</p>`:""}</div>
   <div class="desk-price">${d.price?`<strong>${esc(d.price)}</strong>`:"<strong>NO COMPARABLE PRICE</strong>"}${d.priceLabel?`<small>${esc(d.priceLabel)}</small>`:""}</div></div>
   ${sourceLine(d)}
  </article>`;
 }
 function render(){
  const all=data.deals||[];
  const list=all.filter(d=>(active==="all"||d.category===active)&&[d.title,d.business,d.description,d.location,d.category,d.price,d.detail,d.offerPeriod,d.restrictions,d.phone,d.sourceName].join(" ").toLowerCase().includes(query));
  const highlights=all.filter(d=>d.highlight&& (active==="all"||d.category===active)&&[d.title,d.business,d.description,d.location,d.category].join(" ").toLowerCase().includes(query)).slice(0,3);
  $("deals-highlights").innerHTML=highlights.map(d=>`<div class="desk-highlight"><span>${esc(categoryName(d.category))} / QUICK READ</span><b>${esc(d.price||"Price check")}</b><strong>${esc(d.title)}</strong><small>Source: ${esc(d.sourceName||"See report")}</small></div>`).join("");
  $("deals-results-title").textContent=active==="all"?"Rochester price & promotion briefing":categoryName(active);
  $("deals-count").textContent=list.length+" sourced notes";
  const groups=categories.map(([id,label])=>({id,label,items:list.filter(d=>d.category===id)})).filter(g=>g.items.length);
  $("deals-report").innerHTML=groups.length?groups.map(g=>`<section class="desk-section"><div class="desk-section-heading"><h2>${esc(g.label)}</h2><span>${g.items.length} REPORT ${g.items.length===1?"ITEM":"ITEMS"}</span></div>${g.items.map(reportItem).join("")}</section>`).join(""):'<div class="deals-empty">No sourced notes match that search. Try another category or send the desk a documented local offer.</div>';
 }
 categories.forEach(([id,label])=>{const o=document.createElement("option");o.value=id;o.textContent=label;$("deals-category").appendChild(o)});
 $("deals-category").addEventListener("change",e=>{active=e.target.value;render()});
 $("deals-search").addEventListener("input",e=>{query=e.target.value.trim().toLowerCase();render()});
 fetch("data/deals.json?v="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Deals data unavailable");return r.json()}).then(d=>{
  data=d;
  $("deals-updated").textContent="SOURCE CHECK · "+(d.updatedAt||"DATE UNAVAILABLE");
  $("deals-date").textContent="Report date: "+(d.updatedAt||"date unavailable")+" · Individual source dates shown below";
  render();
 }).catch(()=>{$("deals-report").innerHTML='<div class="deals-empty">The information desk could not load its source file. Please check back shortly.</div>'});
})();
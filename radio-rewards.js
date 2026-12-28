(()=>{
"use strict";
const root=document.querySelector(".station-console");if(!root)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/rewards";
const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n;};
const box=el("details");box.className="radio-rewards";const summary=el("summary","Points & rewards"),panel=el("div"),balance=el("p"),status=el("p"),actions=el("div"),check=el("button","Daily check-in +5"),spin=el("button","Arcade spin · 10 points"),shop=el("div");
panel.className="radio-reward-panel";actions.className="radio-reward-actions";shop.className="radio-reward-shop";status.setAttribute("role","status");
for(const b of [check,spin])b.type="button";
actions.append(check,spin);panel.append(balance,el("p","Earn points by visiting, posting, uploading, voting and winning battles. Battle losses cost 20 points. Spend on park cosmetics or up to 3 arcade spins per UTC day."),actions,shop,status);box.append(summary,panel);root.append(box);
let data=null,busy=false;
async function call(action,extra={}){
 const m=window.__585ParkIdentity?.get();if(!m)throw Error("Join the park to earn and spend points.");
 const headers={Authorization:"Bearer "+m.token};if(action)headers["Content-Type"]="application/json";
 const r=await fetch(api+(action?"":"?member="+encodeURIComponent(m.avatar_id)),{method:action?"POST":"GET",headers,cache:"no-store",...(action?{body:JSON.stringify({action,avatar_id:m.avatar_id,...extra})}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Rewards unavailable");return d;
}
function draw(d){
 data=d;balance.textContent=d.balance+" spendable points";check.disabled=d.checkedIn;spin.disabled=d.balance<10||!d.spinsLeft;spin.textContent="Arcade spin · 10 points ("+d.spinsLeft+" left)";
 shop.replaceChildren();
 for(const item of d.catalog){
  const row=el("div"),label=el("span",item.name+" · "+item.cost+" pts"),b=el("button");b.type="button";
  const owned=d.owned.includes(item.id),equipped=d.equipped[item.type]===item.id;
  b.textContent=equipped?"Unequip":owned?"Equip":"Unlock";b.disabled=!owned&&d.balance<item.cost;
  b.onclick=()=>run(equipped?"equip":owned?"equip":"buy",equipped?{type:item.type}:{item:item.id,...(!owned?{request_id:crypto.randomUUID()}: {})});
  row.append(label,b);shop.append(row);
 }
}
async function load(){
 if(!box.open||busy)return;
 if(!window.__585ParkIdentity?.get()){balance.textContent="Join the park to see your balance.";shop.replaceChildren();check.disabled=false;spin.disabled=true;return;}
 try{draw(await call());}catch(e){status.textContent=e.message;}
}
async function run(action,extra={}){
 if(busy)return;
 if(!window.__585ParkIdentity?.get()){window.__585ParkIdentity?.join();return;}
 busy=true;status.textContent="";try{
  const d=await call(action,{...extra,...(action==="spin"?{request_id:crypto.randomUUID()}: {})});draw(d);
  status.textContent=action==="spin"?"Spin returned "+d.result.payout+" points.":action==="checkin"?"Daily check-in recorded.":action==="buy"?"Reward unlocked. Equip it below.":"Appearance updated.";
  window.dispatchEvent(new Event("585:reward-equipped"));window.dispatchEvent(new Event("585:points-changed"));
 }catch(e){status.textContent=e.message;}finally{busy=false;}
}
check.onclick=()=>run("checkin");spin.onclick=()=>run("spin");box.addEventListener("toggle",load);
window.addEventListener("585:park-identity",load);window.addEventListener("585:points-changed",load);
})();

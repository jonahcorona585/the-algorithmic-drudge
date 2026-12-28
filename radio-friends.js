(()=>{
"use strict";
const root=document.querySelector(".station-console");if(!root)return;
const api="https://585-radio-api.jonahsanchez83.workers.dev/api/radio/friends";
const scenes={
 mlk:["MLK Park",50,49],highfalls:["High Falls",50,16],market:["Public Market",81,32],
 ontario:["Ontario Beach",20,15],genesee:["Genesee Riverway",23,65],kodak:["Kodak Park",19,38],subway:["Rochester Subway",72,72]
};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const box=el("details",null,"friends-map"),summary=el("summary","Friends · Scene map"),panel=el("div",null,"friends-panel");
const signin=el("button","Sign in"),share=el("input"),shareLabel=el("label"),status=el("p",null,"friends-status");
signin.type="button";signin.onclick=()=>window.dispatchEvent(new Event("585:account-open"));
share.type="checkbox";shareLabel.append(share,document.createTextNode(" Share my current scene with mutual follows"));
status.setAttribute("role","status");
const map=el("div",null,"friends-map-visual");map.setAttribute("aria-label","Scene map");
map.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M20 15L19 38 50 16 50 49 23 65 72 72 81 32 50 49" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2"/></svg>';
const pins=new Map(),detail=el("div",null,"friends-location"),heading=el("strong"),located=el("div",null,"friends-located");
detail.append(heading,located);
let selected="mlk",data=null,query="",busy=false;
for(const [id,[name,x,y]] of Object.entries(scenes)){
 const pin=el("button",null,"friends-pin");pin.type="button";pin.style.left=x+"%";pin.style.top=y+"%";
 const title=el("span",name),count=el("b","0");pin.append(title,count);pin.onclick=()=>{selected=id;drawMap();};
 map.append(pin);pins.set(id,pin);
}
const form=el("form",null,"friends-search"),input=el("input"),search=el("button","Find"),results=el("div",null,"friends-results"),roster=el("div",null,"friends-roster");
input.type="search";input.placeholder="Search park names";input.minLength=2;input.maxLength=40;input.required=true;input.setAttribute("aria-label","Search park names");search.type="submit";form.append(input,search);
panel.append(signin,shareLabel,el("p","Scene locations appear here only when both people follow each other and sharing is enabled."),map,detail,form,results,el("strong","Your follows and followers"),roster,status);
box.append(summary,panel);root.append(box);
const token=()=>window.__585ParkAccount?.token()||"";
async function request(body=null,q=""){
 const h={Authorization:"Bearer "+token()};if(body)h["Content-Type"]="application/json";
 const r=await fetch(api+(q?"?q="+encodeURIComponent(q):""),{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Friends unavailable.");return d;
}
function drawMap(){
 for(const [id,pin] of pins){
  const count=(data?.roster||[]).filter(v=>v.scene===id).length;
  pin.querySelector("b").textContent=String(count);pin.setAttribute("aria-pressed",String(id===selected));
  pin.setAttribute("aria-label",scenes[id][0]+", "+count+" friends");
 }
 heading.textContent=scenes[selected]?.[0]||"Scene";
 located.replaceChildren();
 const names=(data?.roster||[]).filter(v=>v.scene===selected);
 if(!names.length)located.append(el("span","No mutual friends sharing this scene."));
 else for(const v of names){
  const row=el("div",null,"friends-person"),name=el("span",v.nickname),watch=el("button","Watch");watch.type="button";
  watch.onclick=()=>window.dispatchEvent(new CustomEvent("585:watch-scene",{detail:{scene:v.scene,slot:v.scene_slot}}));
  row.append(name,watch);located.append(row);
 }
}
function person(v){
 const row=el("div",null,"friends-person"),copy=el("span"),name=el("strong",v.nickname),sub=el("small",v.following&&v.follows_you?"Mutual follow":v.follows_you?"Follows you":v.following?"Following":"Park member");
 copy.append(name,sub);const b=el("button",v.following?"Unfollow":v.follows_you?"Follow back":"Follow");b.type="button";
 b.onclick=()=>change({action:v.following?"unfollow":"follow",avatar_id:v.avatar_id});
 row.append(copy,b);return row;
}
function list(node,items,empty){node.replaceChildren();if(!items?.length){node.append(el("p",empty));return;}for(const v of items)node.append(person(v));}
function draw(){
 signin.hidden=!!token();share.disabled=!token();form.hidden=!token();shareLabel.hidden=!token();
 if(!token()){map.hidden=detail.hidden=true;results.replaceChildren();roster.replaceChildren();status.textContent="Sign in to follow park members.";return;}
 map.hidden=detail.hidden=false;share.checked=!!data?.share_scene;drawMap();
 list(roster,data?.roster,"No follows yet. Search for a park name.");
 if(query)list(results,data?.search,"No matching park names.");else results.replaceChildren();
}
async function refresh(){
 if(busy)return;busy=true;
 try{if(token()){data=await request(null,query);status.textContent="";}else data=null;draw();}
 catch(e){status.textContent=e.message;draw();}finally{busy=false;}
}
async function change(body){
 if(busy)return;busy=true;
 try{await request(body);data=await request(null,query);status.textContent="Saved.";draw();}
 catch(e){status.textContent=e.message;share.checked=!!data?.share_scene;}finally{busy=false;}
}
share.onchange=()=>change({action:"share",enabled:share.checked});
form.onsubmit=e=>{e.preventDefault();query=input.value.trim();refresh();};
box.ontoggle=()=>{if(box.open){selected=window.__585SceneId||"mlk";refresh();}};
window.addEventListener("585:park-identity",()=>{data=null;if(box.open)refresh();else draw();});
window.addEventListener("585:scene-change",e=>{if(box.open){selected=e.detail.id;drawMap();}});
setInterval(()=>{if(box.open&&!document.hidden&&token())refresh();},20000);
draw();
})();

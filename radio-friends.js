(()=>{
"use strict";
const root=document.querySelector(".station-console");if(!root)return;
const el=(t,s,c)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(c)n.className=c;return n;};
const box=el("details",null,"friends-map"),summary=el("summary","Friends · Downtown map"),panel=el("div",null,"friends-panel"),
 signin=el("button","Sign in"),share=el("input"),label=el("label"),status=el("p"),form=el("form",null,"friends-search"),
 input=el("input"),search=el("button","Find"),results=el("div"),roster=el("div"),map=el("div",null,"downtown-friends-map");
signin.type="button";signin.onclick=()=>window.dispatchEvent(new Event("585:account-open"));
share.type="checkbox";label.append(share,document.createTextNode(" Share my downtown location with mutual follows"));
input.type="search";input.placeholder="Search player names";input.required=true;input.minLength=2;input.maxLength=40;search.type="submit";form.append(input,search);
status.setAttribute("role","status");
panel.append(signin,label,el("p","Locations appear only when both people follow each other and sharing is enabled."),map,form,results,el("strong","Follows and followers"),roster,status);
box.append(summary,panel);root.append(box);
let data=null,query="",busy=false,svg=null,pins=[];
const token=()=>window.__585ParkAccount?.token()||"";
async function request(body=null){
 const h={Authorization:"Bearer "+token()};if(body)h["Content-Type"]="application/json";
 const r=await fetch("https://585-radio-api.jonahsanchez83.workers.dev/api/radio/friends"+(!body&&query?"?q="+encodeURIComponent(query):""),{method:body?"POST":"GET",headers:h,cache:"no-store",...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Friends unavailable.");return d;
}
async function makeMap(){
 if(svg)return;
 const ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg");s.setAttribute("viewBox","-610 -715 1220 1430");s.setAttribute("aria-hidden","true");
 try{
  const d=await fetch(new URL("downtown-map.json",document.baseURI)).then(r=>r.json());
  const path=(d,fill,stroke,width)=>{const p=document.createElementNS(ns,"path");p.setAttribute("d",d);p.setAttribute("fill",fill);p.setAttribute("stroke",stroke);p.setAttribute("stroke-width",width);s.append(p);};
  for(const [kind,color] of [["green","#556847"],["water","#385e70"]]){
   const polys=d.areas.filter(a=>a[0]===kind).map(([,p])=>"M"+p.map(q=>q.join(" ")).join("L")+"Z").join("");path(polys,color,"none",0);
  }
  path(d.buildings.map(([p])=>"M"+p.map(q=>q.join(" ")).join("L")+"Z").join(""),"#666b70","none",0);
  path(d.roads.filter(r=>["primary","secondary","tertiary","residential"].includes(r[0])).map(r=>"M"+r[2].map(q=>q[0]+" "+q[1]).join("L")).join(""),"none","#a7a69a",4);
  svg=s;map.prepend(s);
 }catch{map.textContent="Map unavailable.";}
}
function updatePins(){
 if(!box.open||!data)return;
 for(const pin of pins)pin.remove();pins=[];
 for(const v of data.roster||[]){
  if(v.scene!=="mlk")continue;
  const pos=window.__585World?.position(v.avatar_id);if(!pos||Math.abs(pos.x)>610||Math.abs(pos.z)>715)continue;
  const pin=el("button",v.nickname,"downtown-friend-pin");pin.type="button";pin.style.left=(pos.x+610)/1220*100+"%";pin.style.top=(pos.z+715)/1430*100+"%";
  pin.onclick=()=>{window.__585World?.watchPlayer(v.avatar_id);document.querySelector(".street-scene")?.scrollIntoView({block:"start"});};
  map.append(pin);pins.push(pin);
 }
}
function list(node,items,empty){
 node.replaceChildren();if(!items?.length){node.append(el("p",empty));return;}
 for(const v of items){
  const row=el("div",null,"friends-person"),name=el("strong",v.nickname),b=el("button",v.following?"Unfollow":v.follows_you?"Follow back":"Follow");
  b.type="button";b.onclick=()=>change({action:v.following?"unfollow":"follow",avatar_id:v.avatar_id});row.append(name,b);
  if(v.scene==="mlk"){const w=el("button","Watch");w.type="button";w.onclick=()=>{window.__585World?.watchPlayer(v.avatar_id);document.querySelector(".street-scene")?.scrollIntoView({block:"start"});};row.append(w);}
  node.append(row);
 }
}
function draw(){
 const signed=!!token();signin.hidden=signed;label.hidden=form.hidden=map.hidden=roster.hidden=!signed;share.checked=!!data?.share_scene;
 if(signed){list(roster,data?.roster,"No follows yet.");list(results,query?data?.search:[],query?"No matching players.":"");if(!query)results.replaceChildren();updatePins();}
}
async function refresh(){if(busy)return;busy=true;try{data=token()?await request():null;status.textContent="";}catch(e){status.textContent=e.message;}finally{busy=false;draw();}}
async function change(body){if(busy)return;busy=true;try{await request(body);data=await request();status.textContent="Saved.";}catch(e){status.textContent=e.message;}finally{busy=false;draw();}}
share.onchange=()=>change({action:"share",enabled:share.checked});form.onsubmit=e=>{e.preventDefault();query=input.value.trim();refresh();};
box.ontoggle=()=>{if(box.open){makeMap().then(updatePins);refresh();}};
window.addEventListener("585:park-identity",()=>{data=null;if(box.open)refresh();else draw();});
setInterval(()=>{if(box.open&&!document.hidden){updatePins();}},1500);
setInterval(()=>{if(box.open&&!document.hidden&&token())refresh();},20000);draw();
})();

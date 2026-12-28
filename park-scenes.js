(()=>{
"use strict";
const names={mlk:"MLK Park",highfalls:"High Falls",market:"Rochester Public Market",ontario:"Ontario Beach Park",genesee:"Genesee Riverway",kodak:"Kodak Park",subway:"Rochester Subway"};
const ratios=[0,340/323,274/400,288/400,340/363,171/400,173/400,267/395,234/400];
const stand=(x,foot,h,art,i)=>({kind:"rear",x:x-h*ratios[art]/2,y:foot-h,w:h*ratios[art],h,art,f:["Kade","Imani","Micah","Tess","Rae","Eli","Jules","Nia","Dez","Andre"][i%10]});
const seat=(x,foot,h,art,i)=>({kind:"seat",x,foot,h,art,f:["Rae","Eli","Jules"][i%3]});
const dj={kind:"dj",x:315,y:490,w:190,h:214,art:1,f:"DJ Rook"};
const layouts={
 subway:[[765,558,65],[893,570,78],[716,590,95],[1005,611,120],[590,632,145],[1130,666,175],[410,706,207],[1300,755,230],[270,785,250],[1460,840,280],[530,879,285],[1020,904,300]],
 highfalls:[[645,729,115],[770,755,140],[900,780,165],[1020,824,195],[1190,890,245],[1430,914,270],[1575,894,225],[595,864,210],[760,903,250]],
 market:[[560,748,140],[680,730,120],[810,750,145],[950,790,175],[1100,821,210],[1280,856,250],[1485,884,270],[650,896,235],[865,924,275],[1545,925,290],[1360,918,260]],
 ontario:[[590,748,120],[710,769,145],[840,790,165],[1000,825,200],[1150,860,225],[1330,889,255],[1515,914,270],[590,885,230],[800,918,270],[1010,929,290],[1450,931,285]],
 genesee:[[595,739,115],[720,755,135],[850,774,155],[975,800,180],[1120,840,210],[1290,865,235],[1490,890,260],[610,877,220],[805,915,255],[1040,928,280],[1515,931,275]],
 kodak:[[580,740,120],[700,756,140],[820,775,160],[960,805,190],[1110,838,220],[1270,865,240],[1470,891,260],[605,884,230],[810,914,260],[1040,930,285],[1535,930,280]]
};
function layout(id){
 if(!layouts[id])return null;
 const rows=layouts[id];let result=[id==="subway"?{kind:"dj",x:125,y:499,w:145,h:227,art:1,f:"DJ Rook"}:{...dj},...rows.map(([x,y,h],i)=>stand(x,y,h,i%8+1,i))];
 if(id==="subway"){
  result[11]=seat(530,879,215,3,0);result[12]=seat(1450,840,200,6,1);
 }
 if(id==="highfalls"){
  result.push(seat(1215,710,102,3,0),seat(1375,744,120,5,1),seat(1530,770,130,6,2));
 }
 if(result.length<13)result.push(seat(1190,820,160,3,0));
 return result.slice(0,13);
}
window.__585SceneLayouts={names,layout};
let current="mlk",key="",version=0;
window.__585SceneId="mlk";
document.body.dataset.radioScene="mlk";
window.addEventListener("585:scene-change",e=>{document.body.dataset.radioScene=e.detail.id;});
function hash(s){let n=2166136261;for(const c of s){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return n>>>0;}
let manual="auto";
function showScene(next){current=next;window.__585SceneId=next;window.dispatchEvent(new CustomEvent("585:scene-load",{detail:{id:next,name:names[next],version:++version}}));}
window.__585SelectScene=id=>{if(id!=="auto"&&!names[id])return;manual=id;if(id!=="auto"&&id!==current)showScene(id);};
window.addEventListener("585:track-state",e=>{
 const d=e.detail;if(manual!=="auto"||d?.phase!=="playing"||!d.current)return;
 const nextKey=String(d.sceneKey||d.current.id);if(nextKey===key)return;key=nextKey;
 const ids=Object.keys(names),n=hash(nextKey)%ids.length;
 const next=ids[n]===current?ids[(n+1+hash(nextKey+":next")%(ids.length-1))%ids.length]:ids[n];
 showScene(next);
});
})();


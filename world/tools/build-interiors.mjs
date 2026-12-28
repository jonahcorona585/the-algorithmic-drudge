// Rebuild from an OSM Overpass indoor query and downtown-map.json.
import fs from "node:fs";
import {inPolygon} from "../src/camera-views.js";
const [source,mapFile,out]=process.argv.slice(2);
if(!out)throw Error("Usage: node build-interiors.mjs overpass.json downtown-map.json output.json");
const raw=JSON.parse(fs.readFileSync(source)),map=JSON.parse(fs.readFileSync(mapFile));
const sx=111320*Math.cos(43.1565*Math.PI/180),xy=p=>[+( (p.lon+77.6115)*sx ).toFixed(2),+( (43.1565-p.lat)*110540 ).toFixed(2)];
const index=map.buildings.findIndex(([p])=>inPolygon(189.1,81.5,p));
if(index<0)throw Error("Convention center footprint not found");
const outline=map.buildings[index][0],features=[];
for(const e of raw.elements){
 const t=e.tags||{},kind=t.indoor;
 if(e.type!=="way"||!["room","corridor","area","wall"].includes(kind)||!e.geometry?.length)continue;
 if(/restroom|toilet|office|storage|mechanical|freight|staff|private|service|exit/i.test(t.name||"")||t.access==="private")continue;
 const points=e.geometry.map(xy),c=[0,1].map(i=>points.reduce((s,p)=>s+p[i],0)/points.length);
 if(!inPolygon(...c,outline))continue;
 const level=String(t.level||"").split(";").filter(s=>/^\d+$/.test(s)).map(Number);
 if(!level.length||level.some(n=>n>2))continue;
 const closed=points.length>3&&Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<.15;
 if(kind!=="wall"&&!closed)continue;
 features.push({kind,levels:level,points:closed?points.slice(0,-1):points,osm:"way/"+e.id});
}
const data={version:1,source:"OpenStreetMap",license:"ODbL-1.0",building:"Joseph A. Floreano Rochester Riverside Convention Center",
 anchor:[189.1,81.5],levels:[0,1,2],features};
fs.writeFileSync(out,JSON.stringify(data)+"\n");
console.log("Exported",features.length,"mapped public indoor features");

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const root=new URL("../material-library/",import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL("manifest.json",root)));
let count=0;
for(const [name,asset] of Object.entries(manifest.assets)){
 if(!asset.source||!asset.license||!asset.resolution?.every(n=>n>=1024))throw Error("Incomplete asset "+name);
 for(const [channel,map] of Object.entries(asset.maps)){
  if(!/^masters\/[a-z0-9_-]+\/[a-z0-9_-]+\.(jpg|webp|png)$/.test(map.path))throw Error("Invalid path "+map.path);
  const file=new URL(map.path,root),sha=crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if(sha!==map.sha256)throw Error("Checksum mismatch "+name+" "+channel);
  count++;
 }
}
console.log("Verified "+count+" master maps");

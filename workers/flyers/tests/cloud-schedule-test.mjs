import assert from "node:assert/strict";
import {selectCloudSlot} from "../../../cloud-schedule.mjs";
const hour=Date.UTC(2026,11,28,15),expiry=hour+24*60*60*1000;
for(let count=0;count<=58;count++){
 const ads=Array.from({length:count},(_,i)=>({id:"ad-"+i,expires_at:expiry}));
 const plays=new Map(),open=[];
 for(let tick=0;tick<120;tick++){
  const out=selectCloudSlot(ads,hour+tick*30000);
  if(out.kind==="available")open.push(tick);
  if(out.kind==="paid")plays.set(out.ad.id,[...(plays.get(out.ad.id)||[]),tick]);
 }
 assert.deepEqual(open,[0,30,60,90]);
 assert.equal(plays.size,count);
 for(let i=0;i<count;i++){
  const slots=plays.get("ad-"+i);assert.equal(slots.length,2);
  assert.equal(slots[1]-slots[0],60);
 }
}
console.log("Cloud schedule verified: each active ad runs twice per hour for 30 seconds, with open booking slots every 15 minutes.");

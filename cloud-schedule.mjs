// A quarter-hour house slot remains reserved at each 15-minute boundary.
// Active paid cloud ads each receive one 30-second slot in each half-hour.
export function selectCloudSlot(ads,now){
 const tick=Math.floor(now/30000)%120,quarter=Math.floor(tick/30),within=tick%30;
 if(within===0)return {kind:"available"};
 const active=(ads||[]).filter(a=>Number(a.expires_at)>now);
 if(!active.length)return {kind:"empty"};
 const ordinal=(quarter%2)*29+within-1;
 const index=active.findIndex((_,i)=>Math.floor(i*58/active.length)===ordinal);
 return index<0?{kind:"empty"}:{kind:"paid",ad:active[index]};
}

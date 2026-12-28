import * as T from "three";
import data from "./mocap-directions.json";
// 100STYLE directions are in the pelvis heading frame, with +Z forward.
// The source cycle begins at the right foot's forward contact.
const walks=["Neutral_FW","Proud_FW","HandsInPockets_FW","Rushed_FW"];
const idles=["Neutral_ID","HandsInPockets_ID","OnPhoneRight_ID"];
const a=new T.Vector3(),b=new T.Vector3();
export function capturedArms(seed,phase,clock,activity,side,upper,lower){
 const walk=data.clips[walks[seed%walks.length]],idle=data.clips[idles[seed%idles.length]];
 const sample=(clip,p,dir,offset)=>{
  const f=(((p%1)+1)%1)*clip.frames.length,i=Math.floor(f),t=f-i;
  dir.copy(a.fromArray(clip.frames[i%clip.frames.length][offset]))
   .lerp(b.fromArray(clip.frames[(i+1)%clip.frames.length][offset]),t).normalize();
 };
 const index=side<0?0:2;
 // Each walking cycle is locked to planted feet; pauses use elapsed time.
 sample(walk,phase,upper,index);sample(walk,phase,lower,index+1);
 if(activity<1){
  const iu=new T.Vector3(),il=new T.Vector3();
  sample(idle,clock/idle.duration,iu,index);sample(idle,clock/idle.duration,il,index+1);
  upper.lerp(iu,1-activity).normalize();lower.lerp(il,1-activity).normalize();
 }
 // Keep the upper arms outside the torso on different body builds.
 upper.x=side*Math.max(.025,side*upper.x);upper.normalize();
}
export const usesPhone=seed=>seed%idles.length===2;

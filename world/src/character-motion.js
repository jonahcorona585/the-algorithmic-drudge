import * as T from "three";
import data from "./character-motion.json";
const choices=["Idle_relaxed","Idle_talking","Idle_arms_folded_waiting"];
const a=new T.Vector3(),b=new T.Vector3();
export function armDirections(style,clock,side,upper,lower){
 const clip=data.clips[choices[style%choices.length]],frames=clip.frames;
 const phase=((clock/clip.duration)%1+1)%1*frames.length,i=Math.floor(phase),t=phase-i;
 const first=frames[i%frames.length],next=frames[(i+1)%frames.length],index=side<0?0:2;
 upper.copy(a.fromArray(first[index])).lerp(b.fromArray(next[index]),t).normalize();
 lower.copy(a.fromArray(first[index+1])).lerp(b.fromArray(next[index+1]),t).normalize();
}

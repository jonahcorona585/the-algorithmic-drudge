// Sample source animation directions for the procedural Downtown World rig.
// Usage: node world/tools/export-character-motion.mjs extracted/GLB world/src/character-motion.json
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
import fs from 'node:fs';
import path from 'node:path';
const [dir,out]=process.argv.slice(2);
if(!out)throw Error('Expected GLB directory and output path');
const names=['Idle_relaxed','Idle_talking','Idle_arms_folded_waiting','Walk_forwards','Walk_formal','Run_jog_forwards','Action_sit_down','Action_dance'];
const clips={},v=new T.Vector3(),w=new T.Vector3(),nodes=['upperarm_r','lowerarm_r','hand_r','upperarm_l','lowerarm_l','hand_l'];
for(const name of names){
 const b=fs.readFileSync(path.join(dir,name+'.glb'));
 const g=await new Promise((ok,no)=>new GLTFLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'',ok,no));
 const mixer=new T.AnimationMixer(g.scene),clip=g.animations[0];mixer.clipAction(clip).play();
 const bones=nodes.map(n=>g.scene.getObjectByName(n));if(bones.some(n=>!n))throw Error('Missing arm joint');
 const fps=12,n=Math.max(2,Math.ceil(clip.duration*fps)),frames=[];
 for(let i=0;i<n;i++){
  mixer.setTime(i*clip.duration/n);g.scene.updateMatrixWorld(true);
  const frame=[];
  for(const j of [0,1,3,4]){
   bones[j].getWorldPosition(v);bones[j+1].getWorldPosition(w);
   frame.push(w.sub(v).normalize().toArray().map(x=>+x.toFixed(4)));
  }
  frames.push(frame);
 }
 clips[name]={duration:+clip.duration.toFixed(4),frames};
}
fs.writeFileSync(out,JSON.stringify({version:1,source:'Quaternius Universal Animation Library, retargeted by KinemIQ',license:'CC0-1.0',directionSpace:'world +Z forward; right upper, right lower, left upper, left lower',clips})+'\n');

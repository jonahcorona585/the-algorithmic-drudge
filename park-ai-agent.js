(()=>{
"use strict";
const scene=document.querySelector(".street-scene");
const audio=document.querySelector("#talent-audio");
if(!scene)return;
const W=1671,H=941,reduce=matchMedia("(prefers-reduced-motion: reduce)");
const canvas=document.createElement("canvas");
canvas.className="park-ai-canvas";canvas.width=1440;canvas.height=Math.round(1440*H/W);
canvas.setAttribute("aria-hidden","true");
scene.append(canvas);
const c=canvas.getContext("2d");
const status=document.createElement("span");status.className="park-ai-status";status.textContent="MLK PARK · COMMUNITY IN MOTION";
status.setAttribute("aria-label","Autonomous MLK Park characters are present");
scene.append(status);
const palette=[
 {skin:"#9b6349",hair:"#211b19",top:"#c2412e",bottom:"#24252b",accent:"#f2b34f",name:"Maya",trait:"host",ability:"greets nearby people"},
 {skin:"#d4a17c",hair:"#3a2720",top:"#344c73",bottom:"#252833",accent:"#89b9e9",name:"Dre",trait:"listener",ability:"locks into the beat"},
 {skin:"#70432f",hair:"#15171a",top:"#927447",bottom:"#292a26",accent:"#e0bb71",name:"KJ",trait:"freestyler",ability:"drops a short freestyle gesture"},
 {skin:"#edc49e",hair:"#5b4032",top:"#6e4a75",bottom:"#302738",accent:"#d7a8dd",name:"Nia",trait:"dancer",ability:"switches dance steps"},
 {skin:"#aa735a",hair:"#221d1c",top:"#28705f",bottom:"#263033",accent:"#7ed9b4",name:"Luis",trait:"observer",ability:"films the skyline"},
 {skin:"#c58e69",hair:"#302421",top:"#b85d77",bottom:"#332a34",accent:"#f4b6cb",name:"Rae",trait:"social",ability:"starts conversations"}
];
const paths=[
 [[760,712],[930,694],[1100,714],[1285,690],[1440,713],[1320,746],[1115,733],[930,750]],
 [[820,755],[1000,728],[1180,751],[1390,727],[1485,750],[1320,779],[1110,770],[930,786]],
 [[740,806],[900,786],[1090,806],[1250,780],[1430,805],[1320,827],[1110,820],[930,836]],
 [[900,665],[1040,676],[1190,662],[1330,682],[1450,665],[1370,704],[1190,696],[1030,708]],
 [[790,682],[950,665],[1090,683],[1260,667],[1400,686],[1320,715],[1130,710],[960,724]],
 [[860,826],[1010,810],[1180,828],[1340,808],[1470,823],[1370,851],[1180,844],[1010,856]]
];
const people=palette.map((p,i)=>({id:i,p,x:paths[i][(i*2)%paths[i].length][0],y:paths[i][(i*2)%paths[i].length][1],route:paths[i],target:0,action:"walk",since:performance.now()+i*670,until:performance.now()+4000+i*730,anchorX:0,anchorY:0,phase:i*.9,step:i*.7,dir:1,energy:.15,turn:0,chatUntil:0}));
let audioContext=null,analyser=null,bins=null,lastBeat=0,lastLevel=0,baseline=.02,beatTimes=[],beatPeriod=60/96,playing=false,last=0;
function attachAudio(){
 if(!audio||audioContext)return;
 try{
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  audioContext=new AC();analyser=audioContext.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.38;
  const source=audioContext.createMediaElementSource(audio);source.connect(analyser);analyser.connect(audioContext.destination);bins=new Uint8Array(analyser.frequencyBinCount);
  audioContext.resume().catch(()=>{});
 }catch{audioContext=null;analyser=null;bins=null;}
}
function sound(now){
 playing=!!(audio&&!audio.paused&&!audio.ended);
 if(!playing)return {beat:false,level:0,phase:0};
 attachAudio();
 let level=0,beat=false;
 if(analyser&&bins){
  analyser.getByteFrequencyData(bins);
  const hz=audioContext.sampleRate/2048;let sum=0,n=0;
  for(let i=2;i<Math.min(bins.length,Math.floor(155/hz));i++){sum+=bins[i];n++;}
  level=n?sum/n/255:0;
  baseline=baseline*.982+level*.018;
  if(level>Math.max(.055,baseline*1.25)&&level>lastLevel*1.04&&now-lastBeat>265){
   beat=true;lastBeat=now;beatTimes.push(now);if(beatTimes.length>7)beatTimes.shift();
   if(beatTimes.length>2){const intervals=beatTimes.slice(1).map((t,i)=>t-beatTimes[i]).filter(x=>x>330&&x<1100);if(intervals.length)beatPeriod=intervals.reduce((a,b)=>a+b,0)/intervals.length;}
  }
  lastLevel=level;
 }else{
  const period=60/96;const time=audio.currentTime||0,slot=Math.floor(time/period);
  beat=slot!==sound.lastSlot; sound.lastSlot=slot;
  if(beat)lastBeat=now;level=.25;
 }
 return {beat,level,phase:((now-lastBeat)/Math.max(350,Math.min(1000,beatPeriod)))%1};
}
sound.lastSlot=-1;
const choices=(person,near,music,wet)=>{
 const t=person.p.trait,opts=[];
 if(music.level>.1)opts.push(["dance",t==="dancer"?5:2],["listen",t==="listener"?6:4]);
 if(near)opts.push(["chat",t==="host"||t==="social"?6:3]);
 if(t==="freestyler"&&music.level>.08)opts.push(["freestyle",5]);
 if(t==="observer")opts.push(["observe",3]);
 if(wet)opts.push(["shelter",4]);
 opts.push(["walk",3],["rest",1]);
 const weights=opts.map(x=>x[1]),total=weights.reduce((a,b)=>a+b,0);let r=Math.random()*total;
 for(const [name,w] of opts){r-=w;if(r<=0)return name;}return "walk";
};
function distance(a,b){return Math.hypot(a.x-b.x,(a.y-b.y)*.8);}
function decide(now,music,weather){
 for(const person of people){
  if(now<person.until)continue;
  const near=people.some(other=>other!==person&&distance(person,other)<175);
  const wet=weather==="rain"||weather==="snow";
  const next=choices(person,near,music,wet);
  person.action=next;person.since=now;person.anchorX=person.x;person.anchorY=person.y;person.phase=Math.random()*Math.PI*2;
  person.until=now+(next==="walk"?3600+Math.random()*4400:2400+Math.random()*4700);
  if(next==="walk"){
   person.target=(person.target+1+Math.floor(Math.random()*2))%person.route.length;
   const dest=person.route[person.target];person.dir=dest[0]>=person.x?1:-1;
  }
  if(next==="chat"){person.turn=1;person.chatUntil=now+1400+Math.random()*1000;}
  else person.turn=0;
 }
}
function move(dt,now,music){
 for(const p of people){
  p.phase+=dt*(p.action==="walk"?2.8:p.action==="dance"?2.1:.65);
  if(p.action==="walk"){
   const d=p.route[p.target],dx=d[0]-p.x,dy=d[1]-p.y,len=Math.hypot(dx,dy);
   if(len<8){p.action="listen";p.until=Math.min(p.until,now+900);}
   else{const speed=16+(p.id%3)*3,step=Math.min(len,speed*dt);p.x+=dx/len*step;p.y+=dy/len*step;p.dir=dx>=0?1:-1;}
  }else if(p.action==="dance"){
   p.x=p.anchorX+Math.sin(p.phase*.46)*3.2;p.y=p.anchorY+Math.sin(p.phase*.33)*1.6;
  }
  p.energy=p.action==="dance"||p.action==="freestyle"?Math.min(1,p.energy+dt*.45):Math.max(.08,p.energy-dt*.2);
 }
}
function rr(x,y,w,h,r){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
}
function drawPerson(p,now,music){
 const scale=.61+(p.y-650)/620,unit=scale;
 const bob=(p.action==="dance"?Math.sin(p.phase*2)*2.2:p.action==="walk"?Math.abs(Math.sin(p.phase))*1.1:Math.sin(p.phase)*.35);
 const beatPulse=music.beat&&p.action!=="walk"?.6:0;
 const head=7.2*unit, torso=17*unit, leg=18*unit;
 const x=p.x,y=p.y,skin=p.p.skin;
 c.save();c.translate(x,y);c.scale(p.dir,1);
 // grounded shadow, warm park-light edge, simple readable body silhouette
 c.fillStyle="rgba(4,7,10,.42)";c.beginPath();c.ellipse(0,1,13*unit,4*unit,0,0,Math.PI*2);c.fill();
 c.translate(0,-bob);
 c.lineCap="round";c.lineJoin="round";
 const legSwing=p.action==="walk"?Math.sin(p.phase)*5*unit:p.action==="dance"?Math.sin(p.phase*1.3)*2.5*unit:0;
 c.strokeStyle=p.p.bottom;c.lineWidth=5.1*unit;
 c.beginPath();c.moveTo(-3*unit,4*unit);c.lineTo((-4+legSwing)*unit,leg*unit);c.moveTo(3*unit,4*unit);c.lineTo((4-legSwing)*unit,leg*unit);c.stroke();
 c.strokeStyle="#d4c8b7";c.lineWidth=2.3*unit;c.beginPath();c.moveTo((-4+legSwing)*unit,leg*unit);c.lineTo((-7+legSwing)*unit,leg*unit);c.moveTo((4-legSwing)*unit,leg*unit);c.lineTo((7-legSwing)*unit,leg*unit);c.stroke();
 c.fillStyle=p.p.top;rr(-7*unit,-torso+3*unit,14*unit,torso,4*unit);
 c.strokeStyle=p.p.top;c.lineWidth=3.2*unit;
 const armWave=p.action==="freestyle"?Math.sin(p.phase*1.7)*8:p.action==="dance"?Math.sin(p.phase)*3.5:0;
 c.beginPath();c.moveTo(-6*unit,-torso+6*unit);c.lineTo((-10-armWave)*unit,-6*unit);c.moveTo(6*unit,-torso+6*unit);c.lineTo((10+armWave)*unit,-8*unit);c.stroke();
 c.fillStyle=p.p.accent;c.fillRect(-1*unit,-torso+5*unit,2*unit,Math.max(4,torso-8*unit));
 c.fillStyle=skin;c.beginPath();c.arc(0,-torso-head+3*unit,head,0,Math.PI*2);c.fill();
 c.fillStyle=p.p.hair;c.beginPath();c.arc(0,-torso-head+1*unit,head*.98,Math.PI,Math.PI*2);c.fill();
 c.fillRect(-head*.97,-torso-head+1*unit,head*.32,head*.9);
 if(p.id===1){c.strokeStyle="#202126";c.lineWidth=1.8*unit;c.beginPath();c.arc(-head,-torso-head+3*unit,head*.55,Math.PI*.5,Math.PI*1.5);c.arc(head,-torso-head+3*unit,head*.55,-Math.PI*.5,Math.PI*.5);c.stroke();c.fillStyle="#22252c";c.fillRect(-head*1.35,-torso-head+1*unit,head*.45,2*unit);c.fillRect(head*.9,-torso-head+1*unit,head*.45,2*unit);}
 if(p.action==="observe"){c.strokeStyle="#1c2228";c.lineWidth=2.2*unit;c.strokeRect(8*unit,-torso-3*unit,6*unit,9*unit);c.fillStyle="#dce4e6";c.fillRect(9*unit,-torso-2*unit,4*unit,6*unit);}
 if(p.action==="chat"&&now<p.chatUntil){c.fillStyle="rgba(13,17,22,.82)";c.beginPath();c.roundRect(-23*unit,-torso-25*unit,46*unit,13*unit,5*unit);c.fill();c.fillStyle="#fff5df";c.font="bold "+(6.2*unit)+"px system-ui";c.textAlign="center";c.fillText("good track",0,-torso-16*unit);}
 c.restore();
}
function frame(now){
 if(document.hidden){requestAnimationFrame(frame);return;}
 if(!last)last=now;const dt=Math.min(.05,(now-last)/1000);last=now;
 const music=sound(now),weather=window.__585ParkWeather?.kind||"clear";
 decide(now,music,weather);move(dt,now,music);
 c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);c.clearRect(0,0,W,H);
 const ordered=people.slice().sort((a,b)=>a.y-b.y);
 for(const p of ordered)drawPerson(p,now,music);
 if(!reduce.matches)requestAnimationFrame(frame);
}
function resize(){const r=scene.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(canvas.width*H/W);canvas.style.width="100%";canvas.style.height="100%";}
if(audio){
 audio.crossOrigin=audio.crossOrigin||"anonymous";
 audio.addEventListener("play",()=>{attachAudio();if(audioContext)audioContext.resume().catch(()=>{});},{passive:true});
 audio.addEventListener("pause",()=>{playing=false;},{passive:true});
}
new ResizeObserver(resize).observe(scene);resize();
if(reduce.matches){for(const p of people)p.action="listen";frame(performance.now());}
else requestAnimationFrame(frame);
window.__585ParkAI={active:true,characters:people.map(p=>({name:p.p.name,personality:p.p.trait,ability:p.p.ability})),get audioPlaying(){return playing;},get weather(){return window.__585ParkWeather?.kind||"clear";}};
})();
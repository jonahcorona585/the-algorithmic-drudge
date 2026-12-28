#!/usr/bin/env node
// Deterministic browser-adapter fixtures; no audio, network, credentials or external dependencies.
import { readFileSync } from "node:fs";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const inline=[...html.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)].filter(m=>!m[1].includes("src=")&&!m[1].includes("application/ld+json")&&m[2].trim());
if(!inline.length)throw new Error("Station inline JavaScript missing");
for(const m of inline)new Function(m[2]);
const playerStart=html.indexOf("function createRadioPlayer"),playerEnd=html.indexOf("\n(()=> {",playerStart);
const chatStart=html.indexOf("function initRadioChat(){"),chatEnd=html.indexOf("const el=id=>",chatStart);
if(playerStart<0||playerEnd<0||chatStart<0||chatEnd<0)throw new Error("Station DJ implementation or chat block missing");
const factory=html.slice(playerStart,playerEnd),chatCode=html.slice(chatStart,chatEnd);
const createRadioPlayer=new Function(factory+"\nreturn createRadioPlayer;")();
// Verify a trusted ordinary click starts playback once ready, and a
// successful start/manual pause disarms the entry hook permanently.
const createEntryAutoplay=new Function(factory+"\nreturn createEntryAutoplay;")();
{
 let ready=false,state={phase:"idle",wantPlay:false},starts=0,unlocks=0;
 const hook=createEntryAutoplay({getState:()=>state,tracksReady:()=>ready,start:()=>{starts++;},unlock:()=>{unlocks++;}});
 const click={isTrusted:true,target:{closest:()=>null}};
 hook.gesture({...click,isTrusted:false});if(starts!==0||hook.seen)throw Error("synthetic click must not start");
 hook.gesture(click);if(!hook.seen||starts!==0)throw Error("early click records intent");
 ready=true;hook.gesture({...click,target:{closest:()=>true}});if(starts!==0)throw Error("transport control handled separately");
 hook.gesture(click);hook.gesture(click);if(starts!==1)throw Error("ordinary trusted click starts once while pending");
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 state={phase:"playing",wantPlay:true};hook.gesture(click);
 state={phase:"paused",wantPlay:false};hook.gesture(click);if(starts!==1||hook.armed)throw Error("unrelated clicks never resume after listening");
 const paused=createEntryAutoplay({getState:()=>state,tracksReady:()=>true,start:()=>{starts++;}});
 paused.disarm();paused.gesture(click);if(starts!==1)throw Error("explicit pause disarms entry autoplay");
 console.log("Entry click autoplay tests passed: early activation, ordinary click, synthetic/transport exclusions, once-only start and pause preservation.");
}
const playerResult=await (async()=>{

const assert=(x,msg)=>{if(!x)throw Error(msg)};
const tracks=["A","B","C"].map(n=>({id:n,artist:"Artist "+n,title:"Track "+n,public_url:"https://station.example/files/talent/"+n+".mp3"}));
const clockBase=Date.parse("2026-12-27T18:00:00Z");
function harness({blockFirst=false,holdSpeech=false,voice=true}={}){
 let controller,state,now=clockBase,playCalls=0,pending=[],timerId=0,timers=new Map(),spoken=[],counts=[];
 const audio={volume:.7,paused:true,ended:false,error:null,src:"",pause(){this.paused=true;controller?.onPaused()},load(){this.ended=false;this.error=null;this.paused=true},removeAttribute(){this.src=""},play(){playCalls++;if(blockFirst&&playCalls===1){const e=new Error("gesture needed");e.name="NotAllowedError";return Promise.reject(e)}this.paused=false;Promise.resolve().then(()=>controller.onPlaying());return Promise.resolve()}};
 function Utterance(text){this.text=text;}
 const speech={getVoices:()=>[{name:"Alex",lang:"en-US"}],speak(u){spoken.push({text:u.text,pitch:u.pitch,voice:u.voice?.name});if(holdSpeech)pending.push(u);else Promise.resolve().then(()=>u.onend())},cancel(){for(const u of pending.splice(0))u.onerror?.()}};
 const setTimer=(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms});return id},clearTimer=id=>timers.delete(id);
 controller=createRadioPlayer({audio,apiBase:"https://station.example",view:s=>{state=s;},onPlay:id=>counts.push(id),clock:()=>now,random:()=>.79,speech:voice?speech:null,Utterance,setTimer,clearTimer,canAnnounce:()=>true});
 return {p:controller,audio,spoken,counts,timers,advance:ms=>{now+=ms},get state(){return state},get calls(){return playCalls},finishSpeech:()=>{const u=pending.shift();if(u)u.onend()},startSpeech:()=>{pending[0]?.onstart?.()},fireTimer:ms=>{const hit=[...timers].find(([,t])=>t.ms===ms);if(!hit)return false;timers.delete(hit[0]);hit[1].fn();return true;}};
}
async function flush(){for(let i=0;i<15;i++)await Promise.resolve()}
let h=harness();let filt=h.p.replaceTracks([...tracks,tracks[0],{...tracks[0],id:"bad",public_url:"https://elsewhere.example/files/talent/not-user-upload.mp3"}]);assert(filt.length===3,"only registered same-host submissions and unique IDs");
h.p.play({initial:true});await flush();assert(h.state.phase==="playing"&&h.counts.length===1,"automatic speech then played");assert(h.spoken[0].voice==="Alex"&&h.spoken[0].text.includes(h.state.current.artist)&&h.spoken[0].text.includes(h.state.current.title),"male voice and artist metadata announced");
let first=h.state.current.id;h.p.pause();assert(h.state.phase==="paused"&&!h.state.wantPlay,"pause state");
h.p.play({user:true});await flush();assert(h.state.phase==="playing"&&h.counts.length===1,"resume does not duplicate play count");
h.p.replaceTracks(tracks);h.audio.ended=true;h.p.ended();await flush();let second=h.state.current.id;assert(second!==first,"next avoids repeat");
h.p.replaceTracks(tracks);h.audio.ended=true;h.p.ended();await flush();let third=h.state.current.id;assert(new Set([first,second,third]).size===3,"refresh preserves fair shuffled cycle");
h.audio.ended=true;h.p.ended();await flush();assert(h.state.current.id!==third,"next cycle avoids immediate repeat");
const currentId=h.state.current.id;h.p.replaceTracks(tracks.filter(t=>t.id!==currentId));await flush();assert(h.state.phase==="playing"&&h.state.current.id!==currentId,"deleted active song advances");
for(let k=0;k<3;k++){h.p.mediaError();await flush()}assert(h.state.phase==="waiting"&&!h.state.wantPlay&&h.state.current===null,"all failed stop bounded rotation");
let b=harness({blockFirst:true});b.p.replaceTracks(tracks);b.p.play({initial:true});await flush();assert(b.state.phase==="playing"&&b.audio.muted===true,"blocked audible autoplay retries muted");b.p.play({user:true});await flush();assert(b.state.phase==="playing","tap through blocked autoplay");
let c=harness({holdSpeech:true});c.p.replaceTracks(tracks);c.p.play({user:true});await flush();assert(c.state.phase==="announcing"&&c.calls===0,"intro precedes track");const abandoned=c.state.current.id;c.p.skip();await flush();c.finishSpeech();await flush();assert(c.state.phase==="playing"&&c.counts.length===1&&c.state.current.id!==abandoned,"skip cancels old DJ intro safely");
let a=harness();a.p.replaceTracks(tracks);a.p.setAds([{approved:true,id:"test-ad",sponsor:"Example Sponsor",script:"An owner-approved message.",startsAt:"2026-12-27T17:00:00Z",endsAt:"2026-12-27T20:00:00Z"}]);a.p.play({user:true});await flush();assert(a.spoken.length===1&&!a.spoken[0].text.includes("sponsor message"),"no ad at start");for(let k=0;k<5;k++){a.advance(45000);a.audio.ended=true;a.p.ended();await flush()}assert(a.spoken.filter(x=>x.text.includes("Paid sponsor message")).length===1,"one scheduled sponsor after 5 completions");for(let k=0;k<5;k++){a.advance(10000);a.audio.ended=true;a.p.ended();await flush()}assert(a.spoken.filter(x=>x.text.includes("Paid sponsor message")).length===1,"ad throttle below 15min");
let z=harness();z.p.replaceTracks(tracks);z.p.setAds([{approved:false,id:"unapproved",sponsor:"Bad",script:"No",startsAt:"2026-12-27T17:00:00Z",endsAt:"2026-12-27T20:00:00Z"}]);z.p.play({initial:true});await flush();for(let k=0;k<5;k++){z.audio.ended=true;z.p.ended();await flush()}assert(!z.spoken.some(x=>x.text.includes("Paid sponsor message")),"no unapproved ad");
let v=harness({voice:false});v.p.replaceTracks(tracks);v.p.play({initial:true});await flush();assert(v.state.phase==="playing"&&v.spoken.length===0,"speech unavailable never blocks music");
let noStart=harness({holdSpeech:true});noStart.p.replaceTracks(tracks);noStart.p.play({initial:true});await flush();assert(noStart.fireTimer(2500),"blocked speech has 2.5 second startup timeout");await flush();assert(noStart.state.phase==="playing","no-start timeout continues music");
let realStart=harness({holdSpeech:true});realStart.p.replaceTracks(tracks);realStart.p.play({user:true});await flush();realStart.startSpeech();assert(![...realStart.timers.values()].some(t=>t.ms===2500)&&[...realStart.timers.values()].some(t=>t.ms>2500),"onstart preserves full utterance deadline");realStart.finishSpeech();await flush();assert(realStart.state.phase==="playing","started utterance completes normally");
// Joined listeners share position without a repeated local intro. Test the
// reserved introduction slot and pause/skip cancellation separately.
let live=harness({voice:false});live.p.replaceTracks(tracks);
Object.assign(live.audio,{duration:200,currentTime:0,readyState:1});
const segment={segmentKey:"1:A",musicStart:clockBase-25000,trackEnd:clockBase+175000};
assert(live.p.followLive(tracks[0],segment),"join current live music");await flush();
assert(live.audio.currentTime===25&&live.state.live&&live.state.phase==="playing","late listener seeks to shared position");
live.advance(10000);live.p.followLive(tracks[0],segment);await flush();
assert(live.audio.currentTime===35&&live.counts.length===1,"refresh corrects drift without duplicate play");
live.p.pause();live.advance(1000);live.p.followLive(tracks[1],{segmentKey:"2:B",musicStart:clockBase+16000,trackEnd:clockBase+216000});await flush();
assert(live.state.phase==="announcing"&&live.fireTimer(5000),"shared intro slot waits for authoritative start");
await flush();assert(live.state.phase==="playing"&&live.state.current.id==="B","music starts after scheduled introduction");
live.p.skip();await flush();assert(!live.state.live,"manual skip switches to on-demand");
return {fixtures:["allowed catalog only","male voice intro metadata","pause/resume counts","shuffle across refresh","no repeat at rotation boundary","removed active track","bounded all-track failures","autoplay blocked and retry","skip cancels stale speech","paid sponsor approval and frequency","rejected unapproved ad","speech unavailable fallback","2.5s no-start watchdog","onstart full utterance deadline","shared late join and drift correction","scheduled intro and manual exit"],passed:16};

})();
const chatResult=await (async()=>{

const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const t={id:"11111111-1111-4111-8111-111111111111",artist:"Artist A",title:"Song A"},state={phase:"playing",current:t,tracks:[t]};
function initialize(shared){
 const elems={},events={},posts=[],played=[],sharedRows=[];
 const ids=["radio-chat-form","radio-chat-messages","radio-chat-name","radio-chat-message","radio-chat-send","radio-chat-status","radio-chat-online"];
 for(const id of ids)elems[id]={value:"",textContent:"",innerHTML:"",scrollHeight:100,scrollTop:100,clientHeight:80,disabled:false,focus(){},addEventListener(name,fn){events[id+"|"+name]=fn}};
 const document={getElementById:id=>elems[id]},localStorage={getItem:()=>"",setItem(){}},ready=()=>true,voterId="visitor",setInterval=()=>0;
 const esc=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const player={getState:()=>state,peek:()=>null};
 const startTrack=row=>played.push(row.id);
 const request=async(path,opt)=>{
  if(opt?.method==="POST"){
   posts.push(JSON.parse(opt.body));
   const msg=posts.at(-1).message;sharedRows.push({id:"human",nickname:"Listener",message:msg,created_at:"2026-12-27T18:00:00Z",role:"listener",is_dj:false});
   if(/^@DJ/i.test(msg)&&shared){sharedRows.push({id:"bot",nickname:"585 Virtual DJ",message:"Found Song A.",created_at:"2026-12-27T18:00:01Z",role:"dj",is_dj:true,suggested_track_id:"11111111-1111-4111-8111-111111111111"});}
   return {capabilities:shared?{radioDj:"shared-v1"}:{},dj_status:"posted"};
  }
  return {online:1,capabilities:shared?{radioDj:"shared-v1"}:{},messages:[...sharedRows]};
 };
 const run=new Function("document","localStorage","ready","voterId","setInterval","esc","player","startTrack","request",chatCode+"\ninitRadioChat();");
 run(document,localStorage,ready,voterId,setInterval,esc,player,startTrack,request);
 return {elems,events,posts,played};
}
async function flush(){for(let i=0;i<10;i++)await Promise.resolve();}
let shared=initialize(true);await flush();assert(shared.elems["radio-chat-messages"].innerHTML.includes("Rochester, the mic is yours"),"empty chat requested branding");
shared.elems["radio-chat-name"].value="Listener";shared.elems["radio-chat-message"].value="@DJ request Song A";
await shared.events["radio-chat-form|submit"]({preventDefault(){}});await flush();
assert(shared.posts.length===1&&shared.posts[0].message.includes("@DJ")&&shared.posts[0].playing_track_id==="11111111-1111-4111-8111-111111111111","shared DJ request posted as human once with optional active catalog context");
assert(shared.elems["radio-chat-messages"].innerHTML.includes("radio-chat-dj")&&shared.elems["radio-chat-messages"].innerHTML.includes('data-dj-play="11111111-1111-4111-8111-111111111111"'),"server-owned DJ distinct and play opt-in");
assert(shared.played.length===0&&!shared.elems["radio-chat-messages"].innerHTML.includes("YOU · LOCAL"),"shared response no local impersonation or auto play");
shared.events["radio-chat-messages|click"]({target:{closest:()=>({dataset:{djPlay:"11111111-1111-4111-8111-111111111111"}})}});assert(shared.played.length===1,"explicit play action");
let local=initialize(false);await flush();local.elems["radio-chat-name"].value="Listener";local.elems["radio-chat-message"].value="@DJ request Song A";
await local.events["radio-chat-form|submit"]({preventDefault(){}});await flush();
assert(local.posts.length===0,"local fallback does not post");
assert(local.elems["radio-chat-messages"].innerHTML.includes("VIRTUAL DJ · LOCAL")&&local.elems["radio-chat-messages"].innerHTML.includes('data-dj-play="11111111-1111-4111-8111-111111111111"'),"local marked clearly and play opt-in");
local.elems["radio-chat-name"].value="Listener";local.elems["radio-chat-message"].value="Good song!";
await local.events["radio-chat-form|submit"]({preventDefault(){}});await flush();assert(local.posts.length===1&&local.posts[0].message==="Good song!","ordinary public chat unchanged");
return {passed:7,checks:["requested empty copy","shared DJ uses human POST","server bot identity rendering","no autoplay or duplicate local reply","explicit Play","local fallback private","ordinary shared chat"]};

})();
console.log(JSON.stringify({inlineSyntaxValidated:inline.length,player:playerResult,chat:chatResult},null,2));



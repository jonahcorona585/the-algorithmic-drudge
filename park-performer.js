(()=>{"use strict";
const scene=document.querySelector(".street-scene");if(!scene)return;
const stage=document.createElement("div");stage.className="park-track-performer";stage.hidden=true;stage.setAttribute("role","img");scene.append(stage);
const colors=["#35445b","#705246","#35554e","#664b6e","#85533e","#52606a","#7b694b","#3c516a","#6c3f4a","#4e6647","#6a5944","#344f55","#754f64","#625a83","#935f46","#3f5d72","#594c3d","#45635e","#805b43","#4a506c"];
const tones=["#704735","#986a4c","#563b32","#ba825f","#80553f","#a26d4c","#624334","#c18d68","#724634","#a97957"];
const hair=["#181615","#30221b","#24252a","#39271d","#201c1a","#3b3028","#19191e","#463125","#292422","#211f20"];
const names=Array.from({length:20},(_,i)=>"Original performer "+String(i+1).padStart(2,"0"));
function art(n){
 const i=(n-1+20)%20,coat=colors[i],skin=tones[i%tones.length],h=hair[(i*7)%hair.length];
 const hat=i%4===0?'<path d="M25 28Q40 14 55 28L58 34H22Z" fill="'+h+'"/><path d="M20 34h40" stroke="'+coat+'" stroke-width="5"/>':'<path d="M26 27Q28 12 40 13Q53 13 55 28Q42 22 26 27" fill="'+h+'"/>';
 const hood=i%5===2?'<path d="M20 40Q20 28 40 28Q60 28 60 40L55 46H25Z" fill="'+coat+'" stroke="#202328" stroke-width="2"/>':'';
 const shade=i%3===1?'<path d="M29 28q4-4 8 0m5 0q4-4 8 0" stroke="#16191d" stroke-width="3" fill="none"/>':'<path d="M35 32h1m8 0h1" stroke="#32251f" stroke-width="2" stroke-linecap="round"/>';
 return '<svg viewBox="0 0 80 154" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="40" cy="151" rx="21" ry="3" fill="#0008"/><path d="M33 99L29 142m18-43 5 43" stroke="#252b34" stroke-width="12" stroke-linecap="round"/><path d="M18 146h18m10 0h18" stroke="#15191e" stroke-width="8" stroke-linecap="round"/>'+hood+'<path d="M24 42Q40 34 56 42L61 99Q40 106 19 99Z" fill="'+coat+'" stroke="#181b20" stroke-width="2"/><path d="M31 43l9 12 9-12" fill="#d9d2c5" opacity=".8"/><path d="M25 49L13 75m42-26 11 24" stroke="'+coat+'" stroke-width="9" stroke-linecap="round"/><path d="M13 75l5 8m46-10-8 8" stroke="'+skin+'" stroke-width="6" stroke-linecap="round"/><circle cx="40" cy="27" r="15" fill="'+skin+'"/>'+hat+shade+'<path d="M35 39q5 3 10 0" fill="none" stroke="#432a22" stroke-width="1.5"/></svg>';
}
const slots=[
 [55,70],[69,72],[81,77],[92,81],[52,84],[68,86],[82,88],
 [6,98],[29,99],[59,99],[78,98],[94,97]
];
function updateTrack(event){
 const d=event.detail||{},t=d.current;
 const m=String(t?.genre||"").match(/~rp:(20|1[0-9]|[1-9])$/),id=m?Number(m[1]):0;
 const active=!!(d.wantPlay&&["playing","loading"].includes(d.phase)&&t&&id);
 stage.hidden=!active;if(!active)return;
 stage.innerHTML=art(id);stage.setAttribute("aria-label",names[id-1]+" performing "+String(t.title||"")+" by "+String(t.artist||""));
}
window.addEventListener("585:track-state",updateTrack);
const css=document.createElement("style");css.textContent=".park-track-performer{position:absolute;left:38%;bottom:1%;width:clamp(48px,8%,112px);z-index:4;pointer-events:none;filter:drop-shadow(1px 3px 3px #000b)}.park-track-performer[hidden]{display:none!important}.park-track-performer svg{display:block;width:100%;height:auto}";document.head.append(css);
window.__585TrackPerformer={active:false,choices:names.length};
})();
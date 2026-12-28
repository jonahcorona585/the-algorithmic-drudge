(()=>{"use strict";
const scene=document.querySelector(".street-scene");if(!scene)return;
const stage=document.createElement("div");stage.className="park-track-performer";stage.hidden=true;stage.setAttribute("role","img");scene.append(stage);
const colors=["#35445b","#705246","#35554e","#664b6e","#85533e","#52606a","#7b694b","#3c516a","#6c3f4a","#4e6647","#6a5944","#344f55","#754f64","#625a83","#935f46","#3f5d72","#594c3d","#45635e","#805b43","#4a506c"];
const tones=["#704735","#986a4c","#563b32","#ba825f","#80553f","#a26d4c","#624334","#c18d68","#724634","#a97957"];
const hair=["#181615","#30221b","#24252a","#39271d","#201c1a","#3b3028","#19191e","#463125","#292422","#211f20"];
const names=Array.from({length:20},(_,i)=>"Original performer "+String(i+1).padStart(2,"0"));
function art(n){
 const id=String((n-1)%8+1).padStart(2,"0");
 return '<img alt="" src="park-cast/battle-'+id+'.webp" style="filter:sepia('+((n-1)/19*.13).toFixed(2)+')">';
}
const slots=[
 [55,70],[69,72],[81,77],[92,81],[52,84],[68,86],[82,88],
 [6,98],[29,99],[59,99],[78,98],[94,97]
];
function updateTrack(event){
 const d=event.detail||{},t=d.current;
 const m=String(t?.genre||"").match(/~rp:(20|1[0-9]|[1-9])$/),id=m?Number(m[1]):0;
 const selected=/^style:([1-8])$/.exec(t?.avatar_appearance||"");
 const active=!!(d.wantPlay&&["playing","loading"].includes(d.phase)&&t&&(id||selected));
 stage.hidden=!active;if(!active)return;
 stage.innerHTML=selected?'<img alt="" src="park-cast/night-0'+selected[1]+'.webp">':art(id);
 stage.setAttribute("aria-label",String(t.artist||"Listener")+" avatar performing "+String(t.title||""));
}
window.addEventListener("585:track-state",updateTrack);
const css=document.createElement("style");css.textContent=".park-track-performer{position:absolute;left:38%;bottom:1%;width:clamp(48px,8%,112px);z-index:4;pointer-events:none;filter:drop-shadow(1px 3px 3px #000b)}.park-track-performer[hidden]{display:none!important}.park-track-performer img{display:block;width:100%;height:auto;transform:scaleX(-1)}";document.head.append(css);
window.__585TrackPerformer={active:false,choices:names.length};
})();

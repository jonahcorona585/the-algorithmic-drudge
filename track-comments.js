(()=>{
 const api="https://585-radio-api.jonahsanchez83.workers.dev/api/talent/tracks/";
 let visitor;try{visitor=localStorage.getItem("585-comments-visitor");if(!visitor){visitor=crypto.randomUUID();localStorage.setItem("585-comments-visitor",visitor);}}catch{visitor=crypto.randomUUID();}
 async function refresh(box){
  const list=box.querySelector(".track-comment-list");list.textContent="Loading comments…";
  try{const r=await fetch(api+encodeURIComponent(box.dataset.trackId)+"/comments");const d=await r.json();if(!r.ok)throw Error(d.error||"Comments unavailable");
   list.replaceChildren();if(!d.comments.length)list.textContent="No comments yet.";
   for(const c of d.comments){const p=document.createElement("p"),b=document.createElement("b");b.textContent=c.nickname+" · ";p.append(b,document.createTextNode(c.message));list.append(p);}
  }catch(e){list.textContent=e.message;}
 }
 document.addEventListener("toggle",e=>{if(e.target.matches?.(".track-comments")&&e.target.open)refresh(e.target);},true);
 document.addEventListener("submit",async e=>{
  const form=e.target;if(!form.matches(".track-comment-form"))return;e.preventDefault();
  const box=form.closest(".track-comments"),status=form.querySelector("[role=status]"),data=new FormData(form),button=form.querySelector("button");button.disabled=true;
  try{const r=await fetch(api+encodeURIComponent(box.dataset.trackId)+"/comments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nickname:data.get("nickname"),message:data.get("message"),visitor_id:visitor})});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Could not post");form.elements.message.value="";status.textContent="Comment posted.";await refresh(box);
  }catch(err){status.textContent=err.message;}finally{button.disabled=false;}
 });
})();

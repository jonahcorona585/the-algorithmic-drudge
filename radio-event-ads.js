import {generateReference,STATION_EMAIL,PAYMENT_HANDLE,PAYMENT_AMOUNT} from './radio-ad-request.js?v=2';
export const CATEGORIES=Object.freeze({events:'Local events',music:'Music & nightlife',arts:'Arts & community',food:'Food & business'});
function line(v){return String(v??'').replace(/[\r\n\t\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim();}
function httpsLink(value){if(!value)return '';try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname?u.href:''}catch{return ''}}
function validText(v,max){return typeof v==='string'&&v.trim().length>0&&v.length<=max}
function time(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)?Date.parse(v):NaN}
export function approvedListings(rows,category,now=Date.now()){
 if(!Object.hasOwn(CATEGORIES,category)||!Array.isArray(rows))return [];
 return rows.filter(r=>r&&r.approved===true&&r.paymentVerified===true&&r.category===category&&validText(r.id,80)&&validText(r.title,100)&&validText(r.sponsor,80)&&validText(r.when,160)&&validText(r.details,280)&&Number.isFinite(time(r.publishFrom))&&Number.isFinite(time(r.publishUntil))&&time(r.publishFrom)<=now&&now<time(r.publishUntil))
   .map(r=>({id:r.id,title:r.title,sponsor:r.sponsor,when:r.when,details:r.details,url:httpsLink(r.url)}));
}
export const MAX_ARTWORK_BYTES=5*1024*1024;
const artworkTypes=Object.freeze({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'});
export async function validateArtwork(file){
 if(!file||!Number.isInteger(file.size)||file.size<1||file.size>MAX_ARTWORK_BYTES)throw Error('Choose a non-empty PNG, JPG, WebP or PDF file no larger than 5 MB.');
 const ext=/\.([a-z0-9]+)$/i.exec(String(file.name??''))?.[1]?.toLowerCase(),mime=Object.hasOwn(artworkTypes,ext)?artworkTypes[ext]:null;
 const declared=String(file.type??'').toLowerCase();
 if(!mime||(declared&&declared!=='application/octet-stream'&&declared!==mime))throw Error('Choose a PNG, JPG, WebP or PDF flyer.');
 const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const same=(offset,bytes)=>bytes.every((value,i)=>b[offset+i]===value);
 const signatures={
  'image/png':()=>same(0,[137,80,78,71,13,10,26,10]),
  'image/jpeg':()=>same(0,[255,216,255]),
  'image/webp':()=>same(0,[82,73,70,70])&&same(8,[87,69,66,80]),
  'application/pdf':()=>same(0,[37,80,68,70,45])
 };
 if(!signatures[mime]())throw Error('This file does not match its advertised PNG, JPG, WebP or PDF format.');
 return mime;
}
export function buildEventDraft(f={}){
 const category=CATEGORIES[f.category],title=line(f.title),sponsor=line(f.sponsor),when=line(f.when),details=line(f.details),contact=line(f.contact),reference=line(f.reference),url=line(f.url);
 if(!category||!validText(title,100)||!validText(sponsor,80)||!validText(when,160)||!validText(details,280))throw Error('Complete the category, public title, organizer, date/location, and description.');
 if(!validText(contact,140)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))throw Error('Enter a valid private contact email.');
 if(!validText(reference,64)||/^\d[\d\s-]{9,}$/.test(reference))throw Error('Enter only the non-sensitive payment note (not an account number).');
 if(url&&!httpsLink(url))throw Error('Use a valid HTTPS public information link.');
 if(f.confirmed!==true)throw Error('Confirm availability, payment eligibility, and your manual payment declaration.');
 const subject='585 Radio website ad request — '+category;
 const body=['Hello 585 Radio,','','Please review this $5 website advertisement request.','','PUBLIC LISTING', 'Category: '+category,'Title: '+title,'Organizer: '+sponsor,'Date/time/location: '+when,'Details: '+details,'Public link: '+(httpsLink(url)||'None'),...(f.hasArtwork===true?['Artwork: I intend to include a separate flyer attachment. Please contact me if the attachment is missing.']:[]),'','PRIVATE REVIEW DETAILS — DO NOT PUBLISH','Contact email: '+contact,'Cash App payment note: '+reference,'Declared payment: '+PAYMENT_AMOUNT+' to '+PAYMENT_HANDLE+' (not verified by this page)','','Please independently verify my payment, approve the exact public listing, and confirm display dates. Payment does not guarantee approval, display duration, reach, or results.','Thank you.'].join('\n');
 return {subject,body,preview:'To: '+STATION_EMAIL+'\nSubject: '+subject+'\n\n'+body,mailto:'mailto:'+STATION_EMAIL+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)};
}
function mount(doc){
 const el=id=>doc.getElementById(id),dialog=el('event-ad-catalog');if(!dialog)return;
 const heading=el('event-ad-heading'),status=el('event-ad-status'),list=el('event-ad-list'),select=el('event-ad-category'),ref=el('event-ad-reference'),handle=el('event-ad-handle'),form=el('event-ad-form'),draftBox=el('event-ad-draft'),preview=el('event-ad-preview'),draftLink=el('event-ad-mail'),requestStatus=el('event-ad-request-status');
 const fileInput=el('event-ad-file'),fileStatus=el('event-ad-file-status'),filePreview=el('event-ad-file-preview'),removeFile=el('event-ad-remove-file'),shareFile=el('event-ad-share-file'),attachmentHelp=el('event-ad-attachment-help');
 let sequence=0,draft=null,artwork=null,fileSequence=0,previewUrl=null,checkingFile=false;
 ref.value=generateReference();
 function resetDraft(){draft=null;draftBox.hidden=true;preview.value='';draftLink.href='mailto:'+STATION_EMAIL;if(shareFile)shareFile.hidden=true;if(attachmentHelp)attachmentHelp.hidden=true;}
 function clearFilePreview(){
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;if(filePreview){filePreview.removeAttribute('src');filePreview.hidden=true;}
 }
 function clearArtwork(){
  fileSequence++;checkingFile=false;artwork=null;if(fileInput){fileInput.value='';fileInput.setCustomValidity('');}clearFilePreview();
  if(fileStatus)fileStatus.textContent='';if(removeFile)removeFile.hidden=true;resetDraft();
 }
 function shareSupported(file){
  try{return typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]});}catch{return false}
 }
 fileInput?.addEventListener('change',async()=>{
  const token=++fileSequence,selected=fileInput.files?.[0];resetDraft();clearFilePreview();artwork=null;
  removeFile.hidden=!selected;fileInput.setCustomValidity('');fileStatus.textContent='';
  checkingFile=Boolean(selected);
  if(!selected)return;
  fileStatus.textContent='Checking selected file…';
  try{
   const mime=await validateArtwork(selected);
   if(token!==fileSequence)return;
   artwork=selected.type===mime?selected:new File([selected],selected.name,{type:mime,lastModified:selected.lastModified});
   fileStatus.textContent='Selected locally: '+selected.name+' · '+Math.max(1,Math.ceil(selected.size/1024))+' KB. Not uploaded.';
   if(mime.startsWith('image/')){
    previewUrl=URL.createObjectURL(artwork);filePreview.src=previewUrl;filePreview.hidden=false;
   }
  }catch(error){
   if(token!==fileSequence)return;
   fileInput.setCustomValidity(error.message||'Could not read this file.');
   fileStatus.textContent=error.message||'Could not read this file.';
  }finally{if(token===fileSequence)checkingFile=false;}
 });
 filePreview?.addEventListener('error',()=>{
  // Invalid image decode: reject rather than show a misleading broken preview.
  if(artwork&&filePreview.getAttribute('src')===previewUrl){
   artwork=null;clearFilePreview();fileInput.setCustomValidity('Unable to preview this image. Choose a valid PNG, JPG or WebP.');
   fileStatus.textContent='Unable to preview this image. Choose a valid PNG, JPG or WebP.';resetDraft();
  }
 });
 removeFile?.addEventListener('click',()=>{clearArtwork();fileInput.focus();});
 shareFile?.addEventListener('click',async()=>{
  if(!draft||!artwork||!shareSupported(artwork))return;
  const sharingDraft=draft,sharingFile=artwork;
  try{
   await navigator.share({title:sharingDraft.subject,text:sharingDraft.body,files:[sharingFile]});
   requestStatus.textContent='Share sheet completed. Verify that your email was addressed to '+STATION_EMAIL+' with the attachment, and send it yourself if not yet sent.';
  }catch(error){
   requestStatus.textContent=error?.name==='AbortError'?'Share canceled. Nothing was sent by this page.':'File sharing is unavailable. Open the email draft and attach the selected file manually.';
  }
 });
 function render(rows,category){
  list.replaceChildren();const approved=approvedListings(rows,category);
  status.textContent=approved.length?approved.length+' approved advertisement'+(approved.length===1?'':'s')+'.':'No approved advertisements in this category yet.';
  for(const a of approved){
   const article=doc.createElement('article'),label=doc.createElement('div'),h=doc.createElement('h3');label.className='event-ad-label';label.textContent='APPROVED ADVERTISEMENT';h.textContent=a.title;article.append(label,h);
   for(const text of [a.sponsor,a.when,a.details]){const p=doc.createElement('p');p.textContent=text;article.append(p);}
   if(a.url){const link=doc.createElement('a');link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Public information ↗';article.append(link);}
   list.append(article);
  }
 }
 async function open(category){
  if(!Object.hasOwn(CATEGORIES,category))return;
  const token=++sequence;select.value=category;heading.textContent=CATEGORIES[category];list.replaceChildren();status.textContent='Loading approved advertisements…';clearArtwork();requestStatus.textContent='';el('event-ad-submit').open=false;
  if(!dialog.open)dialog.showModal();
  try{const r=await fetch('radio-event-ads.json',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const rows=await r.json();if(!Array.isArray(rows))throw Error('invalid');if(token===sequence)render(rows,category);}
  catch{if(token===sequence){list.replaceChildren();status.textContent='Listings unavailable. Please try again later.';}}
 }
 doc.querySelectorAll('[data-event-category]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.eventCategory)));
 dialog.addEventListener('close',()=>{sequence++;clearArtwork();});
 form.addEventListener('input',resetDraft);ref.addEventListener('input',resetDraft);
 async function copy(input,message){
  try{if(!navigator.clipboard?.writeText)throw Error('unavailable');await navigator.clipboard.writeText(input.value);requestStatus.textContent=message}
  catch{input.focus();input.select();requestStatus.textContent='Text selected. Use your device’s Copy command.'}
 }
 el('event-ad-copy-handle').addEventListener('click',()=>copy(handle,'Cash App name copied.'));
 el('event-ad-copy-note').addEventListener('click',()=>copy(ref,'Payment note copied.'));
 form.addEventListener('submit',e=>{e.preventDefault();try{
  if(checkingFile)throw Error('Wait for the artwork check to finish.');
  if(fileInput?.files?.length&&!artwork)throw Error('Choose valid artwork or remove the selected file.');
  draft=buildEventDraft({category:select.value,title:el('event-ad-name').value,sponsor:el('event-ad-sponsor').value,when:el('event-ad-when').value,details:el('event-ad-details').value,url:el('event-ad-url').value,contact:el('event-ad-contact').value,reference:ref.value,confirmed:el('event-ad-confirm').checked,hasArtwork:Boolean(artwork)});
  preview.value=draft.preview;draftLink.href=draft.mailto;draftBox.hidden=false;if(attachmentHelp)attachmentHelp.hidden=!artwork;if(shareFile)shareFile.hidden=!artwork||!shareSupported(artwork);requestStatus.textContent=artwork?'Draft prepared. Artwork is still local. Share it with your email app or attach it manually; nothing sent.':'Draft prepared. Nothing sent, paid or posted by this page.';preview.focus({preventScroll:true});draftBox.scrollIntoView({block:'nearest'});
 }catch(err){requestStatus.textContent=err.message;resetDraft();}});
 draftLink.addEventListener('click',e=>{if(!draft)e.preventDefault();else if(artwork)requestStatus.textContent='Email draft requested. Attach the selected artwork manually before sending to '+STATION_EMAIL+'.';});
 el('event-ad-copy-draft').addEventListener('click',()=>{if(draft)copy(preview,artwork?'Request copied. Attach the selected artwork manually and send it to 585hiphop@gmail.com yourself.':'Request copied. Send it to 585hiphop@gmail.com yourself.');});
}
if(typeof document!=='undefined')mount(document);

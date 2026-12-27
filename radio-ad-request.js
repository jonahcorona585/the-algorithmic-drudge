export const STATION_EMAIL="585hiphop@gmail.com";
export const PAYMENT_HANDLE="$TheJonahCorona";
export const PAYMENT_AMOUNT="$5.00";

export function generateReference(cryptoImpl=globalThis.crypto) {
  const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  if(cryptoImpl?.getRandomValues){
    const bytes=new Uint8Array(7);
    cryptoImpl.getRandomValues(bytes);
    return "585AD-"+Array.from(bytes,byte=>alphabet[byte%alphabet.length]).join("");
  }
  // A payment note is only a reference, never an authorization token or proof.
  return "585AD-"+Date.now().toString(36).toUpperCase().slice(-7);
}

function singleLine(value){return String(value??"").replace(/[\r\n\t\u0000-\u001f\u007f]+/g," ").replace(/\s+/g," ").trim()}
function plainText(value){return String(value??"").replace(/\r\n?/g,"\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").trim()}
export function buildRequestDraft(fields={}) {
  const sponsor=singleLine(fields.sponsor),contact=singleLine(fields.contact);
  const script=plainText(fields.script),reference=singleLine(fields.reference);
  if(!sponsor||sponsor.length>80)throw new Error("Enter a public sponsor name of 1–80 characters.");
  if(!contact||contact.length>140||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))throw new Error("Enter a valid contact email for private review.");
  if(!script||script.length>280)throw new Error("Enter proposed public wording of 1–280 characters.");
  if(!reference||reference.length>64)throw new Error("Enter the exact non-sensitive Cash App payment note, maximum 64 characters.");
  if(/^\d[\d\s-]{9,}$/.test(reference))throw new Error("Use the payment note only; do not enter card, account, or long transaction numbers.");
  if(fields.confirmed!==true)throw new Error("Confirm availability, business-payment eligibility and your manual payment declaration first.");
  const method=fields.paymentMethod==="stripe"?"Stripe":"Cash App";
  const subject="585 Radio DJ advertisement request";
  const body=[
    "Hello 585 Radio,",
    "",
    "I'd like to request review of a sponsored DJ message.",
    "",
    "Public sponsor / business name: "+sponsor,
    "Proposed on-air wording (review required):",
    script,
    "",
    "PRIVATE REVIEW DETAILS — DO NOT PUBLISH",
    "Contact email: "+contact,
    method+" payment reference: "+reference,
    "Declared payment: "+PAYMENT_AMOUNT+" via "+method+(method==="Cash App"?" to "+PAYMENT_HANDLE:"")+" (not verified by this page)",
    "",
    "I understand that payment and requesting review do not guarantee approval, airing time, playback frequency, audience reach or results. Please independently verify the payment and confirm the exact approved public wording and airing window.",
    "",
    "Thank you."
  ].join("\n");
  return {to:STATION_EMAIL,subject,body,preview:"To: "+STATION_EMAIL+"\nSubject: "+subject+"\n\n"+body,
    mailto:"mailto:"+STATION_EMAIL+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body)};
}

function initialize(){
  const el=id=>document.getElementById(id);
  const form=el("radio-ad-form"),sponsor=el("ad-sponsor"),contact=el("ad-contact"),
    script=el("ad-script"),reference=el("ad-reference"),confirm=el("ad-confirm"),
    display=el("reference-display"),status=el("ad-status"),panel=el("ad-draft-panel"),
    preview=el("ad-preview"),openEmail=el("open-email"),count=el("script-count");
  if(!form||!reference||!status||!panel)return;
  let draft=null;
  reference.value=generateReference();
  display.textContent=reference.value;
  const showStatus=(message,error=false)=>{
    status.textContent=message;
    status.classList.toggle("error",Boolean(error));
  };
  const refreshReference=()=>{display.textContent=reference.value.trim()||"Enter your note below";const a=el("dj-stripe-pay"),raw=window.RADIO_STRIPE_LINKS?.dj;if(a&&raw){const u=new URL(raw);u.searchParams.set("client_reference_id",reference.value.trim());a.href=u.href;a.hidden=false;}};refreshReference();
  const resetDraft=()=>{
    if(!draft)return;
    draft=null;panel.hidden=true;preview.value="";openEmail.href="mailto:"+STATION_EMAIL;
    showStatus("Request changed. Prepare a new draft before sending.");
  };
  form.addEventListener("submit",event=>event.preventDefault());
  form.addEventListener("input",()=>{
    count.textContent=script.value.length+" / 280 characters";
    refreshReference();resetDraft();
  });
  form.addEventListener("change",resetDraft);
  async function copyText(text,fallbackInput,doneMessage){
    try{
      if(!navigator.clipboard?.writeText)throw new Error("Clipboard not available");
      await navigator.clipboard.writeText(text);
      showStatus(doneMessage);
    }catch{
      fallbackInput.focus();
      fallbackInput.select();
      showStatus("Text selected. Use your device’s Copy command if automatic copying is unavailable.");
    }
  }
  el("copy-reference").addEventListener("click",()=>{
    const note=reference.value.trim();
    if(!note){showStatus("Enter a payment note first.",true);reference.focus();return;}
    copyText(note,reference,"Payment reference copied. Verify the recipient and $5 amount before paying.");
  });
  el("prepare-request").addEventListener("click",()=>{
    if(!form.reportValidity()){showStatus("Complete the required fields before preparing your email.",true);return}
    try{
      draft=buildRequestDraft({sponsor:sponsor.value,contact:contact.value,script:script.value,reference:reference.value,confirmed:confirm.checked,paymentMethod:el("ad-pay-method")?.value});
      preview.value=draft.preview;
      openEmail.href=draft.mailto;
      panel.hidden=false;
      showStatus("Draft prepared. No email was sent and no payment was verified. Review it, open your email app and press Send yourself.");
      preview.focus({preventScroll:true});
      panel.scrollIntoView({block:"nearest",behavior:"auto"});
    }catch(error){showStatus(error.message||"Please review the request fields.",true)}
  });
  openEmail.addEventListener("click",event=>{
    if(!draft){event.preventDefault();showStatus("Prepare the request first.",true);return;}
    showStatus("Email app requested. Review your draft there and press Send yourself; the station has not confirmed payment or approval.");
  });
  el("copy-request").addEventListener("click",()=>{
    if(!draft){showStatus("Prepare the request first.",true);return;}
    copyText(draft.preview,preview,"Request copied. Paste it into an email to "+STATION_EMAIL+" and press Send yourself.");
  });
}
if(typeof document!=="undefined")initialize();

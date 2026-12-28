// Server-owned, constrained text DJ for 585 Radio. Free, deterministic
// templates and the station's submitted-track catalog only: no outside
// model calls, no playback control, and no invented current broadcasts.
export const RADIO_DJ_CAPABILITY="shared-v1";
export const DJ_NAME="585 Virtual DJ";
export const DJ_VISITOR_PREFIX="__585_dj__:";
export const DJ_GLOBAL_COOLDOWN_MS=20000;
export const DJ_LISTENER_COOLDOWN_MS=60000;
export const radioDjCapabilities=()=>({radioDj:RADIO_DJ_CAPABILITY});
const trackIdOk=id=>typeof id==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const collapse=value=>String(value??"").normalize("NFKC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g," ").replace(/\s+/g," ").trim();
const normalize=value=>collapse(value).toLowerCase().replace(/[^a-z0-9]/g,"");
const bounded=value=>collapse(value).slice(0,320);
const catalogLabel=(value,max=48)=>collapse(value).replace(/[<>]/g,"").replace(/(?:https?:\/\/|www\.)\S+/gi,"").trim().slice(0,max);
const identityKey=value=>normalize(collapse(value).toLowerCase().replace(/[іјаеорсхѵԁѕ]/g,c=>({"і":"i","ј":"j","а":"a","е":"e","о":"o","р":"p","с":"c","х":"x","ѵ":"v","ԁ":"d","ѕ":"s"}[c]??c)));
const reservedNames=new Set(["dj","585dj","virtualdj","585virtualdj","585radiodj","dj585","radio585dj","585radiovirtualdj","585radio","585radioofficial"]);
export function isReservedDjIdentity(nickname,visitorId){
  const key=identityKey(nickname);
  return reservedNames.has(key)||key.startsWith("585virtualdj")||key.startsWith("585radiodj")||String(visitorId??"").startsWith(DJ_VISITOR_PREFIX);
}
function botIdentity(value){
  const text=String(value??"");
  if(!text.startsWith(DJ_VISITOR_PREFIX))return null;
  const [id,trackId,...other]=text.slice(DJ_VISITOR_PREFIX.length).split(":");
  if(other.length||!/^\d+$/.test(id??""))return null;
  const replyToId=Number(id);
  if(!Number.isSafeInteger(replyToId)||replyToId<1)return null;
  if(trackId&&!trackIdOk(trackId))return null;
  return {replyToId,suggestedTrackId:trackId||null};
}
export function publicChatRow(row){
  const bot=botIdentity(row.visitor_id);
  const parkAvatarId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(String(row.visitor_id??""))?String(row.visitor_id):"";
  return {id:Number(row.id)||0,nickname:bot?DJ_NAME:String(row.nickname??""),message:String(row.message??""),...(parkAvatarId?{park_avatar_id:parkAvatarId}:{}),created_at:row.created_at,
    role:bot?"dj":"listener",is_dj:!!bot,reply_to_id:bot?.replyToId??null,suggested_track_id:bot?.suggestedTrackId??null};
}
export function parseDjPrompt(message){
  const value=collapse(message).slice(0,320);
  // Require an explicit leading mention or dedicated slash command. A
  // casual occurrence of "DJ" in the middle of conversation does not ping it.
  const mention=value.match(/^@(?:585\s*(?:radio\s*)?(?:virtual\s*)?dj|dj)(?=$|[\s,:!?;])\s*[,;:!?]?\s*(.*)$/i);
  const slash=value.match(/^\/(dj|request|find|airplay|station|vote|submit|ad|advertise|top|help)(?=$|\s)\s*(.*)$/i);
  if(!mention&&!slash)return null;
  const command=slash?.[1]?.toLowerCase()??"dj",text=collapse(slash?.[2]??mention?.[1]??"");
  let intent=command;
  let query="";
  if(["request","find","airplay"].includes(intent)){intent="track";query=text; }
  else if(intent==="advertise")intent="ad";
  else if(intent==="dj"){
    if(/^\s*(?:what(?:'s| is)?\s+playing|now\s+playing|current\s+(?:song|track)|on\s+air)(?:\s|[?!]|$)/i.test(text))intent="now-playing";
    else if(/^(?:play|request|find|search(?:\s+for)?|look\s+up)\s+(.+)/i.test(text)){
      intent="track";query=text.match(/^(?:play|request|find|search(?:\s+for)?|look\s+up)\s+(.+)/i)[1];
    }else if(/\b(?:submit|upload|send(?:\s+in)?\s+(?:music|track|song))\b/i.test(text))intent="submit";
    else if(/\b(?:vote|upvote|downvote|down\s+vote|up\s+vote)\b/i.test(text))intent="vote";
    else if(/\b(?:advertise|advertising|ad\s+space|sponsor)\b/i.test(text))intent="ad";
    else if(/\b(?:top\s+(?:tracks|songs)|most\s+liked|chart|popular\s+(?:songs|tracks))\b/i.test(text))intent="top";
    else if(/\b(?:rochester|flower\s+city|585|upstate|station|local\s+music)\b/i.test(text))intent="station";
    else if(/^(?:hi|hey|hello|yo|sup|what(?:'s|s)?\s+up)(?:\s|[!?.,]|$)/i.test(text))intent="hello";
    else intent="help";
  }
  query=collapse(query).replace(/^["']|["']$/g,"").slice(0,80);
  return {intent,text,query};
}
const choose=(rows,seed)=>rows[Math.abs(Number(seed)||0)%rows.length];
function catalogEntry(track){
  const title=catalogLabel(track?.title),artist=catalogLabel(track?.artist);
  if(!title||!artist)return null;
  return {id:trackIdOk(track.id)?track.id:null,title,artist,upvotes:Number.isFinite(Number(track.up_votes))?Math.max(0,Math.floor(Number(track.up_votes))):null};
}
function exactMatch(track,query){
  const key=normalize(query);
  return !!key&&[track.title,track.artist,track.artist+" "+track.title,track.title+" "+track.artist].some(value=>normalize(value)===key);
}
export function generateDjReply(prompt,{tracks=[],seed=0}={}){
  if(!prompt)return null;
  const catalog=tracks.map(catalogEntry).filter(Boolean).slice(0,3);
  let text="",suggested_track_id=null;
  switch(prompt.intent){
    case "track":
      if(!prompt.query)text="Tell me an artist or song: /request artist title. I can check the submitted-track catalog; I cannot change another listener's playback.";
      else if(!catalog.length)text="I couldn't verify a matching submitted track in the station catalog. Try a shorter artist or title, or submit your own authorized audio through the page.";
      else{
        const exact=catalog.filter(track=>exactMatch(track,prompt.query));
        if(exact.length===1)suggested_track_id=exact[0].id;
        const shown=(exact.length===1?[exact[0],...catalog.filter(track=>track!==exact[0])]:catalog).slice(0,2);
        text="Catalog match"+(catalog.length>1?"es: ":": ")+shown.map(track=>track.artist+" — "+track.title).join("; ")+". Choose a track in the player; chat does not change shared rotation.";
      }
      break;
    case "top":
      text=catalog.length?"Current catalog leaders by upvotes: "+catalog.slice(0,2).map(track=>track.artist+" — "+track.title+(track.upvotes===null?"":" ("+track.upvotes+" up)")).join("; ")+". Rankings change as listeners vote.":"No submitted tracks are available for me to rank yet.";
      break;
    case "now-playing":
      text=catalog.length===1?"Your browser reports "+catalog[0].artist+" — "+catalog[0].title+" in its player. Other listeners may be on different tracks; this isn't a shared broadcast status.":"Each listener's player controls their current audio; I don't have a verified shared now-playing signal. Check the player screen or use /find to explore the submitted catalog.";
      break;
    case "submit":
      text=choose(["Independent artists: use the track submission form, enter your artist and title, and upload audio you own or have permission to share (supported formats, up to 50 MB). Upload limits may apply.","Got original music? Submit it through the station page with artist and title. Only upload audio you're authorized to share; the current upload limit is shown on the form."],seed);
      break;
    case "vote":
      text="Use the up/down buttons on a track. One vote per song every 24 hours. Tracks are removed if downvotes exceed 20% of upvotes or if there's no voting activity for 30 days.";
      break;
    case "ad":
      text="Open the Advertising section for current placement and booking information. The publisher handles availability and approvals. Please keep payment and personal details out of public chat.";
      break;
    case "station":
      text=choose(["585 Radio is a Rochester, NY underground hip-hop and independent music discovery station. Support submitted artists with your ears and your votes.","Flower City energy! 585 Radio is built around local and independent listeners and their music submissions. Check the catalog, vote for a track, or tell me an artist to find.","Rochester is in the name, 585 in the spirit. Explore independent hip-hop submissions and keep the conversation focused on music."],seed);
      break;
    case "hello":
      text=choose(["What's good, 585! Looking for an artist? Try /find or /request, or ask me how to submit your own track.","Welcome to the underground. I can search submitted tracks, explain voting, or help you find the submission form.","Hey, Flower City listeners! Ask me about the catalog, independent submissions, votes, or the station."],seed);
      break;
    default:
      text="I'm the station's virtual text DJ. Try /find artist title, /request artist title, /top, /submit, /vote, /station, or /ad. I can help with station research but won't invent live news, playback or personal advice.";
  }
  return {message:bounded(text),suggested_track_id};
}
async function loadTracks(db,prompt,playingTrackId){
  if(prompt.intent==="now-playing"&&trackIdOk(playingTrackId)){
    const {results}=await db.prepare("SELECT id,artist,title,up_votes FROM talent_tracks WHERE id=? LIMIT 1").bind(playingTrackId).all();
    return (results??[]).filter(row=>row.id===playingTrackId).slice(0,1);
  }
  if(prompt.intent==="track"&&prompt.query){
    // Escape SQL LIKE wildcards, use placeholders only, and limit result size.
    const escaped=prompt.query.toLowerCase().replace(/[\\%_]/g,"\\$&"),term="%"+escaped+"%";
    const {results}=await db.prepare("SELECT id,artist,title,up_votes FROM talent_tracks WHERE lower(artist) LIKE ? ESCAPE '\\' OR lower(title) LIKE ? ESCAPE '\\' OR lower(artist || ' ' || title) LIKE ? ESCAPE '\\' OR lower(title || ' ' || artist) LIKE ? ESCAPE '\\' ORDER BY CASE WHEN lower(artist)=? OR lower(title)=? OR lower(artist || ' ' || title)=? OR lower(title || ' ' || artist)=? THEN 0 ELSE 1 END,up_votes DESC,created_at DESC LIMIT 3")
      .bind(term,term,term,term,prompt.query.toLowerCase(),prompt.query.toLowerCase(),prompt.query.toLowerCase(),prompt.query.toLowerCase()).all();
    return results??[];
  }
  if(prompt.intent==="top"){
    const {results}=await db.prepare("SELECT id,artist,title,up_votes FROM talent_tracks ORDER BY up_votes DESC,created_at DESC LIMIT 3").all();
    return results??[];
  }
  return [];
}
const prefixLength=DJ_VISITOR_PREFIX.length,replyIdOffset=prefixLength+1;
// The conditional INSERT is one SQLite/D1 write. Concurrent isolate
// requests cannot each pass a separate read and insert their own bot reply.
// Bot IDs encode the human reply target; public visitor IDs cannot contain
// the prefix punctuation, so ordinary users cannot forge a DJ role.
const insertDjSql="INSERT INTO radio_chat_messages (nickname,message,visitor_id,ip_hash,created_at) SELECT ?,?,?,NULL,? WHERE NOT EXISTS (SELECT 1 FROM radio_chat_messages WHERE substr(visitor_id,1,?)=? AND CAST(substr(visitor_id,?) AS INTEGER)=?) AND NOT EXISTS (SELECT 1 FROM radio_chat_messages WHERE substr(visitor_id,1,?)=? AND created_at>=?) AND NOT EXISTS (SELECT 1 FROM radio_chat_messages AS bot JOIN radio_chat_messages AS parent ON parent.id=CAST(substr(bot.visitor_id,?) AS INTEGER) WHERE substr(bot.visitor_id,1,?)=? AND bot.created_at>=? AND parent.visitor_id=?) RETURNING id,nickname,message,visitor_id,created_at";
export async function maybeReplyDj(db,{nickname,message,visitorId,userMessageId,playingTrackId=null,askAI=null,now=Date.now()}){
  const prompt=parseDjPrompt(message);
  if(!prompt||isReservedDjIdentity(nickname,visitorId))return {dj_status:"not_requested",dj_reply:null};
  if(!Number.isSafeInteger(userMessageId)||userMessageId<1)return {dj_status:"unavailable",dj_reply:null};
  try{
    // Cheap read short-circuits before catalog lookup for busy chat. The
    // atomic INSERT repeats the global and per-listener checks.
    const globalCutoff=new Date(now-DJ_GLOBAL_COOLDOWN_MS).toISOString();
    const userCutoff=new Date(now-DJ_LISTENER_COOLDOWN_MS).toISOString();
    const recent=await db.prepare("SELECT id FROM radio_chat_messages WHERE substr(visitor_id,1,?)=? AND created_at>=? ORDER BY id DESC LIMIT 1").bind(prefixLength,DJ_VISITOR_PREFIX,globalCutoff).first();
    if(recent)return {dj_status:"rate_limited",dj_reply:null};
    const tracks=await loadTracks(db,prompt,playingTrackId);
    const reply=generateDjReply(prompt,{tracks,seed:userMessageId});
    if(!reply?.message)return {dj_status:"unavailable",dj_reply:null};
    if(askAI&&["hello","station","help"].includes(prompt.intent)){
      try{const answer=await askAI(prompt.text,reply.message);if(answer)reply.message=answer;}catch{}
    }
    const botId=DJ_VISITOR_PREFIX+userMessageId+(reply.suggested_track_id?":"+reply.suggested_track_id:"");
    const created=new Date(now).toISOString();
    const inserted=await db.prepare(insertDjSql).bind(DJ_NAME,reply.message,botId,created,
      prefixLength,DJ_VISITOR_PREFIX,replyIdOffset,userMessageId,prefixLength,DJ_VISITOR_PREFIX,globalCutoff,
      replyIdOffset,prefixLength,DJ_VISITOR_PREFIX,userCutoff,visitorId).first();
    if(!inserted)return {dj_status:"rate_limited",dj_reply:null};
    return {dj_status:"posted",dj_reply:publicChatRow(inserted)};
  }catch(error){
    // Listener message was saved before this optional action. No provider
    // errors, DB messages, or internal details are sent back to chat.
    console.warn("Optional 585 Radio DJ reply unavailable");
    return {dj_status:"unavailable",dj_reply:null};
  }
}

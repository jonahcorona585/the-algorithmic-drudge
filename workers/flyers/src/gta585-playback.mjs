import {GTA585_PERMISSION_VERSION,parseTalentPublicUrl} from "./artist-quota.mjs";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const allowedTypes=new Set(["audio/mpeg","audio/mp3","audio/mp4","audio/aac","audio/wav","audio/x-wav","audio/ogg","audio/webm","audio/flac","audio/x-flac","audio/aiff","audio/x-aiff","audio/opus"]);
const columns="t.id,t.artist,t.title,t.genre,t.public_url,g.permission AS owner_permission,g.upload_key AS owner_key,(SELECT u.upload_key FROM talent_artist_uploads u WHERE u.track_id=t.id AND u.state='consumed' AND u.gta585_permission=1 AND u.gta585_permission_version='gta585-airplay-v1' AND u.gta585_permission_at IS NOT NULL LIMIT 1) AS receipt_key";
const join="FROM talent_tracks t LEFT JOIN gta585_owner_permissions g ON g.track_id=t.id AND g.permission_version='gta585-airplay-v1'";
export function approvedStoredKey(row,origin){
 if(!row||!UUID.test(row.id))return null;
 const key=parseTalentPublicUrl(row.public_url,origin);
 if(!key)return null;
 if(row.owner_permission!==null&&row.owner_permission!==undefined)return row.owner_permission===1&&row.owner_key===key?key:null;
 return row.receipt_key===key?key:null;
}
export async function gameTracks(db,origin){
 const {results}=await db.prepare("SELECT "+columns+" "+join+" ORDER BY t.id").all();
 return (results||[]).filter(row=>approvedStoredKey(row,origin)).map(({id,artist,title,genre})=>({id,artist,title,genre,gta585_permission:true,audio_url:new URL("/api/game-tracks/"+id+"/audio",origin).href}));
}
export async function gameTrackAudio(request,env,id,cors){
 const respond=(status,headers={})=>new Response(null,{status,headers:{...cors,"Cache-Control":"no-store",...headers}});
 if(!UUID.test(id))return respond(404);
 const row=await env.DB.prepare("SELECT "+columns+" "+join+" WHERE t.id=?").bind(id).first();
 const key=approvedStoredKey(row,new URL(request.url).origin);
 if(!key)return respond(404);
 const info=await env.UPLOADS.head(key);
 const type=String(info?.httpMetadata?.contentType||"").toLowerCase().split(";")[0].trim();
 if(!info||!allowedTypes.has(type)||!Number.isSafeInteger(info.size)||info.size<1)return respond(404);
 const total=info.size;
 const headers={"Content-Type":type,"Content-Length":String(total),"Accept-Ranges":"bytes"};
 if(request.method==="HEAD")return respond(200,headers);
 let range=null;
 const raw=request.headers.get("Range");
 if(raw!==null){
  const m=/^bytes=(\d*)-(\d*)$/.exec(raw);
  const invalid=()=>respond(416,{"Content-Range":"bytes */"+total,"Accept-Ranges":"bytes"});
  if(!m||(!m[1]&&!m[2]))return invalid();
  const start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2]));
  const end=m[1]?(m[2]?Math.min(total-1,Number(m[2])):total-1):total-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=total||end<start)return invalid();
  range={offset:start,length:end-start+1};
  headers["Content-Length"]=String(range.length);
  headers["Content-Range"]="bytes "+start+"-"+end+"/"+total;
 }
 const object=await env.UPLOADS.get(key,range?{range}:undefined);
 if(!object?.body)return respond(404);
 // A consent decision is never cached; station admin revocation controls subsequent requests.
 return new Response(object.body,{status:range?206:200,headers:{...cors,...headers,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}

#!/usr/bin/env python3
"""Generate original, source-attributed 585 News articles with Gemini's no-cost API tier."""
import json,os,re,urllib.request,urllib.error,hashlib
from datetime import datetime,timezone
from html.parser import HTMLParser

API_KEY=os.environ.get("GEMINI_API_KEY","").strip()
MODEL="gemini-3.5-flash-lite"
ENDPOINT=f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
MAX_NEW=6
MAX_ARCHIVE=300

class ArticleText(HTMLParser):
 def __init__(self):
  super().__init__();self.parts=[];self.depth=0;self.skip=0
 def handle_starttag(self,tag,attrs):
  attrs=dict(attrs)
  if tag in ("script","style","nav","footer","header","aside","form","noscript"):self.skip+=1
  if not self.skip and (tag in ("article","main") or attrs.get("itemprop") in ("articleBody","headline")):self.depth+=1
  if not self.skip and tag in ("p","h1","h2","h3","br"):self.parts.append("\n")
 def handle_endtag(self,tag):
  if tag in ("script","style","nav","footer","header","aside","form","noscript") and self.skip:self.skip-=1
  if not self.skip and tag in ("article","main") and self.depth:self.depth-=1
  if not self.skip and tag in ("p","h1","h2","h3"):self.parts.append("\n")
 def handle_data(self,data):
  if not self.skip and data.strip():self.parts.append(data.strip())
 def text(self):return re.sub(r"\n{3,}","\n\n",re.sub(r"[ \t]+"," "," ".join(self.parts))).strip()

def fetch_context(source):
 req=urllib.request.Request(source["url"],headers={"User-Agent":"Mozilla/5.0 (compatible; 585NewsResearch/1.0)","Accept":"text/html"})
 try:
  with urllib.request.urlopen(req,timeout=12) as response:
   if "text/html" not in response.headers.get("Content-Type",""):return ""
   raw=response.read(1_000_000).decode("utf-8","replace")
  parser=ArticleText();parser.feed(raw)
  return parser.text()[:9000]
 except Exception as exc:
  print("Source page unavailable; using publisher feed excerpt:",source["url"],str(exc)[:120])
  return ""

def fallback_articles(sources):
 """Create clearly labeled, source-grounded internal digests when no AI key is configured."""
 made=[]
 now=datetime.now(timezone.utc).isoformat()
 for source in sources:
  summary=re.sub(r"\s+"," ",str(source.get("summary","")).strip())
  title=str(source.get("title","")).strip()
  publisher=str(source.get("publisher","the original publisher")).strip()
  if not title or len(summary)<35:continue
  body=("A current Rochester-area report from "+publisher+" is drawing attention to: "+title+". The publisher's available report summary says: "+summary+"\n\n"
        +"This 585 News digest is based only on the information supplied in the publisher's current report. It does not add unverified details, speculate about causes or outcomes, or present the publisher's reporting as independent 585 News eyewitness coverage.\n\n"
        +"Readers should consult the original report for the publisher's complete coverage and any updates. 585 News will refresh its Rochester news desk as new local reporting becomes available.")
  identity=source.get("url","")
  made.append({"id":hashlib.sha256(identity.encode()).hexdigest()[:16],"category":"Rochester NY","title":title[:180],"dek":summary[:400],"body":body,"sources":[{k:source.get(k,"") for k in ("publisher","title","url","published_at")}],"publisher_feed_date":source.get("published_at",""),"published_at":now,"created_at":now,"image_url":source.get("image_url",""),"writer_mode":"automated-source-digest"})
 return made

def call_gemini(sources):
 if not API_KEY:
  print("GEMINI_API_KEY is not configured. Creating labeled source-grounded digests; no AI calls made.")
  return fallback_articles(sources),None
 prepared=[]
 for i,s in enumerate(sources):
  page=fetch_context(s)
  excerpt=(page or s.get("summary") or s.get("title",""))[:8500]
  prepared.append({"source_id":i,"category":s.get("category"),"publisher":s.get("publisher"),"title":s.get("title"),"published_at":s.get("published_at"),"url":s.get("url"),"reported_text":excerpt})
 prompt="""You are the newsroom writing desk for 585 News, an independent Rochester NY digital publication.
Create one original concise news article for each supplied source. Use only facts explicitly supported by that source's supplied text. Do not invent quotes, names, numbers, causes, chronology, reactions, weather details, outcomes, or context. If the source text is too thin to support an article, omit it. Do not copy sentences; write a fresh factual summary. Preserve uncertainty and allegations as allegations. No predictions, fictional scenarios, fabricated events, or claims of independent reporting. Each article should be 250-400 words, with a factual headline, a 1-2 sentence dek, and 4-6 short paragraphs. For multi-source overlap, cite all relevant source IDs.
Also create "rochester_video_briefing": a 60-90 second anchor-style spoken script for Rochester, NY using ONLY supplied sources whose category is exactly "Rochester NY". Include a concise opening, 3-5 story items, and a sign-off. Each story item must cite its source_ids. Use natural spoken language, avoid unsupported transitions and invented facts. If no Rochester source has enough facts, set rochester_video_briefing to null. Return ONLY valid JSON with keys "articles" and "rochester_video_briefing". Shape: {"articles":[{"source_ids":[0],"title":"...","dek":"...","body":"paragraphs separated by blank lines","category":"..."}],"rochester_video_briefing":{"headline":"...","narration":"...","segments":[{"source_ids":[0],"title":"...","summary":"..."}]}}. Source IDs must refer to the supplied input.
SOURCES:
"""+json.dumps(prepared,ensure_ascii=False)
 payload={"contents":[{"parts":[{"text":prompt}]}],"generationConfig":{"temperature":0.2,"responseMimeType":"application/json","maxOutputTokens":9000}}
 data=json.dumps(payload).encode()
 req=urllib.request.Request(ENDPOINT,data=data,headers={"Content-Type":"application/json","x-goog-api-key":API_KEY},method="POST")
 try:
  with urllib.request.urlopen(req,timeout=150) as response:result=json.load(response)
 except urllib.error.HTTPError as exc:
  detail=exc.read().decode("utf-8","replace")[:1200]
  print("Gemini request failed; no article was fabricated:",exc.code,detail)
  return [],None
 except Exception as exc:
  print("Gemini request failed; keeping existing archive:",str(exc)[:500]);return [],None
 try:
  text=result["candidates"][0]["content"]["parts"][0]["text"]
  parsed=json.loads(text)
 except Exception as exc:
  print("Gemini response was not valid JSON:",str(exc)[:300]);return [],None
 made=[];now=datetime.now(timezone.utc).isoformat()
 video=parsed.get("rochester_video_briefing")
 if isinstance(video,dict) and video.get("narration") and video.get("segments"):
  segments=[]
  for seg in video.get("segments",[]):
   ids=[i for i in seg.get("source_ids",[]) if isinstance(i,int) and 0<=i<len(sources) and sources[i].get("category")=="Rochester NY"]
   if ids:
    segments.append({"title":str(seg.get("title",""))[:180],"summary":str(seg.get("summary",""))[:500],"sources":[{"publisher":sources[i].get("publisher",""),"title":sources[i].get("title",""),"url":sources[i].get("url","")} for i in ids]})
  if segments:
   payload_video={"headline":str(video.get("headline","Rochester in 60 Seconds"))[:180],"narration":str(video["narration"])[:5000],"segments":segments,"generated_at":now,"provider":"Google Gemini"}
 for item in parsed.get("articles",[]):
  ids=item.get("source_ids",[])
  ids=[i for i in ids if isinstance(i,int) and 0<=i<len(sources)]
  body=str(item.get("body","")).strip()
  title=str(item.get("title","")).strip()
  if not ids or len(body.split())<120 or not title:continue
  refs=[]
  for i in ids:
   s=sources[i]
   refs.append({k:s.get(k,"") for k in ("publisher","title","url","published_at")})
  primary=sources[ids[0]]
  category=primary.get("category","News")
  if item.get("category")!=category:
   item["category"]=category
  identity="|".join(sorted(r["url"] for r in refs))
  article_id=hashlib.sha256(identity.encode()).hexdigest()[:16]
  made.append({"id":article_id,"category":category,"title":title[:180],"dek":str(item.get("dek","")).strip()[:400],"body":body,"sources":refs,"publisher_feed_date":primary.get("published_at",""),"published_at":now,"created_at":now,"image_url":primary.get("image_url","")})
 return made,locals().get("payload_video")

def main():
 path="data/latest.json"
 with open(path,encoding="utf-8") as f:payload=json.load(f)
 sources=[s for s in payload.get("sources",[]) if s.get("category")=="Rochester NY"]
 archive=[a for a in payload.get("articles",[]) if a.get("id") and a.get("body") and a.get("category")=="Rochester NY"]
 existing_ids={a["id"] for a in archive}
 # Newest first; one Gemini request produces a small batch to conserve free quota.
 candidates=[s for s in sources if s.get("url") and s.get("title") and s.get("published_at")]
 candidates.sort(key=lambda s:s.get("published_at",""),reverse=True)
 candidates=[s for s in candidates if hashlib.sha256(s["url"].encode()).hexdigest()[:16] not in existing_ids]
 candidates=candidates[:MAX_NEW]
 generated,video_briefing=call_gemini(candidates)
 if video_briefing:payload["video_briefing"]=video_briefing
 for article in generated:
  if article["id"] not in existing_ids:
   archive.insert(0,article);existing_ids.add(article["id"])
 archive=archive[:MAX_ARCHIVE]
 # Keep the newest publisher reports at the top; insertion order alone reverses each generated batch.
 archive.sort(key=lambda a: str(a.get("publisher_feed_date") or a.get("published_at") or ""), reverse=True)
 payload["articles"]=archive
 payload["sources"]=sources
 payload["ai_generated_content"]=any(a.get("writer_mode")!="automated-source-digest" for a in archive)
 payload["article_count"]=len(archive)
 payload["article_generation"]={"provider":"Google Gemini API" if API_KEY else "Local source-digest fallback","model":MODEL,"last_attempt_at":datetime.now(timezone.utc).isoformat(),"new_articles_this_run":len(generated),"free_tier_only":True,"source_digest_fallback":not bool(API_KEY),"writer_mode":"gemini" if API_KEY else "automated-source-digest"}
 with open(path,"w",encoding="utf-8") as f:json.dump(payload,f,ensure_ascii=False,indent=2)
 print("585 News article archive:",len(archive),"; newly generated:",len(generated),"; video briefing generated:",bool(video_briefing),"; current source reports:",len(sources))
if __name__=="__main__":main()

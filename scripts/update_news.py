#!/usr/bin/env python3
"""Fetch publisher RSS/Atom feeds and publish source-attributed news links; no AI or prediction generation."""
import json,re,html,urllib.request,urllib.parse,xml.etree.ElementTree as ET
from datetime import datetime,timezone
from email.utils import parsedate_to_datetime

FEEDS={
 "Rochester NY":[
  "https://www.rochesterfirst.com/feed/",
  "https://13wham.com/news/local.rss",
  "https://www.whec.com/feed/",
  "https://www.democratandchronicle.com/rss/"
 ]
}
UA="585NewsFeedReader/1.0 (+https://jonahcorona585.github.io/the-algorithmic-drudge/)"
def clean(value):
 value=html.unescape(re.sub(r"<[^>]*>"," ",value or ""))
 return re.sub(r"\s+"," ",value).strip()
def date_value(value):
 if not value:return ""
 try:
  d=parsedate_to_datetime(value)
  if d.tzinfo is None:d=d.replace(tzinfo=timezone.utc)
  return d.astimezone(timezone.utc).isoformat()
 except Exception:
  try:return datetime.fromisoformat(value.replace("Z","+00:00")).astimezone(timezone.utc).isoformat()
  except Exception:return ""
def node_text(node,names):
 for name in names:
  found=node.find(name)
  if found is not None and found.text:return found.text.strip()
 return ""
def image_url(node):
 # Prefer publisher-supplied RSS media/enclosure images; never fabricate an image.
 candidates=[]
 for tag in ("{http://search.yahoo.com/mrss/}thumbnail","{http://search.yahoo.com/mrss/}content"):
  for element in node.findall(tag):
   url=element.attrib.get("url","")
   kind=element.attrib.get("type","").lower()
   if url and (not kind or kind.startswith("image/")):candidates.append(url)
 for element in node.findall("enclosure"):
  url=element.attrib.get("url","")
  if url and element.attrib.get("type","").lower().startswith("image/"):candidates.append(url)
 for element in node.findall("{http://www.w3.org/2005/Atom}link"):
  url=element.attrib.get("href","")
  if element.attrib.get("rel","").lower()=="enclosure" and element.attrib.get("type","").lower().startswith("image/"):candidates.append(url)
 # Some publishers put their lead image directly in RSS description/content HTML.
 for field in ("description","{http://purl.org/rss/1.0/modules/content/}encoded","{http://www.w3.org/2005/Atom}summary","{http://www.w3.org/2005/Atom}content"):
  element=node.find(field)
  if element is not None:
   raw="".join(element.itertext()) if len(element) else (element.text or "")
   match=re.search("<img[^>]+src=[\\\"']([^\\\"']+)",raw,re.I)
   if match:candidates.append(html.unescape(match.group(1)))
 for candidate in candidates:
  candidate=html.unescape(candidate.strip())
  if candidate.startswith("//"):candidate="https:"+candidate
  if candidate.startswith("https://") and not any(x in candidate.lower() for x in ("pixel","spacer","tracking")):return candidate
 return ""
def publisher(url):
 host=urllib.parse.urlparse(url).netloc.lower().removeprefix("www.")
 known={"rochesterfirst.com":"RochesterFirst","13wham.com":"13WHAM","whec.com":"News10NBC","democratandchronicle.com":"Democrat and Chronicle","npr.org":"NPR","theguardian.com":"The Guardian"}
 return next((name for domain,name in known.items() if host.endswith(domain)),host or "Publisher")
# Strict home-desk filter: national/world wire stories carried by local stations are not local news.
ROCHESTER_LOCAL_RE=re.compile(
 r"\b(rochester|monroe county|iron(de)?quoit|brighton|pittsford|penfield|henrietta|greece|webster|fairport|gates|chili|spencerport|brockport|east rochester|rush|rush[- ]henrietta|honeoye falls|victor|canandaigua|ontario county|wayne county|livingston county|genesee county|orleans county|finger lakes|meigs street|st\.? paul street|lake avenue|lake ave|east avenue|east ave|monroe avenue|monroe ave|goodman street|park avenue|university avenue|genesee street|broadway)\b",
 re.I
)
def is_rochester_local(item):
 url=(item.get("url") or "").lower()
 # WHEC's AP Top News feed is a national wire feed, not Rochester reporting.
 if "/ap-top-news/" in url or "apnews.com/" in url:return False
 path=urllib.parse.urlparse(url).path.replace("-"," ").replace("_"," ")
 text=" ".join(str(item.get(k,"")) for k in ("title","summary","dek","body"))+" "+path
 return bool(ROCHESTER_LOCAL_RE.search(text))
def fetch(url,category):
 req=urllib.request.Request(url,headers={"User-Agent":UA})
 with urllib.request.urlopen(req,timeout=15) as response:raw=response.read()
 root=ET.fromstring(raw)
 nodes=root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry")
 found=[]
 for node in nodes[:35]:
  title=node_text(node,["title","{http://www.w3.org/2005/Atom}title"])
  link=node_text(node,["link"])
  if not link:
   ln=node.find("{http://www.w3.org/2005/Atom}link")
   if ln is not None:link=ln.attrib.get("href","")
  desc=node_text(node,["description","summary","{http://www.w3.org/2005/Atom}summary","{http://search.yahoo.com/mrss/}description"])
  published=node_text(node,["pubDate","published","updated","{http://www.w3.org/2005/Atom}published"])
  if not title or not link.startswith("https://"):continue
  summary=clean(desc)
  # Keep only a short publisher-supplied feed excerpt; link readers to the complete original report.
  summary=summary[:280].rsplit(" ",1)[0] if len(summary)>280 else summary
  item={"category":category,"title":clean(title)[:240],"url":link,"publisher":publisher(link),"published_at":date_value(published),"summary":summary}
  if category=="Rochester NY" and not is_rochester_local(item):continue
  photo=image_url(node)
  if photo:item["image_url"]=photo
  found.append(item)
 return found
def main():
 articles=[];errors=[]
 for category,urls in FEEDS.items():
  for url in urls:
   try:articles.extend(fetch(url,category))
   except Exception as exc:errors.append({"category":category,"feed":url,"error":str(exc)[:180]})
 unique={}
 for item in articles:
  old=unique.get(item["url"])
  if old is None or (not old.get("summary") and item.get("summary")):unique[item["url"]]=item
 articles=list(unique.values())
 articles.sort(key=lambda x:x.get("published_at",""),reverse=True)
 # Rochester is the home desk: prioritize local reports and cap each desk to keep pages quick.
 articles=[a for a in articles if a["category"]=="Rochester NY"]
 by_category={}
 for item in articles:by_category.setdefault(item["category"],[]).append(item)
 articles=[]
 for category in FEEDS:
  items=by_category.get(category,[])
  articles.extend(items[:30 if category=="Rochester NY" else 18])
 # Preserve original 585 News articles from the previous hourly run.
 previous={}
 try:
  with open("data/latest.json",encoding="utf-8") as prior:previous=json.load(prior)
 except (OSError,ValueError):pass
 archive=[a for a in previous.get("articles",[]) if isinstance(a,dict) and a.get("body") and a.get("id") and a.get("category")=="Rochester NY" and (any(is_rochester_local(s) for s in a.get("sources",[]) if isinstance(s,dict)) if a.get("sources") else is_rochester_local(a))]
 payload={"generated_at":datetime.now(timezone.utc).isoformat(),"publisher_feed_only":False,"ai_generated_content":bool(archive),"predictions":False,"sources":articles,"articles":archive,"article_count":len(archive),"feed_errors":errors}
 with open("data/latest.json","w",encoding="utf-8") as out:json.dump(payload,out,ensure_ascii=False,indent=2)
 print("585 News: source reports:",len(articles),"; archived original articles:",len(archive),"; feed errors:",len(errors))
if __name__=="__main__":main()

#!/usr/bin/env python3
"""Fetch public RSS reporting, classify stories, and generate evidence-linked 60-minute forecasts."""
import os, json, re, time, urllib.request, urllib.error, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from collections import Counter

FEEDS = {
 "Politics": ["https://feeds.npr.org/1014/rss.xml","https://www.theguardian.com/us-news/rss"],
 "World": ["https://feeds.npr.org/1004/rss.xml","https://www.theguardian.com/world/rss"],
 "Business": ["https://feeds.npr.org/1006/rss.xml","https://feeds.a.dj.com/rss/RSSMarketsMain.xml"],
 "Technology": ["https://feeds.npr.org/1019/rss.xml","https://www.theguardian.com/technology/rss"],
 "Crime": ["https://www.theguardian.com/us-news/us-crime/rss"],
 "Entertainment": ["https://feeds.npr.org/1048/rss.xml","https://www.theguardian.com/culture/rss"],
 "Science": ["https://feeds.npr.org/1007/rss.xml","https://www.theguardian.com/science/rss"],
 "Sports": ["https://feeds.npr.org/1055/rss.xml","https://www.theguardian.com/sport/rss"],
 "New York": ["https://www.theguardian.com/us-news/new-york/rss"]
}
UA = "AlgorithmicDrudgeBot/1.0 (independent news research; contact: repository owner)"
def now(): return datetime.now(timezone.utc)
def parse_date(s):
    try:
        d=parsedate_to_datetime(s)
        return d.astimezone(timezone.utc).isoformat()
    except Exception: return now().isoformat()
def text_of(node, names):
    for name in names:
        found=node.find(name)
        if found is not None and found.text: return found.text.strip()
    return ""
def fetch_feed(url, category):
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=18) as response: raw=response.read()
    root=ET.fromstring(raw)
    items=root.findall(".//item")
    if not items:
        items=root.findall(".//{http://www.w3.org/2005/Atom}entry")
    out=[]
    for item in items[:18]:
        title=text_of(item,["title","{http://www.w3.org/2005/Atom}title"])
        link=text_of(item,["link"])
        if not link:
            linknode=item.find("{http://www.w3.org/2005/Atom}link")
            if linknode is not None: link=linknode.attrib.get("href","")
        desc=text_of(item,["description","summary","{http://www.w3.org/2005/Atom}summary"])
        desc=re.sub("<[^>]+>"," ",desc)
        desc=re.sub(r"\s+"," ",desc).strip()
        published=text_of(item,["pubDate","published","updated","{http://www.w3.org/2005/Atom}published"])
        if title and link.startswith("http"):
            out.append({"title":title[:300],"url":link,"summary":desc[:600],"source":urllib.request.urlparse(link).netloc if hasattr(urllib.request,"urlparse") else link.split("/")[2],"published_at":parse_date(published),"category":category})
    return out

def call_ai(stories):
    key=os.getenv("OPENAI_API_KEY")
    if not key: return [], "AI forecast engine awaiting OPENAI_API_KEY secret."
    prompt = """You are a cautious news forecasting desk. Based ONLY on the supplied recent reporting, propose up to 6 distinct events that plausibly could become news within the next 60 minutes. Do not claim certainty, invent sources, or merely rewrite an existing headline. Prefer concrete, falsifiable developments (scheduled vote/result/release, likely official response, market reaction, developing incident update). If evidence is too weak, return fewer forecasts or none. Confidence must be a calibrated probability from 0 to 100, not rhetorical certainty. Each forecast must cite 1-3 source URLs copied exactly from input. Output JSON only: {forecasts:[{headline,category,rationale,confidence,sources:[{title,url}]}],signal:"one sentence"}."""
    payload={"model":os.getenv("OPENAI_MODEL","gpt-4o-mini"),"temperature":0.2,"response_format":{"type":"json_object"},"messages":[{"role":"system","content":prompt},{"role":"user","content":json.dumps(stories[:55],ensure_ascii=False)}]}
    req=urllib.request.Request("https://api.openai.com/v1/chat/completions",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json","User-Agent":UA})
    with urllib.request.urlopen(req,timeout=60) as response: result=json.loads(response.read())
    content=result["choices"][0]["message"]["content"]
    parsed=json.loads(content)
    forecasts=[]
    for f in parsed.get("forecasts",[])[:6]:
        urls={s["url"] for s in stories}
        sources=[s for s in f.get("sources",[]) if s.get("url") in urls][:3]
        if not f.get("headline") or not sources: continue
        forecasts.append({"headline":str(f["headline"])[:240],"category":str(f.get("category","General"))[:40],"rationale":str(f.get("rationale",""))[:650],"confidence":max(1,min(99,int(f.get("confidence",35)))),"sources":sources,"target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat()})
    return forecasts,str(parsed.get("signal","Monitoring developing stories."))[:300]

def main():
    stories=[]; failures=[]
    for category, urls in FEEDS.items():
        for url in urls:
            try: stories.extend(fetch_feed(url,category))
            except Exception as e: failures.append(url+" — "+str(e)[:120])
    unique={}
    for s in stories: unique[s["url"]]=s
    stories=list(unique.values())
    stories.sort(key=lambda x:x["published_at"],reverse=True)
    stories=stories[:100]
    try: forecasts,signal=call_ai(stories)
    except Exception as e:
        forecasts=[];signal="Forecast generation unavailable; current reporting remains available."
        failures.append("AI forecast: "+str(e)[:300])
    payload={"generated_at":now().isoformat(),"forecast_window":"NEXT 60 MINUTES","signal":signal,"news":stories,"forecasts":forecasts,"feed_count":len(FEEDS),"story_count":len(stories),"forecast_engine":"enabled" if os.getenv("OPENAI_API_KEY") else "awaiting_api_key","errors":failures[:12]}
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f: json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Published snapshot:",len(stories),"stories;",len(forecasts),"forecasts;",len(failures),"feed errors")
if __name__=="__main__": main()
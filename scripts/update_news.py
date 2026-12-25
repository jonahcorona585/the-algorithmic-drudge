#!/usr/bin/env python3
"""Research public reporting privately and publish original AI forecast articles only."""
import os, json, re, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
FEEDS = {
 "Politics": ["https://feeds.npr.org/1014/rss.xml","https://www.theguardian.com/us-news/rss"],
 "World": ["https://feeds.npr.org/1004/rss.xml","https://www.theguardian.com/world/rss"],
 "Business": ["https://feeds.npr.org/1006/rss.xml","https://feeds.a.dj.com/rss/RSSMarketsMain.xml"],
 "Technology": ["https://feeds.npr.org/1019/rss.xml","https://www.theguardian.com/technology/rss"],
 "Crime": ["https://www.theguardian.com/us-news/us-crime/rss"],
 "Entertainment": ["https://feeds.npr.org/1048/rss.xml","https://www.theguardian.com/culture/rss"],
 "Science": ["https://feeds.npr.org/1007/rss.xml","https://www.theguardian.com/science/rss"],
 "Sports": ["https://feeds.npr.org/1055/rss.xml","https://www.theguardian.com/sport/rss"],
 "New York": ["https://www.theguardian.com/us-news/new-york/rss"],
 "Rochester NY": ["https://www.rochesterfirst.com/feed/"]}
UA="TheGrudgeReportResearch/2.0 (research inputs; original forecast publication)"
def now(): return datetime.now(timezone.utc)
def parse_date(s):
    try: return parsedate_to_datetime(s).astimezone(timezone.utc).isoformat()
    except Exception: return now().isoformat()
def text_of(node,names):
    for name in names:
        found=node.find(name)
        if found is not None and found.text: return found.text.strip()
    return ""
def fetch_feed(url,category):
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=18) as response: raw=response.read()
    root=ET.fromstring(raw); items=root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry"); out=[]
    for item in items[:18]:
        title=text_of(item,["title","{http://www.w3.org/2005/Atom}title"]); link=text_of(item,["link"])
        if not link:
            node=item.find("{http://www.w3.org/2005/Atom}link")
            if node is not None: link=node.attrib.get("href","")
        desc=text_of(item,["description","summary","{http://www.w3.org/2005/Atom}summary"])
        desc=re.sub(r"<[^>]+>"," ",desc); desc=re.sub(r"\s+"," ",desc).strip()
        published=text_of(item,["pubDate","published","updated","{http://www.w3.org/2005/Atom}published"])
        if title and link.startswith("http"):
            out.append({"title":title[:300],"url":link,"summary":desc[:600],"source":urllib.parse.urlparse(link).netloc,"published_at":parse_date(published),"category":category})
    return out
def call_ai(stories):
    key=os.getenv("OPENAI_API_KEY")
    if not key: return [],"Forecast desk awaiting AI key. Research feeds are private inputs; no source articles are published."
    system="""You are the editorial intelligence desk of THE GRUDGE REPORT, an original predictive-news publication. Supplied reporting is PRIVATE RESEARCH INPUT ONLY. Use it to study historical patterns, prior developments, timelines, and current signals. Never reproduce or paraphrase any source headline, article, or reporting as a published item. The public site must contain only forward-looking AI predictions. Do not include source names, links, citations, or URLs in the article text or output.
Analyze combined signals and identify up to 6 specific, falsifiable developments plausibly likely in the NEXT 60 MINUTES. Give Rochester NY local reporting its own distinct forecast when Rochester-specific inputs support one. Label its category exactly "Rochester NY". Prefer events with concrete causal evidence and a credible near-term trigger. Do not manufacture breaking events, quotes, named sources, statistics, official decisions, or details absent from input. If evidence is weak, return fewer articles or none.
For each forecast, write an original newsroom-style forecast article of 180-300 words. It must be explicitly forward-looking and conditional, not falsely report the predicted event has happened. Distinguish observed facts from inference. Explain what may happen, why now, what signals support it, what could prevent it, and what readers should watch next. No quotes. Do not simply rephrase a source headline. Include an original future-facing prediction headline, one-sentence dek, article body, category, and confidence 1-99. Headlines must describe a possible future development, never restate an actual event or existing news headline. Do not output sources, source titles, citations, or URLs. Confidence is an editorial estimate, not a statistically validated probability.
Output valid JSON only: {"forecasts":[{"headline":"...","dek":"...","article":"...","category":"...","confidence":50,"sources":[{"title":"...","url":"..."}]}],"signal":"one sentence"}."""
    payload={"model":os.getenv("OPENAI_MODEL","gpt-4o-mini"),"temperature":0.35,"response_format":{"type":"json_object"},"messages":[{"role":"system","content":system},{"role":"user","content":json.dumps(stories[:65],ensure_ascii=False)}]}
    req=urllib.request.Request("https://api.openai.com/v1/chat/completions",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json","User-Agent":UA})
    with urllib.request.urlopen(req,timeout=75) as response: result=json.loads(response.read())
    parsed=json.loads(result["choices"][0]["message"]["content"]); forecasts=[]
    for f in parsed.get("forecasts",[])[:6]:
        headline=str(f.get("headline","")).strip(); article=str(f.get("article","")).strip(); dek=str(f.get("dek","")).strip()
        if not headline or len(article)<500: continue
        forecasts.append({"headline":headline[:240],"dek":dek[:400],"article":article[:5000],"category":str(f.get("category","General"))[:40],"confidence":max(1,min(99,int(f.get("confidence",35)))),"target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat(),"label":"AI FORECAST — NOT CONFIRMED NEWS"})
    return forecasts,str(parsed.get("signal","Monitoring developing signals."))[:300]
def main():
    research=[]; failures=[]
    for category,urls in FEEDS.items():
        for url in urls:
            try: research.extend(fetch_feed(url,category))
            except Exception as e: failures.append(url+" — "+str(e)[:120])
    unique={s["url"]:s for s in research}; research=sorted(unique.values(),key=lambda x:x["published_at"],reverse=True)[:100]
    try: forecasts,signal=call_ai(research)
    except Exception as e:
        forecasts=[]; signal="AI forecast generation failed; no articles were published."; failures.append("AI forecast: "+str(e)[:300])
    payload={"generated_at":now().isoformat(),"forecast_window":"NEXT 60 MINUTES","signal":signal,"forecasts":forecasts,"forecast_engine":"enabled" if os.getenv("OPENAI_API_KEY") else "awaiting_api_key","errors":failures[:12]}
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f: json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Research inputs:",len(research),"; original forecast articles:",len(forecasts),"; feed errors:",len(failures))
if __name__=="__main__": main()

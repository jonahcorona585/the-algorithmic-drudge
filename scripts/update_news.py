#!/usr/bin/env python3
"""Research public reporting privately and publish original AI forecast articles only."""
import os, json, re, base64, csv, math, statistics, urllib.request, urllib.parse, xml.etree.ElementTree as ET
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
    key=(os.getenv("OPENAI_API_KEY") or "").strip()
    if not key: return [],"Forecast desk awaiting AI key. Research feeds are private inputs; no source articles are published."
    if key.startswith(("http://","https://")):
        raise ValueError("OPENAI_API_KEY contains a URL, not an API key; update the GitHub Actions repository secret.")
    if not key.startswith("sk-"):
        raise ValueError("OPENAI_API_KEY has an unexpected format; check the GitHub Actions repository secret.")
    system="""You are the editorial intelligence desk of THE GRUDGE REPORT, an original predictive-news publication. Supplied reporting is PRIVATE RESEARCH INPUT ONLY. Use it to study historical patterns, prior developments, timelines, and current signals. Never reproduce or paraphrase any source headline, article, or reporting as a published item. The public site must contain only forward-looking AI predictions. Do not include source names, links, citations, or URLs in the article text or output.
Analyze combined signals and identify up to 10 specific, falsifiable developments plausibly likely in the NEXT 60 MINUTES. Aim for one distinct forecast in EACH supported section: Politics, World, Business, Technology, Crime, Entertainment, Science, Sports, New York, and Rochester NY. Only write a section forecast when evidence is strong enough; never pad weak sections. Give Rochester NY local reporting its own distinct forecast when Rochester-specific inputs support one. Label its category exactly "Rochester NY". Prefer events with concrete causal evidence and a credible near-term trigger. Do not manufacture breaking events, quotes, named sources, statistics, official decisions, or details absent from input. If evidence is weak, return fewer articles or none.
For each forecast, write an original newsroom-style forecast article of 180-300 words. Also provide an image_prompt for a bespoke editorial illustration representing the forecast, with no text, logos, watermarks, or depiction of a real person. It must be explicitly forward-looking and conditional, not falsely report the predicted event has happened. Distinguish observed facts from inference. Explain what may happen, why now, what signals support it, what could prevent it, and what readers should watch next. No quotes. Do not simply rephrase a source headline. Include an original future-facing prediction headline, one-sentence dek, article body, category, and confidence 1-99. Headlines must describe a possible future development, never restate an actual event or existing news headline. Do not output sources, source titles, citations, or URLs. Confidence is an editorial estimate, not a statistically validated probability.
Output valid JSON only: {"forecasts":[{"headline":"...","dek":"...","article":"...","category":"...","confidence":50,"image_prompt":"..."}],"signal":"one sentence"}."""
    payload={"model":os.getenv("OPENAI_MODEL","gpt-4o-mini"),"temperature":0.35,"response_format":{"type":"json_object"},"messages":[{"role":"system","content":system},{"role":"user","content":json.dumps(stories[:65],ensure_ascii=False)}]}
    req=urllib.request.Request("https://api.openai.com/v1/chat/completions",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json","User-Agent":UA})
    with urllib.request.urlopen(req,timeout=75) as response: result=json.loads(response.read())
    parsed=json.loads(result["choices"][0]["message"]["content"]); forecasts=[]
    seen_categories=set()
    for f in parsed.get("forecasts",[])[:10]:
        headline=str(f.get("headline","")).strip(); article=str(f.get("article","")).strip(); dek=str(f.get("dek","")).strip()
        category=str(f.get("category","General"))[:40]
        if not headline or len(article)<500 or category in seen_categories: continue
        seen_categories.add(category)
        forecasts.append({"headline":headline[:240],"dek":dek[:400],"article":article[:5000],"category":category,"confidence":max(1,min(99,int(f.get("confidence",35)))),"target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat(),"label":"AI FORECAST — NOT CONFIRMED NEWS","image_prompt":str(f.get("image_prompt",""))[:900]})
    return forecasts,str(parsed.get("signal","Monitoring developing signals."))[:300]
def generate_article_image(forecast):
    """Generate one editorial image per article only after an explicit repository-variable opt-in."""
    if os.getenv("ENABLE_AI_IMAGES","").lower() != "true" or not os.getenv("OPENAI_API_KEY"):
        return ""
    prompt=forecast.get("image_prompt","").strip()
    if not prompt: return ""
    slug=re.sub(r"[^a-z0-9]+","-",forecast.get("headline","forecast").lower()).strip("-")[:65] or "forecast"
    os.makedirs("assets/generated",exist_ok=True)
    path=f"assets/generated/{slug}.png"
    payload={"model":"gpt-image-1","prompt":"Create a polished, original editorial illustration for a predictive-news article. Depict a plausible future scenario, not a claim that it has happened. "+prompt,"size":"1024x1024","quality":"low"}
    req=urllib.request.Request("https://api.openai.com/v1/images/generations",data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+os.getenv("OPENAI_API_KEY"),"Content-Type":"application/json","User-Agent":UA})
    with urllib.request.urlopen(req,timeout=120) as response: result=json.loads(response.read())
    image_data=result.get("data",[{}])[0].get("b64_json","")
    if not image_data: return ""
    with open(path,"wb") as image_file: image_file.write(base64.b64decode(image_data))
    return path

STOCK_UNIVERSE = {
 "AAPL": "Apple", "MSFT": "Microsoft", "NVDA": "NVIDIA", "AMZN": "Amazon",
 "GOOGL": "Alphabet", "META": "Meta Platforms", "TSLA": "Tesla",
 "JPM": "JPMorgan Chase", "XOM": "Exxon Mobil", "SPY": "SPDR S&P 500 ETF",
 "QQQ": "Invesco QQQ Trust"
}
def fetch_stock_projections():
    """Build transparent, volatility-banded estimates from Stooq daily closes."""
    forecasts=[]; failures=[]; latest_date=""
    for symbol,name in STOCK_UNIVERSE.items():
        try:
            stooq_symbol=symbol.lower()+".us"
            url="https://stooq.com/q/d/l/?"+urllib.parse.urlencode({"s":stooq_symbol,"i":"d"})
            req=urllib.request.Request(url,headers={"User-Agent":UA})
            with urllib.request.urlopen(req,timeout=14) as response:
                rows=list(csv.DictReader(response.read().decode("utf-8","replace").splitlines()))
            prices=[]
            for row in rows:
                try:
                    close=float(row.get("Close",""))
                    date=row.get("Date","")
                    if close>0 and date: prices.append((date,close))
                except (TypeError,ValueError): continue
            prices=sorted(prices,key=lambda x:x[0])[-126:]
            if len(prices)<61:
                raise ValueError("insufficient daily history")
            closes=[p[1] for p in prices]
            returns=[math.log(closes[i]/closes[i-1]) for i in range(1,len(closes))]
            r20=statistics.mean(returns[-20:])
            r60=statistics.mean(returns[-60:])
            r120=statistics.mean(returns[-120:]) if len(returns)>=120 else r60
            # Blend several horizons, then dampen and cap the drift to avoid extrapolating spikes.
            drift=max(-0.012,min(0.012,(0.50*r20+0.30*r60+0.20*r120)*0.45))
            volatility=max(0.002,statistics.stdev(returns[-20:]))
            latest=closes[-1]; price_date=prices[-1][0]
            horizons=[("1d",1),("1w",5),("1m",21)]
            item={"symbol":symbol,"name":name,"latest_close":round(latest,2),"price_date":price_date}
            for label,sessions in horizons:
                projected=latest*math.exp(drift*sessions)
                spread=volatility*math.sqrt(sessions)
                item["projected_"+label]=round(projected,2)
                item["change_"+label+"_pct"]=round((projected/latest-1)*100,2)
                item["low_"+label]=round(projected*math.exp(-spread),2)
                item["high_"+label]=round(projected*math.exp(spread),2)
            signs=[1 if x>0 else -1 if x<0 else 0 for x in (r20,r60,r120)]
            if all(x>0 for x in signs) or all(x<0 for x in signs): trend="ALIGNED"
            elif signs[0]==signs[1] or signs[1]==signs[2]: trend="MIXED"
            else: trend="CONFLICTING"
            item["trend_signal"]=trend
            forecasts.append(item)
            latest_date=max(latest_date,price_date)
        except Exception as e:
            failures.append(symbol+": "+str(e)[:120])
    return forecasts,latest_date,failures

def main():
    research=[]; failures=[]
    for category,urls in FEEDS.items():
        for url in urls:
            try: research.extend(fetch_feed(url,category))
            except Exception as e: failures.append(url+" — "+str(e)[:120])
    unique={s["url"]:s for s in research}; research=sorted(unique.values(),key=lambda x:x["published_at"],reverse=True)[:100]
    engine_state="enabled" if os.getenv("OPENAI_API_KEY") else "awaiting_api_key"
    if not research:
        forecasts=[]; signal="No research inputs were available; no forecast articles were generated."
        engine_state="no_research"
    else:
        try: forecasts,signal=call_ai(research)
        except Exception as e:
            forecasts=[]; signal="AI forecast generation failed; no articles were published."
            engine_state="error"
            detail=f"{type(e).__name__}: {str(e)[:900]}"
            print("AI FORECAST ERROR:", detail)
            if hasattr(e, "read"):
                try: print("AI ERROR RESPONSE:", e.read().decode("utf-8", "replace")[:1800])
                except Exception: pass
            failures.append("AI forecast: "+detail)
    if engine_state=="awaiting_api_key":
        signal="Research feeds checked; AI forecast publication is not configured."
    if forecasts and os.getenv("ENABLE_AI_IMAGES","").lower()=="true":
        for forecast in forecasts:
            try: forecast["image"]=generate_article_image(forecast)
            except Exception as e: print("Article image generation skipped:",str(e)[:180])
    stock_forecasts,stock_data_as_of,stock_failures=fetch_stock_projections()
    print("Stock projections:",len(stock_forecasts),"; market-data errors:",len(stock_failures))
    payload={"generated_at":now().isoformat(),"forecast_window":"NEXT 60 MINUTES","signal":signal,"forecasts":forecasts,"forecast_engine":engine_state,"stock_forecasts":stock_forecasts,"stock_data_as_of":stock_data_as_of,"stock_model":"Blended 20/60/120-session log-return drift with volatility-adjusted illustrative ranges; not investment advice."}
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f: json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Research inputs:",len(research),"; original forecast articles:",len(forecasts),"; feed errors:",len(failures))
if __name__=="__main__": main()

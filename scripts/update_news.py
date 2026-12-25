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
 "Crime": ["https://www.theguardian.com/us-news/us-crime/rss","https://news.google.com/rss/search?q=US+crime+investigation+court+public+safety&hl=en-US&gl=US&ceid=US:en","https://news.google.com/rss/search?q=Rochester+New+York+crime+police+court&hl=en-US&gl=US&ceid=US:en"],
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
    with urllib.request.urlopen(req,timeout=8) as response: raw=response.read()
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
STOPWORDS=set("""about after again against all also among another any are around back been before being between both business could during each few from further have having here into just more most much must near only other over same should since some such than that their them then there these they this those through under until very what when where which while with would your will says said report reports reported according today yesterday tomorrow latest update updates new news may might could would likely expected forecast officials official people group groups company companies market markets city county state local national world""".split())
def extract_themes(stories, category):
    counts={}
    for story in stories:
        if story.get("category") != category: continue
        text=story.get("title","").lower()
        words=re.findall(r"[a-z][a-z'-]{3,}",text)
        for word in words:
            if word not in STOPWORDS and not word.isdigit():
                counts[word]=counts.get(word,0)+1
    return [w for w,n in sorted(counts.items(),key=lambda x:(-x[1],x[0])) if n>=1][:5]
def local_forecast(stories):
    """Create transparent, template-based conditional outlooks without paid model calls."""
    category_guides={
      "Politics":("public policy and government decisions","the next round of statements, procedural steps, or stakeholder responses","a change in public messaging or a clarification of the process"),
      "World":("international developments and diplomatic pressure","additional public positioning, coordination, or cautious diplomatic signals","whether the parties move toward talks or reinforce existing positions"),
      "Business":("business conditions and market sentiment","fresh commentary, revised expectations, or a measured response from companies and investors","whether new information changes near-term expectations"),
      "Technology":("technology adoption, product development, and regulation","further product detail, industry reaction, or a response from regulators","whether practical constraints slow the next step"),
      "Crime":("public-safety developments and investigative processes","a procedural update, a request for information, or additional public-safety guidance","whether authorities provide verified new information"),
      "Entertainment":("entertainment releases, audience response, and industry activity","additional promotion, scheduling detail, or reaction from audiences and industry participants","whether attention builds or shifts to another release"),
      "Science":("scientific research and the path from findings to practical use","expert interpretation, follow-up analysis, or a clearer explanation of limitations","whether independent evidence supports the initial interpretation"),
      "Sports":("competition, team decisions, and player availability","a lineup or availability clarification, tactical adjustment, or reaction to recent performance","whether confirmed participation changes the competitive outlook"),
      "New York":("New York public policy, services, and regional developments","a local response, procedural clarification, or additional public guidance","whether the next update changes the expected regional impact"),
      "Rochester NY":("Rochester-area services, community decisions, and local activity","a municipal or community response, practical clarification, or further local planning","whether residents receive a concrete next step or timeline")
    }
    output=[]
    for category,(domain,likely,watch) in category_guides.items():
        themes=extract_themes(stories,category)
        if not themes: continue
        theme=", ".join(themes[:3])
        # Keep the wording abstract: source headlines and summaries remain private research only.
        headline=f"What may come next for {theme.title()} in {category}"
        dek=f"A pattern-based outlook on {domain.lower()}, using private research signals rather than republishing current news."
        article=(
          f"The next hour may bring another incremental development in {domain}. "
          f"Recent private research inputs contain recurring discussion around {theme}, but those inputs are not confirmation that any particular event has occurred or will occur. "
          f"The most defensible near-term possibility is {likely}. That could take the form of a clarification, a response, or a small procedural step rather than a dramatic breakthrough.\n\n"
          f"The pattern behind this outlook is cautious: when attention clusters around a small set of related themes, the next visible movement is often an explanation of what happens next. "
          f"That is a general historical tendency, not a measured probability for this specific situation. The available feed sample may be incomplete, delayed, or weighted toward developments receiving unusually high coverage. "
          f"It cannot establish private intentions, verify an unpublished decision, or prove that a new announcement is imminent.\n\n"
          f"The key signal to watch is {watch}. If no new information appears, the most likely outcome may simply be continued discussion with no meaningful change during this forecast window. "
          f"Contrary evidence, a lack of follow-through, or an unexpected outside event could quickly make this outlook irrelevant. "
          f"This is a rules-based editorial scenario generated from recurring research themes, not a claim of breaking news and not a statistically validated prediction."
        )
        output.append({
          "headline":headline[:240],"dek":dek[:400],"article":article,
          "category":category,"confidence":28 if len(themes)<3 else 34,
          "target_time":(now()+timedelta(minutes=60)).isoformat(),
          "created_at":now().isoformat(),
          "label":"ALGORITHMIC FORECAST — NOT CONFIRMED NEWS"
        })
    return output,"Local pattern engine reviewed private research themes; forecasts are conditional scenarios, not confirmed events."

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
            with urllib.request.urlopen(req,timeout=7) as response:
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
    engine_state="local_pattern_engine"
    if not research:
        forecasts=[]; signal="No research inputs were available; no forecast articles were generated."
        engine_state="no_research"
    else:
        try: forecasts,signal=local_forecast(research)
        except Exception as e:
            forecasts=[]; signal="AI forecast generation failed; no articles were published."
            engine_state="local_engine_error"
            detail=f"{type(e).__name__}: {str(e)[:900]}"
            print("AI FORECAST ERROR:", detail)
            if hasattr(e, "read"):
                try: print("AI ERROR RESPONSE:", e.read().decode("utf-8", "replace")[:1800])
                except Exception: pass
            failures.append("AI forecast: "+detail)
    
    stock_forecasts,stock_data_as_of,stock_failures=fetch_stock_projections()
    print("Stock projections:",len(stock_forecasts),"; market-data errors:",len(stock_failures))
    payload={"generated_at":now().isoformat(),"forecast_window":"NEXT 60 MINUTES","forecast_engine_note":"Free local rules-based pattern engine; not a generative AI model.","signal":signal,"forecasts":forecasts,"forecast_engine":engine_state,"stock_forecasts":stock_forecasts,"stock_data_as_of":stock_data_as_of,"stock_model":"Blended 20/60/120-session log-return drift with volatility-adjusted illustrative ranges; not investment advice."}
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f: json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Research inputs:",len(research),"; original forecast articles:",len(forecasts),"; feed errors:",len(failures))
if __name__=="__main__": main()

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
    """Write varied, narrative-led forecast features from private research themes."""
    import hashlib
    category_lenses={
      "Politics":("the machinery of government","a small procedural detail","the public argument may get louder while the actual decision moves slowly","the people who have to turn a promise into policy"),
      "World":("the diplomatic chessboard","a carefully chosen phrase","the public posture may harden even as quieter channels stay open","the gap between what leaders say and what negotiators can deliver"),
      "Business":("the mood inside boardrooms and trading floors","one number that refuses to stay in the background","confidence can turn before the underlying business does","the difference between a compelling story and a durable business shift"),
      "Technology":("the race to make new technology useful","a feature or limitation hiding in plain sight","the launch excitement may give way to harder questions about adoption","the distance between a clever demonstration and something people rely on"),
      "Crime":("the painstaking work of public safety and investigation","a detail that still needs to be established","the next meaningful development may be procedural rather than dramatic","the importance of verified information over online speculation"),
      "Entertainment":("the unpredictable business of keeping an audience interested","a creative choice that starts a much bigger conversation","attention may move from the announcement to the audience response","the difference between a loud opening and lasting cultural impact"),
      "Science":("the long road from a promising result to a useful discovery","a limitation that deserves as much attention as the headline finding","the next step may be replication, not a victory lap","the patient work required to turn an intriguing result into reliable knowledge"),
      "Sports":("the chess match beneath the scoreboard","a matchup or availability question","one adjustment could matter more than the pregame noise","the difference between a promising setup and execution under pressure"),
      "New York":("the everyday machinery of a city and state","a practical detail residents will notice first","the next development may arrive through a service, schedule, or local decision","how a broad policy becomes something people actually experience"),
      "Rochester NY":("the small decisions that shape a community","a practical detail close to home","the next clue may come from a local service or neighborhood response","what a citywide discussion means on an ordinary street")
    }
    headline_patterns=[
      "The detail that could change the {theme} conversation",
      "Why {theme} may be heading for an unexpected turn",
      "The overlooked question hanging over {theme}",
      "A new pressure point is emerging around {theme}",
      "The next chapter of {theme} could look very different",
      "What happens if the {theme} debate takes a sharper turn?"
    ]
    hook_patterns=[
      "The most consequential turn is not always the loudest one. In {category}, the small detail can end up moving the larger story.",
      "Every big story has a second story running underneath it. In {category}, that quieter layer may soon become the one worth watching.",
      "There is a point in every unfolding story when the familiar script stops being useful. {category} may be approaching one of those moments.",
      "The obvious outcome is not always the interesting one. A less predictable path is beginning to take shape in {category}.",
      "Sometimes the next chapter begins with a question nobody was asking yesterday. That is the intriguing possibility now facing {category}."
    ]
    output=[]
    hour=now().strftime("%Y-%m-%d-%H")
    for category,(domain,detail,scenario,tension) in category_lenses.items():
        themes=extract_themes(stories,category)
        if not themes: continue
        theme=", ".join(themes[:3])
        seed=int(hashlib.sha256((category+theme+hour).encode()).hexdigest()[:8],16)
        headline=headline_patterns[seed%len(headline_patterns)].format(theme=theme.title())
        hook=hook_patterns[(seed//7)%len(hook_patterns)].format(category=category)
        angle=detail[0].upper()+detail[1:]
        article=(
          f"{hook} The conversation around {theme} offers a useful starting point, but the more revealing question is what happens after the first reaction fades. "
          f"The story may turn on {detail}, not simply on who gets the last word.\n\n"
          f"One plausible path is that {scenario}. That would shift attention toward {tension}. It is a scenario, not a scheduled event: the available research themes point to areas of attention, not a guaranteed announcement or outcome. "
          f"If the next development is modest, it could still matter by clarifying who has the next move, what remains unresolved, and which assumptions no longer hold.\n\n"
          f"{angle}. That is where the story could become more interesting. A public response might settle one question while opening another; a practical constraint could outweigh a bold promise; or an unexpected voice could redirect the discussion entirely. "
          f"The strongest version of this story is not necessarily the most dramatic one, but the one that changes how people understand the issue.\n\n"
          f"For now, the useful signals are follow-through, specifics, and evidence that changes the balance of the conversation. If those signals fail to appear, the apparent momentum may evaporate. "
          f"If they do, a development that first looked routine could become the detail everyone returns to."
        )
        output.append({
          "headline":headline[:240],
          "dek":f"An unexpected angle on {domain}, and the detail that could shape its next chapter.",
          "article":article,
          "category":category,
          "confidence":28 if len(themes)<3 else 34,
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

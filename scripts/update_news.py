#!/usr/bin/env python3
"""Research public reporting privately and publish original AI forecast articles only."""
import os, json, re, base64, csv, math, statistics, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
FEEDS = {
 "Politics": "(\"election\" OR \"Congress\" OR \"White House\" OR \"public policy\" OR \"Supreme Court\")",
 "World": "(\"international relations\" OR \"diplomacy\" OR \"conflict\" OR \"trade agreement\" OR \"United Nations\")",
 "Business": "(\"corporate earnings\" OR \"consumer spending\" OR \"inflation\" OR \"jobs report\" OR \"business investment\")",
 "Technology": "(\"artificial intelligence\" OR \"cybersecurity\" OR \"semiconductor\" OR \"technology regulation\" OR \"software\")",
 "Crime": "(\"criminal investigation\" OR \"public safety\" OR \"court ruling\" OR \"law enforcement\" OR \"crime prevention\")",
 "Entertainment": "(\"film industry\" OR \"television\" OR \"music industry\" OR \"streaming\" OR \"celebrity\")",
 "Science": "(\"scientific research\" OR \"climate science\" OR \"space exploration\" OR \"medical research\" OR \"discovery\")",
 "Sports": "(\"professional sports\" OR \"college sports\" OR \"team performance\" OR \"player injury\" OR \"league\")",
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
GDELT_QUERIES = {
 "Politics": "(\"election\" OR \"Congress\" OR \"White House\" OR \"public policy\" OR \"Supreme Court\")",
 "World": "(\"international relations\" OR \"diplomacy\" OR \"conflict\" OR \"trade agreement\" OR \"United Nations\")",
 "Business": "(\"corporate earnings\" OR \"consumer spending\" OR \"inflation\" OR \"jobs report\" OR \"business investment\")",
 "Technology": "(\"artificial intelligence\" OR \"cybersecurity\" OR \"semiconductor\" OR \"technology regulation\" OR \"software\")",
 "Crime": "(\"criminal investigation\" OR \"public safety\" OR \"court ruling\" OR \"law enforcement\" OR \"crime prevention\")",
 "Entertainment": "(\"film industry\" OR \"television\" OR \"music industry\" OR \"streaming\" OR \"celebrity\")",
 "Science": "(\"scientific research\" OR \"climate science\" OR \"space exploration\" OR \"medical research\" OR \"discovery\")",
 "Sports": "(\"professional sports\" OR \"college sports\" OR \"team performance\" OR \"player injury\" OR \"league\")",
 "New York": '"New York" AND (government OR transit OR housing OR education OR economy OR infrastructure)',
 "Rochester NY": '"Rochester New York" AND (city OR county OR schools OR business OR public safety OR development)'
}
def fetch_gdelt(category):
    """Retrieve a rolling 90-day sample of past reporting for category-level pattern research."""
    query=GDELT_QUERIES[category]
    params={"query":query,"mode":"ArtList","format":"json","maxrecords":"250","timespan":"3m","sort":"datedesc"}
    # GDELT asks clients to leave at least five seconds between requests.
    time.sleep(8.5)
    url="https://api.gdeltproject.org/api/v2/doc/doc?"+urllib.parse.urlencode(params)
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=25) as response:
        raw=response.read().decode("utf-8","replace")
    try: data=json.loads(raw)
    except json.JSONDecodeError:
        raise RuntimeError("GDELT returned a non-JSON response: "+raw[:220])
    out=[]
    for item in data.get("articles",[]):
        title=(item.get("title") or "").strip()
        link=(item.get("url") or "").strip()
        if not title or not link.startswith("http"): continue
        seen=item.get("seendate") or ""
        try:
            published=datetime.strptime(seen,"%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc).isoformat()
        except Exception: published=now().isoformat()
        out.append({"title":title[:300],"url":link,"summary":"","source":item.get("domain",""),"published_at":published,"category":category,"research_window":"90 days","research_provider":"GDELT"})
    return out

STOPWORDS=set("""about after again against all also among another any are around back been before being between both business could during each few from further have having here into just more most much must near only other over same should since some such than that their them then there these they this those through under until very what when where which while with would your will says said report reports reported according today yesterday tomorrow latest update updates new news may might could would likely expected forecast officials official people group groups company companies market markets city county state local national world read reading affiliate agree access finds months chronicle continue says told says including amid via first second third fourth fifth sixth seventh eighth ninth tenth """.split())
def clean_theme(title,category):
    words=re.findall(r"[A-Za-z][A-Za-z'-]{3,}",title)
    chosen=[]
    for word in words:
        w=word.lower()
        if w in STOPWORDS or w in chosen or len(w)<4: continue
        if w.isdigit(): continue
        chosen.append(w)
    return " ".join(chosen[:4]) or category.lower()+" developments"
def select_research_angles(stories,category):
    items=[s for s in stories if s.get("category")==category]
    items=sorted(items,key=lambda x:x.get("published_at",""),reverse=True)
    selected=[]; seen=set()
    for story in items:
        theme=clean_theme(story.get("title",""),category)
        key=tuple(theme.split()[:2])
        if key in seen: continue
        seen.add(key); selected.append((story,theme))
        if len(selected)>=10: break
    if len(selected)<10 and items:
        for idx,story in enumerate(items):
            theme=clean_theme(story.get("title",""),category)
            candidate=(story,theme)
            if candidate not in selected:
                selected.append(candidate)
            if len(selected)>=10: break
    return selected,len(items)

def local_forecast(stories):
    """Create ten distinct narrative-led forecast features per category from historical research."""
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
    headlines=[
      "The detail that could change {theme}",
      "Why {theme} may be heading for an unexpected turn",
      "The overlooked question hanging over {theme}",
      "A new pressure point is emerging around {theme}",
      "The next chapter of {theme} could look very different",
      "What happens if {theme} takes a sharper turn?",
      "The quiet shift that could reshape {theme}",
      "A surprising test may be coming for {theme}",
      "The bigger story hiding inside {theme}",
      "Where {theme} could go from here"
    ]
    openings=[
      "The most consequential turn is not always the loudest one. In {category}, the small detail can end up moving the larger story.",
      "Every big story has a second story running underneath it. In {category}, that quieter layer may soon become the one worth watching.",
      "There is a point in every unfolding story when the familiar script stops being useful. {category} may be approaching one of those moments.",
      "The obvious outcome is not always the interesting one. A less predictable path is beginning to take shape in {category}.",
      "Sometimes the next chapter begins with a question nobody was asking yesterday. That is the intriguing possibility now facing {category}."
    ]
    turns=[
      "The first possibility is a measured continuation: familiar positions remain in place, but a practical decision begins to narrow the choices.",
      "A second path is less comfortable. An unexpected response could expose a weak assumption and force the main players to change course.",
      "There is also a quieter outcome: the immediate debate cools, while the underlying pressure continues to build beyond public view.",
      "The surprising scenario is that a smaller side issue becomes the hinge. It may draw attention precisely because the headline dispute appears settled.",
      "A pause could be mistaken for resolution. If the underlying incentives remain unchanged, the same question may return in a different form."
    ]
    endings=[
      "The signal worth watching is follow-through, not volume. A concrete step would matter more than another round of confident statements.",
      "If the next evidence points the other way, this scenario should be revised rather than defended. The story is still moving.",
      "The outcome may be less dramatic than the speculation, but its practical consequences could last longer.",
      "That is the twist to watch: the detail that appears secondary today could determine which version of the story survives.",
      "For now, the most revealing clue may be what happens next away from the spotlight."
    ]
    output=[]; research_counts={}
    hour=now().strftime("%Y-%m-%d-%H")
    for category,(domain,detail,scenario,tension) in category_lenses.items():
        angles,count=select_research_angles(stories,category)
        research_counts[category]=count
        if not angles: continue
        # Ten stories/angles per category. If the archive has fewer than ten unique items,
        # diversify the editorial treatment while preserving the evidence limitation in metadata.
        for idx in range(10):
            story,theme=angles[idx % len(angles)]
            seed=int(hashlib.sha256((category+theme+hour+str(idx)).encode()).hexdigest()[:8],16)
            subject=theme.title()
            headline=headlines[(seed+idx)%len(headlines)].format(theme=subject)
            hook=openings[(seed//7+idx)%len(openings)].format(category=category)
            pivot=turns[(seed//13+idx)%len(turns)]
            ending=endings[(seed//19+idx)%len(endings)]
            angle=detail[0].upper()+detail[1:]
            article=(
              f"{hook} The historical reporting pattern around {theme} offers a starting point, but the more revealing question is what happens after the first reaction fades. "
              f"The story may turn on {detail}, not simply on who gets the last word.\n\n"
              f"One plausible path is that {scenario}. That would shift attention toward {tension}. {pivot} "
              f"These are conditional scenarios inferred from recurring coverage themes, not claims that a specific event is scheduled or certain.\n\n"
              f"{angle}. That is where the story could become more interesting. A public response might settle one question while opening another; a practical constraint could outweigh a bold promise; "
              f"or an unexpected voice could redirect the discussion entirely. The strongest version of this story is not necessarily the most dramatic one, but the one that changes how people understand the issue.\n\n"
              f"{ending} If those signals fail to appear, the apparent momentum may evaporate. If they do, a development that first looked routine could become the detail everyone returns to."
            )
            output.append({
              "headline":headline[:240],
              "dek":f"An original forecast exploring {domain}, informed by a rolling sample of past reporting.",
              "article":article,
              "category":category,
              "confidence":28 if count<25 else 34,
              "target_time":(now()+timedelta(minutes=60)).isoformat(),
              "created_at":now().isoformat(),
              "label":"ALGORITHMIC FORECAST — NOT CONFIRMED NEWS",
              "research_articles":count,
              "research_window":"rolling 90-day sample",
              "research_theme":theme
            })
    return output,"Free local rules-based pattern engine; category forecasts are conditional scenarios, not confirmed events.",research_counts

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
    archive_counts={}; archive_errors={}
    for category in FEEDS:
        try:
            archive=fetch_gdelt(category)
            research.extend(archive)
            archive_counts[category]=len(archive)
        except Exception as e:
            archive_counts[category]=0
            archive_errors[category]=str(e)[:240]
            failures.append("GDELT "+category+" — "+str(e)[:240])
    unique={s["url"]:s for s in research}; research=sorted(unique.values(),key=lambda x:x["published_at"],reverse=True)
    engine_state="local_pattern_engine"
    if not research:
        forecasts=[]; signal="No research inputs were available; no forecast articles were generated."
        engine_state="no_research"; research_counts={}
    else:
        try: forecasts,signal,research_counts=local_forecast(research)
        except Exception as e:
            forecasts=[]; signal="Local forecast generation failed; no articles were published."
            engine_state="local_engine_error"; research_counts={}
            detail=f"{type(e).__name__}: {str(e)[:900]}"
            print("FORECAST ERROR:", detail)
            failures.append("Forecast: "+detail)
    
    stock_forecasts,stock_data_as_of,stock_failures=fetch_stock_projections()
    print("Stock projections:",len(stock_forecasts),"; market-data errors:",len(stock_failures))
    payload={"generated_at":now().isoformat(),"forecast_window":"NEXT 60 MINUTES","forecast_engine_note":"Free local rules-based pattern engine; not a generative AI model.","signal":signal,"forecasts":forecasts,"forecast_engine":engine_state,"research_counts":research_counts,"archive_research_counts":archive_counts,"articles_per_category":10,"total_forecasts":len(forecasts),"stock_forecasts":stock_forecasts,"stock_data_as_of":stock_data_as_of,"stock_model":"Blended 20/60/120-session log-return drift with volatility-adjusted illustrative ranges; not investment advice."}
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f: json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Research inputs:",len(research),"; archived research by category:",archive_counts,"; archive errors:",archive_errors,"; forecast articles:",len(forecasts),"; forecast articles by category:",{c:sum(1 for f in forecasts if f["category"]==c) for c in FEEDS},"; feed errors:",len(failures))
if __name__=="__main__": main()

#!/usr/bin/env python3
"""Research public reporting privately and publish original AI forecast articles only."""
import os, json, re, base64, csv, math, statistics, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET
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
 "Rochester NY": ["https://www.rochesterfirst.com/feed/"]
}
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
def fetch_feed(url,category,limit=18):
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    with urllib.request.urlopen(req,timeout=8) as response: raw=response.read()
    root=ET.fromstring(raw); items=root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry"); out=[]
    for item in items[:limit]:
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
ARCHIVE_QUERIES = {
 "Politics": '"politics" OR "election" OR "Congress" OR "White House" OR "Supreme Court"',
 "World": '"world affairs" OR "diplomacy" OR "international relations" OR "global conflict"',
 "Business": '"business" OR "corporate earnings" OR "inflation" OR "jobs report" OR "economy"',
 "Technology": '"technology" OR "artificial intelligence" OR "cybersecurity" OR "semiconductors"',
 "Crime": '"crime" OR "criminal investigation" OR "public safety" OR "court ruling"',
 "Entertainment": '"entertainment" OR "film" OR "television" OR "music" OR "streaming"',
 "Science": '"science" OR "scientific research" OR "climate science" OR "space exploration"',
 "Sports": '"sports" OR "professional sports" OR "college sports" OR "team performance"',
 "New York": '"New York" AND (government OR transit OR housing OR education OR economy OR infrastructure)',
 "Rochester NY": '"Rochester NY" AND (city OR county OR schools OR business OR public safety OR development)'
}
def fetch_archive_rss(category):
    """Search a rolling 90-day archive of category-specific past reporting."""
    query=ARCHIVE_QUERIES[category] + " when:90d"
    url="https://news.google.com/rss/search?q="+urllib.parse.quote_plus(query)+"&hl=en-US&gl=US&ceid=US:en"
    return fetch_feed(url,category,limit=100)

STOPWORDS=set("""about after again against all also among another any are around back been before being between both business could during each few from further have having here into just more most much must near only other over same should since some such than that their them then there these they this those through under until very what when where which while with would your will says said report reports reported according today yesterday tomorrow latest update updates new news may might could would likely expected forecast officials official people group groups company companies market markets city county state local national world read reading affiliate agree access finds months chronicle continue told including amid via first second third fourth fifth sixth seventh eighth ninth tenth agent agents announcement announced coverage developing development headlines headline story stories source sources read-more click here share subscribe newsletter exclusive breaking watch video photos image images newsweek reuters ap cnn bbc guardian npr bloomberg wsj times post daily gazette democrat chronicle""".split())
def clean_theme(title,category):
    noise=set("""about after again against also amid another around back been before being between both could during each from further have into just more most much near only other over same should since some such than that their them then there these they this those through under until very what when where which while with would your will says said report reports reported according today yesterday tomorrow latest update updates new news may might likely expected forecast officials official people group groups company companies market markets city county state local national world read reading affiliate agree access finds months chronicle continue told including via first second third fourth fifth sixth seventh eighth ninth tenth potent storm knocks power facing develops developed development announces announced announcement rolls rolled slithering proved contained disclose disclosed subject reportedly approves approved year years political cartoon cartoons alarm building jerusalem embassy fights delayed cancelled forecasters warn warning falling temperatures intense rain homes businesses without coverage reading gift avoid""".split())
    words=re.findall(r"[A-Za-z][A-Za-z'-]{2,}",title+" "+summary)
    chosen=[]
    for word in words:
        w=word.lower().strip("'-")
        if len(w)<4 or w in STOPWORDS or w in noise or w in chosen: continue
        if w.endswith(("ing","edly")) and w not in {"funding","housing","banking","streaming","trading","voting","testing","hearing","training"}: continue
        if w.endswith("ed") and w not in {"united","armed","funded","approved"}: continue
        chosen.append(w)
    if not chosen:
        return category.lower()+" policy and public decisions" if category in {"Politics","New York","Rochester NY"} else category.lower()+" developments"
    return " ".join(chosen[:3])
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
    """Create ten distinct, practical scenario articles per category from private research."""
    import hashlib
    lenses={
      "Politics":{"audience":"voters and taxpayers","evidence":"the bill text, committee calendar, vote record, agency rule, and implementation deadline","actions":["Open the bill or rule text and identify the section that changes.","Check the committee calendar and the recorded vote; a scheduled hearing is not passage.","Find the agency named to enforce the measure and the date it takes effect."]},
      "World":{"audience":"residents and decision-makers","evidence":"the official statement, signed agreement, meeting record, and implementation timetable","actions":["Compare statements issued by each government and note where their wording differs.","Check whether a proposed measure is signed, funded, and assigned to an agency.","Look for a confirmed meeting date or published implementation step before assuming a deal is in force."]},
      "Business":{"audience":"workers, customers, and investors","evidence":"reported revenue, operating margin, cash flow, company guidance, and the next earnings date","actions":["Compare the latest reported revenue and operating margin with the same period last year.","Read company guidance and identify any stated change to prices, hiring, or capital spending.","Check the next earnings date; a share-price move alone does not prove the business changed."]},
      "Technology":{"audience":"customers and organizations choosing technology","evidence":"independent reliability tests, security documentation, privacy terms, compatibility, and total cost","actions":["Check whether independent tests support the product's performance claims.","Read privacy and security documentation for data collection, retention, and access controls.","Calculate deployment, support, and maintenance costs before replacing an existing system."]},
      "Crime":{"audience":"residents and people affected by public-safety decisions","evidence":"dated police or prosecutor statements, court filings, hearing dates, and official safety notices","actions":["Use the responsible police department's or prosecutor's dated statement for confirmed details.","Check the court docket for filed charges, hearing dates, and case status; an allegation is not a finding.","Follow location-specific safety guidance from local authorities and avoid sharing unverified names or claims."]},
      "Entertainment":{"audience":"audiences and creative workers","evidence":"confirmed release dates, distribution agreements, ticket sales, verified audience figures, and renewal decisions","actions":["Check the distributor's release calendar instead of relying on an unconfirmed premiere date.","Compare verified ticket or audience figures across equivalent time periods.","Look for a formal renewal, cancellation, or production notice before treating online discussion as a business decision."]},
      "Science":{"audience":"readers assessing new research","evidence":"the original study, methods, sample size, limitations, peer review, and independent replication","actions":["Read the study's methods and limitations, not just its abstract or press release.","Check the sample size and whether the result was observed in people, animals, or laboratory conditions.","Look for independent replication before treating an early result as established."]},
      "Sports":{"audience":"fans following team and player performance","evidence":"official availability reports, confirmed lineups, player roles, recent minutes, and season-long performance","actions":["Check the team's official injury and availability report before assessing a player's role.","Compare recent minutes and production with season averages and the opponent's matchup.","Recalculate expectations if the starting lineup, playing time, or game conditions change."]},
      "New York":{"audience":"New York residents","evidence":"the published state or city budget, agency notice, meeting agenda, approval status, and effective date","actions":["Find the state or city agency responsible and read its latest public notice.","Confirm whether the measure is proposed, approved, funded, or already in effect.","Record the public meeting, application deadline, or effective date residents need to act on."]},
      "Rochester NY":{"audience":"Rochester and Monroe County residents","evidence":"the responsible local agency's notice, exact affected area, meeting agenda, service schedule, and budget","actions":["Check the City of Rochester, Monroe County, school district, or named agency for the original notice.","Confirm the affected street, neighborhood, school, or service area instead of assuming a citywide impact.","Find the next public meeting, service date, deadline, or resident contact channel and verify the practical impact."]}
    }
    headline_patterns=["The next test for {topic}","What {topic} could mean for {audience}","The decision that could change {topic}","Three signals to watch in {topic}","Where {topic} goes from here"]
    def title_topic(value):
        value=re.sub(r"\s+"," ",value).strip(" -:|,.;")
        return value[:1].upper()+value[1:] if value else "the issue"
    output=[]; research_counts={}
    hour=now().strftime("%Y-%m-%d-%H")
    for category,info in lenses.items():
        angles,count=select_research_angles(stories,category)
        research_counts[category]=count
        if not angles: continue
        used=set()
        for idx in range(10):
            story,theme=angles[idx % len(angles)]
            seed=int(hashlib.sha256((category+theme+hour+str(idx)).encode()).hexdigest()[:8],16)
            topic=title_topic(theme)
            headline=headline_patterns[(seed+idx)%len(headline_patterns)].format(topic=topic,audience=info["audience"])
            if headline in used: headline=f"The next practical question about {topic}"
            used.add(headline)
            actions=info["actions"]
            action_text=" ".join(actions[(idx+j)%len(actions)] for j in range(len(actions)))
            analyses=[
              f"The immediate test is whether a documented decision changes {theme}, not whether public discussion gets louder.",
              f"The strongest near-term signal will be a measurable change related to {theme}: a published decision, verified result, or dated action.",
              f"Two paths remain plausible. A confirmed step on {theme} could move the issue forward; without one, expectations may run ahead of evidence.",
              f"The key questions are who has authority to act on {theme}, what must happen first, and when the result can be checked."
            ]
            analysis=analyses[(seed//7+idx)%len(analyses)]
            article=(
              f"**The issue in focus**\n"
              f"Recent research for {category} points to {theme} as a subject drawing attention. This forecast examines the decision or result that would make it consequential for {info['audience']}. The useful evidence is {info['evidence']}. Commentary alone cannot confirm that a change has occurred.\n\n"
              f"**The most plausible next development**\n"
              f"{analysis} If the responsible people or organizations take a verifiable step, the next question is whether it changes policy, cost, access, safety, performance, or timing. If no such step appears, the practical impact is likely to remain limited in the near term. A new filing, official update, or independently checked result could change that assessment.\n\n"
              f"**What readers can do now**\n"
              f"{action_text} These steps let readers check the issue directly instead of relying on rumor, assumptions, or recycled commentary.\n\n"
              f"**What would change the forecast**\n"
              f"A dated primary document, confirmed decision, or independently verified result would strengthen this scenario. A correction, missed deadline, contrary result, or lack of official action would weaken it. The next update should explain which signal appeared and what it means in practical terms."
            )
            output.append({"headline":headline[:180],"dek":f"What the next verifiable decision on {theme} could mean for {info['audience']}.","article":article,"category":category,"confidence":28 if count<25 else 34,"target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat(),"label":"ALGORITHMIC FORECAST — NOT CONFIRMED NEWS","research_articles":count,"research_window":"rolling 90-day sample","research_theme":theme,"research_anchor":f"Private {category.lower()} research theme: {theme}","editorial_quality":"specific, actionable, category-focused scenario; not a factual report"})
    return output,"Free local rules-based pattern engine; practical conditional scenarios anchored to retrieved reporting, not confirmed events.",research_counts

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
            archive=fetch_archive_rss(category)
            research.extend(archive)
            archive_counts[category]=len(archive)
        except Exception as e:
            archive_counts[category]=0
            archive_errors[category]=str(e)[:240]
            failures.append("Archive RSS "+category+" — "+str(e)[:240])
    unique={item["url"]:item for item in research}
    research=sorted(unique.values(),key=lambda item:item["published_at"],reverse=True)
    engine_state="local_pattern_engine"
    if not research:
        forecasts=[]; signal="No research inputs were available; no forecast articles were generated."
        engine_state="no_research"; research_counts={}
    else:
        try:
            forecasts,signal,research_counts=local_forecast(research)
        except Exception as e:
            forecasts=[]; signal="Local forecast generation failed; no articles were published."
            engine_state="local_engine_error"; research_counts={}
            detail=f"{type(e).__name__}: {str(e)[:900]}"
            print("FORECAST ERROR:",detail)
            failures.append("Forecast: "+detail)
    stock_forecasts,stock_data_as_of,stock_failures=fetch_stock_projections()
    print("Stock projections:",len(stock_forecasts),"; market-data errors:",len(stock_failures))
    payload={
      "generated_at":now().isoformat(),
      "forecast_window":"NEXT 60 MINUTES",
      "forecast_engine_note":"Free local rules-based pattern engine; not a generative AI model.",
      "signal":signal,
      "forecasts":forecasts,
      "forecast_engine":engine_state,
      "research_counts":research_counts,
      "archive_research_counts":archive_counts,
      "archive_research_errors":archive_errors,
      "articles_per_category":10,
      "total_forecasts":len(forecasts),
      "stock_forecasts":stock_forecasts,
      "stock_data_as_of":stock_data_as_of,
      "stock_model":"Blended 20/60/120-session log-return drift with volatility-adjusted illustrative ranges; not investment advice."
    }
    os.makedirs("data",exist_ok=True)
    with open("data/latest.json","w",encoding="utf-8") as f:
        json.dump(payload,f,ensure_ascii=False,indent=2)
    print("Research inputs:",len(research),
          "; archived research by category:",archive_counts,
          "; archive errors:",archive_errors,
          "; forecast articles:",len(forecasts),
          "; forecast articles by category:",{c:sum(1 for item in forecasts if item["category"]==c) for c in FEEDS},
          "; feed errors:",len(failures))
if __name__=="__main__":
    main()

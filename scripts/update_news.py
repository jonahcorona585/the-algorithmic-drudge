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
    """Search three months of category-specific past reporting through free Google News RSS."""
    query=ARCHIVE_QUERIES[category] + " when:3m"
    url="https://news.google.com/rss/search?q="+urllib.parse.quote_plus(query)+"&hl=en-US&gl=US&ceid=US:en"
    return fetch_feed(url,category,limit=100)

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
    """Generate ten research-anchored, practical forecast articles per category."""
    import hashlib
    category_lenses={
      "Politics":("government decisions","Check the published bill text, committee calendar, vote count, and implementation deadline. Compare the public claim with the primary document before drawing a conclusion.","Track the next scheduled hearing or vote; identify the agency responsible for implementation; check whether funding and deadlines are specified."),
      "World":("diplomacy and international affairs","Compare the official statements from each government with the text of any agreement, meeting schedule, or announced measure. A change in wording is not the same as a signed commitment.","Watch for a confirmed meeting or signed document; check whether allies support the proposal; distinguish a temporary pause from a durable agreement."),
      "Business":("companies and the economy","Compare revenue growth with operating margins and cash flow. Check the next earnings release, guidance, and any disclosed change in costs before treating a market narrative as a business result.","Check the next earnings date and company guidance; compare year-over-year sales and margins; look for a measurable change in hiring, prices, or capital spending."),
      "Technology":("technology and digital services","Test the product against measurable requirements: reliability, security, privacy, compatibility, and total cost. A demonstration does not establish that a tool is ready for routine use.","Check independent reliability tests; review privacy and security documentation; compare the product's full operating cost with the problem it claims to solve."),
      "Crime":("public safety and the justice system","Rely on dated statements from the responsible police department, court, or prosecutor. Do not treat an allegation, online post, or early report as a finding of fact.","Check the latest official public-safety notice; verify court dates and filed documents; use practical prevention steps recommended by local authorities without spreading unconfirmed details."),
      "Entertainment":("film, television, music, and streaming","Separate a project's announcement from evidence of audience demand. Release dates, distribution plans, verified audience figures, and renewal decisions are more useful than online buzz alone.","Check the confirmed release or tour schedule; compare verified audience or ticket figures when available; watch for distribution, renewal, or production announcements."),
      "Science":("scientific research and discovery","Check the original study's methods, sample size, limitations, and whether independent teams have reproduced the result. A promising early finding is not yet a proven treatment or settled conclusion.","Read the study abstract and limitations; look for independent replication; check whether the result has moved from a laboratory setting into a properly tested real-world application."),
      "Sports":("teams, players, and competition","Confirm player availability from official team reports and compare recent performance with the opponent and expected role. A projection should change when the lineup, minutes, or conditions change.","Check the official injury and lineup report; compare recent performance with season-long results; reassess the matchup when roles, minutes, or conditions change."),
      "New York":("New York policy and public services","Use the published state or city budget, agency notice, meeting agenda, and implementation date to establish what would actually change for residents. A proposal is not an enacted policy.","Check the relevant agency's public notice; confirm whether the measure is proposed, approved, or funded; record the deadline and the office responsible for carrying it out."),
      "Rochester NY":("Rochester-area services and community decisions","Check the City of Rochester, Monroe County, school district, or responsible agency for the exact location, public meeting, service schedule, budget, and contact point. This turns a broad local debate into something residents can verify.","Look up the responsible local agency and its latest notice; confirm the affected street, neighborhood, school, or service area; check the next public meeting, deadline, or resident contact channel.")
    }
    headline_patterns=[
      "The next decision on {topic} could matter more than the headlines",
      "What to watch next as {topic} develops",
      "The practical question now facing {topic}",
      "Why the next step on {topic} matters",
      "{topic}: the evidence and decisions that could shape what happens next"
    ]
    def sentence_case_topic(value):
        value=re.sub(r"\s+"," ",value).strip(" -:|,.;")
        if not value: return "the issue"
        return value[0].upper()+value[1:]
    def source_anchor(story,theme):
        title=re.sub(r"\s+"," ",story.get("title","")).strip()
        summary=re.sub(r"\s+"," ",story.get("summary","")).strip()
        # Use the research item as a factual anchor, but do not reproduce its headline.
        anchor=summary if len(summary)>=45 else title
        anchor=re.sub(r"\s*[-|]\s*(Reuters|AP|Associated Press|CNN|BBC|NPR|The Guardian|WSJ|Bloomberg).*?$","",anchor,flags=re.I)
        anchor=re.sub(r"\s+"," ",anchor).strip(" .;:-")
        if len(anchor)>220: anchor=anchor[:217].rsplit(" ",1)[0]+"..."
        return anchor or theme
    output=[]; research_counts={}
    hour=now().strftime("%Y-%m-%d-%H")
    for category,(domain,method,checks) in category_lenses.items():
        angles,count=select_research_angles(stories,category)
        research_counts[category]=count
        if not angles: continue
        for idx in range(10):
            story,theme=angles[idx % len(angles)]
            seed=int(hashlib.sha256((category+theme+hour+str(idx)).encode()).hexdigest()[:8],16)
            topic=sentence_case_topic(theme)
            anchor=source_anchor(story,theme)
            headline=headline_patterns[(seed+idx)%len(headline_patterns)].format(topic=topic)
            check_items=checks.split("; ")
            check_one=check_items[0].rstrip(".")
            check_two=check_items[1].rstrip(".")
            check_three=check_items[2].rstrip(".")
            article=(
              f"**What the research points to**\n"
              f"The recent reporting sample for {category.lower()} has repeatedly focused on {theme}. "
              f"One concrete item in that sample concerns: {anchor}. This is the evidence starting point for this forecast; "
              f"it does not establish that a further event has happened or is certain to happen.\n\n"
              f"**What could happen next**\n"
              f"The next meaningful development is likely to depend on a verifiable decision, result, or response rather than another round of commentary. "
              f"If the people or organizations involved take a measurable step on {theme}, attention could shift toward {domain}. "
              f"If no such step appears, the subject may remain a discussion point without producing an immediate practical change. "
              f"A second possibility is that a new document, result, or official update changes how the issue is understood.\n\n"
              f"**What to check or do**\n"
              f"{method} In practical terms: {check_one}; {check_two}; and {check_three}. "
              f"These checks help separate a confirmed development from a prediction and give readers a clear way to assess new information.\n\n"
              f"**The signal that would change this forecast**\n"
              f"A dated primary document, independently verified result, or confirmed action would strengthen this scenario. "
              f"A correction, missing evidence, changed deadline, or contrary result would weaken it. "
              f"The next update should follow those specific signals—not repeat the same broad argument."
            )
            output.append({
              "headline":headline[:240],
              "dek":f"A practical, research-anchored forecast about {domain}, with specific evidence and checks to watch.",
              "article":article,
              "category":category,
              "confidence":28 if count<25 else 34,
              "target_time":(now()+timedelta(minutes=60)).isoformat(),
              "created_at":now().isoformat(),
              "label":"ALGORITHMIC FORECAST — NOT CONFIRMED NEWS",
              "research_articles":count,
              "research_window":"rolling 90-day sample",
              "research_theme":theme,
              "research_anchor":anchor,
              "editorial_quality":"research-anchored practical scenario; verify source details before relying on them"
            })
    return output,"Free local rules-based pattern engine; articles are conditional scenarios anchored to retrieved reporting, not confirmed events.",research_counts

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

#!/usr/bin/env python3
"""Research public reporting privately and publish original AI forecast articles only."""
import os, json, re, base64, csv, math, statistics, time, urllib.request, urllib.parse, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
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
    """Search a rolling 90-day archive of category-specific past reporting, retrying rate limits."""
    query=ARCHIVE_QUERIES[category] + " when:90d"
    url="https://news.google.com/rss/search?q="+urllib.parse.quote_plus(query)+"&hl=en-US&gl=US&ceid=US:en"
    for attempt in range(3):
        try:
            return fetch_feed(url,category,limit=100)
        except Exception as e:
            if "429" not in str(e) or attempt==2: raise
            time.sleep(12*(attempt+1))


STOPWORDS=set("""about after again against all also among another any are around back been before being between both business could during each few from further have having here into just more most much must near only other over same should since some such than that their them then there these they this those through under until very what when where which while with would your will says said report reports reported according today yesterday tomorrow latest update updates new news may might could would likely expected forecast officials official people group groups company companies market markets city county state local national world read reading affiliate agree access finds months chronicle continue told including amid via first second third fourth fifth sixth seventh eighth ninth tenth agent agents announcement announced coverage developing development headlines headline story stories source sources read-more click here share subscribe newsletter exclusive breaking watch video photos image images newsweek reuters ap cnn bbc guardian npr bloomberg wsj times post daily gazette democrat chronicle""".split())
def clean_theme(title,category,summary=''):
    text=(title+" "+summary).lower()
    topic_rules={
      "Politics":[
        (("epstein","oversight","congressional hearing"),"Congressional oversight and the Epstein case"),
        (("immigration","border","asylum","migrant","detention"),"immigration and border policy"),
        (("election","ballot","voting","campaign","candidate","primary"),"election administration and campaign strategy"),
        (("congress","senate","house","bill","legislation","lawmakers"),"congressional negotiations and legislation"),
        (("supreme court","court ruling","justices","judicial"),"Supreme Court decisions and their impact"),
        (("budget","spending","deficit","appropriation","tax"),"federal budget and tax policy"),
        (("trump","white house","president","administration"),"presidential policy and executive decisions"),
        (("ukraine","russia","palestinian","israel","gaza","iran","china"),"US foreign policy and international security")
      ],
      "World":[
        (("ukraine","russia","war","ceasefire","military"),"international security and ceasefire negotiations"),
        (("israel","gaza","palestinian","middle east"),"Middle East diplomacy and humanitarian access"),
        (("china","taiwan","beijing","indo-pacific"),"Indo-Pacific diplomacy and regional security"),
        (("trade","tariff","sanction","export"),"global trade and sanctions policy"),
        (("climate","flood","drought","heat","storm"),"international climate risks and disaster response"),
        (("election","government","minister","parliament"),"government stability and international diplomacy")
      ],
      "Business":[
        (("earnings","profit","revenue","quarter","shareholder"),"corporate earnings and business investment"),
        (("inflation","price","cost of living","consumer"),"inflation and household purchasing power"),
        (("jobs","employment","layoff","hiring","wage"),"employment trends and wage growth"),
        (("fed","federal reserve","interest rate","borrowing"),"interest rates and borrowing costs"),
        (("housing","mortgage","rent","real estate"),"housing costs and the property market"),
        (("retail","sales","shopping","consumer spending"),"retail sales and consumer spending"),
        (("energy","oil","gas","electricity"),"energy prices and operating costs")
      ],
      "Technology":[
        (("artificial intelligence"," ai ","chatgpt","model","machine learning"),"artificial intelligence and business adoption"),
        (("cyber","hack","breach","ransomware","security"),"cybersecurity and data protection"),
        (("privacy","data","tracking","surveillance"),"consumer data privacy and platform rules"),
        (("chip","semiconductor","processor"),"semiconductor supply and computing demand"),
        (("social media","platform","app","online"),"digital platforms and content policy"),
        (("robot","automation","autonomous"),"robotics and workplace automation"),
        (("cloud","software","technology"),"software reliability and technology spending")
      ],
      "Crime":[
        (("court","trial","judge","sentenc","prosecut"),"court proceedings and criminal justice"),
        (("police","officer","law enforcement","department"),"policing policy and public safety"),
        (("fraud","scam","financial crime","embezzle"),"fraud investigations and consumer protection"),
        (("cyber","hack","ransomware","identity theft"),"cybercrime and digital security"),
        (("shooting","violence","assault","homicide"),"violence prevention and community safety"),
        (("drug","overdose","trafficking"),"drug enforcement and harm prevention")
      ],
      "Entertainment":[
        (("film","movie","cinema","box office"),"film releases and box-office performance"),
        (("television","tv ","series","streaming","netflix"),"television production and streaming competition"),
        (("music","concert","album","tour","artist"),"music releases and live-event demand"),
        (("award","oscar","grammy","emmy"),"awards season and audience attention"),
        (("actor","actress","director","studio"),"studio decisions and production schedules")
      ],
      "Science":[
        (("climate","warming","carbon","emission"),"climate research and emissions policy"),
        (("space","nasa","moon","mars","satellite"),"space exploration and satellite research"),
        (("energy","solar","wind","battery","renewable"),"renewable energy research and deployment"),
        (("study","research","scientist","discovery","experiment"),"scientific findings and independent replication"),
        (("ocean","wildlife","species","ecosystem"),"ecosystem research and conservation"),
        (("physics","quantum","particle"),"physics research and experimental results")
      ],
      "Sports":[
        (("injury","injured","availability","return"),"player availability and lineup decisions"),
        (("trade","transfer","roster","signing"),"roster moves and team strategy"),
        (("playoff","championship","standings","title race"),"playoff positioning and the standings race"),
        (("coach","manager","fired","hired"),"coaching decisions and team performance"),
        (("nba","basketball","nfl","football","nhl","hockey","mlb","baseball"),"team performance and matchup preparation")
      ],
      "New York":[
        (("mta","subway","transit","rail","commute"),"New York transit service and infrastructure"),
        (("housing","rent","apartment","homeless"),"New York housing policy and affordability"),
        (("budget","tax","spending","funding"),"New York state budget and public funding"),
        (("school","education","teacher","university"),"education funding and school policy"),
        (("governor","albany","legislature","mayor"),"New York government decisions and public services")
      ],
      "Rochester NY":[
        (("city hall","city council","city government","mayor","county legislature","county executive","public budget"),"Rochester city government and public services"),
        (("school","district","education","teacher"),"Rochester-area schools and education funding"),
        (("bus","transit","rgrta","transportation"),"Rochester transit and transportation access"),
        (("housing","development","construction","neighborhood"),"Rochester housing and neighborhood development"),
        (("police","crime","public safety","court"),"Rochester public safety and local justice"),
        (("business","restaurant","retail","employer","jobs","shopping","mall","store","stores"),"Rochester-area retail and local business activity"),
        (("snow","winter weather","lake effect","weather advisory","weather warning","flood","storm"),"Rochester-area weather and public-service readiness")
      ]
    }
    for keywords,topic in topic_rules.get(category,[]):
        if any(keyword in text for keyword in keywords): return topic
    defaults={
      "Politics":"congressional oversight and federal policy",
      "World":"international diplomacy and regional security",
      "Business":"corporate earnings and economic conditions",
      "Technology":"technology adoption and digital security",
      "Crime":"public safety and criminal justice",
      "Entertainment":"film, television, and music industry decisions",
      "Science":"scientific research and evidence",
      "Sports":"team performance and player availability",
      "New York":"New York state policy and public services",
      "Rochester NY":"Rochester community services and local development"
    }
    return defaults.get(category,category.lower()+" developments")

CATEGORY_RELEVANCE = {
    "Politics": ("congress","senate","house of representatives","white house","president","election","campaign","ballot","voting","legislation","lawmakers","supreme court","governor","political","democrat","republican","parliament","minister","federal government","executive order","immigration","border policy","epstein"),
    "World": ("ukraine","russia","israel","gaza","palestinian","iran","china","taiwan","north korea","south korea","japan","india","pakistan","european union","nato","united nations","africa","middle east","indo-pacific","ceasefire","international","foreign ministry","diplomacy","global trade","sanctions"),
    "Business": ("earnings","revenue","profit","quarterly results","stock market","shares","investors","corporate","business","inflation","interest rates","federal reserve","jobs report","employment","layoffs","retail sales","merger","acquisition","bank","mortgage","economy","tariff","oil prices"),
    "Technology": ("artificial intelligence"," ai ","chatgpt","software","cybersecurity","cyber attack","data breach","semiconductor","chipmaker","smartphone","smart glasses","robotics","technology","tech company","social media platform","cloud computing","autonomous vehicle","computer","privacy policy","app developer"),
    "Crime": ("police","sheriff","prosecutor","charged with","criminal","crime","arrest","indicted","indictment","court filing","trial","sentenced","homicide","robbery","burglary","fraud","assault","law enforcement","shooting","suspect"),
    "Entertainment": ("film","movie","box office","television","tv series","streaming","netflix","disney","hollywood","actor","actress","director","singer","album","concert","tour dates","grammy","oscar","emmy","broadway","music industry","record label"),
    "Science": ("scientist","scientific","research study","peer-reviewed","experiment","clinical trial","nasa","space telescope","astronomy","physics","biology","chemistry","genetics","climate science","species","ecology","fossil","researchers","discovery","laboratory","university study"),
    "Sports": ("nba","nfl","nhl","mlb","wnba","ncaa","premier league","soccer","football","basketball","baseball","hockey","tennis","golf","playoff","championship","coach","athlete","tournament","touchdown","goal","rebounds"),
    "New York": ("new york","nyc","albany","new york state","new york city","mta","metropolitan transportation authority","long island","upstate new york","manhattan","brooklyn","queens","bronx","staten island","new york governor","new york legislature"),
    "Rochester NY": ("rochester","monroe county","irondequoit","brighton ny","henrietta ny","greece ny","gates ny","webster ny","pittsford ny","fairport ny","victor ny","canandaigua","brockport","penfield ny","east rochester","rochester city school district","rochester police","rochester city hall")
}

def category_relevant(story, category):
    text = (" " + re.sub(r"\s+", " ", (story.get("title", "") + " " + story.get("summary", "")).lower()) + " ")
    return any(term in text for term in CATEGORY_RELEVANCE.get(category, ()))

def select_research_angles(stories,category):
    items=[s for s in stories if s.get("category")==category and category_relevant(s,category)]
    items=sorted(items,key=lambda x:x.get("published_at",""),reverse=True)
    selected=[]; seen=set()
    for story in items:
        theme=clean_theme(story.get("title",""),category,story.get("summary",""))
        key=tuple(theme.split()[:2])
        if key in seen: continue
        seen.add(key); selected.append((story,theme))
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
    headline_patterns=["Where {topic} could head next","The next measurable test for {topic}","What {topic} could mean for {audience}","The decision that could reshape {topic}","The pressure point in {topic}","A practical forecast for {topic}","What would make {topic} change course","The signal that matters most for {topic}","How {audience} could be affected by {topic}","The next decision to watch on {topic}"]
    def title_topic(value):
        value=re.sub(r"\s+"," ",value).strip(" -:|,.;")
        if not value: return "The Issue"
        acronyms={"us":"US","uk":"UK","eu":"EU","un":"UN","nato":"NATO","ai":"AI","fbi":"FBI","nfl":"NFL","nba":"NBA","nhl":"NHL","mlb":"MLB","ny":"NY","gdp":"GDP"}
        words=[]
        for word in value.split():
            fixed=acronyms.get(word.lower())
            if fixed: words.append(fixed); continue
            words.append("-".join(part.capitalize() for part in word.split("-")))
        return " ".join(words)
    output=[]; research_counts={}
    hour=now().strftime("%Y-%m-%d-%H")
    for category,info in lenses.items():
        angles,count=select_research_angles(stories,category)
        research_counts[category]=count
        if not angles:
            print("SKIPPING",category,"— no sufficiently relevant research items; refusing unrelated stories")
            continue
        used=set()
        for idx in range(10):
            story,theme=angles[idx % len(angles)]
            seed=int(hashlib.sha256((category+theme+hour+str(idx)).encode()).hexdigest()[:8],16)
            topic=theme[:1].upper()+theme[1:]
            research_title=re.sub(r"\\s+"," ",story.get("title","")).strip()[:220]
            # Lead with the actual reported development, not a vague category label.
            source_headline=research_title.rstrip(" .:;—-")
            suffixes=[
              "What happens next",
              "The decision that could change the outcome",
              "Three signals to watch next",
              "Who is affected—and what changes",
              "The deadline or decision that matters",
              "What the latest reporting leaves unanswered",
              "The next test for officials",
              "What could happen over the next 30 days",
              "The practical consequences to watch",
              "What would confirm or overturn this forecast"
            ]
            suffix=suffixes[(seed+idx)%len(suffixes)]
            headline=(source_headline+": "+suffix) if source_headline else headline_patterns[(seed+idx)%len(headline_patterns)].format(topic=topic,audience=info["audience"])
            if headline in used: headline=f"{source_headline}: {suffix} ({idx+1})"
            used.add(headline)
            actions=info["actions"]
            action_text=" ".join(actions[(idx+j)%len(actions)] for j in range(len(actions)))
            analyses=[
              f"The next meaningful move is likely to be a concrete decision about {theme}. The forecast strengthens if the responsible organization publishes a dated action, assigns responsibility, and identifies what changes for the people affected.",
              f"The near-term outcome depends on whether the discussion around {theme} turns into an enforceable decision or measurable result. A proposal without funding, a vote, a timetable, or an accountable agency is not yet a change on the ground.",
              f"Two outcomes remain plausible for {theme}. A documented decision with a clear timetable would make a near-term impact more likely; a delay, missing approval, or lack of funding would point to more of the same.",
              f"The key uncertainty is who can make the next decision on {theme}, what approval is required, and when the public can verify the result."
            ]
            analysis=analyses[(seed//7+idx)%len(analyses)]
            action=actions[(seed//11+idx)%len(actions)]
            research_detail=__import__("html").unescape(re.sub(r"<[^>]+>"," ",story.get("summary","")))
            research_detail=re.sub(r"\s+"," ",research_detail).strip()
            research_detail=re.split(r"(?i)\b(?:continue reading|read more|sign up to our newsletter|you can unsubscribe)\b",research_detail)[0].strip()
            research_detail=re.sub(r"\s+"," ",research_detail).strip()
            if len(research_detail)>420:
                cut=research_detail.rfind(". ",0,420)
                research_detail=research_detail[:cut+1] if cut>180 else research_detail[:417].rsplit(" ",1)[0]+"…"
            if not research_detail:
                research_detail=f"Recent reporting has raised questions about {theme}; this forecast tracks the next independently verifiable decision."
            research_title=re.sub(r"\s+"," ",story.get("title","")).strip()[:220]
            research_context=f"Reporting being monitored: {research_title}. Reported context: {research_detail}. The forecast below tests what verifiable next step could follow from this specific reporting—not a claim that it has happened."
            article=(
              f"**What the reporting establishes**\n"
              f"{research_context} The reported material is the starting evidence, not proof that a further event will occur. This forecast separates that reported context from the possible next step.\n\n"
              f"**The next decision or measurable test**\n"
              f"{analysis} For this issue, the useful near-term signal is {info['evidence']}. A broad announcement or online reaction is not enough; readers should look for a dated document, named decision-maker, measurable result, or confirmed schedule.\n\n"
              f"**Practical checks for readers**\n"
              f"{action_text} These checks help {info['audience']} distinguish an announced possibility from an implemented change. Where the reporting does not identify a deadline or responsible organization, that missing information is itself an important uncertainty.\n\n"
              f"**What strengthens or weakens the forecast**\n"
              f"A primary-source update that confirms the relevant approval, timetable, result, or official status would strengthen this scenario. A rejected proposal, missed deadline, contrary measurement, or absence of an accountable next step would weaken it. Until that evidence appears, the forecast should be treated as a conditional scenario—not a confirmed development."
            )
            output.append({"headline":headline[:180],"dek":f"Based on: {research_title}. The specific decision, evidence or deadline that could shape what happens next.","article":article,"category":category,"confidence":28 if count<25 else 34,"target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat(),"label":"ALGORITHMIC FORECAST — NOT CONFIRMED NEWS","research_articles":count,"research_window":"rolling 90-day sample","research_theme":theme,"research_anchor":f"Private {category.lower()} research theme: {theme}","research_source":{"title":research_title,"url":story.get("url",""),"publisher":story.get("source",""),"published_at":story.get("published_at","")},"editorial_quality":"specific, actionable, category-focused scenario; not a factual report"})
    return output,"Free local rules-based pattern engine; category-filtered conditional scenarios anchored to relevant reporting, not confirmed events.",research_counts

STOCK_UNIVERSE = {
 "AAPL": "Apple", "MSFT": "Microsoft", "NVDA": "NVIDIA", "AMZN": "Amazon",
 "GOOGL": "Alphabet", "META": "Meta Platforms", "TSLA": "Tesla",
 "JPM": "JPMorgan Chase", "XOM": "Exxon Mobil", "SPY": "SPDR S&P 500 ETF",
 "QQQ": "Invesco QQQ Trust"
}
def fetch_stock_projections():
    """Build transparent estimates from free Stooq closes, falling back to Yahoo Finance chart data."""
    forecasts=[]; failures=[]; latest_date=""
    for symbol,name in STOCK_UNIVERSE.items():
        try:
            stooq_symbol=symbol.lower()+".us"
            url="https://stooq.com/q/d/l/?"+urllib.parse.urlencode({"s":stooq_symbol,"i":"d"})
            req=urllib.request.Request(url,headers={"User-Agent":UA})
            with urllib.request.urlopen(req,timeout=7) as response:
                rows=list(csv.DictReader(response.read().decode("utf-8","replace").splitlines()))
            prices=[]
            price_source="Stooq"
            for row in rows:
                try:
                    close=float(row.get("Close",""))
                    date=row.get("Date","")
                    if close>0 and date: prices.append((date,close))
                except (TypeError,ValueError): continue
            prices=sorted(prices,key=lambda x:x[0])[-126:]
            if len(prices)<61:
                # Free fallback: Yahoo Finance's public chart endpoint; no API key.
                yahoo_url=f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?range=6mo&interval=1d"
                payload=fetch_json_url(yahoo_url,timeout=12)
                result=((payload.get("chart") or {}).get("result") or [None])[0]
                if not result: raise ValueError("Stooq and Yahoo Finance returned no daily history")
                timestamps=result.get("timestamp") or []
                quote=((result.get("indicators") or {}).get("quote") or [{}])[0]
                closes_y=quote.get("close") or []
                prices=[]
                for stamp,close in zip(timestamps,closes_y):
                    if close is None: continue
                    prices.append((datetime.fromtimestamp(stamp,timezone.utc).date().isoformat(),float(close)))
                prices=sorted(prices,key=lambda x:x[0])[-126:]
                price_source="Yahoo Finance"
            if len(prices)<61:
                raise ValueError("insufficient daily history from free sources")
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
            item={"symbol":symbol,"name":name,"latest_close":round(latest,2),"price_date":price_date,"price_source":price_source}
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

def fetch_json_url(url,timeout=18):
    req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))

def fetch_sports_schedule():
    """Fetch real upcoming game times and matchup details from ESPN's public scoreboard."""
    leagues=[("NBA","basketball","nba"),("NFL","football","nfl"),("NHL","hockey","nhl"),("MLB","baseball","mlb"),("NCAA Basketball","basketball","mens-college-basketball"),("College Football","football","college-football"),("Premier League","soccer","eng.1")]
    events_out=[]; errors={}
    start=now().date()
    for label,sport,league in leagues:
        league_events=[]
        for offset in range(0,4):
            day=(start+timedelta(days=offset)).strftime("%Y%m%d")
            extra="&groups=50&limit=400" if league=="mens-college-basketball" else "&limit=100"
            url=f"https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard?dates={day}{extra}"
            try:
                payload=fetch_json_url(url)
                for event in payload.get("events",[]):
                    comp=(event.get("competitions") or [{}])[0]
                    teams=comp.get("competitors") or []
                    home=next((x for x in teams if x.get("homeAway")=="home"),{})
                    away=next((x for x in teams if x.get("homeAway")=="away"),{})
                    if not home or not away: continue
                    status=event.get("status",{}).get("type",{})
                    if status.get("completed") or status.get("state")!="pre": continue
                    records={}
                    for side in (away,home):
                        recs=side.get("records") or []
                        if recs: records[side.get("team",{}).get("abbreviation","")]=recs[0].get("summary")
                    league_events.append({
                      "league":label,"event_id":str(event.get("id","")),
                      "name":event.get("name") or f"{away.get('team',{}).get('displayName','Away')} at {home.get('team',{}).get('displayName','Home')}",
                      "short_name":event.get("shortName",""),
                      "date":event.get("date"),"status":status.get("detail") or status.get("shortDetail") or "Scheduled",
                      "state":status.get("state","pre"),
                      "away":away.get("team",{}).get("displayName","Away"),
                      "away_abbr":away.get("team",{}).get("abbreviation",""),
                      "away_logo":away.get("team",{}).get("logo",""),
                      "home":home.get("team",{}).get("displayName","Home"),
                      "home_abbr":home.get("team",{}).get("abbreviation",""),
                      "home_logo":home.get("team",{}).get("logo",""),
                      "venue":comp.get("venue",{}).get("fullName",""),
                      "records":records,
                      "broadcasts":[b.get("names",[]) for b in (comp.get("broadcasts") or []) if b.get("names")]
                    })
            except Exception as e:
                errors[f"{label}:{day}"]=str(e)[:180]
        events_out.extend(league_events)
    events_out.sort(key=lambda x:x.get("date") or "")
    return events_out,errors

def sports_forecast_articles(events):
    """Publish only future, not-yet-started matchup forecasts; never turn a live/final game into a pregame pick."""
    articles=[]
    for game in events:
        try:
            when=datetime.fromisoformat(str(game["date"]).replace("Z","+00:00"))
            if when.tzinfo is None: when=when.replace(tzinfo=timezone.utc)
        except Exception:
            continue
        # ESPN state is the source of truth for whether a game has started.
        # Requiring both a future timestamp and pregame state prevents stale predictions.
        if str(game.get("state","")).lower() != "pre" or when <= now():
            continue
        away=game.get("away"); home=game.get("home")
        if not away or not home or not game.get("league") or not game.get("event_id"):
            continue
        local=when.astimezone(ZoneInfo("America/New_York")).strftime("%A, %b %-d · %-I:%M %p ET")
        rec=game.get("records",{})
        ar=rec.get(game.get("away_abbr","")); hr=rec.get(game.get("home_abbr",""))
        # Transparent low-complexity lean: compare complete published records only.
        def win_rate(record):
            m=re.fullmatch(r"(\d+)-(\d+)(?:-(\d+))?",str(record or "").strip())
            if not m: return None
            wins,losses,draws=int(m.group(1)),int(m.group(2)),int(m.group(3) or 0)
            total=wins+losses+draws
            return (wins+0.5*draws)/total if total else None
        av,hv=win_rate(ar),win_rate(hr)
        edge=abs(av-hv) if av is not None and hv is not None else None
        if edge is not None and edge>=0.08:
            lean=away if av>hv else home
            reason=f"{lean} has the stronger published record percentage ({(max(av,hv)*100):.1f}% versus {(min(av,hv)*100):.1f}%). This is a standings comparison, not a full team-strength model."
        elif edge is not None:
            lean="No clear lean"
            reason=f"The published records are close ({away}: {ar}; {home}: {hr}), so the model withholds a directional pick."
        else:
            lean="No clear lean"
            reason="Comparable current records are unavailable for both teams, so the model withholds a directional pick."
        broadcasts=", ".join(sorted(set(n for group in game.get("broadcasts",[]) for n in group))) or "No confirmed broadcast listing"
        venue=game.get("venue") or "Venue not listed"
        articles.append({
          "category":"Sports","league":game["league"],"event_id":game["event_id"],
          "headline":f"{game['league']} pregame outlook: {away} vs. {home}",
          "dek":f"{local} · {venue} · scheduled matchup",
          "article":f"**The matchup**\n{away} face {home} in a scheduled {game['league']} game. The listed start is {local} at {venue}. Broadcast listing: {broadcasts}.\n\n**The pregame read**\n{reason} The model uses only the published team records available in the schedule feed. It does not have verified late injury reports, confirmed starting lineups, player-level matchup data, or last-minute changes, so this is deliberately a low-confidence indicator rather than a win probability.\n\n**What could change the outlook**\nA confirmed absence, lineup change, minutes restriction, quarterback change, or other late roster update could materially alter the matchup. Check the teams' official availability reports and final lineups before the scheduled start.\n\n**Model outlook**\n{lean}. This is a pregame projection generated before the listed start time, not a live-game call or a reported result.",
          "confidence":min(35,round(15+edge*50)) if edge is not None and edge>=0.08 else 10,
          "target_time":when.isoformat(),"created_at":now().isoformat(),
          "label":"LOW-CONFIDENCE PREGAME OUTLOOK — NOT A RESULT OR WIN PROBABILITY",
          "image_url":game.get("home_logo") or game.get("away_logo",""),
          "image_alt":f"{away} and {home} team logos",
          "sports_event":game
        })
    return articles

def fetch_commons_images(forecasts):
    """Find reusable Wikimedia Commons photos; retain source, license and attribution."""
    categories={}
    for item in forecasts:
        category=item.get("category","news")
        categories.setdefault(category,category)
    images={}
    allowed=("cc0","public domain","cc by","cc-by","cc by-sa","cc-by-sa","cc by 4.0","cc by-sa 4.0")
    search_queries={
      "Politics":"United States Capitol",
      "World":"world map",
      "Business":"stock market",
      "Technology":"computer",
      "Crime":"police car",
      "Entertainment":"movie theater",
      "Science":"laboratory",
      "Sports":"sports stadium",
      "New York":"New York City skyline",
      "Rochester NY":"Rochester New York"
    }
    relevant_terms={
      "Politics":("capitol","congress","white house","parliament","government","president","senate","politic"),
      "World":("world","united nations","international","diplomacy","country","flag","summit","city"),
      "Business":("stock","market","exchange","finance","business","wall street","bank","trading","econom"),
      "Technology":("computer","technology","digital","data","internet","server","chip","software","robot"),
      "Crime":("police","patrol","law enforcement","court","justice","safety","crime"),
      "Entertainment":("film","movie","cinema","television","music","concert","theater","actor","studio"),
      "Science":("science","laboratory","lab","research","scientist","experiment","telescope","space","nasa"),
      "Sports":("sport","stadium","football","basketball","baseball","hockey","soccer","athlete","team","game"),
      "New York":("new york","manhattan","brooklyn","empire state","york city","nyc"),
      "Rochester NY":("rochester","monroe","new york","city hall","genesee")
    }
    for category in categories:
        try:
            query=search_queries.get(category,category+" photography")
            params={"action":"query","format":"json","generator":"search","gsrnamespace":6,"gsrsearch":"filetype:bitmap "+query,"gsrlimit":50,"prop":"imageinfo","iiprop":"url|extmetadata","iiurlwidth":1200}
            url="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params)
            data=fetch_json_url(url,timeout=12)
            pages=(data.get("query",{}).get("pages",{}) or {}).values()
            candidates=[]
            for page in pages:
                info=(page.get("imageinfo") or [{}])[0]
                meta=info.get("extmetadata",{})
                lic=re.sub("<[^>]+>","",meta.get("LicenseShortName",{}).get("value","")).strip()
                liclow=lic.lower()
                if not any(term in liclow for term in allowed): continue
                title=page.get("title","").replace("File:","").replace("_"," ")
                titlelow=title.lower()
                if not any(term in titlelow for term in relevant_terms.get(category,())): continue
                img=info.get("thumburl") or info.get("url")
                if not img or not img.startswith("https://"): continue
                artist=re.sub("<[^>]+>","",meta.get("Artist",{}).get("value","")).strip()
                page_url=info.get("descriptionurl") or ("https://commons.wikimedia.org/wiki/"+urllib.parse.quote(page.get("title","").replace(" ","_")))
                candidates.append({"url":img,"alt":title,"credit":artist or "Wikimedia Commons contributor","license":lic or "License details","source_url":page_url})
            if candidates: images[category]=candidates
        except Exception as e:
            print("Commons image lookup failed",category,str(e)[:160])
        time.sleep(3)
    # Verified CC0 / CC BY / CC BY-SA image fallbacks keep every section illustrated
    # even when the Commons search API returns no category-specific candidates.
    static_fallbacks={
      "Politics":[{"url":"https://commons.wikimedia.org/wiki/Special:FilePath/United_States_Capitol_Building_2024.jpg?width=960","alt":"United States Capitol building western front","credit":"Raydann","license":"CC BY-SA 4.0","source_url":"https://commons.wikimedia.org/wiki/File:United_States_Capitol_Building_2024.jpg"}],
      "Science":[{"url":"https://commons.wikimedia.org/wiki/Special:FilePath/Scientists_are_working_in_the_lab.1.jpg?width=960","alt":"Scientists working in a laboratory","credit":"Yakuzakorat","license":"CC BY 4.0","source_url":"https://commons.wikimedia.org/wiki/File:Scientists_are_working_in_the_lab.1.jpg"}],
      "Business":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/New_York_Stock_Exchange%2C_Wall_Street.jpg/960px-New_York_Stock_Exchange%2C_Wall_Street.jpg","alt":"New York Stock Exchange on Wall Street","credit":"Mike Peel","license":"CC BY-SA 4.0","source_url":"https://commons.wikimedia.org/wiki/File:New_York_Stock_Exchange,_Wall_Street.jpg"}],
      "Technology":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Computer_1.jpg/960px-Computer_1.jpg","alt":"Laptop with technology and open-source stickers","credit":"Leo Jiménez","license":"CC BY 4.0","source_url":"https://commons.wikimedia.org/wiki/File:Computer_1.jpg"}],
      "Crime":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Boone_County_Sheriff_car_in_downtown_Harrison%2C_Arkansas.jpg/960px-Boone_County_Sheriff_car_in_downtown_Harrison%2C_Arkansas.jpg","alt":"Sheriff patrol car on a town street","credit":"Brandonrush","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:Boone_County_Sheriff_car_in_downtown_Harrison,_Arkansas.jpg"}],
      "Entertainment":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Cinema-long-exposure-hdr-0a.jpg/960px-Cinema-long-exposure-hdr-0a.jpg","alt":"Movie theater during a film screening","credit":"Adamantios","license":"CC BY-SA 3.0","source_url":"https://commons.wikimedia.org/wiki/File:Cinema-long-exposure-hdr-0a.jpg"}],
      "World":[
        {"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/United_Nations_General_Assembly_2024.jpg/960px-United_Nations_General_Assembly_2024.jpg","alt":"United Nations General Assembly hall in 2024","credit":"Mojnsen","license":"CC BY-SA 4.0","source_url":"https://commons.wikimedia.org/wiki/File:United_Nations_General_Assembly_2024.jpg"},
        {"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Earth_viewed_from_space.jpg/960px-Earth_viewed_from_space.jpg","alt":"Earth viewed from space","credit":"NASA","license":"Public domain","source_url":"https://commons.wikimedia.org/wiki/File:Earth_viewed_from_space.jpg"}
      ],
      "Sports":[
        {"url":"https://upload.wikimedia.org/wikipedia/commons/f/f5/WorcesterArenaInterior.jpg","alt":"Basketball game inside the University of Worcester Arena","credit":"Bblfan","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:WorcesterArenaInterior.jpg"},
        {"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/East-West_Stadium_during_a_football_game%2C_November_2018.jpg/960px-East-West_Stadium_during_a_football_game%2C_November_2018.jpg","alt":"Football game at East-West Stadium","credit":"NaturalSoundsYEAH!","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:East-West_Stadium_during_a_football_game,_November_2018.jpg"},
        {"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Pexels-jonathan-petersson-399187.jpg/960px-Pexels-jonathan-petersson-399187.jpg","alt":"Football field illuminated at night","credit":"Jonathan Petersson","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:Pexels-jonathan-petersson-399187.jpg"}
      ],
      "New York":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/New_York_City_skyline_from_ferry.jpg/960px-New_York_City_skyline_from_ferry.jpg","alt":"Color view of the Manhattan skyline from the Staten Island Ferry","credit":"FrameOverdose","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:New_York_City_skyline_from_ferry.jpg"}],
      "Rochester NY":[{"url":"https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Rochester_skyline.png/960px-Rochester_skyline.png","alt":"Downtown Rochester skyline along the Genesee River","credit":"Bpp88520","license":"CC0 1.0","source_url":"https://commons.wikimedia.org/wiki/File:Rochester_skyline.png"}]
    }
    # Prefer verified editorial photos over misleading search hits such as Capitol-riot
    # photos for general politics or blank maps for world diplomacy.
    force_static={"Politics","World","Business","Technology","Entertainment","Science","Sports","New York","Rochester NY"}
    for category,items in static_fallbacks.items():
        if category in force_static or not images.get(category): images[category]=items
    for idx,item in enumerate(forecasts):
        category=item.get("category","news")
        choices=images.get(category,[])
        if choices:
            chosen=choices[idx%len(choices)]
            item["image_url"]=chosen["url"]; item["image_alt"]=chosen["alt"]
            item["image_credit"]=chosen["credit"]; item["image_license"]=chosen["license"]
            item["image_source_url"]=chosen["source_url"]
    return {k:len(v) for k,v in images.items()}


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
    sports_events,sports_errors=fetch_sports_schedule()
    sports_articles=sports_forecast_articles(sports_events)
    if sports_articles:
        # Preserve the ten research-based Sports articles and add each real matchup forecast.
        forecasts.extend(sports_articles)
    image_counts=fetch_commons_images(forecasts)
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
      "sports_schedule":sports_events,
      "sports_schedule_errors":sports_errors,
      "sports_event_count":len(sports_events),
      "sports_forecast_count":len(sports_articles),
      "image_search_counts":image_counts,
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

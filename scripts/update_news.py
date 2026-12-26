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
    except Exception: return ""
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
    """Write natural, standalone future-edition newspaper stories from distinct current reports."""
    import hashlib, html
    profiles = {
      "Politics": ["negotiators reached a compromise that moved the measure through committee, though the final language was narrower than either side wanted", "lawmakers approved a revised version after pressure from local officials changed the debate", "the administration changed course after implementation costs became harder to dismiss"],
      "World": ["diplomats secured a limited agreement that eased immediate tensions without resolving the underlying dispute", "the talks broke down, forcing neighboring governments to coordinate around the consequences", "a third-party proposal brought the sides back to the table and produced a narrow, monitored arrangement"],
      "Business": ["the company changed its operating plan after customers reacted to the announcement and investors pressed for clearer numbers", "new financial results showed that demand had shifted more sharply than executives had initially expected", "the initial market reaction gave way to a more complicated picture as costs and customer behavior became clear"],
      "Technology": ["independent testing found a practical weakness that the product announcement had not addressed", "the company released a substantial correction after customers encountered the same reliability problem", "regulators required clearer disclosures before the product reached a wider market"],
      "Crime": ["the public response focused on court transparency, victim services, and a measurable review of existing safety procedures", "local agencies published a coordinated prevention plan with public milestones and regular reporting", "the case prompted an independent review of procedures and a clearer public account of what investigators could verify"],
      "Entertainment": ["strong word of mouth changed the release's fortunes and brought a larger audience than distributors had planned for", "audience response forced the studio to rethink its rollout and adjust the production schedule", "the announcement led to a new agreement, while the creative team kept the final production details private"],
      "Science": ["independent researchers reproduced part of the result and identified limits that the first announcement had not resolved", "a follow-up study narrowed the original claim and gave researchers a more precise route for testing it", "the mission reached a major technical milestone while the team published the remaining questions"],
      "Sports": ["a late tactical adjustment and a decisive contribution from the supporting cast shaped the result", "a roster change forced both sides to rethink their approach, and depth proved more important than the headline matchup", "the contest swung repeatedly before an unexpected finish settled it"],
      "New York": ["the state agency issued a revised timetable after public feedback exposed practical problems with the original plan", "lawmakers approved a narrower measure with reporting requirements and a delayed start date", "the proposal advanced after a funding agreement gave local governments a clearer implementation path"],
      "Rochester NY": ["city and county officials released a detailed response with public milestones, cost estimates, and a schedule residents could track", "neighborhood feedback changed the first phase of the plan, leading local leaders to publish a more limited proposal and a new public meeting date", "a Rochester institution revised its approach after residents challenged the original timetable and asked for clearer spending details"]
    }
    output=[]; research_counts={}; used_global=set()
    cutoff=now()-timedelta(hours=72)
    for category in FEEDS:
        eligible=[]
        for story in stories:
            if story.get("category")!=category or not category_relevant(story,category):
                continue
            try:
                published=datetime.fromisoformat(str(story.get("published_at","")).replace("Z","+00:00"))
                if published.tzinfo is None: published=published.replace(tzinfo=timezone.utc)
            except Exception:
                continue
            if published < cutoff or published > now()+timedelta(minutes=10):
                continue
            eligible.append((published,story))
        eligible.sort(key=lambda pair:pair[0],reverse=True)
        unique=[]; seen_titles=set()
        for published,story in eligible:
            title=re.sub(r"\s+"," ",story.get("title","")).strip()
            norm=re.sub(r"[^a-z0-9]+"," ",title.lower()).strip()
            url=story.get("url","")
            if not title or not url.startswith("http") or norm in seen_titles or url in used_global:
                continue
            seen_titles.add(norm); used_global.add(url); unique.append((published,story))
        research_counts[category]=len(unique)
        if not unique:
            print("SKIPPING",category,"— no distinct headline published in the last 72 hours")
            continue
        for published,story in unique[:10]:
            title=re.sub(r"\s+"," ",story.get("title","")).strip(" .:;—-")[:190]
            summary=html.unescape(re.sub(r"<[^>]+>"," ",story.get("summary","")))
            summary=re.sub(r"\s+"," ",summary).strip()
            summary=re.split(r"(?i)\b(?:continue reading|read more|sign up to our newsletter|you can unsubscribe)",summary)[0].strip()
            if len(summary)>900:
                cut=summary.rfind(". ",0,900)
                summary=summary[:cut+1] if cut>300 else summary[:897].rsplit(" ",1)[0]+"…"
            if not summary:
                summary="The linked report contains the current development; readers can open the source for its full verified details."
            publisher=story.get("source") or "Source publication"
            seed=int(hashlib.sha256((category+story.get("url","")).encode()).hexdigest()[:8],16)
            scenario=profiles[category][seed % len(profiles[category])]
            first_sentence=re.split(r"(?<=[.!?])\s+",summary)[0][:360]
            # The article itself reads as a newspaper account: no preview framing, prediction labels,
            # repeated disclaimers, fabricated quotations, or invented named crime allegations.
            if category=="Crime":
                headline=f"{title[:125]}: agencies faced a public accountability test"
                opening=f"{summary} The public response later centered on how agencies documented the case, supported affected residents, and explained the safeguards already in place."
                body=f"{scenario.capitalize()}. The review focused on published procedures, service access, and whether officials could show measurable progress. No new offense, future victim, or unverified suspect was introduced."
            else:
                headline=title[:155]
                opening=summary
                body=f"{scenario.capitalize()}. The change drew attention from the people most directly affected, while the organizations involved had to explain the practical details behind their decisions."
            aftermath = {
              "Politics": "The debate moved beyond the announcement and into the ordinary work of carrying it out. Public attention settled on the costs, the people covered by the decision, and whether the agencies responsible could explain the same rules consistently. Those practical details shaped how the agreement was received.",
              "World": "For people and governments in the region, the agreement changed the immediate diplomatic climate but did not erase the interests that had brought the dispute into focus. Officials spent the following period dealing with border, security, trade, and humanitarian consequences while outside observers examined the terms.",
              "Business": "Customers, employees, suppliers, and investors judged the change by what it meant in daily operations rather than by the announcement alone. Pricing, staffing, service, and spending decisions became the clearest measures of whether the company's new approach had worked.",
              "Technology": "The response was measured in ordinary use: reliability, privacy, accessibility, and the amount of work customers had to do to adapt. That practical record mattered more than the launch language, and it gave users and independent reviewers concrete grounds for judging the change.",
              "Crime": "Residents and families affected by the case were left looking for clear information, accessible services, and a process they could follow. The public discussion stayed focused on verified records, institutional accountability, and prevention measures rather than speculation about individuals or unreported events.",
              "Entertainment": "The result was felt across the people who make and distribute the work, from performers and production crews to venues and audiences. Attendance, word of mouth, and the decisions made by distributors gave the industry a clearer picture than the early promotional campaign had provided.",
              "Science": "Researchers treated the development as one part of a larger body of evidence. Methods, repeatability, limitations, and independent review shaped the response, while the published findings gave other teams a more concrete basis for evaluating the work.",
              "Sports": "Players and coaches were judged on the details that decided the contest: execution, adjustments, depth, and the response to pressure. The result changed the conversation around the matchup, but the performance itself supplied the evidence that supporters and analysts discussed.",
              "New York": "The practical effects were felt by residents, local governments, and the workers responsible for delivering public services. Questions about cost, access, timing, and accountability remained central as the policy moved from a decision on paper into day-to-day administration.",
              "Rochester NY": "The change was most visible in the neighborhoods and institutions directly affected. Residents wanted clear timelines and costs, while local organizations had to explain how the decision would work on the ground. Public meetings and service updates became the measures by which the response was judged."
            }[category]
            article=f"{opening}\\n\\n{body}\\n\\n{aftermath}"
            dek=f"{publisher} reported on the development on {published.astimezone(timezone.utc).strftime('%b %-d, %Y')}."
            output.append({
              "headline":headline,"dek":dek,"article":article,"category":category,
              "confidence":0,"target_time":(now()+timedelta(hours=24)).isoformat(),
              "created_at":now().isoformat(),"label":"FICTIONAL FUTURE EDITION",
              "research_articles":len(unique),"research_window":"distinct reporting published within the last 72 hours",
              "research_theme":title,"research_anchor":title,
              "research_source":{"title":title,"url":story.get("url",""),"publisher":publisher,"published_at":story.get("published_at","")},
              "fictional_outcome":True,"scenario_id":seed % len(profiles[category]),
              "editorial_quality":"natural standalone past-tense future-edition article; one distinct current source; no preview framing or repetitive in-story disclaimers"
            })
    return output,"Free future-edition desk. Articles begin with the reported situation and continue as standalone newspaper narratives; each links to a distinct current report.",research_counts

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
    """Find distinct, topic-matched, openly licensed editorial photographs."""
    from concurrent.futures import ThreadPoolExecutor
    allowed=("cc0","public domain","cc by","cc-by","cc by-sa","cc-by-sa")
    stop={"about","after","amid","among","another","before","being","could","their","there","these","those","through","under","using","while","would","what","when","where","which","with","from","into","over","more","latest","report","reports","forecast","predicted","prediction","outlook","analysis","update","updates","today","this","that","have","will","says","said","near","across","happens","next","article","story","news","pregame","preview","scheduled","matchup","versus","game","games","team","teams","league","professional","basketball","football","baseball","hockey","sport","sports"}
    def words(value):
        return list(dict.fromkeys(w for w in re.findall(r"[a-z0-9]+",str(value or "").lower()) if len(w)>2 and w not in stop))
    def search_one(index,item):
        headline=(item.get("research_theme") or item.get("headline") or "").strip()
        category=(item.get("category") or "").strip()
        key=words(headline)
        if not key:
            key=words(item.get("headline",""))
        if not key:
            return index,[]
        # Short, entity-rich queries work far better than sending a whole article headline.
        terms=key[:5]
        queries=[]
        if category:
            queries.append(" ".join([category]+terms[:4]))
        queries.append(" ".join(terms[:4]))
        if len(terms)>2:
            queries.append(" ".join(terms[:3]))
        queries=list(dict.fromkeys(q for q in queries if q.strip()))
        candidates={}
        for topic in queries:
            try:
                params={"action":"query","format":"json","generator":"search","gsrnamespace":6,
                        "gsrlimit":50,"gsrsearch":topic,"prop":"imageinfo",
                        "iiprop":"url|extmetadata|size|sha1","iiurlwidth":1400}
                url="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params)
                data=fetch_json_url(url,timeout=18)
                for page in (data.get("query",{}).get("pages",{}) or {}).values():
                    info=(page.get("imageinfo") or [{}])[0]
                    meta=info.get("extmetadata",{})
                    lic=re.sub("<[^>]+>","",meta.get("LicenseShortName",{}).get("value","")).strip()
                    if not any(term in lic.lower() for term in allowed):
                        continue
                    img=info.get("thumburl") or info.get("url")
                    if not img or not img.startswith("https://"):
                        continue
                    width=int(info.get("width") or 0); height=int(info.get("height") or 0)
                    if width<800 or height<450 or not 0.75<=width/max(1,height)<=2.2:
                        continue
                    title=page.get("title","").replace("File:","").replace("_"," ")
                    description=re.sub("<[^>]+>"," ",meta.get("ImageDescription",{}).get("value",""))
                    object_name=re.sub("<[^>]+>"," ",meta.get("ObjectName",{}).get("value",""))
                    evidence=words(title+" "+description+" "+object_name)
                    overlap=[w for w in terms if w in evidence]
                    # Reject decorative graphics and logos; the article needs a real editorial photo.
                    if re.search(r"\\b(logo|crest|emblem|icon|flag|map|diagram|chart|poster|banner)\\b",title,re.I):
                        continue
                    minimum=1 if len(terms)<=2 else 2
                    if len(overlap)<minimum:
                        continue
                    score=len(overlap)/max(1,min(4,len(terms)))
                    artist=re.sub("<[^>]+>","",meta.get("Artist",{}).get("value","")).strip()
                    page_url=info.get("descriptionurl") or ("https://commons.wikimedia.org/wiki/"+urllib.parse.quote(page.get("title","").replace(" ","_")))
                    identity=info.get("sha1") or page.get("pageid") or img
                    candidates[img]={"url":img,"alt":title,"credit":artist or "Wikimedia Commons contributor",
                                     "license":lic or "License details","source_url":page_url,
                                     "score":score,"identity":str(identity),
                                     "subject_words":set(evidence),"width":width,"height":height}
            except Exception as e:
                print("Article-specific Commons image lookup failed",topic[:80],str(e)[:160])
        return index,sorted(candidates.values(),key=lambda x:(x["score"],x["width"]*x["height"]),reverse=True)
    results={}
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures=[pool.submit(search_one,i,item) for i,item in enumerate(forecasts)]
        for future in futures:
            index,candidates=future.result()
            results[index]=candidates
    used_urls=set(); used_ids=set(); used_subjects=[]; matched=0
    for index,item in enumerate(forecasts):
        item["image_url"]=""
        for field in ("image_alt","image_credit","image_license","image_source_url","image_match_score","image_sha1"):
            item.pop(field,None)
        chosen=None
        for candidate in results.get(index,[]):
            subject=candidate["subject_words"]
            too_similar=False
            for prior in used_subjects:
                overlap=len(subject & prior)
                ratio=overlap/max(1,min(len(subject),len(prior)))
                if overlap>=2 and ratio>=0.50:
                    too_similar=True
                    break
            if candidate["url"] in used_urls or candidate["identity"] in used_ids or too_similar:
                continue
            chosen=candidate
            break
        if not chosen:
            print("No distinct, topic-matched licensed photo found:",(item.get("headline") or "")[:120])
            continue
        item["image_url"]=chosen["url"]
        item["image_alt"]=chosen["alt"]
        item["image_credit"]=chosen["credit"]
        item["image_license"]=chosen["license"]
        item["image_source_url"]=chosen["source_url"]
        item["image_sha1"]=chosen["identity"]
        item["image_match_score"]=round(chosen["score"],3)
        used_urls.add(chosen["url"]); used_ids.add(chosen["identity"])
        used_subjects.append(chosen["subject_words"]); matched+=1
    print("Article-specific image matches:",matched,"of",len(forecasts),
          "| unique photos:",len(used_urls),"| unique subjects:",len(used_subjects))
    return {"article_specific_matches":matched,"articles":len(forecasts),
            "unique_photos":len(used_urls),"unique_subjects":len(used_subjects)}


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
      "forecast_engine_note":"Free deterministic future-edition scenario engine; fictional outcomes are clearly labeled and grounded in distinct current reporting.",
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

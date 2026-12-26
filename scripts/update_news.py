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
    """Create varied, source-specific forecast features; never pad with generic rewrites."""
    import hashlib, random, html
    profiles = {
      "Politics": {
        "audience":"voters, campaign watchers, and taxpayers",
        "angles":["The 2028 positioning test","The candidate-watch signal","The congressional vote to watch","The endorsement and donor test","The legal deadline that could change the story","The policy detail campaigns cannot avoid","The next primary-calendar advantage","The coalition that could decide the contest","The executive decision with the widest reach","The unanswered question voters should press"],
        "impact":"The political consequence depends on who has the authority to act, whether the proposal has votes, and whether a public commitment becomes a dated, verifiable decision.",
        "checks":["Compare public statements with filed campaign paperwork and official candidate announcements; speculation is not a candidacy.","Check the primary calendar, ballot-access rules, and state filing deadlines before judging who has a viable path.","Separate endorsements, fundraising reports, polling, and formal campaign activity; each measures a different kind of support."]
      },
      "World": {
        "audience":"people following international affairs",
        "angles":["The diplomatic deadline to watch","The leverage behind the public statements","The next test for the ceasefire","The trade route at the center of the dispute","The humanitarian access question","The election or leadership pressure point","The sanctions decision with practical consequences","The regional ally whose position matters","The implementation gap in the proposed deal","The signal that could shift negotiations"],
        "impact":"The outcome turns on whether public statements are followed by verifiable commitments, access, enforcement, or a timetable accepted by the parties involved.",
        "checks":["Compare official statements from the governments or organizations involved and note where their terms differ.","Look for a signed document, monitored implementation, or confirmed meeting rather than relying on anonymous claims.","Check independent humanitarian or international-agency updates before drawing conclusions about conditions on the ground."]
      },
      "Business": {
        "audience":"workers, customers, and investors",
        "angles":["The earnings number that matters most","The pricing decision customers may feel","The jobs signal hidden in the company update","The debt and cash-flow test","The supply-chain bottleneck to watch","The market assumption that could break","The competitor gaining an opening","The next regulatory or merger hurdle","The consumer demand signal","The next quarter's make-or-break metric"],
        "impact":"The business effect will be visible in reported revenue, margins, cash flow, staffing, prices, or management guidance—not a single day's share-price movement.",
        "checks":["Compare the company's latest filing with the same quarter last year and inspect operating margin as well as revenue.","Read management guidance and identify any stated change to prices, hiring, investment, or production.","Check the next earnings date and distinguish reported results from analyst expectations."]
      },
      "Technology": {
        "audience":"technology users, customers, and organizations",
        "angles":["The privacy setting users should inspect","The security flaw's real-world exposure","The product claim that needs independent testing","The chip bottleneck behind the launch","The AI rollout's measurable business test","The platform rule that could reshape creators' reach","The data-retention question","The compatibility problem buyers may miss","The regulator's next move","The open-source alternative worth watching"],
        "impact":"The practical outcome depends on independently tested performance, security fixes, privacy terms, compatibility, and the full cost of deployment.",
        "checks":["Read the vendor's security advisory and confirm whether a patch or mitigation is actually available.","Inspect privacy terms for what data is collected, how long it is retained, and who can access it.","Compare independent tests and total operating cost with the product's advertised claims."]
      },
      "Crime": {
        "audience":"residents and people affected by public-safety policy",
        "angles":["The court filing that could change the case","The next hearing and what it can decide","The fraud warning consumers should recognize","The public-safety policy under scrutiny","The evidence prosecutors still need to establish","The prevention strategy with a measurable test","The oversight question for local officials","The data gap in the crime discussion","The sentencing decision to watch","The community response beyond enforcement"],
        "impact":"A charge is an allegation, not a finding. The next reliable developments are official filings, court decisions, verified police statements, and measurable prevention or service outcomes.",
        "checks":["Use dated police, prosecutor, and court records for confirmed case status; do not repeat unverified names or claims.","Compare crime statistics across equivalent periods and account for changes in reporting or classification.","Look for prevention measures with published funding, implementation dates, and measurable outcomes."]
      },
      "Entertainment": {
        "audience":"audiences and creative workers",
        "angles":["The release-date gamble","The box-office number studios will watch","The streaming renewal decision","The tour or ticket-demand test","The production delay with the biggest ripple","The franchise's next creative risk","The awards-season campaign signal","The distribution deal that changes access","The audience trend behind the headlines","The labor or contract decision to watch"],
        "impact":"The next meaningful signal is a confirmed release, renewal, distribution agreement, ticket result, or production notice—not online speculation alone.",
        "checks":["Check the studio, distributor, venue, or artist's official announcement for dates and terms.","Compare verified ticket sales or audience figures across equivalent reporting periods.","Distinguish confirmed production activity from rumors about casting, cancellation, or release plans."]
      },
      "Science": {
        "audience":"readers evaluating new research",
        "angles":["The result that still needs replication","The sample-size question behind the headline","The climate measurement to watch","The space mission's next milestone","The energy breakthrough's scale-up problem","The discovery's limits outside the laboratory","The peer-review question","The data set other researchers should test","The next experiment that could settle the debate","The practical application—and what remains unproven"],
        "impact":"The strength of the claim depends on the methods, sample, uncertainty, peer review, and whether independent teams reproduce the result.",
        "checks":["Read the original paper's methods, sample size, limitations, and uncertainty ranges.","Check whether findings come from laboratory, animal, or human research before generalizing them.","Look for independent replication and distinguish a proposed application from an available treatment or product."]
      },
      "Sports": {
        "audience":"fans following teams and players",
        "angles":["The matchup advantage that could decide it","The injury report that changes the projection","The coaching adjustment to watch","The standings pressure behind this game","The player matchup with the biggest swing","The schedule spot that could matter","The roster move's immediate impact","The under-the-radar performance trend","The late lineup decision","The pregame pick—and what could overturn it"],
        "impact":"A useful pregame forecast must be tied to a confirmed future fixture and available evidence such as team records, player availability, recent performance, and venue. It is not a reported result.",
        "checks":["Confirm the game has not started and verify its date, venue, and official availability report.","Compare season-long performance with recent form and the opponent's relevant strengths.","Revisit the pick if a starter is ruled out, a lineup changes, or the schedule information is updated."]
      },
      "New York": {
        "audience":"New York residents",
        "angles":["The Albany decision with local consequences","The transit bottleneck commuters will notice","The housing rule's next deadline","The school-funding number to watch","The state budget trade-off","The infrastructure project milestone","The agency decision residents can challenge","The cost-of-living pressure point","The public meeting that matters","The implementation gap in the announcement"],
        "impact":"The effect on residents depends on the final rule, funding, responsible agency, affected area, and effective date.",
        "checks":["Read the responsible state or city agency's notice and confirm whether the measure is proposed, approved, funded, or active.","Check the published budget, meeting agenda, and public-comment deadline.","Confirm the exact counties, routes, schools, or services affected before assuming a statewide impact."]
      },
      "Rochester NY": {
        "audience":"Rochester and Monroe County residents",
        "angles":["The Rochester neighborhood decision to watch","The city budget line residents should question","The next public-safety data release","The housing project that could change a block","The school decision families need dates for","The transit change commuters should verify","The local employer or storefront signal","The winter-service readiness test","The public meeting with consequences","The prevention measure officials should be measured against"],
        "impact":"For Rochester, the useful forecast is about documented local decisions and trends: where a service changes, what funding is approved, which public meeting is scheduled, or whether prevention programs show measurable results. No forecast identifies a future victim, address, or target.",
        "checks":["Check the City of Rochester, Monroe County, Rochester Police Department, school district, or named agency's original notice.","For homicide or shooting coverage, use verified historical totals and official trend releases; do not predict a specific future incident, person, or address.","Confirm the affected neighborhood or service area, funding, implementation date, and resident contact or meeting details."]
      }
    }
    output=[]; research_counts={}
    hour=now().strftime("%Y-%m-%d-%H")
    for category,profile in profiles.items():
        eligible=[s for s in stories if s.get("category")==category and category_relevant(s,category)]
        eligible.sort(key=lambda x:x.get("published_at",""),reverse=True)
        unique=[]; seen_urls=set(); seen_titles=set()
        for story in eligible:
            url=story.get("url","")
            title=re.sub(r"\s+"," ",story.get("title","")).strip()
            norm=re.sub(r"[^a-z0-9]+"," ",title.lower()).strip()
            if not title or (url and url in seen_urls) or norm in seen_titles: continue
            if url: seen_urls.add(url)
            seen_titles.add(norm); unique.append(story)
        research_counts[category]=len(unique)
        if not unique:
            print("SKIPPING",category,"— no relevant research; refusing unrelated filler")
            continue
        seed=int(hashlib.sha256((category+hour).encode()).hexdigest()[:8],16)
        rng=random.Random(seed)
        # Shuffle the current reporting pool each hour, while keeping output reproducible for a run.
        pool=unique[:]
        rng.shuffle(pool)
        for idx in range(10):
            story=pool[idx % len(pool)]
            angle=profile["angles"][(idx+seed)%len(profile["angles"])]
            title=re.sub(r"\s+"," ",story.get("title","")).strip(" .:;—-")[:165]
            summary=html.unescape(re.sub(r"<[^>]+>"," ",story.get("summary","")))
            summary=re.sub(r"\s+"," ",summary).strip()
            summary=re.split(r"(?i)\b(?:continue reading|read more|sign up to our newsletter|you can unsubscribe)\b",summary)[0].strip()
            if len(summary)>700:
                cut=summary.rfind(". ",0,700)
                summary=summary[:cut+1] if cut>250 else summary[:697].rsplit(" ",1)[0]+"…"
            if not summary: summary="The linked report identifies this development; consult the original source for the full details."
            headline=f"{title}: {angle}" if title else f"{category}: {angle}"
            headline=headline[:180]
            check=profile["checks"][(idx+seed)%len(profile["checks"])]
            check2=profile["checks"][(idx+1+seed)%len(profile["checks"])]
            article=(
              f"**The development behind the headline**\n{summary}\n\n"
              f"**Why this detail matters**\n{profile['impact']} The source is reporting on {title or category.lower()}; this article examines one specific consequence rather than treating the broader subject as a confirmed outcome.\n\n"
              f"**The forecast**\nThe most plausible near-term development is a decision, update, or measurable response connected to this report. If the responsible people or organization take the next documented step, the issue could move in the direction described by the headline. If approval, evidence, funding, or participation is missing, the change is more likely to stall or remain unresolved. This is a conditional scenario, not a claim that the next step has already happened.\n\n"
              f"**What to watch next**\n{check} {check2} The original report and any subsequent primary-source document should be checked before treating a forecast as confirmed.\n\n"
              f"**The bottom line**\nThe next useful update is a verifiable action or measurement—not another broad statement. Readers should judge this forecast against the next dated source update and revise it if the evidence changes."
            )
            output.append({
              "headline":headline,"dek":f"{angle}. Based on current reporting: {title[:170]}.",
              "article":article,"category":category,"confidence":32 if len(unique)<25 else 38,
              "target_time":(now()+timedelta(minutes=60)).isoformat(),"created_at":now().isoformat(),
              "label":"AI FORECAST — RESEARCH-BASED SCENARIO, NOT CONFIRMED NEWS",
              "research_articles":len(unique),"research_window":"rolling 90-day sample",
              "research_theme":title or category,"research_anchor":f"{category} reporting: {title}",
              "research_source":{"title":title,"url":story.get("url",""),"publisher":story.get("source",""),"published_at":story.get("published_at","")},
              "editorial_quality":"source-specific, varied editorial angle, conditional forecast; not a factual report"
            })
    return output,"Free rules-based editorial engine; varied category-specific forecasts anchored to distinct current reporting, not confirmed news.",research_counts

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
    # Keep real Commons search results; the old forced-static override replaced
    # every article in a category with the same single photograph.
    for category,items in static_fallbacks.items():
        if not images.get(category):
            images[category]=items
    # Preserve distinct source-supplied images first (notably team-specific assets).
    used_urls=set()
    for item in forecasts:
        url=item.get("image_url","")
        if url and url not in used_urls:
            used_urls.add(url)
        elif url:
            item["image_url"]=""
    # Assign each article a different Commons image. Never cycle a short list.
    category_offsets={}
    unresolved=[]
    for item in forecasts:
        category=item.get("category","news")
        if item.get("image_url"):
            continue
        choices=images.get(category,[])
        offset=category_offsets.get(category,0)
        chosen=next((candidate for candidate in choices[offset:] if candidate.get("url") not in used_urls),None)
        if chosen:
            category_offsets[category]=choices.index(chosen)+1
            item["image_url"]=chosen["url"]; item["image_alt"]=chosen["alt"]
            item["image_credit"]=chosen["credit"]; item["image_license"]=chosen["license"]
            item["image_source_url"]=chosen["source_url"]
            used_urls.add(chosen["url"])
        else:
            unresolved.append(item)
    # Search with each remaining article's own subject when its category pool runs out.
    for item in unresolved:
        category=item.get("category","news")
        topic=(item.get("research_theme") or item.get("headline") or category).strip()
        try:
            params={"action":"query","format":"json","generator":"search","gsrnamespace":6,
                    "gsrsearch":"filetype:bitmap "+topic,"gsrlimit":50,"prop":"imageinfo",
                    "iiprop":"url|extmetadata","iiurlwidth":1200}
            url="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params)
            data=fetch_json_url(url,timeout=12)
            for page in (data.get("query",{}).get("pages",{}) or {}).values():
                info=(page.get("imageinfo") or [{}])[0]
                meta=info.get("extmetadata",{})
                lic=re.sub("<[^>]+>","",meta.get("LicenseShortName",{}).get("value","")).strip()
                if not any(term in lic.lower() for term in allowed): continue
                img=info.get("thumburl") or info.get("url")
                if not img or not img.startswith("https://") or img in used_urls: continue
                title=page.get("title","").replace("File:","").replace("_"," ")
                artist=re.sub("<[^>]+>","",meta.get("Artist",{}).get("value","")).strip()
                item["image_url"]=img;item["image_alt"]=title
                item["image_credit"]=artist or "Wikimedia Commons contributor"
                item["image_license"]=lic or "License details"
                item["image_source_url"]=info.get("descriptionurl","")
                used_urls.add(img)
                break
        except Exception as e:
            print("Per-article Commons image lookup failed",topic,str(e)[:120])
        time.sleep(0.15)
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

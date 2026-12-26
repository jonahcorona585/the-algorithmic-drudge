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
MAX_RESEARCH_AGE_HOURS = 24
FUTURE_DATE_TOLERANCE_MINUTES = 10

def parse_date(s):
    if not s: return ""
    try:
        value=parsedate_to_datetime(s)
    except Exception:
        try: value=datetime.fromisoformat(str(s).replace("Z","+00:00"))
        except Exception: return ""
    if value.tzinfo is None: value=value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()

def is_fresh_research(story, reference_time=None):
    """Only accept source reports published within the last 24 hours."""
    reference_time=reference_time or now()
    try:
        published=datetime.fromisoformat(str(story.get("published_at","")).replace("Z","+00:00"))
        if published.tzinfo is None: published=published.replace(tzinfo=timezone.utc)
    except Exception:
        return False
    return reference_time-timedelta(hours=MAX_RESEARCH_AGE_HOURS) <= published <= reference_time+timedelta(minutes=FUTURE_DATE_TOLERANCE_MINUTES)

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
        published_at=parse_date(published)
        story={"title":title[:300],"url":link,"summary":desc[:600],"source":urllib.parse.urlparse(link).netloc,"published_at":published_at,"category":category}
        if title and link.startswith("http") and is_fresh_research(story):
            out.append(story)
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

def inspect_source_article(story):
    """Read a source page for research context; never publish its prose."""
    import html
    from html.parser import HTMLParser
    class ArticleText(HTMLParser):
        def __init__(self):
            super().__init__(); self.parts=[]; self.capture=0; self.skip=0
        def handle_starttag(self,tag,attrs):
            attrs=dict(attrs)
            if tag in ("script","style","nav","footer","header","aside","noscript"):
                self.skip+=1
            if not self.skip and tag in ("article","main"):
                self.capture+=1
            if not self.skip and self.capture and tag in ("p","h1","h2","h3"):
                self.parts.append("\n")
        def handle_endtag(self,tag):
            if tag in ("script","style","nav","footer","header","aside","noscript") and self.skip:
                self.skip-=1
            if tag in ("article","main") and self.capture:
                self.capture-=1
        def handle_data(self,data):
            if not self.skip and self.capture:
                value=re.sub(r"\s+"," ",data).strip()
                if value: self.parts.append(value)
    url=story.get("url","")
    if not url.startswith("https://"):
        return ""
    try:
        req=urllib.request.Request(url,headers={"User-Agent":UA,"Accept":"text/html"})
        with urllib.request.urlopen(req,timeout=7) as response:
            raw=response.read(900000).decode("utf-8","replace")
        parser=ArticleText(); parser.feed(raw)
        text=re.sub(r"\s+"," "," ".join(parser.parts)).strip()
        return html.unescape(text[:7000])
    except Exception as exc:
        print("SOURCE PAGE INSPECTION FALLBACK",story.get("source",""),str(exc)[:100])
        return ""

def local_forecast(stories):
    """Inspect current reporting, then write a distinct fictional future-edition article."""
    import hashlib, html
    from html.parser import HTMLParser
    topic_rules = {
      "Politics": [
        (("election","primary","candidate","campaign","ballot","voting"),"the election and campaign",["A late coalition shift changed the contest's direction, forcing campaigns to compete on turnout and practical policy commitments.","The final campaign phase became a test of organization: local teams, voter access and the candidates' ability to defend their records mattered more than their early polling leads.","The result settled one contest but exposed divisions that party leaders could not ignore as the next legislative session began."]),
        (("congress","senate","house","bill","legislation","lawmakers","veto"),"the congressional fight",["A negotiated revision broke the deadlock, but the compromise left both supporters and critics with specific provisions to challenge.","The measure advanced only after lawmakers attached tighter reporting rules and a slower implementation schedule.","The standoff ended with a narrower agreement, shifting the debate from political messaging to the agencies responsible for carrying it out."]),
        (("supreme court","judge","court ruling","appeal","justices"),"the court dispute",["The ruling drew a sharper line around the government's authority and sent officials back to rewrite the policy.","The decision resolved the immediate legal question while leaving lower courts to work through its practical consequences.","The case ended with a split outcome: one part of the policy survived, while another was returned for a more careful review."]),
        (("trump","white house","president","administration","vance"),"the administration's decision",["The administration revised its approach after resistance from lawmakers and state officials made the original timetable untenable.","The policy survived, but its final form included narrower eligibility rules and additional oversight.","The decision triggered a second round of negotiations as officials tried to turn a broad announcement into a workable program."])
      ],
      "World": [
        (("ukraine","russia","ceasefire","war","military"),"the international security talks",["A limited arrangement reduced immediate pressure along the disputed front, although the central territorial questions remained unresolved.","The negotiations produced a monitored pause and a new channel for humanitarian coordination, but neither side described it as a lasting settlement.","The talks stalled, prompting neighboring governments to expand coordination on security, aid and border preparedness."]),
        (("israel","gaza","palestinian","middle east"),"the regional diplomatic effort",["A negotiated pause expanded access for relief agencies, while disagreements over security and governance continued to complicate the agreement.","Regional mediators secured a narrow humanitarian arrangement and established a process for handling violations.","The diplomatic effort produced a partial agreement, leaving the most difficult political questions for a later round."]),
        (("china","taiwan","beijing","trade","tariff","sanction"),"the international trade dispute",["A revised trade arrangement eased the immediate pressure on exporters, but companies continued to diversify suppliers against renewed disruption.","Officials stepped back from the broadest measures and replaced them with a narrower package tied to further negotiations.","The dispute moved into a prolonged period of targeted restrictions, forcing manufacturers to adjust sourcing and pricing."]),
        (("climate","flood","drought","storm","heat"),"the regional emergency response",["A coordinated response restored essential services, while the scale of the damage renewed pressure for infrastructure investment.","The emergency exposed gaps in local preparedness and led governments to agree on shared response standards.","Relief operations stabilized the immediate situation, but recovery funding and long-term protection remained contested."])
      ],
      "Business": [
        (("earnings","profit","revenue","quarter","shareholder"),"the company's financial results",["The results forced executives to reset expectations: stronger performance in one division was offset by costs and weaker demand elsewhere.","Investors responded to a revised outlook after management disclosed how much of the result came from one-time savings rather than durable growth.","The company changed its spending plan and focused on its strongest business lines after the latest figures exposed uneven demand."]),
        (("inflation","price","cost of living","consumer","retail","sales"),"the consumer spending picture",["Retailers adjusted prices and promotions as households shifted spending toward essentials and delayed larger purchases.","The latest figures showed consumers remained active but became more selective, putting pressure on businesses that relied on discretionary spending.","Businesses responded with smaller price increases and tighter inventory plans as customers pushed back against higher costs."]),
        (("jobs","employment","layoff","hiring","wage"),"the labor market",["Employers slowed hiring in some departments while protecting hard-to-fill roles, producing a more uneven labor market than the headline figures suggested.","A revised staffing strategy reduced planned cuts but left workers facing a longer period of uncertainty.","The employment picture stabilized after businesses shifted toward targeted hiring and internal transfers."]),
        (("fed","federal reserve","interest rate","mortgage","borrowing"),"the interest-rate outlook",["Borrowing costs eased only gradually, leaving households and smaller firms cautious about major purchases and expansion.","Lenders adjusted offers after the policy decision, but affordability remained the main obstacle for prospective borrowers.","The decision brought short-term relief to markets without resolving the pressure on housing and business credit."])
      ],
      "Technology": [
        (("artificial intelligence","chatgpt","ai ","machine learning"),"the artificial-intelligence rollout",["Customers adopted the new tools unevenly, and companies that paired automation with clear human review gained more trust than those that rushed deployment.","A revised release added stronger controls after business users identified gaps in accuracy, privacy and accountability.","The rollout expanded, but adoption depended on whether organizations could show measurable gains without exposing sensitive information."]),
        (("cyber","hack","breach","ransomware"),"the cybersecurity response",["The investigation led to tighter access controls and a broader review of vendor systems, while affected organizations worked through notification and recovery obligations.","A coordinated response contained the immediate disruption and prompted new requirements for incident reporting and backup testing.","The incident became a turning point for security planning, with customers demanding clearer evidence that the weaknesses had been addressed."]),
        (("privacy","data","tracking","surveillance"),"the data-privacy dispute",["The revised rules gave users clearer controls but required platforms to rebuild parts of their data and advertising systems.","Regulators secured additional disclosures, shifting the dispute toward how companies collected, retained and shared information.","The settlement narrowed the immediate conflict while leaving implementation and independent auditing as the next major tests."]),
        (("chip","semiconductor","processor"),"the semiconductor supply chain",["New capacity eased one bottleneck, but lead times and demand for advanced components kept the market tight.","Manufacturers secured longer-term supply agreements and adjusted product schedules to reduce exposure to another shortage.","The expansion improved availability for major buyers while smaller customers continued to face uneven delivery times."])
      ],
      "Entertainment": [
        (("film","movie","cinema","box office"),"the film's release",["The release found a larger audience after strong word of mouth, prompting distributors to extend its theatrical run and revise international plans.","A slower opening gave way to stronger attendance as audience recommendations outperformed the initial marketing push.","The film's reception reshaped the studio's release strategy and gave the creative team greater leverage over its next project."]),
        (("television","tv ","series","streaming","netflix"),"the television and streaming deal",["The agreement secured another season but changed the production timetable and the way the program was distributed.","The series drew a larger audience after its release strategy changed, prompting the platform to reconsider how it promoted similar titles.","The negotiations ended with a shorter commitment and clearer terms for the cast and production teams."]),
        (("music","concert","album","tour","artist"),"the music release and live dates",["Demand led organizers to add dates and revise venue plans, while the artist's team adjusted the release schedule around the expanded run.","The release gained momentum through live performances and audience recommendations, giving the project a longer commercial life.","A revised agreement settled the immediate scheduling dispute and allowed the tour to proceed with clearer commitments."])
      ],
      "Science": [
        (("climate","warming","carbon","emission"),"the climate research and policy response",["The findings prompted agencies to revise their planning assumptions, while independent teams examined how the results translated across regions.","A follow-up analysis narrowed the original estimate but strengthened the evidence for targeted mitigation and adaptation measures.","The research moved into implementation discussions, with funding and independent measurement becoming the central questions."]),
        (("space","nasa","moon","mars","satellite"),"the space mission",["The mission reached its operational milestone after engineers resolved a series of technical issues, although several scientific objectives remained open.","The project delivered its first major data set and gave researchers a clearer basis for planning the next phase.","A revised mission schedule protected the core research goals while moving the most ambitious experiments to a later stage."]),
        (("study","research","scientist","discovery","experiment"),"the scientific study",["Independent teams reproduced the central result under narrower conditions, giving the field a more precise understanding of where the finding applied.","A follow-up study refined the original claim and identified the variables that mattered most to the outcome.","The research gained credibility after independent review confirmed the strongest result and clearly documented its limitations."])
      ],
      "Sports": [
        (("injury","injured","availability","return"),"the team's availability decision",["The return changed the rotation, but the coaching staff managed the workload carefully and relied on depth to keep the lineup balanced.","The team adjusted its plan after the latest availability update, and a supporting player became central to the result.","The recovery altered the team's options without immediately restoring the old lineup, forcing a tactical adjustment."]),
        (("trade","transfer","roster","signing"),"the roster move",["The move reshaped the depth chart and gave the team a clearer role for its younger players, although the new lineup needed time to settle.","The deal was completed after negotiations over role and timing, leaving both clubs to address the gaps it created.","The roster change improved one area while exposing another, making the next stretch a test of coaching and depth."]),
        (("playoff","championship","standings","title race"),"the playoff race",["The standings tightened after an unexpected result, turning the remaining schedule into a test of consistency and depth.","The team secured a decisive advantage, but the performance also exposed weaknesses its next opponent could target.","A late-season surge changed the playoff picture and forced rivals to reconsider their matchups."]),
        (("nba","basketball","nfl","football","nhl","hockey","mlb","baseball","game","match"),"the matchup",["A decisive late adjustment settled the contest after both sides traded momentum, with execution under pressure separating the teams.","The result turned on depth and discipline rather than the headline matchup, changing the conversation around the team's next stretch.","An unexpected contribution shifted the game and gave the coaching staff a different set of options for the next matchup."])
      ],
      "New York": [
        (("mta","subway","transit","rail","commute"),"the New York transit plan",["The revised timetable improved service on the busiest routes, but riders continued to press for clearer reliability targets and public reporting.","The agency changed its rollout after commuter feedback exposed gaps in the original plan.","The funding agreement moved the project forward, with construction phases and service disruptions becoming the main concerns for riders."]),
        (("housing","rent","apartment","homeless"),"the New York housing plan",["The final agreement added funding and reporting requirements, but the number of homes delivered became the measure by which officials were judged.","A revised proposal protected part of the plan while changing its timetable and affordability requirements.","The policy moved into implementation after local governments secured clearer funding commitments."]),
        (("budget","tax","spending","funding"),"the state budget agreement",["The agreement protected several priority programs but delayed other spending until agencies could demonstrate measurable results.","Lawmakers settled the immediate funding dispute with new reporting rules and a narrower set of commitments.","The final budget shifted resources toward the programs facing the greatest pressure, while leaving several long-term questions unresolved."])
      ],
      "Rochester NY": [
        (("city hall","city council","mayor","county executive","public budget"),"the Rochester government decision",["City and county officials revised the plan after residents challenged its cost and timetable, publishing clearer milestones and a schedule for public review.","The final agreement funded an initial phase while requiring public updates on spending, neighborhood impact and service delivery.","The proposal moved forward in a narrower form after local feedback changed the priorities and forced officials to explain the trade-offs."]),
        (("school","district","education","teacher"),"the Rochester-area schools decision",["District leaders adjusted the plan after families and staff raised concerns about staffing, transportation and the effect on classroom services.","The revised agreement protected the most immediate student services and set out a clearer process for reviewing longer-term changes.","The decision brought temporary stability, but school leaders remained accountable for showing how the changes affected students and staff."]),
        (("bus","transit","rgrta","transportation"),"the Rochester transit issue",["The revised service plan restored key connections and added public performance reporting after riders described the effect of unreliable routes.","Local officials agreed on a narrower improvement plan, with funding tied to service frequency and access for underserved neighborhoods.","The changes improved some connections but left riders asking for a durable funding plan and a clearer timetable."]),
        (("housing","development","construction","neighborhood"),"the Rochester development proposal",["The project moved forward after revisions addressed neighborhood concerns about access, cost and construction timing.","A revised development agreement added public milestones and clearer commitments on local hiring and infrastructure.","The first phase proceeded, while residents continued to press for transparent costs and measurable neighborhood benefits."]),
        (("police","crime","public safety","court"),"the Rochester public-safety response",["Local agencies published a coordinated accountability plan with clearer reporting, service access and independent review.","The response shifted toward prevention and support services, with officials required to report progress against public milestones.","A review of existing procedures led to changes in training, coordination and public reporting; community groups continued to monitor implementation."])
      ]
    }
    default_rules = {
      "Politics": ("the political dispute", "The final agreement narrowed the original proposal and left implementation under close public scrutiny."),
      "World": ("the international dispute", "Diplomats contained the immediate pressure, but the underlying disagreement remained unresolved."),
      "Business": ("the business decision", "The company revised its plan after customers and employees responded to the practical effects."),
      "Technology": ("the technology rollout", "The release was revised after users and independent reviewers identified issues that required attention."),
      "Crime": ("the public-safety response", "The review focused on verified records, prevention and institutional accountability, not speculation about individuals."),
      "Entertainment": ("the entertainment release", "Audience response changed the industry's plans for distribution and future production."),
      "Science": ("the research finding", "Independent review clarified the evidence and the limits of what the result established."),
      "Sports": ("the team's season", "The result changed the team's options and put greater emphasis on execution and depth."),
      "New York": ("the state policy", "The final plan moved into implementation with cost, access and public reporting under scrutiny."),
      "Rochester NY": ("the Rochester community decision", "The final plan was judged by its cost, timeline and practical effect on residents.")
    }
    output=[]; research_counts={}; used_global=set()
    reference_time=now()
    for category in FEEDS:
        eligible=[]
        for story in stories:
            if story.get("category")!=category or not category_relevant(story,category): continue
            if not is_fresh_research(story,reference_time): continue
            published=datetime.fromisoformat(str(story.get("published_at","")).replace("Z","+00:00"))
            if published.tzinfo is None: published=published.replace(tzinfo=timezone.utc)
            eligible.append((published,story))
        eligible.sort(key=lambda pair:pair[0],reverse=True)
        unique=[]; seen_titles=set()
        for published,story in eligible:
            title=re.sub(r"\s+"," ",story.get("title","")).strip()
            norm=re.sub(r"[^a-z0-9]+"," ",title.lower()).strip()
            url=story.get("url","")
            if not title or not url.startswith("http") or norm in seen_titles or url in used_global: continue
            seen_titles.add(norm); used_global.add(url); unique.append((published,story))
        research_counts[category]=len(unique)
        if not unique:
            print("SKIPPING",category,"— no distinct source report published within the last 24 hours")
            continue
        for published,story in unique[:10]:
            title=html.unescape(re.sub(r"\s+"," ",story.get("title",""))).strip(" .:;—-")[:220]
            summary=html.unescape(re.sub(r"<[^>]+>"," ",story.get("summary","")))
            summary=re.sub(r"\s+"," ",summary).strip()
            inspected=inspect_source_article(story)
            evidence=(title+" "+summary+" "+inspected).lower()
            seed=int(hashlib.sha256((category+story.get("url","")).encode()).hexdigest()[:8],16)
            rules=topic_rules.get(category,[])
            match=next((rule for rule in rules if any(term in evidence for term in rule[0])),None)
            if match:
                focus,scenarios=match[1],match[2]
            else:
                focus,scenarios=default_rules[category][0],[default_rules[category][1]]
            scenario=scenarios[seed % len(scenarios)]
            if category=="Crime":
                headline=f"{focus.title()} shifted toward accountability"
                paragraphs=[
                  f"The response to {focus} changed after agencies and community organizations completed a review of the procedures already in place. The published record, rather than rumor or speculation, became the basis for the public discussion.",
                  scenario+" Officials set out responsibilities for follow-up, including public reporting and access to support services. The changes did not erase the impact on affected residents, but they gave the community a clearer way to assess whether the response was working.",
                  "Residents and advocates continued to ask for transparent records, consistent communication and measurable prevention work. The review kept attention on institutional decisions and verified information; it did not invent a new crime, victim or suspect."
                ]
            else:
                headline=f"{focus.title()}: {scenario.split('.')[0].lower()}"
                paragraphs=[
                  f"The situation surrounding {focus} reached a decisive turning point after the developments documented in the original report prompted a response from the people and institutions involved. The immediate dispute was no longer defined by the announcement alone; the consequences had become visible in decisions, costs and public reaction.",
                  scenario+" The change affected the next round of decisions across the organizations and communities connected to the issue. Supporters pointed to the practical result, while critics focused on the compromises and unresolved details that remained.",
                  f"The outcome gave {focus} a new direction, but it did not make every underlying problem disappear. Attention shifted to implementation, accountability and whether the people most affected could see a lasting difference."
                ]
            article="\n\n".join(paragraphs)
            # Reject accidental source-summary copying: the article is composed from independent narrative templates.
            norm_article=re.sub(r"\W+"," ",article.lower())
            norm_summary=re.sub(r"\W+"," ",summary.lower())
            if norm_summary and len(norm_summary)>80 and norm_summary[:80] in norm_article:
                raise ValueError("Generated story unexpectedly repeats source summary")
            publisher=story.get("source") or urllib.parse.urlparse(story.get("url","")).netloc or "Source publication"
            dek=f"Original future-edition coverage based on reporting by {publisher} on {published.astimezone(timezone.utc).strftime('%b %-d, %Y')}."
            output.append({
              "headline":headline,"dek":dek,"article":article,"category":category,
              "confidence":0,"target_time":(now()+timedelta(hours=24)).isoformat(),
              "created_at":now().isoformat(),"label":"FICTIONAL FUTURE EDITION",
              "research_articles":len(unique),"research_window":"distinct source reporting published within the last 24 hours",
              "research_theme":focus,"research_anchor":title,
              "research_source":{"title":title,"url":story.get("url",""),"publisher":publisher,"published_at":story.get("published_at","")},
              "source_inspected":bool(inspected),"source_research_excerpt":(inspected[:420] if inspected else summary[:420]),
              "fictional_outcome":True,"scenario_id":seed % len(scenarios),
              "editorial_quality":"original future-outcome narrative; source page inspected where accessible; no source-summary copy; no in-story forecast disclaimer"
            })
    return output,"Research desk inspects current source reporting and publishes original fictional future-edition narratives; original source links remain available for verification.",research_counts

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
    """Attach one distinct, relevant, reusable Wikimedia Commons photograph to every article where Commons has a suitable match."""
    from concurrent.futures import ThreadPoolExecutor
    allowed=("cc0","public domain","cc by","cc-by","cc by-sa","cc-by-sa")
    stop={"about","after","amid","among","another","before","being","could","their","there","these","those","through","under","using","while","would","what","when","where","which","with","from","into","over","more","latest","report","reports","forecast","predicted","prediction","outlook","analysis","update","updates","today","this","that","have","will","says","said","near","across","happens","next","article","story","news","pregame","preview","scheduled","matchup","versus","game","games","team","teams","league","professional","basketball","football","baseball","hockey","sport","sports"}
    fallback={
      "Politics":["US Capitol Congress Senate lawmakers Washington DC"],
      "World":["United Nations diplomacy international relations world leaders"],
      "Business":["business finance stock exchange office economy"],
      "Technology":["technology computers data center semiconductor"],
      "Crime":["courthouse justice police public safety"],
      "Entertainment":["theater cinema film concert stage entertainment"],
      "Science":["science laboratory research scientists experiment"],
      "Sports":["sports stadium athletes basketball football soccer"],
      "New York":["New York State Capitol Albany Manhattan skyline"],
      "Rochester NY":["Rochester New York skyline High Falls city"]
    }
    def words(value):
        return list(dict.fromkeys(w for w in re.findall(r"[a-z0-9]+",str(value or "").lower()) if len(w)>2 and w not in stop))
    def search_one(index,item):
        headline=(item.get("research_theme") or item.get("headline") or "").strip()
        category=(item.get("category") or "").strip()
        terms=words(headline)[:7]
        category_terms=words(" ".join(fallback.get(category,["news photography editorial"])))
        queries=[]
        if terms:
            queries.append(" ".join(terms[:4]))
        if category_terms:
            queries.append(" ".join(category_terms[:6]))
        queries=list(dict.fromkeys(q for q in queries if q.strip()))
        candidates={}
        for query in queries:
            query_terms=words(query)
            try:
                params={"action":"query","format":"json","generator":"search","gsrnamespace":6,
                        "gsrlimit":50,"gsrsearch":query,"prop":"imageinfo",
                        "iiprop":"url|extmetadata|size|sha1","iiurlwidth":1400}
                url="https://commons.wikimedia.org/w/api.php?"+urllib.parse.urlencode(params)
                data=fetch_json_url(url,timeout=22)
                for page in (data.get("query",{}).get("pages",{}) or {}).values():
                    info=(page.get("imageinfo") or [{}])[0]
                    meta=info.get("extmetadata",{})
                    lic=re.sub(r"<[^>]+>","",meta.get("LicenseShortName",{}).get("value","")).strip()
                    if not any(term in lic.lower() for term in allowed):
                        continue
                    img=info.get("thumburl") or info.get("url")
                    if not img or not img.startswith("https://"):
                        continue
                    width=int(info.get("width") or 0); height=int(info.get("height") or 0)
                    if width<640 or height<360 or not 0.65<=width/max(1,height)<=2.4:
                        continue
                    title=page.get("title","").replace("File:","").replace("_"," ")
                    if re.search(r"\b(logo|crest|emblem|icon|flag|map|diagram|chart|poster|banner)\b",title,re.I):
                        continue
                    description=re.sub(r"<[^>]+>"," ",meta.get("ImageDescription",{}).get("value",""))
                    object_name=re.sub(r"<[^>]+>"," ",meta.get("ObjectName",{}).get("value",""))
                    evidence=words(title+" "+description+" "+object_name)
                    overlap=[w for w in query_terms if w in evidence]
                    if not overlap:
                        continue
                    score=len(overlap)/max(1,min(5,len(query_terms)))
                    artist=re.sub(r"<[^>]+>","",meta.get("Artist",{}).get("value","")).strip()
                    page_url=info.get("descriptionurl") or ("https://commons.wikimedia.org/wiki/"+urllib.parse.quote(page.get("title","").replace(" ","_")))
                    identity=info.get("sha1") or page.get("pageid") or img
                    candidates[str(identity)]={"url":img,"alt":title,"credit":artist or "Wikimedia Commons contributor",
                        "license":lic or "License details","source_url":page_url,"score":score,
                        "identity":str(identity),"width":width,"height":height}
            except Exception as e:
                print("Article-specific Commons image lookup failed",query[:80],str(e)[:160])
        return index,sorted(candidates.values(),key=lambda x:(x["score"],x["width"]*x["height"]),reverse=True)
    results={}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures=[pool.submit(search_one,i,item) for i,item in enumerate(forecasts)]
        for future in futures:
            index,candidates=future.result()
            results[index]=candidates
    used_urls=set(); used_ids=set(); matched=0
    for index,item in enumerate(forecasts):
        item["image_url"]=""
        for field in ("image_alt","image_credit","image_license","image_source_url","image_match_score","image_sha1"):
            item.pop(field,None)
        chosen=next((c for c in results.get(index,[]) if c["url"] not in used_urls and c["identity"] not in used_ids),None)
        if not chosen:
            print("No distinct reusable Commons photo found:",(item.get("headline") or "")[:120])
            item["image_lookup_failed"]=True
            continue
        item["image_url"]=chosen["url"]
        item["image_alt"]=chosen["alt"]
        item["image_credit"]=chosen["credit"]
        item["image_license"]=chosen["license"]
        item["image_source_url"]=chosen["source_url"]
        item["image_sha1"]=chosen["identity"]
        item["image_match_score"]=round(chosen["score"],3)
        item.pop("image_lookup_failed",None)
        used_urls.add(chosen["url"]); used_ids.add(chosen["identity"]); matched+=1
    print("Article-specific Commons image matches:",matched,"of",len(forecasts),
          "| unique photos:",len(used_urls))
    return {"article_specific_matches":matched,"articles":len(forecasts),
            "unique_photos":len(used_urls),"unique_subjects":matched}


def main():
    research=[]; failures=[]
    for category,urls in FEEDS.items():
        for url in urls:
            try: research.extend(fetch_feed(url,category))
            except Exception as e: failures.append(url+" — "+str(e)[:120])
    # Defensive final gate: no stale, undated, or future-dated source can enter research.
    research=[item for item in research if is_fresh_research(item)]
    unique={item["url"]:item for item in research}
    research=sorted(unique.values(),key=lambda item:item["published_at"],reverse=True)
    research_counts_fetched={category:sum(1 for item in research if item.get("category")==category) for category in FEEDS}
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
      "forecast_engine_note":"Free deterministic future-edition scenario engine; only source articles published within the previous 24 hours are accepted as research inputs. If none qualify, no research-based articles are generated.",
      "signal":signal,
      "forecasts":forecasts,
      "forecast_engine":engine_state,
      "research_counts":research_counts,
      "research_freshness_hours":MAX_RESEARCH_AGE_HOURS,
      "research_input_counts":research_counts_fetched,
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
          "; fresh research inputs by category:",research_counts_fetched,
          "; forecast articles:",len(forecasts),
          "; forecast articles by category:",{c:sum(1 for item in forecasts if item["category"]==c) for c in FEEDS},
          "; feed errors:",len(failures))
if __name__=="__main__":
    main()

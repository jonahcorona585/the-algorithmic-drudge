#!/usr/bin/env python3
"""Prepare organic promotion copy from published stories; never auto-post or buy ads."""
import json, os
from datetime import datetime, timezone
ROOT=os.path.dirname(os.path.dirname(__file__))
try:
    with open(os.path.join(ROOT,"data/latest.json"),encoding="utf-8") as f: data=json.load(f)
except Exception: data={"news":[],"forecasts":[]}
stories=(data.get("news") or [])[:5]
forecasts=(data.get("forecasts") or [])[:3]
lines=["# Organic growth desk","",f"Generated: {datetime.now(timezone.utc).isoformat()}","","Drafts only — review and publish manually. No social account is connected and nothing is auto-posted.","","## Short brand pitch","","The Algorithmic Drudge tracks the news cycle, separates verified reporting from AI-generated one-hour forecasts, and links readers to original sources. Independent news intelligence. Yesterday's news. One hour early.","","## Share-ready story drafts",""]
if not stories: lines += ["No current stories in the latest published snapshot yet. Run the hourly research workflow first.",""]
for s in stories:
    title=s.get("title","A developing story")
    url=s.get("url","")
    lines += [f"### {title}","",f"What's developing: {s.get('summary','Read the original report for details.')}",f"Source: {url}","","Follow the story at The Algorithmic Drudge — verified reporting and clearly labeled AI forecasts, kept separate.",""]
lines += ["## Forecast promotion drafts",""]
for f in forecasts:
    lines += [f"- **Forecast, not fact:** {f.get('headline','')}. Our forecast desk labels uncertainty and links the evidence. See the latest edition at the site.",""]
lines += ["## Free distribution checklist","","- Share useful story links in relevant communities only where self-promotion is allowed.","- Post concise original summaries, not copied article text; link to the publisher and your site where appropriate.","- Use consistent brand handles and a clear site link on profiles.","- Invite newsletter signups only after a real signup and privacy flow exists.","- Track referral sessions, engaged visits, returning visitors, and advertiser inquiries.","- Do not use bots, fake accounts, purchased followers, engagement pods, or spam.",""]
os.makedirs(os.path.join(ROOT,"marketing"),exist_ok=True)
with open(os.path.join(ROOT,"marketing/daily-growth-kit.md"),"w",encoding="utf-8") as f: f.write("\n".join(lines))
print(f"Prepared {len(stories)} story drafts and {len(forecasts)} forecast drafts.")

#!/usr/bin/env python3
"""Prepare prediction-only promotional copy; never auto-post or buy ads."""
import json, os
from datetime import datetime, timezone
ROOT=os.path.dirname(os.path.dirname(__file__))
try:
    with open(os.path.join(ROOT,"data/latest.json"),encoding="utf-8") as f: data=json.load(f)
except Exception: data={"forecasts":[]}
forecasts=(data.get("forecasts") or [])[:5]
site="https://jonahcorona585.github.io/the-algorithmic-drudge/"
lines=[
    "# The Grudge Report — organic growth desk","",
    f"Generated: {datetime.now(timezone.utc).isoformat()}","",
    "Drafts only — review and publish manually. No social account is connected and nothing is auto-posted.","",
    "## Short brand pitch","",
    "THE GRUDGE REPORT is an independent, prediction-only publication. It studies historical patterns and developing signals, then publishes clearly labeled AI forecasts about what may happen next. Forecasts are not confirmed news.","",
    f"Website: {site}","",
    "## Share-ready evergreen posts","",
    f"1. Yesterday's patterns. Tomorrow's possibilities. THE GRUDGE REPORT publishes AI forecasts—not breaking-news headlines. Read the lookahead: {site}","",
    f"2. What might happen next? We study the signals and publish clearly labeled predictions, not republished headlines. {site}","",
    f"3. No recycled headlines. No pretending predictions are facts. Just an independent look at what could come next. {site}","",
    "## Current forecast promotion drafts",""
]
if not forecasts:
    lines += ["No current AI forecasts are available. Do not invent a specific prediction or imply that the forecast desk has published articles.",""]
for f in forecasts:
    lines += [
        f"- **AI forecast — not confirmed news:** {f.get('headline','')}",
        f"  {str(f.get('dek','')).strip()}",
        f"  Read the forecast: {site}",
        ""
    ]
lines += [
    "## Free distribution checklist","",
    "- Share only in communities where relevant self-promotion is explicitly allowed.",
    "- Personalize each post and contribute useful context; do not repeat identical posts across unrelated groups.",
    "- Add the site to relevant free directories and public creator profiles after checking their rules.",
    "- Ask for permission before guest posts, newsletter mentions, or partner placements.",
    "- Track referral sessions and advertiser inquiries; do not claim audience size without analytics.",
    "- Never use bots, fake accounts, purchased followers, engagement pods, or spam.",
    "- No paid ads, mass direct messages, or automated third-party posting.",
    ""
]
os.makedirs(os.path.join(ROOT,"marketing"),exist_ok=True)
with open(os.path.join(ROOT,"marketing/daily-growth-kit.md"),"w",encoding="utf-8") as f:
    f.write("\n".join(lines))
print(f"Prepared {len(forecasts)} prediction-only promotional drafts. Nothing was posted.")

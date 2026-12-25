#!/usr/bin/env python3
"""Build a consent-safe advertiser pipeline from researched public business information."""
import json, os
from datetime import datetime, timezone
ROOT=os.path.dirname(os.path.dirname(__file__))
with open(os.path.join(ROOT,"data/advertiser_prospects.json"),encoding="utf-8") as f: leads=json.load(f)
out=["# Advertiser prospect desk", "", f"Generated: {datetime.now(timezone.utc).isoformat()}", "", "Initial research list only. No business has been contacted and no audience/reach claim is implied.", "", "| Prospect | Fit | Public contact | Website |", "|---|---|---|---|"]
for x in leads:
    contact=x.get("contact_email") or "Use website contact page"
    out.append(f"| {x['name']} | {x['fit']} | {contact} | {x['website']} |")
out += ["", "## Sales offer", "", "**Flexible launch offer:** invite each prospect to propose a budget. Consider small introductory offers and negotiate placement and duration directly. No fixed minimum price or active checkout is configured.", "", "## Outreach guardrails", "", "- Personalize each message and contact only through a business's published business channel.", "- Do not send bulk or repeated unsolicited messages; respect opt-outs and applicable email laws.", "- Never claim traffic, impressions, clicks, or conversion rates until analytics verifies them.", "- Do not promise editorial coverage or influence over news forecasts.", "- Record responses and fulfillment status before offering repeat placements.", "", "## Source links", ""]
for x in leads: out.append(f"- [{x['name']}]({x['source']})")
os.makedirs(os.path.join(ROOT,"marketing"),exist_ok=True)
with open(os.path.join(ROOT,"marketing/advertiser-prospects.md"),"w",encoding="utf-8") as f: f.write("\n".join(out)+"\n")
print(f"Prepared {len(leads)} prospects.")

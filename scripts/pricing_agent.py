#!/usr/bin/env python3
"""Review advertising strategy from verified audience metrics; never set prices automatically."""
import json, os
from datetime import datetime, timezone
ROOT=os.path.dirname(os.path.dirname(__file__))
with open(os.path.join(ROOT,"data/audience_metrics.json"),encoding="utf-8") as f: m=json.load(f)
visitors=m.get("monthly_unique_visitors")
milestones=[
    (0,"Keep rates flexible; accept reasonable advertiser offers."),
    (1000,"Review a modest introductory rate."),
    (5000,"Review a standard placement rate."),
    (10000,"Review premium placement pricing."),
    (25000,"Review higher-demand sponsorship pricing."),
    (50000,"Review premium sponsorship packages.")
]
if isinstance(visitors,(int,float)) and visitors>=0:
    reached=[label for threshold,label in milestones if visitors>=threshold]
    status=f"Based on reported monthly unique visitors ({int(visitors):,}) from {m.get('source') or 'unspecified source'}. {reached[-1]}"
else:
    status="No verified audience count supplied. Keep pricing flexible and accept advertiser offers without a fixed minimum."
lines=["# Advertising rate review","",f"Generated: {datetime.now(timezone.utc).isoformat()}","",status,"","| Verified monthly unique visitors | Pricing review action |","|---:|---|"]
for threshold,label in milestones: lines.append(f"| {threshold:,}+ | {label} |")
lines += ["","These are review milestones, not automatic price changes. Increase rates only after analytics verifies audience growth and advertiser demand. Do not claim impressions, reach, or audience demographics without measurement.",""]
os.makedirs(os.path.join(ROOT,"marketing"),exist_ok=True)
with open(os.path.join(ROOT,"marketing/rate-review.md"),"w",encoding="utf-8") as f: f.write("\n".join(lines))
print(status)

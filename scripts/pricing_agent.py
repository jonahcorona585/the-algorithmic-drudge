#!/usr/bin/env python3
"""Recommend, but never silently change, hourly ad prices from verified traffic metrics."""
import json, os
from datetime import datetime, timezone
ROOT=os.path.dirname(os.path.dirname(__file__))
with open(os.path.join(ROOT,"data/audience_metrics.json"),encoding="utf-8") as f: m=json.load(f)
visitors=m.get("monthly_unique_visitors")
tiers=[(0,5.00),(1000,6.00),(5000,8.00),(10000,12.00),(25000,20.00),(50000,30.00)]
price=5.00
if isinstance(visitors,(int,float)) and visitors>=0:
    for threshold,value in tiers:
        if visitors>=threshold: price=value
    status=f"Based on reported monthly unique visitors ({int(visitors):,}) from {m.get('source') or 'unspecified source'}."
else: status="No verified audience count supplied; keep the launch rate at $5/hour."
lines=["# Advertising rate review","",f"Generated: {datetime.now(timezone.utc).isoformat()}","",status,"",f"**Recommended hourly rate: \${price:.2f} USD**","","| Verified monthly unique visitors | Suggested hourly rate |","|---:|---:|"]
for threshold,value in tiers: lines.append(f"| {threshold:,}+ | \${value:.2f} |")
lines += ["","Rates are recommendations only. They are not automatically applied to Stripe or the website. Raise prices only after analytics is verified, and update the Payment Link and public offer together. Do not claim impressions, reach, or audience demographics without measurement.",""]
os.makedirs(os.path.join(ROOT,"marketing"),exist_ok=True)
with open(os.path.join(ROOT,"marketing/rate-review.md"),"w",encoding="utf-8") as f: f.write("\n".join(lines))
print(status, f"recommendation=\${price:.2f}/hour")

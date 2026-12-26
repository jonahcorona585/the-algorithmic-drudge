#!/usr/bin/env python3
"""Refresh source-backed Rochester deal-board data once per day."""
import json, re, urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"/"deals.json"
URL="https://gasprices.aaa.com/page/2/?state=NY"

class Text(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts=[]
    def handle_data(self,data):
        value=" ".join(data.split())
        if value:self.parts.append(value)

def refresh_gas(payload):
    req=urllib.request.Request(URL,headers={"User-Agent":"585RockNewsDealsBot/1.0 (public price source refresh)"})
    with urllib.request.urlopen(req,timeout=25) as response:
        raw=response.read().decode("utf-8","replace")
    parser=Text(); parser.feed(raw)
    text=" ".join(parser.parts)
    # Limit the search to the Rochester metro section, avoiding the statewide average.
    start=text.find("Rochester")
    if start<0: raise RuntimeError("AAA page did not contain the Rochester metro section")
    section=text[start:start+1800]
    match=re.search(r"Current Avg\.?\s*\$?([0-9]+\.[0-9]{2,4})",section,re.I)
    if not match: raise RuntimeError("Could not parse Rochester current regular-gas average")
    price=float(match.group(1))
    deal=next((d for d in payload.get("deals",[]) if d.get("category")=="gas" and d.get("business")=="AAA Fuel Gauge"),None)
    if not deal: raise RuntimeError("AAA gas card missing from deals data")
    deal["price"]=f"${price:.4f} / gallon"
    deal["detail"]=f"AAA Rochester metro regular average · checked {datetime.now(timezone.utc).date().isoformat()}. Area average, not lowest station price."
    deal["status"]="verified"
    deal["sourceUpdatedAt"]=datetime.now(timezone.utc).date().isoformat()
    deal["checkedAt"]=deal["sourceUpdatedAt"]
    deal["url"]=URL
    return price

def main():
    payload=json.loads(DATA.read_text(encoding="utf-8"))
    today=datetime.now(timezone.utc).date().isoformat()
    try:
        price=refresh_gas(payload)
        payload["gasRefresh"]="success"
        print(f"Updated Rochester AAA regular average: ${price:.2f}")
    except Exception as exc:
        payload["gasRefresh"]="failed"
        payload["gasRefreshNote"]="Latest published value retained; source refresh failed."
        print(f"WARNING: gas refresh failed: {exc}")
    payload["updatedAt"]=today
    payload["updatedLabel"]="Daily source refresh"
    DATA.write_text(json.dumps(payload,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

if __name__=="__main__":main()

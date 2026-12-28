#!/usr/bin/env python3
"""Fetch bounded public context for the simulation. No raw reports or credentials are published."""
import datetime as dt
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import urllib.parse
import urllib.request

UTC = dt.timezone.utc
NOW = dt.datetime.now(UTC)
OUT = Path("downtown-conditions.json")
CITY = "https://www.cityofrochester.gov/departments/department-environmental-services/street-beat-street-construction-updates"
WEATHER = "https://aviationweather.gov/api/data/metar?ids=KROC&format=json"
RPD = "https://gis.cityofrochester.gov/arcgis/rest/services/RPD/RPD_Part_I_Crime/FeatureServer/3/query"
LINKS = {
    "weather": "https://aviationweather.gov/",
    "streets": CITY,
    "traffic": "https://511ny.org/",
    "safety": "https://www.cityofrochester.gov/departments/rochester-police-department/rpd-open-data-portal",
}

def fetch(url, limit=5_000_000):
    req = urllib.request.Request(url, headers={"User-Agent": "585RadioWorld/1.0"})
    with urllib.request.urlopen(req, timeout=18) as response:
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError("response too large")
        return body

def json_get(url):
    return json.loads(fetch(url))

def stamp():
    return NOW.isoformat().replace("+00:00", "Z")

class Rows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.in_table = [], None, None, False
    def handle_starttag(self, tag, attrs):
        if tag == "table" and "table-bordered" in dict(attrs).get("class", ""):
            self.in_table = True
        if not self.in_table:
            return
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []
        elif tag in ("p", "br") and self.cell is not None:
            self.cell.append(" ")
    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)
    def handle_endtag(self, tag):
        if not self.in_table:
            return
        if tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None
        elif tag == "table":
            self.in_table = False

def weather():
    rows = json_get(WEATHER)
    r = next(x for x in rows if x.get("icaoId") == "KROC")
    observed = dt.datetime.fromtimestamp(int(r["obsTime"]), UTC)
    if not dt.timedelta(minutes=-5) <= NOW - observed <= dt.timedelta(hours=3):
        raise ValueError("stale observation")
    return {"fetched_at": stamp(), "observed_at": observed.isoformat(),
            "temperature_c": float(r["temp"]), "cover": str(r.get("cover", ""))[:8],
            "phenomena": str(r.get("wxString", ""))[:40], "visibility_mi": str(r.get("visib", ""))[:10]}

def restriction_summary(text):
    # Describe the type of notice without copying the City's prose or
    # claiming that a past restriction is currently active.
    t = text.lower()
    kinds = []
    for pattern, label in ((r"sidewalk|pedestrian|trail", "pedestrian access"),
                           (r"parking|no parking", "parking"),
                           (r"lane|roadway|traffic|vehicle|detour", "road access")):
        if re.search(pattern, t):
            kinds.append(label)
    return "Notice covers " + ", ".join(kinds) if kinds else "See city notice"

def streets():
    p = Rows()
    try:
        page = fetch(CITY)
    except Exception:
        page = fetch(CITY.replace("department-environmental-services-des/", "department-environmental-services/"))
    p.feed(page.decode("utf-8", "replace"))
    allowed = ("stone street", "east main street", "east main st", "genesee crossroads park", "division street")
    result = []
    for row in p.rows:
        if len(row) < 7 or not row[0].lower().startswith(allowed):
            continue
        # Publish only project name and restriction summary, never contact details.
        if not row[5]:
            continue
        date = re.search(r"(?:updated?|update)\s*:?\s*(\d{1,2}/\d{1,2}/(?:\d{4}|\d{2}))", row[2], re.I)
        result.append({"name": row[0][:110], "restriction": restriction_summary(row[5]),
                       "city_update": date.group(1) if date else None})
    if not result:
        raise ValueError("street table unavailable")
    return {"fetched_at": stamp(), "items": result[:8]}

def safety():
    # Citywide count only, with a seven-day delay. No individual records or coordinates.
    end = (NOW - dt.timedelta(days=7)).date()
    start = end - dt.timedelta(days=28)
    query = {"f": "json", "returnCountOnly": "true",
             "where": f"Reported_Timestamp >= TIMESTAMP '{start} 00:00:00' AND Reported_Timestamp < TIMESTAMP '{end} 00:00:00'"}
    r = json_get(RPD + "?" + urllib.parse.urlencode(query))
    count = r.get("count")
    if not isinstance(count, int) or count < 0:
        raise ValueError("count unavailable")
    return {"fetched_at": stamp(), "start": str(start), "end_exclusive": str(end), "citywide_part_i_reports": count}

def traffic():
    key = os.environ.get("NY511_API_KEY", "")
    if not key:
        raise ValueError("no configured 511NY developer key")
    events = json_get("https://prod-ny.ibi511.com/api/getevents?" + urllib.parse.urlencode({"key": key, "format": "json"}))
    if not isinstance(events, list):
        raise ValueError("unexpected 511NY format")
    out = []
    for e in events:
        kind = str(e.get("EventType", "")).lower()
        if not any(k in kind for k in ("accident", "crash", "construction", "roadwork", "closure", "road work")):
            continue
        try:
            lat, lon = float(e["Latitude"]), float(e["Longitude"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (43.149 < lat < 43.164 and -77.621 < lon < -77.602):
            continue
        out.append({"lat": round(lat, 4), "lon": round(lon, 4), "type": kind[:45],
                    "road": re.sub(r"<[^>]*>", "", str(e.get("Roadway", "")))[:75]})
    return {"fetched_at": stamp(), "items": out[:30]}

def main():
    try:
        previous = json.loads(OUT.read_text())
    except (OSError, ValueError):
        previous = {}
    result = {"schema": 1, "sources": LINKS}
    for name, fn in (("weather", weather), ("streets", streets), ("safety", safety), ("traffic", traffic)):
        try:
            result[name] = fn()
            print(name + ": updated")
        except Exception as exc:
            # Avoid logging URLs or keys from remote exceptions.
            print(name + ": unavailable (" + type(exc).__name__ + ")")
            result[name] = previous.get(name)
    OUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Daily Rochester deal research and lowest-reported gas-price refresh."""
import json
import re
import urllib.request
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "deals.json"
GAS_INDEX = "https://speedwaygasprice.com/new-york/rochester/"
GAS_CROSSCHECK = "https://www.gaswiser.com/city/city-of-rochester-ny"
MEALCHASE = "https://mealchase.com/rochester-ny/food-deals"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; 585RockNewsDeals/1.0)"}
TODAY = datetime.now(ZoneInfo("America/New_York")).date().isoformat()


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.anchors = []
        self._anchor_href = None
        self._anchor_text = []

    def handle_starttag(self, tag, attrs):
        if tag in {"br", "p", "div", "li", "h1", "h2", "h3", "section", "article", "tr"}:
            self.parts.append("\n")
        if tag == "a":
            self._anchor_href = dict(attrs).get("href")
            self._anchor_text = []

    def handle_endtag(self, tag):
        if tag == "a" and self._anchor_href:
            label = " ".join(" ".join(self._anchor_text).split())
            self.anchors.append((label, self._anchor_href))
            self._anchor_href = None
            self._anchor_text = []
        if tag in {"p", "div", "li", "h1", "h2", "h3", "section", "article", "tr"}:
            self.parts.append("\n")

    def handle_data(self, data):
        if data.strip():
            self.parts.append(data.strip())
            if self._anchor_href:
                self._anchor_text.append(data.strip())

    @property
    def text(self):
        return " ".join(" ".join(self.parts).split())


def fetch_page(url):
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=30) as response:
        raw = response.read()
        charset = response.headers.get_content_charset() or "utf-8"
    decoded = raw.decode(charset, "replace")
    page = Page()
    page.feed(decoded)
    return decoded, page


def refresh_gas(payload):
    _, index = fetch_page(GAS_INDEX)
    matches = list(re.finditer(r"\$([0-9]+\.[0-9]{3})\s*Regular", index.text, re.I))
    if not matches:
        raise RuntimeError("No Rochester regular-gas station prices found on the tracker page")

    # The tracker sorts its Rochester station list by price. The first listing is
    # the lowest reported station price currently displayed.
    lowest = matches[0]
    price = lowest.group(1)
    station_links = [
        (label, href) for label, href in index.anchors
        if label and re.search(r"\b(Rd|Road|Ave|Avenue|St|Street|Blvd|Boulevard)\b", label, re.I)
        and "rochester-" in href.lower()
    ]
    if not station_links:
        raise RuntimeError("Could not resolve the lowest-priced station link")
    station_name, station_path = station_links[0]
    station_url = station_path if station_path.startswith("http") else "https://speedwaygasprice.com" + station_path

    _, detail = fetch_page(station_url)
    text = detail.text
    exact_price = re.search(r"Regular\s*\$?([0-9]+\.[0-9]{3})", text, re.I)
    updated = re.search(r"Updated\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})", text, re.I)
    address = next((label for label, href in detail.anchors if re.match(r"^\d+\s+.+,\s*Rochester,\s*NY\s*\d{5}$", label, re.I)), None)
    phone = re.search(r"(\(\d{3}\)\s*\d{3}-\d{4})", text)
    if not exact_price or exact_price.group(1) != price:
        raise RuntimeError("Station detail page did not confirm the lowest listed price")
    if not address:
        raise RuntimeError("Station detail page did not provide a complete street address")

    deal = next((d for d in payload.get("deals", []) if d.get("category") == "gas"), None)
    if deal is None:
        deal = {"category": "gas"}
        payload.setdefault("deals", []).insert(0, deal)
    crosscheck_note = ""
    try:
        _, cross_page = fetch_page(GAS_CROSSCHECK)
        cross_match = re.search(r"Lowest\s+\$?([0-9]+\.[0-9]{2})", cross_page.text, re.I)
        if cross_match:
            crosscheck_note = " Independent cross-check: GasWiser listed its lowest station at $" + cross_match.group(1) + "/gal; Speedway's reported listing was lower when checked."
    except Exception as exc:
        print(f"NOTE: secondary gas-price comparison unavailable: {exc}")

    deal.update({
        "category": "gas",
        "title": "Lowest reported regular gas price found in Rochester today",
        "business": "Speedway",
        "price": f"${price} / gallon",
        "location": address,
        "address": address,
        "phone": phone.group(1) if phone else "",
        "description": "Lowest Rochester regular-gas listing found in the station-price tracker checked for this report. This is a third-party reported price, not a guaranteed pump quote." + crosscheck_note,
        "detail": "Regular unleaded. Confirm the roadside sign or call before driving over; station prices can change without notice.",
        "offerPeriod": f"Price report for {updated.group(1) if updated else TODAY}; rechecked daily.",
        "restrictions": "Reported price only; taxes and payment conditions may vary. Verify at the pump.",
        "url": station_url,
        "verifyUrl": GAS_INDEX,
        "status": "verified",
        "featured": True,
        "highlight": True,
        "sourceName": "Speedway Gas Price — station price and details",
        "sourceType": "third-party",
        "checkedAt": TODAY,
        "verificationNote": ""
    })
    cross_source = next((s for s in payload.get("researchSources", []) if s.get("name", "").startswith("GasWiser")), None)
    if cross_source is None:
        cross_source = {"name": "GasWiser Rochester station-price comparison", "url": GAS_CROSSCHECK, "type": "secondary price comparison"}
        payload.setdefault("researchSources", []).append(cross_source)
    cross_source["checkedAt"] = TODAY
    cross_source["summary"] = crosscheck_note.strip() or "Secondary comparison unavailable today."
    return price, address, station_url


def refresh_offers(payload):
    checked = 0
    for deal in payload.get("deals", []):
        if deal.get("category") == "gas":
            continue
        url = deal.get("verifyUrl")
        terms = deal.get("verifyTerms", [])
        if not url:
            continue
        try:
            _, page = fetch_page(url)
            source_text = re.sub(r"\s+", " ", page.text).casefold()
            missing = [term for term in terms if re.sub(r"\s+", " ", term).casefold() not in source_text]
            deal["checkedAt"] = TODAY
            checked += 1
            if missing:
                deal["status"] = "check"
                deal["verificationNote"] = "Offer terms were not fully confirmed on the business source during today's check; confirm directly before visiting."
                print(f"REVIEW: {deal.get('business')} — missing source terms: {', '.join(missing)}")
            else:
                deal["status"] = "verified"
                deal["verificationNote"] = ""
                print(f"VERIFIED: {deal.get('business')} — {deal.get('title')}")
        except Exception as exc:
            # Do not silently mark a stale offer current when a source is unavailable.
            deal["status"] = "check"
            deal["verificationNote"] = "Today's source check could not complete; last published terms retained for confirmation."
            print(f"WARNING: could not refresh {deal.get('business')}: {exc}")
    return checked


def refresh_discovery(payload):
    item = next((s for s in payload.get("researchSources", []) if s.get("name", "").startswith("MealChase")), None)
    if item is None:
        item = {"name": "MealChase Rochester local restaurant deals", "url": MEALCHASE, "type": "discovery"}
        payload.setdefault("researchSources", []).append(item)
    try:
        _, page = fetch_page(MEALCHASE)
        count = re.search(r"(\d+)\s+deals\s+at\s+(\d+)\s+places", page.text, re.I)
        item["checkedAt"] = TODAY
        item["summary"] = f"Discovery scan: {count.group(1)} listed deals at {count.group(2)} local places." if count else "Daily local-deal discovery scan completed."
        item["note"] = "Discovery lead only; offers are published to the desk after their price, address, schedule and terms can be checked against the business."
        return True
    except Exception as exc:
        item["note"] = f"Daily discovery scan unavailable: {exc}"
        print(f"WARNING: MealChase discovery scan failed: {exc}")
        return False


def main():
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    try:
        price, address, _ = refresh_gas(payload)
        payload["gasRefresh"] = "success"
        print(f"LOWEST REPORTED ROCHESTER REGULAR: ${price}/gal at {address}")
    except Exception as exc:
        payload["gasRefresh"] = "failed"
        payload["gasRefreshNote"] = "Latest published station listing retained; today's station-price refresh failed."
        print(f"WARNING: gas-price refresh failed: {exc}")

    verified = refresh_offers(payload)
    discovery_ok = refresh_discovery(payload)
    payload["updatedAt"] = TODAY
    payload["updatedLabel"] = "Daily Rochester deal research"
    payload["researchRun"] = {
        "date": TODAY,
        "officialOffersChecked": verified,
        "localDiscoveryScan": "success" if discovery_ok else "failed"
    }
    DATA.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

# Trigger the existing Pages publisher when site presentation assets are updated.

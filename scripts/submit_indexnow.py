#!/usr/bin/env python3
"""Notify IndexNow search engines about URLs in the generated sitemap."""
import json
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

sitemap = Path(sys.argv[1] if len(sys.argv) > 1 else "_site/sitemap.xml")
key_path = Path("indexnow-key.txt")
if not sitemap.exists() or not key_path.exists():
    raise SystemExit("Sitemap or IndexNow key file is missing")

key = key_path.read_text(encoding="utf-8").strip()
if not key or len(key) < 8:
    raise SystemExit("IndexNow key is invalid")

tree = ET.parse(sitemap)
ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
urls = sorted({node.text for node in tree.findall(f".//{ns}loc") if node.text and node.text.startswith("https://585rocknews.com/")})
if not urls:
    raise SystemExit("No 585rocknews.com URLs found in sitemap")

payload = json.dumps({
    "host": "585rocknews.com",
    "key": key,
    "keyLocation": "https://585rocknews.com/indexnow-key.txt",
    "urlList": urls,
}).encode("utf-8")
request = urllib.request.Request(
    "https://api.indexnow.org/indexnow",
    data=payload,
    headers={"Content-Type": "application/json; charset=utf-8"},
    method="POST",
)
try:
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read().decode("utf-8", "replace")
        if response.status not in (200, 202):
            raise SystemExit(f"IndexNow rejected submission: HTTP {response.status} {body}")
        print(f"IndexNow accepted {len(urls)} URLs: HTTP {response.status}")
except urllib.error.HTTPError as error:
    detail = error.read().decode("utf-8", "replace")
    raise SystemExit(f"IndexNow submission failed: HTTP {error.code} {detail}")

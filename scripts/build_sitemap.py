#!/usr/bin/env python3
"""Append current Rochester story URLs to the published XML sitemap."""
import json
import sys
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

site = Path(sys.argv[1] if len(sys.argv) > 1 else "_site")
sitemap_path = site / "sitemap.xml"
data_path = site / "data" / "latest.json"
if not sitemap_path.exists() or not data_path.exists():
    raise SystemExit("Sitemap or latest news data is missing")

ET.register_namespace("", "http://www.sitemaps.org/schemas/sitemap/0.9")
ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
tree = ET.parse(sitemap_path)
root = tree.getroot()
existing = {node.text for node in root.findall(f"{ns}url/{ns}loc")}

with data_path.open(encoding="utf-8") as handle:
    data = json.load(handle)

def add_story(story_id, published):
    url = "https://585rocknews.com/?article=" + quote(story_id, safe="-_")
    if url in existing:
        return
    node = ET.SubElement(root, f"{ns}url")
    ET.SubElement(node, f"{ns}loc").text = url
    if published:
        try:
            stamp = datetime.fromisoformat(published.replace("Z", "+00:00"))
            ET.SubElement(node, f"{ns}lastmod").text = stamp.date().isoformat()
        except (TypeError, ValueError):
            pass
    existing.add(url)

for article in data.get("articles", []):
    if article.get("category") == "Rochester NY" and article.get("id"):
        add_story(article["id"], article.get("published_at") or article.get("created_at"))

for index, source in enumerate(x for x in data.get("sources", []) if x.get("category") == "Rochester NY"):
    add_story("source-" + str(index), source.get("published_at"))

tree.write(sitemap_path, encoding="utf-8", xml_declaration=True)
print(f"Published sitemap includes {len(existing)} URLs")

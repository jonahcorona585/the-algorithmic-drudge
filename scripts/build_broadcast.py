#!/usr/bin/env python3
"""Build a source-grounded Rochester broadcast script and synchronized Piper audio."""
import json, os, re, subprocess, sys
from datetime import datetime, timezone, timedelta

DATA = "data/latest.json"
VOICE = "en_US-ljspeech-medium"
AUDIO = "data/rochester-anchor.mp3"

def parse_date(value):
    if not value: return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except Exception:
        return None

def clean(text):
    return re.sub(r"\s+", " ", str(text or "")).strip()

def main():
    with open(DATA, encoding="utf-8") as f:
        payload = json.load(f)
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=36)
    candidates = []
    for article in payload.get("articles", []):
        if article.get("category") != "Rochester NY":
            continue
        sources = [s for s in article.get("sources", []) if s.get("url") and s.get("publisher")]
        if not sources:
            continue
        dates = [parse_date(s.get("published_at")) for s in sources]
        dates = [d for d in dates if d]
        if dates and max(dates) < cutoff:
            continue
        title = clean(article.get("title"))
        summary = clean(article.get("dek"))
        if not title or len(summary) < 35:
            continue
        candidates.append((article, sources, title, summary))
    # Archive insertion order can differ from publisher chronology; always voice the newest reports.
    def newest_source_date(row):
        dates = [parse_date(source.get("published_at")) for source in row[1]]
        dates = [date for date in dates if date]
        return max(dates) if dates else datetime.min.replace(tzinfo=timezone.utc)
    candidates.sort(key=newest_source_date, reverse=True)
    candidates = candidates[:5]
    if not candidates:
        raise SystemExit("No sufficiently current Rochester articles with source links; refusing to voice stale or unsupported headlines.")

    lines = ["Good day. This is five, eight, five, R O C news now, with the latest headlines from Rochester, New York. Here is what local publishers are reporting."]
    segments = []
    for number, (article, sources, title, summary) in enumerate(candidates, 1):
        publisher = clean(sources[0].get("publisher")) or "the original publisher"
        summary = summary[:520].rstrip()
        lines.append(f"Story {number}. {title}. According to {publisher}, {summary}")
        segments.append({
            "title": title,
            "summary": summary[:500],
            "sources": [{"publisher": s.get("publisher", ""), "title": s.get("title", ""), "url": s.get("url", ""), "published_at": s.get("published_at", "")} for s in sources]
        })
    lines.append("Those are the latest Rochester headlines available from our local publisher sources. Visit five, eight, five, R O C news for the original reports and continuing updates. I'm your five, eight, five, rock news anchor. Thanks for watching.")
    narration = " ".join(lines)
    payload["video_briefing"] = {
        "headline": "The latest Rochester ROC News",
        "narration": narration,
        "segments": segments,
        "generated_at": now.isoformat(),
        "provider": "Automated source-grounded script",
        "voice": "Piper en_US-ljspeech-medium",
        "source_count": sum(len(s["sources"]) for s in segments)
    }
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.makedirs("data", exist_ok=True)
    subprocess.run([sys.executable, "-m", "edge_tts", "--voice", "en-US-JennyNeural", "--rate=-3%", "--text", narration, "--write-media", AUDIO], check=True)
    if not os.path.exists(AUDIO) or os.path.getsize(AUDIO) < 10000:
        raise SystemExit("Neural TTS did not produce a valid Rochester anchor audio file.")
    print(f"Built Rochester anchor broadcast with neural voice: {len(segments)} stories, {os.path.getsize(AUDIO)} audio bytes.")

if __name__ == "__main__":
    main()

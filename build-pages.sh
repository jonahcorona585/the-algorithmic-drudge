#!/usr/bin/env bash
set -euo pipefail
mkdir -p _site
for file in index.html radio-player.css talent-config.js track-comments.js radio-approved-ads.json radio-event-ads.json radio-event-ads.js radio-event-ads.css radio-ad-request.html radio-ad-request.js radio-ad-review.html radio-ad-studio.css radio-media-ads.js radio-stripe-links.js advertise.html night-rochester.webp broad-street.webp street-italic.ttf Barlow-OFL.txt favicon.svg favicon.png favicon.ico robots.txt sitemap.xml privacy.html radio-signin.html radio-signin.js; do
  test -s "$file" || { echo "Missing radio asset $file" >&2; exit 1; }
  cp "$file" _site/
done
# Independent controller connection test; does not modify radio pages.
mkdir -p _site/controller-diagnostic
cp controller-diagnostic/index.html _site/controller-diagnostic/index.html

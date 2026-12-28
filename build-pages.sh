#!/usr/bin/env bash
set -euo pipefail
mkdir -p _site
for file in index.html radio-player.css talent-config.js track-comments.js radio-approved-ads.json radio-ad-request.html radio-ad-request.js radio-ad-review.html radio-ad-studio.css radio-media-ads.js radio-stripe-links.js advertise.html night-rochester.webp broad-street.webp street-italic.ttf Barlow-OFL.txt favicon.svg privacy.html radio-signin.html radio-signin.js; do
  test -s "$file" || { echo "Missing radio asset $file" >&2; exit 1; }
  cp "$file" _site/
done

#!/usr/bin/env bash
set -euo pipefail
mkdir -p _site
for file in track-comments.js noonans-ad.css noonans-night.webp noonans-food.webp roc-night.webp index.html street.css street.js night-rochester.css night-rochester.webp broad-street.webp downtown.webp east-end.webp high-falls.webp talent-config.js radio-approved-ads.json radio-ad-request.html radio-ad-request.js privacy.html advertise.html styles.css ads-config.js ads.js favicon.svg radio-ad-studio.css radio-media-ads.js radio-stripe-links.js radio-platform.webp radio-train.webp radio-community.js radio-community-config.js radio-cinema.css radio-cinema.js radio-cinema-platform.webp noonans-photos.js rts-concourse.webp rts-bus.webp noonans-illustration.webp rts-scene.css rts-scene.js street-italic.ttf Barlow-OFL.txt; do
  if [ ! -f "$file" ]; then echo "Missing required public asset: $file" >&2; exit 1; fi
  cp "$file" _site/
done

# MLK Park scene and social avatar controls.
for file in cloud-schedule.mjs radio-ad-review.html cloud-signal.js cloud-signal.css radio-seasonal.mjs radio-seasonal.css park-people.js park-ai-agent.js radio-panel-pager.js roc-park.js roc-park.css park-clean.webp park-day.webp park-day-clean.webp station-layout.css noonans-ad.css noonans-photos.js track-comments.js radio-community.js radio-community-config.js; do
  test -s "$file" || { echo "Missing park asset: $file" >&2; exit 1; }
  cp "$file" _site/
done

# Optional browser-restricted Google Maps key. Unset means no Places calls.
if [ -n "${NOONANS_PLACES_KEY:-}" ]; then
  node <<'NODE'
const fs = require("fs");
const key = process.env.NOONANS_PLACES_KEY;
if (!/^[A-Za-z0-9_-]+$/.test(key)) throw Error("Invalid Maps key");
const path = "_site/index.html";
const html = fs.readFileSync(path, "utf8").replace(
  '<meta name="noonans-places-key" content="">',
  '<meta name="noonans-places-key" content="' + key + '">'
);
fs.writeFileSync(path, html);
NODE
fi


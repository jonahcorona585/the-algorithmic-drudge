#!/usr/bin/env bash
set -euo pipefail
mkdir -p _site
for file in index.html talent-config.js radio-approved-ads.json radio-ad-request.html radio-ad-request.js privacy.html advertise.html styles.css ads-config.js ads.js favicon.svg radio-ad-studio.css radio-media-ads.js radio-stripe-links.js radio-platform.webp radio-train.webp radio-community.js radio-community-config.js radio-cinema.css radio-cinema.js radio-cinema-platform.webp; do
  if [ ! -f "$file" ]; then echo "Missing required public asset: $file" >&2; exit 1; fi
  cp "$file" _site/
done

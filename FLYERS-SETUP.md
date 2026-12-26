# 585 Flyers backend setup

The public event-flyer page is hosted on GitHub Pages. The 585-news-flyers Worker stores event listings in Cloudflare D1 and artwork in Cloudflare R2. Cloudflare remains the site backend/storage host; it is no longer the payment processor.

## Cash App flyer payments
- The flyer submission endpoint fixes the listing fee at **$5.00 USD**.
- After submission, the page links to the publisher's Cash App account: **$TheJonahCorona**.
- The buyer must include the flyer reference shown on screen in the Cash App payment note.
- Cash App personal-account payments do not provide an automatic website payment webhook. A publisher must manually confirm the payment in Cash App and then change that flyer record's D1 status from `pending` to `paid`.
- The public calendar returns only `paid` listings. Never mark a flyer paid based only on a screenshot or the buyer returning to the website; confirm the transaction in Cash App first.
- Listings automatically disappear after the event end time.
- Perch Ads advertising placement remains separate and unchanged.

## Storage setup
Keep the existing D1 database and R2 bucket bindings in `workers/flyers/wrangler.toml`. Apply the existing migrations before testing uploads. The Worker uses the `DB` D1 binding and `UPLOADS` R2 binding.

## Deploy
```sh
cd workers/flyers
npx wrangler deploy
```
The Worker exposes `/api/events`, `/api/checkout` (now Cash App instructions only), `/api/classifieds`, Talent APIs, uploads, and public file delivery.

## Retired Stripe integration
The flyer checkout code no longer creates Stripe Checkout Sessions or accepts Stripe webhooks. Remove the old `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` Worker secrets from Cloudflare after the replacement Worker is successfully deployed. The separate `grudge-report-stripe` Worker is retired and should not be used. Perch Ads remains the existing advertising marketplace and checkout.

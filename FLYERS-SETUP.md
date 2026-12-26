# 585 Flyers backend setup

The public event-flyer page is hosted on GitHub Pages. The 585-news-flyers Worker stores event listings in Cloudflare D1 and artwork in Cloudflare R2. Cloudflare remains the site backend/storage host; it is no longer the payment processor.

## Cash App flyer payments
- The flyer submission endpoint fixes the listing fee at **$5.00 USD**.
- After submission, the page links to the publisher's Cash App account: **$TheJonahCorona**.
- The buyer must include the flyer reference shown on screen in the Cash App payment note.
- Cash App personal-account payments do not provide an automatic website payment webhook. A publisher must manually confirm the matching $5 transaction in Cash App before approving a flyer.
- The private approval page is `https://585rocknews.com/flyer-admin.html` (or the GitHub Pages equivalent). It lists pending flyers and provides Approve & Publish / Reject actions.
- Protect the approval API with a Worker secret. From `workers/flyers`, run `npx wrangler secret put FLYER_ADMIN_TOKEN` and enter a long, unique secret in the terminal. Never put this token in website source code, GitHub, or chat. The admin page keeps the token only in page memory; locking or closing the page clears it.
- To approve: compare the exact flyer reference on the dashboard with the note/reference on the completed $5 Cash App transaction in your own Cash App account. Only then press **PAYMENT VERIFIED — APPROVE & PUBLISH**. A successful approval changes `pending` to `paid`, and the public calendar can display it. Reject changes `pending` to `rejected`.
- The public calendar returns only `paid` listings. Never mark a flyer paid based only on a screenshot, payment-link click, or the buyer returning to the website; confirm the completed transaction in Cash App first.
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

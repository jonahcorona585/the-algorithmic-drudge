# 585 Flyers backend setup

The public page is hosted on GitHub Pages. Stripe secret keys must stay in a server-side service, so the checkout endpoint runs as a Cloudflare Worker and stores event listings in Cloudflare D1.

## 1. Create the D1 database
Create a free Cloudflare D1 database named `585-news-flyers`. Copy its database ID into `workers/flyers/wrangler.toml` and apply the migration:
```sh
cd workers/flyers
npx wrangler d1 migrations apply 585-news-flyers --remote
```

The `0002_add_flyer_image.sql` migration adds the flyer artwork field. The `0003_create_classified_ads.sql` migration creates the free classifieds board. The `0004_add_classified_attachments.sql` migration adds attachment metadata. The `0005_create_talent_tracks.sql` migration creates the shared 585 Talent playlist. Apply all five migrations before testing uploads.
``

## 2. Configure Worker secrets
Set secrets in Cloudflare (never in GitHub or browser JavaScript):
```sh
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
``
Use the live secret key for the connected Stripe account **News website**. The webhook secret is created in Stripe after deploying the Worker.

## 3. Deploy the Worker
```sh
npx wrangler deploy
``
The Worker exposes `/api/events`, `/api/checkout`, and `/api/webhook` for paid event flyers, plus `/api/classifieds` (GET and POST) for free public classifieds. Classified ads are published immediately, require a contact email or phone, and expire after 14, 30 or 60 days. Set the Worker URL in the site's `flyer-config.js` as `apiBase`, then push the updated file to GitHub.

## 4. Register Stripe webhook
In Stripe Dashboard → Developers / Workbench → Webhooks, add:
`https://YOUR-WORKER.workers.dev/api/webhook`
Subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Copy the endpoint signing secret into the Worker as `STRIPE_WEBHOOK_SECRET`.

## Payment and listing behavior
- The server fixes the checkout amount at **$5.00 USD**; the browser cannot change it.
- A flyer is not public until Stripe's signed webhook confirms the Checkout Session is paid.
- Each paid event must include an uploaded PNG/JPG/WebP flyer or a flyer generated in the browser from the organizer's event and design details. Artwork is stored in Cloudflare R2 and its public Worker URL is saved with the D1 event record (maximum 1 MB source image).
- The public gallery displays flyer images in a horizontally scrollable row, sorted by event start time from soonest to latest. Calendar-day selection filters that same gallery.
- The calendar API only returns paid events whose end time is still in the future. Expired events therefore disappear on the next refresh, with a 30-second client refresh as a backup.
- Event data is stored in D1; customer email is not included in public API responses.
- The existing Perch Ads placement remains separate and unchanged.
- Virtual ticket behavior is intentionally not included until its pricing/claim model is confirmed.
- Classifieds do not use Stripe and have no posting fee. Categories include jobs, for-sale, lost-and-found, services, housing and community.


## Classifieds file attachments
Apply migration `0004_add_classified_attachments.sql` after migration 0003. The form accepts PDF, PNG, JPG, WebP, TXT and DOCX files up to 1 MB. Attachments are stored in Cloudflare R2; the public Worker URL is saved with each listing in D1 for visitors to view or download. Posting remains free. See `R2-STORAGE-SETUP.md` for the R2 bucket and binding setup.


## 585 Talent audio storage
The public playlist and track metadata use the same Worker + D1 backend. Audio files (maximum 50 MB) are stored in the private R2 bucket and streamed through the Worker. Apply `0005_create_talent_tracks.sql` and follow `R2-STORAGE-SETUP.md` to configure the `UPLOADS` R2 binding and set `apiBase` in both `flyer-config.js` and `talent-config.js`.

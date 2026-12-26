# The Grudge Report — Stripe Connect backend

This Worker adds a private publisher control plane and a direct-charge advertising checkout to the existing GitHub Pages site.

## Locked Stripe configuration

- Accounts v2: `POST /v2/core/accounts`
- Dashboard: `full`
- Responsibilities: `fees_collector: stripe`, `losses_collector: stripe`
- Configurations: `merchant` and `customer`
- Direct charges created on the publisher connected account
- Stripe-hosted v2 account onboarding links, generated on demand and never stored
- Readiness is checked only through `configuration.merchant.capabilities.card_payments.status === "active"`

## Infrastructure

The static site remains on GitHub Pages. The API runs as a Cloudflare Worker and stores the publisher's user record and connected-account ID, advertising orders, sessions, short-lived onboarding refresh tokens, webhook queue and idempotency records in Cloudflare D1. Stripe webhook signatures are verified before a durable queue insert; the endpoint acknowledges quickly and a Worker cron retries queued processing.

1. Create a Cloudflare D1 database named `grudge-report-db`.
2. Replace `database_id` in `wrangler.toml` with the ID Cloudflare returns.
3. From this directory, run `npm install`.
4. Run `npm run db:migrate:remote`.
5. Set Worker variables in `wrangler.toml`: `SITE_ORIGIN`, `PUBLISHER_EMAIL`, `PUBLISHER_COUNTRY`, `PUBLISHER_WEBSITE`, `AD_HOURLY_PRICE_CENTS`, and `CURRENCY`.
6. Set secrets with Wrangler (never commit them):
   - `npx wrangler secret put STRIPE_SECRET_KEY` — sandbox key only (`sk_test_` or restricted `rk_test_`)
   - `npx wrangler secret put STRIPE_PUBLISHABLE_KEY` — sandbox publishable key (`pk_test_`)
   - `npx wrangler secret put STRIPE_WEBHOOK_SECRET` — webhook signing secret
   - `npx wrangler secret put PUBLISHER_ADMIN_PASSWORD` — long random password for publisher controls
   - `npx wrangler secret put PLATFORM_FEE_BPS` — required integer fee in basis points; 100 = 1%. Checkout fails closed until this is explicitly configured.
7. Deploy with `npm run deploy`, then set `connectApiBase` in the public `ads-config.js` to the deployed Worker HTTPS origin.
8. Configure a Stripe sandbox webhook destination to the Worker `/webhook` endpoint for the snapshot events and Accounts v2 thin events listed below. Keep the endpoint API version at `2026-12-16.endive` and put its signing secret in `STRIPE_WEBHOOK_SECRET`.

## Routes

- `POST /api/publisher/login` — publisher-only password login; creates/loads the publisher user record and returns a 12-hour opaque bearer token whose hash is stored in D1. The browser keeps the token in tab-scoped session storage and sends it only to the configured API.
- `POST /api/publisher/onboard` — creates the single publisher Accounts v2 connected account if needed, then generates a fresh hosted onboarding link. Stripe's `refresh_url` is a single-use, 30-minute tokenized Worker endpoint that creates a new link and redirects back to Stripe; account-link URLs themselves are never stored.
- `GET /api/publisher/status` — refreshes and reports the v2 card-payments capability.
- `GET /api/publisher/orders` — lists recent advertising orders for the authenticated publisher.
- `GET /api/publisher/payouts` — lists recent payouts from the connected account.
- `POST /api/publisher/logout` — ends the publisher session.
- `POST /api/orders` — creates an advertising order and a direct-charge PaymentIntent. The client supplies only email and number of hours; price, total and application fee are calculated server-side.
- `POST /webhook` — verifies Stripe signatures for snapshot and v2 thin notifications before processing.

## Webhook events

Snapshot: `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.dispute.created`, `charge.refunded`, `payout.failed`.

Thin: `v2.core.account.updated`, `v2.core.account[requirements].updated`, `v2.core.account[configuration.merchant].capability_status_updated` (and the configuration wildcard form).

Handlers update local state idempotently from a durable D1 queue. The Worker cron retries events that fail after acknowledgement. No fulfillment or payment success is inferred from a browser redirect.

## Important setup gates

- The account is created for the publisher, who is the connected seller and merchant of record.
- The platform and connected publisher account are distinct Stripe accounts. The application fee moves the configured cut to the platform account; Stripe processing fees remain with the connected account.
- The platform fee rate was not specified. Checkout intentionally returns a configuration error until `PLATFORM_FEE_BPS` is set; no rate is guessed.
- The platform's Stripe Connect capability and Accounts v2 access must be enabled in the Stripe sandbox before onboarding.
- The D1 database ID, Cloudflare Worker deployment, Stripe sandbox keys, webhook secret, publisher email and admin password must be supplied/configured by the account owner. No live key is accepted by this code.
- Stripe test identity and bank details are entered only in Stripe-hosted onboarding, never collected by this site.
- The existing Perch Ads booking integration is separate and is not modified to pretend that Perch bookings flow through this new checkout.

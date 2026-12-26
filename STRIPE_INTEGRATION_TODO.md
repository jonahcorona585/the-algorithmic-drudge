# Stripe Hosted Checkout — 585 ROC NEWS

This file is the single source of truth for remaining Stripe setup.

## Integration status

**Scenario A applies:** the repository already had a server-side Stripe Checkout Session creation call in `worker/src/index.js` using Stripe's REST API. Only the Checkout Session parameter block was changed; the surrounding Worker logic, request handling, validation, and response handling were left untouched.

- Checkout mode: hosted Stripe Checkout (`ui_mode: hosted_page`).
- Payment type: one-time payment (`mode: payment`), retained from the existing implementation.
- Pricing: the existing customer-entered amount is retained as inline `price_data`; no Price ID placeholder was introduced.
- Server: existing Cloudflare Worker at `worker/src/index.js`.
- No Stripe SDK is installed or used; the Worker calls Stripe's REST API directly. The existing Stripe API version header was left unchanged rather than guessing a version.

**Important implementation limitation:** hosted Checkout returns a hosted Session URL, but the existing Worker response code still expects `session.client_secret` and returns a client secret. The current `advertise.html` page does not call this Worker; it directs ad buyers to Perch Ads. Under the requested Scenario A restriction (change only parameters inside the existing Session call), this task did not change the response contract or the page. Therefore the parameter update is committed, but an end-to-end hosted Checkout flow is **not yet operational**. The Worker response must later return `session.url`, and a browser page must redirect the customer to that URL, before this can be tested end to end. Perch Ads remains the existing homepage ad-booking flow.

## Values to Replace

The following values are placeholders and must be updated before hosted Checkout can go live.

**Files containing placeholders:**
- [worker/src/index.js](worker/src/index.js)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| `success_url` | `https://example.com/success?session_id={CHECKOUT_SESSION_ID}` | Your actual post-payment success page URL. Keep the `{CHECKOUT_SESSION_ID}` template. |
| `cancel_url` | `https://example.com/cancel` | Your actual cancel/return page URL. |

Other required deployment configuration:
- Set the server-only Cloudflare Worker secret `STRIPE_SECRET_KEY` to the appropriate Stripe test key for testing, then the live secret after successful tests. Do not commit it or expose it in browser code.
- Record the actual deployed Worker URL in the client page when the client-side hosted redirect is implemented.
- Use separate test and live credentials/deployments.

The existing `mode` value is `payment` and is a real, intentional one-time-payment setting, not a placeholder. Existing `line_items` use the customer-entered amount in inline `price_data`, so no Stripe Price ID needs replacing.

## Configured Parameters

**Files containing these parameters:**
- [worker/src/index.js](worker/src/index.js)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `hosted_page` |
| `mode` | `payment` |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ enabled: true }` |
| `automatic_tax` | `{ enabled: false }` |
| `allow_promotion_codes` | `false` |
| `submit_type` | `auto` |
| `saved_payment_method_options` | `{ payment_method_save: "enabled" }` |
| `integration_identifier` | `hosted_web_0001` |
| `origin_context` | `web` |
| `success_url` | Placeholder; replace as listed above. |
| `cancel_url` | Placeholder; replace as listed above. |
| `line_items` | Existing dynamic inline price data: USD, quantity 1, product name `The Grudge Report advertising payment`, and the validated customer-entered amount in cents. Preserved. |

`payment_method_collection` is intentionally omitted because this is a one-time `payment` Session; the supplied instructions allow it only for subscription mode.

### Parameters removed or changed from the previous embedded configuration

| Parameter | Previous value | Change |
|-----------|----------------|--------|
| `ui_mode` | `form` | Changed to `hosted_page`. |
| `phone_number_collection[enabled]` | `false` | Changed to `true`. |
| `integration_identifier` | `custom_embedded_web_0001` | Changed to `hosted_web_0001`. |
| `tax_id_collection[enabled]` | `true` | Removed; Checkout Studio-controlled collection setting. |
| `tax_id_collection[required]` | `if_supported` | Removed with tax ID collection. |
| `name_collection[individual][enabled]` | `true` | Removed; Checkout Studio-controlled name collection setting. |
| `name_collection[individual][optional]` | `true` | Removed with individual name collection. |
| `name_collection[business][enabled]` | `true` | Removed with business name collection. |
| `name_collection[business][optional]` | `true` | Removed with business name collection. |
| `return_url` | `https://jonahcorona585.github.io/the-algorithmic-drudge/advertise.html?session_id={CHECKOUT_SESSION_ID}` | Removed because `return_url` belongs to the previous embedded UI mode; hosted Checkout uses `success_url` and `cancel_url`. |

No other existing Checkout Session parameters were removed. The existing inline `line_items` and `mode` were preserved.

## Setup and next steps

### 1. Configure the Cloudflare Worker

1. Install Wrangler and authenticate with `npx wrangler login`.
2. From the repository root, deploy with `npx wrangler deploy --config worker/wrangler.toml`.
3. Set the Stripe secret with `npx wrangler secret put STRIPE_SECRET_KEY --config worker/wrangler.toml`.
4. Use a Stripe test-mode secret for initial testing. Never put the secret in HTML or JavaScript served to browsers.

### 2. Complete the hosted redirect before accepting payments

The current Worker still checks for and returns `session.client_secret`. Hosted Checkout requires the client to redirect to `session.url`. The current `advertise.html` uses Perch Ads and does not invoke this Worker. A later, separately authorized client/response update is required to connect the hosted Checkout flow. Do not treat this parameter-only update as a working payment flow.

### 3. Existing project structure

- [advertise.html](advertise.html) — current advertising information page; currently directs ad bookings to Perch Ads.
- [worker/src/index.js](worker/src/index.js) — existing Stripe Checkout Session endpoint; parameter block updated.
- [worker/wrangler.toml](worker/wrangler.toml) — existing Cloudflare Worker configuration.
- [STRIPE_INTEGRATION_TODO.md](STRIPE_INTEGRATION_TODO.md) — this setup checklist.
- [backups/worker-index.js.before-hosted-checkout-2026-12-26](backups/worker-index.js.before-hosted-checkout-2026-12-26) — pre-change Worker backup.
- [backups/STRIPE_INTEGRATION_TODO.md.before-hosted-checkout-2026-12-26](backups/STRIPE_INTEGRATION_TODO.md.before-hosted-checkout-2026-12-26) — pre-change checklist backup.

No new server route or server framework was added; the existing Cloudflare Worker endpoint was reused.

### 4. How the intended hosted flow works

1. Customer chooses an advertising payment amount.
2. Browser sends the amount in cents to the existing Worker endpoint.
3. Worker validates the amount and creates a one-time hosted Checkout Session with inline `price_data`.
4. Worker returns the hosted Session URL.
5. Browser redirects the customer to Stripe Checkout.
6. Stripe returns the customer to the configured success or cancel URL.
7. Verify the payment status in Stripe before confirming or publishing an advertisement.

Steps 4–5 are not yet wired in the current response/client code; see the limitation above.

### 5. Testing

- Test first with Stripe test-mode keys and a separate test Worker deployment.
- Test card: `4242 4242 4242 4242`; use any future expiry date, any three-digit CVC, and any valid postal code.
- Test declined and incomplete payment paths as well as successful payment.
- Confirm the final amount and currency in the matching Stripe test Dashboard.
- Switch to live credentials only after the end-to-end hosted redirect and payment verification work.

### 6. Fulfillment and order tracking

- A successful redirect alone is not proof of payment. Verify the Checkout Session/payment status in Stripe.
- Payment does not automatically approve or publish an advertisement. Review creative, dates, destination URL, and policy compliance before placement.
- A signed Stripe webhook and durable booking/order record are still needed before automating ad scheduling, fulfillment, or refunds.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
- [Stripe Checkout Sessions API](https://docs.stripe.com/api/checkout/sessions)
- [Stripe hosted Checkout documentation](https://docs.stripe.com/checkout/quickstart)
- [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)

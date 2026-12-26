# Stripe Integration — The Grudge Report

This file is the single source of truth for the remaining Stripe setup.

## Values to Replace

The following values are placeholders and must be updated before the embedded checkout can run.

**Files containing placeholders:**
- [advertise.html](advertise.html)
- [wrangler.toml](wrangler.toml) (only if the deployed site origin changes)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| Stripe publishable key | `pk_live_REPLACE_WITH_YOUR_PUBLISHABLE_KEY` in `advertise.html` | Your live publishable key from [Stripe API keys](https://dashboard.stripe.com/apikeys). This key is public and may be used in browser code. |
| Worker URL | `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev` in `advertise.html` | The deployed Cloudflare Worker URL. |
| `STRIPE_SECRET_KEY` | Not stored in the repository; Worker secret is not set | Add your live `sk_live_...` as a Cloudflare Worker secret. Never commit it or expose it to browser code. |
| `STRIPE_PRICE_ID` | Not stored in the repository; Worker secret is not set | Add the live `price_...` for a one-time USD $5-per-hour advertising product. Create the product and price in [Stripe Products](https://dashboard.stripe.com/products). |
| Worker deployment | `grudge-report-stripe` | Deploy from this repository's `worker/` directory, then set the Worker URL in `advertise.html`. |

## Configured Parameters

**Files containing these parameters:**
- [worker/src/index.js](worker/src/index.js)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `mode` | `payment` (one-time advertising purchase) |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ enabled: false }` |
| `automatic_tax` | `{ enabled: false }` |
| `submit_type` | `auto` |
| `tax_id_collection` | `{ enabled: true, required: "if_supported" }` |
| `name_collection` | Individual and business names enabled; both optional |
| `saved_payment_method_options` | `{ payment_method_save: "enabled" }` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `return_url` | `https://jonahcorona585.github.io/the-algorithmic-drudge/advertise.html?session_id={CHECKOUT_SESSION_ID}` |
| `line_items` | Live Price ID from Worker secret; quantity is validated from 1–168 hours |
| `payment_method_collection` | Omitted because this is a one-time `payment` session; Stripe's requested setting applies only to subscriptions. |

## Setup and next steps

### 1. Create the live advertising price
1. In Stripe Dashboard, make a product named **The Grudge Report — Advertising Hour**.
2. Add a **one-time USD $5.00** price.
3. Copy its live Price ID (`price_...`).

### 2. Deploy the Cloudflare Worker
1. Install Wrangler and authenticate: `npx wrangler login`.
2. From the repository root, deploy: `npx wrangler deploy --config worker/wrangler.toml`.
3. Add the live secrets (Wrangler prompts for secret values):
   - `npx wrangler secret put STRIPE_SECRET_KEY --config worker/wrangler.toml`
   - `npx wrangler secret put STRIPE_PRICE_ID --config worker/wrangler.toml`
4. Copy the deployed `workers.dev` URL.

### 3. Configure the browser
1. In [advertise.html](advertise.html), replace `pk_live_REPLACE_WITH_YOUR_PUBLISHABLE_KEY` with your live `pk_live_...` key.
2. Replace `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev` with the deployed Worker URL.
3. Commit and publish the updated GitHub Pages site.

### 4. Project structure

- `worker/src/index.js` — Cloudflare Worker endpoint. It validates the requested number of hours, creates a Stripe Checkout Session, and returns only the client secret.
- `worker/wrangler.toml` — Wrangler deployment configuration.
- `advertise.html` — advertiser-facing embedded Checkout Form and client initialization.
- `STRIPE_INTEGRATION_TODO.md` — this setup checklist.

### 5. How the integration works

1. An advertiser selects 1–168 hours at $5 per hour.
2. The page requests a Checkout Session from the Worker.
3. The Worker uses the secret live key and configured live Price ID to create a one-time Checkout Session.
4. The browser initializes Stripe.js from `https://js.stripe.com/dahlia/stripe.js`, mounts Stripe's hosted iframe form, and confirms payment.
5. Stripe returns the browser to the advertising page with the Checkout Session ID. The return URL is not proof of payment; verify payment status in Stripe before publishing or scheduling an advertisement.

### 6. Testing

- Use Stripe test keys and a test-mode Price ID on a separate test Worker configuration before switching the Worker secrets and browser key to live values.
- Stripe test card: `4242 4242 4242 4242`, any future expiry date, any three-digit CVC, and any valid postal code.
- Do not use real card details in test mode.
- Confirm the session appears in the matching Stripe mode and that the total equals $5 multiplied by the selected hours.

### 7. Fulfillment and operations

- Payment does not automatically publish an advertisement. Review advertiser creative, dates, destination URL, and policy compliance before placing it.
- Check the payment's status in Stripe Dashboard before confirming a booking.
- Add a signed Stripe webhook and durable booking/order record before automating ad scheduling, refunds, or fulfillment.
- Keep test and live keys, Price IDs, and Worker deployments separate.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
- [Stripe Checkout Sessions API](https://docs.stripe.com/api/checkout/sessions)
- [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)

# Stripe Embedded Checkout — The Grudge Report

This is the single source of truth for remaining Stripe setup.

## Integration status

The repository already contained a server-side Checkout Session creation call in `worker/src/index.js` (Scenario A). The embedded Checkout integration now accepts a customer-entered payment amount instead of a fixed $5/hour product.

- Server: Cloudflare Worker creates a Checkout Session through Stripe's REST API and returns JSON containing `client_secret`.
- API version: `2026-03-25.dahlia`.
- Client: `advertise.html` loads Stripe.js from `https://js.stripe.com/dahlia/stripe.js`, initializes the Checkout Form SDK, mounts the form, and handles its `confirm` event.
- Payment type: one-time payment (`mode: payment`).
- Pricing: customer-entered amount; no hourly rate, fixed package, or publisher-set booking minimum.
- Stripe's own minimum for US card charges is $0.50 and its general maximum for USD card charges is $999,999.99. These are processor limits, not site pricing. See [Stripe's charge limits](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts).

## Values to Replace

The following deployment placeholders or secrets must be supplied before live checkout can run.

**Files containing placeholders or configuration references:**
- [advertise.html](advertise.html)
- [worker/src/index.js](worker/src/index.js) (reads the server-side secret; do not put secret values in this file)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| Stripe publishable key | `pk_live_REPLACE_WITH_YOUR_PUBLISHABLE_KEY` in `advertise.html` | Your live `pk_live_...` publishable key from [Stripe API keys](https://dashboard.stripe.com/apikeys). |
| Worker URL | `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev` in `advertise.html` | The actual deployed Cloudflare Worker URL. |
| `STRIPE_SECRET_KEY` | Worker secret not yet supplied | Set your live `sk_live_...` as a Cloudflare Worker secret. Never commit it or expose it in browser code. |

There is no longer a `STRIPE_PRICE_ID` requirement. The Worker creates an inline `price_data` line item using the amount entered by the customer. No fixed $5/hour product or Price ID is needed.

## Configured Parameters

**Files containing these parameters:**
- [worker/src/index.js](worker/src/index.js)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ enabled: false }` |
| `automatic_tax` | `{ enabled: false }` |
| `payment_method_collection` | Omitted because `mode` is `payment`; only include for subscription mode. |
| `submit_type` | `auto` |
| `tax_id_collection` | `{ enabled: true, required: "if_supported" }` |
| `name_collection` | Individual and business names enabled; both optional. |
| `saved_payment_method_options` | `{ payment_method_save: "enabled" }` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `mode` | `payment` (one-time payment) |
| `return_url` | `https://jonahcorona585.github.io/the-algorithmic-drudge/advertise.html?session_id={CHECKOUT_SESSION_ID}` |
| `line_items` | One item with inline `price_data`: USD currency, product name `The Grudge Report advertising payment`, and `unit_amount` set from the customer-entered amount in cents. |

The Worker validates the amount as integer cents. It enforces Stripe's $0.50 minimum and $999,999.99 USD maximum; no additional publisher-set minimum or hourly calculation remains.

## Setup and next steps

### 1. Configure and deploy the Cloudflare Worker

1. Install Wrangler and authenticate with `npx wrangler login`.
2. From the repository root, deploy with `npx wrangler deploy --config worker/wrangler.toml`.
3. Set the live secret: `npx wrangler secret put STRIPE_SECRET_KEY --config worker/wrangler.toml`.
4. Copy the deployed `workers.dev` URL.

### 2. Configure the browser page

1. In [advertise.html](advertise.html), replace the publishable-key placeholder with your live `pk_live_...` key.
2. Replace the Worker URL placeholder with the deployed Worker URL.
3. Commit and publish the GitHub Pages site.

This is a static HTML site and Cloudflare Worker, not Vite. The publishable key is public; `STRIPE_SECRET_KEY` stays in Worker secrets. No repository `.env` file is needed.

### 3. Existing project structure

No new files or routes were added:
- `advertise.html` — amount entry and embedded Checkout client.
- `worker/src/index.js` — Checkout Session endpoint.
- `worker/wrangler.toml` — Worker configuration.
- `STRIPE_INTEGRATION_TODO.md` — this setup checklist.

### 4. How checkout works

1. Customer enters an amount in USD.
2. Browser sends the amount in cents to the Worker.
3. Worker validates it and creates a one-time Checkout Session using inline `price_data`; no pre-created Price ID is required.
4. Worker returns `{ "client_secret": "..." }` as JSON.
5. Browser initializes and mounts Stripe's embedded form and invokes the Checkout confirmation action.
6. Stripe returns the browser to the advertising page with the Checkout Session ID. Verify payment status in Stripe before confirming an advertising booking.

### 5. Testing

- First use Stripe test-mode keys and a separate test Worker deployment. Never mix test and live keys.
- Stripe test card: `4242 4242 4242 4242`, any future expiry date, any three-digit CVC, and any valid postal code.
- Test the $0.50 Stripe minimum and larger customer-entered amounts; verify the exact total in the matching Stripe mode.
- Switch to live credentials only after successful test-mode checks.

### 6. Fulfillment and operations

- Payment does not automatically publish an advertisement. Review the creative, dates, destination URL, and policy compliance before placement.
- Verify payment status in Stripe Dashboard before confirming an advertising booking.
- A signed Stripe webhook and durable booking/order record are still needed before automating fulfillment, ad scheduling, or refunds; these are outside this minimal checkout change.
- Keep test and live keys and Worker deployments separate.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
- [Stripe Checkout Sessions API](https://docs.stripe.com/api/checkout/sessions)
- [Stripe embedded Checkout documentation](https://docs.stripe.com/checkout/embedded/quickstart)
- [Stripe minimum and maximum charge amounts](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts)
- [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)

# Stripe Embedded Checkout — The Grudge Report

This is the single source of truth for the remaining Stripe setup.

## Integration status

The repository already contained a server-side Checkout Session creation call in `worker/src/index.js` (Scenario A). Its parameters already match the requested Checkout Studio configuration. No server code, routes, or client code needed changing for this task.

- Server: Cloudflare Worker calls Stripe's Checkout Sessions REST API and returns JSON containing `client_secret`.
- API version: `2026-03-25.dahlia`.
- Client: `advertise.html` loads Stripe.js from `https://js.stripe.com/dahlia/stripe.js`, initializes the Checkout Form SDK, mounts the embedded form, and handles its `confirm` event.
- Product: one-time advertising purchase, `mode: payment`.
- The Worker uses the existing $5/hour Price ID secret and validates the requested quantity from 1 to 168 hours.

## Values to Replace

The following values are deployment placeholders or secrets that still need to be supplied before live checkout can run.

**Files containing placeholders or configuration references:**
- [advertise.html](advertise.html)
- [worker/wrangler.toml](worker/wrangler.toml)
- [worker/src/index.js](worker/src/index.js) (reads the Worker secrets; do not put secret values in this file)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| Stripe publishable key | `pk_live_REPLACE_WITH_YOUR_PUBLISHABLE_KEY` in `advertise.html` | Your live `pk_live_...` publishable key from [Stripe API keys](https://dashboard.stripe.com/apikeys). It is intended for browser use. |
| Worker URL | `https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev` in `advertise.html` | The actual deployed Cloudflare Worker URL. |
| `STRIPE_SECRET_KEY` | Worker secret not yet supplied | Set your live `sk_live_...` value as a Cloudflare Worker secret. Never commit it or expose it in browser code. |
| `STRIPE_PRICE_ID` / `line_items[0].price` | Worker secret not yet supplied; code reads `env.STRIPE_PRICE_ID` | Set the live `price_...` ID for the one-time USD $5 advertising-hour product. Create it in [Stripe Products](https://dashboard.stripe.com/products). |

The sample-only Checkout Session fields are already populated with real application values: `mode = payment`, a real `return_url` on the advertising page (including `{CHECKOUT_SESSION_ID}`), and a dynamic `line_items` price read from `STRIPE_PRICE_ID`. Only the actual Price ID secret remains to be supplied. No placeholder return URL or literal sample Price ID is embedded in the session call.

## Configured Parameters

These Checkout Studio parameters are already present in the existing server-side Checkout Session request.

**Files containing these parameters:**
- [worker/src/index.js](worker/src/index.js)

| Parameter | Value |
|-----------|-------|
| `ui_mode` | `form` |
| `billing_address_collection` | `auto` |
| `phone_number_collection` | `{ enabled: false }` |
| `automatic_tax` | `{ enabled: false }` |
| `payment_method_collection` | Omitted because `mode` is `payment`; include only for subscription mode. |
| `submit_type` | `auto` |
| `tax_id_collection` | `{ enabled: true, required: "if_supported" }` |
| `name_collection` | Individual and business names enabled; both optional. |
| `saved_payment_method_options` | `{ payment_method_save: "enabled" }` |
| `integration_identifier` | `custom_embedded_web_0001` |
| `mode` | `payment` (one-time advertising purchase) |
| `return_url` | `https://jonahcorona585.github.io/the-algorithmic-drudge/advertise.html?session_id={CHECKOUT_SESSION_ID}` |
| `line_items` | Price from `env.STRIPE_PRICE_ID`; quantity is the validated number of advertising hours (1–168). |

The application also sets adjustable quantity on the line item, with a minimum of 1 and maximum of 168, to match the advertising-hours selector. This is existing application behavior and is retained.

## Setup and next steps

### 1. Create the live advertising price

1. In Stripe Dashboard, create a product named **The Grudge Report — Advertising Hour**.
2. Add a **one-time USD $5.00** price.
3. Copy its live Price ID (`price_...`).

### 2. Configure and deploy the Cloudflare Worker

1. Install Wrangler and authenticate with `npx wrangler login`.
2. From the repository root, deploy the existing Worker with `npx wrangler deploy --config worker/wrangler.toml`.
3. Set the live secret values:
   - `npx wrangler secret put STRIPE_SECRET_KEY --config worker/wrangler.toml`
   - `npx wrangler secret put STRIPE_PRICE_ID --config worker/wrangler.toml`
4. Copy the deployed `workers.dev` URL.

### 3. Configure the browser page

1. In [advertise.html](advertise.html), replace the publishable-key placeholder with your live `pk_live_...` key.
2. Replace the Worker URL placeholder with the deployed Worker URL.
3. Commit and publish the updated GitHub Pages site.

This project uses a static HTML page and a Cloudflare Worker, not Vite. The browser key is a normal public Stripe publishable key; `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` remain server-side Worker secrets. There is no repository `.env` file to populate.

### 4. Existing project structure

No new files, routes, or server infrastructure were needed for this integration task. The existing relevant files are:

- `advertise.html` — advertiser-facing page and embedded Checkout Form client.
- `worker/src/index.js` — existing server-side Checkout Session endpoint.
- `worker/wrangler.toml` — existing Cloudflare Worker configuration.
- `STRIPE_INTEGRATION_TODO.md` — this remaining-setup checklist.

### 5. How checkout works

1. The advertiser selects 1–168 hours at $5 per hour.
2. The browser sends the selected hours to the Worker endpoint.
3. The Worker validates the hours, creates a one-time Checkout Session using the configured Price ID, and returns `{ "client_secret": "..." }` as JSON.
4. The browser initializes Stripe's hosted embedded form, mounts it in the page, and calls the Checkout confirmation action when the form emits its confirm event.
5. Stripe returns the browser to the advertising page with the Checkout Session ID. The return URL alone does not prove payment; verify the payment status in Stripe before confirming or publishing an advertisement.

### 6. Testing

- First use Stripe test-mode API keys and a test-mode Price ID with a separate test Worker configuration. Do not mix test and live keys or Price IDs.
- Stripe test card: `4242 4242 4242 4242`, any future expiry date, any three-digit CVC, and any valid postal code.
- Confirm the Checkout Session appears in the matching Stripe mode and that the total is $5 multiplied by the selected hours.
- Test invalid hour values and confirm the Worker rejects values outside 1–168.
- Switch to live credentials and the live Price ID only after successful test-mode checks.

### 7. Fulfillment and operations

- Payment does not automatically publish an advertisement. Review the creative, dates, destination URL, and policy compliance before placing it.
- Verify the payment status in Stripe Dashboard before confirming an advertising booking.
- Add a signed Stripe webhook and a durable booking/order record before automating fulfillment, ad scheduling, or refunds. These are not added as part of this minimal Checkout integration.
- Keep test and live keys, Price IDs, and Worker deployments separate.

## Resources

- [Stripe Support](https://support.stripe.com)
- [Stripe MCP documentation](https://docs.stripe.com/mcp)
- [Stripe Checkout Sessions API](https://docs.stripe.com/api/checkout/sessions)
- [Stripe embedded Checkout documentation](https://docs.stripe.com/checkout/embedded/quickstart)
- [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)

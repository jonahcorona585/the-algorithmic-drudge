import Stripe from "stripe";

interface Env {
  DB: D1Database;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PUBLISHABLE_KEY?: string;
  STRIPE_API_VERSION?: string;
  SITE_ORIGIN: string;
  PUBLISHER_EMAIL: string;
  PUBLISHER_COUNTRY: string;
  PUBLISHER_WEBSITE: string;
  PUBLISHER_ADMIN_PASSWORD?: string;
  AD_HOURLY_PRICE_CENTS: string;
  PLATFORM_FEE_BPS?: string;
  CURRENCY: string;
}

const API_VERSION = "2026-12-16.endive" as Stripe.LatestApiVersion;
const SESSION_TTL_SECONDS = 60 * 60 * 12;
const MAX_HOURS = 1000;

function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get("Origin");
  if (!origin || origin !== env.SITE_ORIGIN) return { "Vary": "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Vary": "Origin",
  };
}
function withCors(response: Response, request: Request, env: Env) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders(request, env))) headers.set(key, value);
  return new Response(response.body, { status: response.status, headers });
}
function assertOrigin(request: Request, env: Env) {
  const origin = request.headers.get("Origin");
  if (origin !== env.SITE_ORIGIN) throw new HttpError(403, "Request origin is not allowed.");
}
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function getStripe(env: Env) {
  if (!env.STRIPE_SECRET_KEY || !/^(sk_test_|rk_test_)/.test(env.STRIPE_SECRET_KEY)) {
    throw new HttpError(503, "Stripe sandbox credentials are not configured.");
  }
  const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
    apiVersion: API_VERSION,
    httpClient: Stripe.createFetchHttpClient(),
    appInfo: { name: "The Grudge Report Connect", version: "1.0.0" },
  });
  return stripe;
}
function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string) {
  const length = Math.max(a.length, b.length);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < length; i++) mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return mismatch === 0;
}
async function requirePublisher(request: Request, env: Env) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) throw new HttpError(401, "Publisher login required.");
  const hash = await sha256(token);
  const row = await env.DB.prepare("SELECT token_hash FROM admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(hash, Math.floor(Date.now() / 1000)).first();
  if (!row) throw new HttpError(401, "Publisher session expired. Sign in again.");
}
async function getPublisher(env: Env) {
  return env.DB.prepare("SELECT stripe_account_id, card_payments_status, requirements_json FROM users WHERE id = 1").first<{
    stripe_account_id: string | null; card_payments_status: string; requirements_json: string | null;
  }>();
}
function safeBaseUrl(env: Env) {
  const site = new URL(env.SITE_ORIGIN);
  if (site.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(site.hostname)) {
    throw new HttpError(503, "SITE_ORIGIN must be a public HTTPS URL for Stripe-hosted onboarding.");
  }
  return site.origin + "/the-algorithmic-drudge/advertise.html";
}
async function retryStripe<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (error) {
      const e = error as { type?: string; name?: string; code?: string };
      const connection = e.type === "StripeConnectionError" || e.name === "StripeConnectionError";
      if (!connection || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 250 * (2 ** attempt)));
    }
  }
}
function feeBps(env: Env) {
  const raw = env.PLATFORM_FEE_BPS;
  if (raw === undefined || !/^\d+$/.test(raw)) throw new HttpError(503, "Set PLATFORM_FEE_BPS before enabling checkout; the platform fee has not been configured.");
  const bps = Number(raw);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) throw new HttpError(503, "PLATFORM_FEE_BPS must be between 0 and 10000.");
  return bps;
}
async function readJson(request: Request) {
  try { return await request.json() as Record<string, unknown>; }
  catch { throw new HttpError(400, "Invalid JSON request."); }
}
async function updatePublisherCapability(env: Env, stripe: Stripe, accountId: string) {
  const account = await stripe.v2.core.accounts.retrieve(accountId, {
    include: ["configuration.merchant", "requirements"],
  } as never);
  const data = account as unknown as {
    configuration?: { merchant?: { capabilities?: { card_payments?: { status?: string } } } };
    requirements?: unknown;
  };
  const status = data.configuration?.merchant?.capabilities?.card_payments?.status || "inactive";
  await env.DB.prepare("UPDATE users SET card_payments_status = ?, requirements_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1 AND stripe_account_id = ?")
    .bind(status, JSON.stringify(data.requirements ?? null), accountId).run();
  return status;
}
async function createOnboardingLink(env: Env, stripe: Stripe, accountId: string, workerRequestUrl: string) {
  const workerOrigin = new URL(workerRequestUrl);
  if (workerOrigin.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(workerOrigin.hostname)) {
    throw new HttpError(503, "Stripe onboarding refresh requires a public HTTPS Worker URL, not localhost.");
  }
  const refreshToken = randomToken();
  const refreshExpiry = Math.floor(Date.now() / 1000) + 1800;
  await env.DB.prepare("INSERT INTO onboarding_refresh_tokens (token_hash, expires_at) VALUES (?, ?)")
    .bind(await sha256(refreshToken), refreshExpiry).run();
  const refreshUrl = new URL("/api/publisher/onboarding-refresh", workerOrigin.origin);
  refreshUrl.searchParams.set("token", refreshToken);
  const returnUrl = safeBaseUrl(env) + "?connect=return";
  const link = await retryStripe(() => stripe.v2.core.accountLinks.create({
    account: accountId,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        refresh_url: refreshUrl.toString(),
        return_url: returnUrl,
      },
    },
  }, { idempotencyKey: "grudge-publisher-onboarding-" + randomToken(12) }));
  return { url: link.url };
}
async function createPublisherOnboarding(env: Env, workerRequestUrl: string) {
  if (!env.PUBLISHER_EMAIL || !env.PUBLISHER_EMAIL.includes("@") || env.PUBLISHER_EMAIL === "SET_PUBLISHER_EMAIL") {
    throw new HttpError(503, "Set PUBLISHER_EMAIL before creating the publisher account.");
  }
  const stripe = getStripe(env);
  const existing = await getPublisher(env);
  let accountId = existing?.stripe_account_id || "";
  if (!accountId) {
    const account = await retryStripe(() => stripe.v2.core.accounts.create({
      contact_email: env.PUBLISHER_EMAIL,
      display_name: "The Grudge Report",
      dashboard: "full",
      identity: { country: (env.PUBLISHER_COUNTRY || "US").toLowerCase() },
      defaults: {
        profile: {
          business_url: env.PUBLISHER_WEBSITE,
          product_description: "Independent publisher of research-informed, forward-looking news analysis and advertising placements.",
        },
        responsibilities: { fees_collector: "stripe", losses_collector: "stripe" },
      },
      configuration: {
        merchant: { capabilities: { card_payments: { requested: true } } },
        customer: {},
      },
      include: ["configuration.customer", "configuration.merchant", "identity", "requirements"],
    }, { idempotencyKey: "grudge-publisher-account-v1" }));
    accountId = account.id;
    await env.DB.prepare("INSERT INTO users (id, email, role, stripe_account_id, card_payments_status) VALUES (1, ?, 'publisher', ?, 'pending') ON CONFLICT(id) DO UPDATE SET email = excluded.email, role = excluded.role, stripe_account_id = excluded.stripe_account_id, card_payments_status = 'pending', updated_at = CURRENT_TIMESTAMP")
      .bind(env.PUBLISHER_EMAIL, accountId).run();
  }
  return createOnboardingLink(env, stripe, accountId, workerRequestUrl);
}
async function processStripeEvent(raw: string, env: Env, stripe: Stripe) {
  const parsed = JSON.parse(raw) as { object?: string };
  if (parsed.object === "v2.core.event") {
    const event = stripe.parseEventNotificationWithoutVerification(raw) as any;
    const eventType = event.type as string;
    if (["v2.core.account.updated", "v2.core.account[requirements].updated", "v2.core.account[configuration.merchant].capability_status_updated", "v2.core.account[configuration.*].capability_status_updated"].includes(eventType)) {
      const related = await event.fetchRelatedObject();
      const accountId = related?.id || event.related_object?.id;
      if (accountId) await updatePublisherCapability(env, stripe, accountId);
    }
    return;
  }
  const event = stripe.webhooks.constructEventWithoutVerification(raw) as any;
  const eventType = event.type as string;
  const obj = event.data?.object || {};
  const connectedAccount = event.account || "";
  if (eventType === "payment_intent.succeeded") {
    await env.DB.prepare("UPDATE orders SET status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE payment_intent_id = ?").bind(obj.id).run();
  } else if (eventType === "payment_intent.payment_failed") {
    await env.DB.prepare("UPDATE orders SET status = 'payment_failed', updated_at = CURRENT_TIMESTAMP WHERE payment_intent_id = ?").bind(obj.id).run();
  } else if (eventType === "charge.dispute.created") {
    await env.DB.prepare("UPDATE orders SET status = 'disputed', updated_at = CURRENT_TIMESTAMP WHERE payment_intent_id = ?").bind(obj.payment_intent || "").run();
  } else if (eventType === "charge.refunded") {
    await env.DB.prepare("UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE payment_intent_id = ?")
      .bind(obj.refunded ? "refunded" : "partially_refunded", obj.payment_intent || "").run();
  } else if (eventType === "payout.failed") {
    await env.DB.prepare("INSERT OR IGNORE INTO payout_events (event_id, payout_id, connected_account_id, failure_code) VALUES (?, ?, ?, ?)")
      .bind(event.id, obj.id || null, connectedAccount, obj.failure_code || null).run();
  }
}
async function processWebhookQueue(env: Env) {
  const stripe = getStripe(env);
  const queued = await env.DB.prepare("SELECT event_id, payload FROM webhook_queue ORDER BY created_at ASC LIMIT 20").all<{event_id:string;payload:string}>();
  for (const item of queued.results || []) {
    try {
      await processStripeEvent(item.payload, env, stripe);
      const eventType = (JSON.parse(item.payload) as {type?:string}).type || "thin_event";
      await env.DB.prepare("INSERT OR IGNORE INTO webhook_events (event_id, event_type) VALUES (?, ?)").bind(item.event_id, eventType).run();
      await env.DB.prepare("DELETE FROM webhook_queue WHERE event_id = ?").bind(item.event_id).run();
    } catch (error) {
      const message = (error as Error).message.slice(0, 500);
      await env.DB.prepare("UPDATE webhook_queue SET attempts = attempts + 1, last_error = ? WHERE event_id = ?").bind(message, item.event_id).run();
      console.error("Stripe webhook queued for retry", { eventId: item.event_id, message });
    }
  }
}
async function handleWebhook(request: Request, env: Env, ctx: ExecutionContext) {
  if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: "Webhook signing secret is missing." }, 503);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "Missing Stripe signature." }, 400);
  const raw = await request.text();
  const stripe = getStripe(env);
  let eventType = "";
  let eventId = "";
  try {
    const parsed = JSON.parse(raw) as { object?: string; type?: string; id?: string };
    if (parsed.object === "v2.core.event") {
      const event = await stripe.parseEventNotificationAsync(raw, signature, env.STRIPE_WEBHOOK_SECRET, undefined, Stripe.createSubtleCryptoProvider());
      eventType = event.type;
      eventId = event.id;
    } else {
      const event = await stripe.webhooks.constructEventAsync(raw, signature, env.STRIPE_WEBHOOK_SECRET, undefined, Stripe.createSubtleCryptoProvider());
      eventType = event.type;
      eventId = event.id;
    }
  } catch {
    return json({ error: "Webhook signature verification failed." }, 400);
  }
  if (!eventId || !eventType) return json({ error: "Malformed Stripe event." }, 400);
  const done = await env.DB.prepare("SELECT event_id FROM webhook_events WHERE event_id = ?").bind(eventId).first();
  if (done) return json({ received: true, duplicate: true });
  await env.DB.prepare("INSERT OR IGNORE INTO webhook_queue (event_id, event_type, payload) VALUES (?, ?, ?)")
    .bind(eventId, eventType, raw).run();
  ctx.waitUntil(processWebhookQueue(env));
  return json({ received: true, queued: true });
}
async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  if (url.pathname === "/webhook" && request.method === "POST") return handleWebhook(request, env, ctx);
  if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "grudge-report-connect-api" });

  if (url.pathname === "/api/publisher/login" && request.method === "POST") {
    assertOrigin(request, env);
    if (!env.PUBLISHER_ADMIN_PASSWORD) return json({ error: "Publisher login is not configured." }, 503);
    const ipHash = await sha256(request.headers.get("CF-Connecting-IP") || "unknown-client");
    const now = Math.floor(Date.now() / 1000);
    const attempt = await env.DB.prepare("SELECT window_started_at, attempts FROM login_attempts WHERE ip_hash = ?").bind(ipHash).first<{window_started_at:number;attempts:number}>();
    if (attempt && now - attempt.window_started_at < 900 && attempt.attempts >= 8) return json({ error: "Too many sign-in attempts. Try again in 15 minutes." }, 429);
    if (attempt && now - attempt.window_started_at >= 900) await env.DB.prepare("DELETE FROM login_attempts WHERE ip_hash = ?").bind(ipHash).run();
    const body = await readJson(request);
    const supplied = typeof body.password === "string" ? body.password : "";
    if (!constantTimeEqual(supplied, env.PUBLISHER_ADMIN_PASSWORD)) {
      await env.DB.prepare("INSERT INTO login_attempts (ip_hash, window_started_at, attempts) VALUES (?, ?, 1) ON CONFLICT(ip_hash) DO UPDATE SET attempts = CASE WHEN ? - window_started_at >= 900 THEN 1 ELSE attempts + 1 END, window_started_at = CASE WHEN ? - window_started_at >= 900 THEN ? ELSE window_started_at END")
        .bind(ipHash, now, now, now, now).run();
      return json({ error: "Incorrect password." }, 401);
    }
    await env.DB.prepare("DELETE FROM login_attempts WHERE ip_hash = ?").bind(ipHash).run();
    if (env.PUBLISHER_EMAIL && env.PUBLISHER_EMAIL.includes("@") && env.PUBLISHER_EMAIL !== "SET_PUBLISHER_EMAIL") {
      await env.DB.prepare("INSERT INTO users (id, email, role) VALUES (1, ?, 'publisher') ON CONFLICT(id) DO UPDATE SET email = CASE WHEN users.email = '' THEN excluded.email ELSE users.email END")
        .bind(env.PUBLISHER_EMAIL).run();
    }
    const token = randomToken();
    const hash = await sha256(token);
    const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
    await env.DB.prepare("INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)").bind(hash, expires).run();
    return json({ ok: true, token, expiresAt: expires });
  }
  if (url.pathname === "/api/publisher/logout" && request.method === "POST") {
    assertOrigin(request, env);
    const authorization = request.headers.get("Authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    return json({ ok: true });
  }
  if (url.pathname === "/api/publisher/onboarding-refresh" && request.method === "GET") {
    const refreshToken = url.searchParams.get("token") || "";
    if (!refreshToken) return json({ error: "Missing onboarding refresh token." }, 400);
    const tokenHash = await sha256(refreshToken);
    const valid = await env.DB.prepare("DELETE FROM onboarding_refresh_tokens WHERE token_hash = ? AND expires_at > ? RETURNING token_hash")
      .bind(tokenHash, Math.floor(Date.now() / 1000)).first();
    if (!valid) return json({ error: "This onboarding refresh link is invalid or expired. Sign in to the publisher page to start again." }, 410);
    const publisher = await getPublisher(env);
    if (!publisher?.stripe_account_id) return json({ error: "Publisher Stripe account has not been created." }, 404);
    const stripe = getStripe(env);
    const refreshed = await createOnboardingLink(env, stripe, publisher.stripe_account_id, request.url);
    return Response.redirect(refreshed.url, 303);
  }
  if (url.pathname.startsWith("/api/publisher/")) {
    await requirePublisher(request, env);
    if (url.pathname === "/api/publisher/status" && request.method === "GET") {
      const row = await getPublisher(env);
      if (!row?.stripe_account_id) return json({ connected: false, ready: false });
      const stripe = getStripe(env);
      const status = await updatePublisherCapability(env, stripe, row.stripe_account_id);
      return json({ connected: true, ready: status === "active", cardPaymentsStatus: status });
    }
    if (url.pathname === "/api/publisher/orders" && request.method === "GET") {
      const rows = await env.DB.prepare("SELECT id, buyer_email, hours, amount, currency, status, created_at FROM orders ORDER BY created_at DESC LIMIT 50").all();
      return json({ orders: rows.results || [] });
    }
    if (url.pathname === "/api/publisher/payouts" && request.method === "GET") {
      const row = await getPublisher(env);
      if (!row?.stripe_account_id) return json({ payouts: [] });
      const stripe = getStripe(env);
      const payouts = await retryStripe(() => stripe.payouts.list({ limit: 20 }, { stripeAccount: row.stripe_account_id! }));
      return json({ payouts: payouts.data.map(p => ({
        id: p.id, amount: p.amount, currency: p.currency, status: p.status,
        arrivalDate: p.arrival_date, failureCode: p.failure_code,
      })) });
    }
    if (url.pathname === "/api/publisher/onboard" && request.method === "POST") {
      assertOrigin(request, env);
      const result = await createPublisherOnboarding(env, request.url);
      return json(result);
    }
  }
  if (url.pathname === "/api/orders" && request.method === "POST") {
    assertOrigin(request, env);
    const body = await readJson(request);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const hours = Number(body.hours);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
    if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) throw new HttpError(400, `Choose between 1 and ${MAX_HOURS} advertising hours.`);
    const price = Number(env.AD_HOURLY_PRICE_CENTS);
    if (!Number.isSafeInteger(price) || price < 100) throw new HttpError(503, "Advertising price is not configured.");
    const bps = feeBps(env);
    if (!env.STRIPE_PUBLISHABLE_KEY || !/^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)) throw new HttpError(503, "A Stripe sandbox publishable key is not configured.");
    const amount = price * hours;
    const fee = Math.round(amount * bps / 10000);
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(fee) || fee >= amount) throw new HttpError(400, "The configured platform fee is invalid for this order.");
    const publisher = await getPublisher(env);
    const connectedAccountId = publisher?.stripe_account_id;
    if (!connectedAccountId) throw new HttpError(503, "Publisher Stripe onboarding has not been completed.");
    const stripe = getStripe(env);
    const status = await updatePublisherCapability(env, stripe, connectedAccountId);
    if (status !== "active") return json({ error: "Publisher account has outstanding Stripe requirements. Complete onboarding before accepting payments.", onboardingRequired: true }, 409);
    const orderId = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO orders (id, buyer_email, hours, amount, application_fee_amount, currency, status) VALUES (?, ?, ?, ?, ?, ?, 'creating_payment')")
      .bind(orderId, email, hours, amount, fee, (env.CURRENCY || "usd").toLowerCase()).run();
    try {
      const intent = await retryStripe(() => stripe.paymentIntents.create({
        amount,
        currency: (env.CURRENCY || "usd").toLowerCase(),
        application_fee_amount: fee,
        receipt_email: email,
        automatic_payment_methods: { enabled: true },
        metadata: { grudge_order_id: orderId, advertising_hours: String(hours) },
      }, {
        stripeAccount: connectedAccountId,
        idempotencyKey: "grudge-order-" + orderId,
      }));
      await env.DB.prepare("UPDATE orders SET payment_intent_id = ?, status = 'requires_payment_method', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .bind(intent.id, orderId).run();
      return json({ orderId, clientSecret: intent.client_secret, publishableKey: env.STRIPE_PUBLISHABLE_KEY, connectedAccountId, amount, currency: env.CURRENCY || "usd" });
    } catch (error) {
      await env.DB.prepare("UPDATE orders SET status = 'payment_creation_failed', updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(orderId).run();
      const e = error as Stripe.errors.StripeError;
      if (e.type === "StripeInvalidRequestError") console.error("Stripe invalid request (integration bug)", { code: e.code, requestId: e.requestId, message: e.message });
      if (e.type === "StripeCardError") return json({ error: e.message }, 402);
      throw error;
    }
  }
  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const response = await route(request, env, ctx);
      return withCors(response, request, env);
    } catch (error) {
      const e = error as Error & { status?: number };
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error("API request failed", e.message);
      return withCors(json({ error: status === 500 ? "The request could not be completed." : e.message }, status), request, env);
    }
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(processWebhookQueue(env));
  },
};

const API_VERSION = "2026-03-25.dahlia";

function corsHeaders(origin, allowedOrigin) {
  const permitted = origin === allowedOrigin;
  return {
    "Access-Control-Allow-Origin": permitted ? origin : allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "https://jonahcorona585.github.io";
    const cors = corsHeaders(origin, allowedOrigin);

    if (request.method === "OPTIONS") {
      if (origin !== allowedOrigin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/api/create-checkout-session" || request.method !== "POST") {
      return json({ error: "Not found" }, 404, cors);
    }
    if (origin !== allowedOrigin) return json({ error: "Origin not allowed" }, 403, cors);
    if (!env.STRIPE_SECRET_KEY) {
      return json({ error: "Stripe is not configured. The publisher must add the STRIPE_SECRET_KEY Worker secret." }, 503, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "A valid JSON request is required." }, 400, cors);
    }

    const amountCents = Number(body.amountCents);
    if (!Number.isSafeInteger(amountCents) || amountCents < 50 || amountCents > 99999999) {
      return json({ error: "Enter an amount between $0.50 and $999,999.99 USD. Stripe requires a minimum card charge of $0.50." }, 400, cors);
    }

    const params = new URLSearchParams();
    params.set("ui_mode", "form");
    params.set("mode", "payment");
    params.set("billing_address_collection", "auto");
    params.set("phone_number_collection[enabled]", "false");
    params.set("automatic_tax[enabled]", "false");
    params.set("submit_type", "auto");
    params.set("tax_id_collection[enabled]", "true");
    params.set("tax_id_collection[required]", "if_supported");
    params.set("name_collection[individual][enabled]", "true");
    params.set("name_collection[individual][optional]", "true");
    params.set("name_collection[business][enabled]", "true");
    params.set("name_collection[business][optional]", "true");
    params.set("saved_payment_method_options[payment_method_save]", "enabled");
    params.set("integration_identifier", "custom_embedded_web_0001");
    params.set("return_url", "https://jonahcorona585.github.io/the-algorithmic-drudge/advertise.html?session_id={CHECKOUT_SESSION_ID}");
    params.set("line_items[0][price_data][currency]", "usd");
    params.set("line_items[0][price_data][product_data][name]", "The Grudge Report advertising payment");
    params.set("line_items[0][price_data][unit_amount]", String(amountCents));
    params.set("line_items[0][quantity]", "1");

    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.STRIPE_SECRET_KEY}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": API_VERSION
      },
      body: params
    });

    const session = await stripeResponse.json();
    if (!stripeResponse.ok) {
      return json({ error: session.error?.message || "Stripe could not create the Checkout Session." }, 502, cors);
    }
    if (!session.client_secret) {
      return json({ error: "Stripe did not return a Checkout client secret." }, 502, cors);
    }
    return json({ client_secret: session.client_secret }, 200, cors);
  }
};

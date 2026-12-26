/* Stripe Connect publisher onboarding and direct-charge ad checkout.
   Public key and API origin only; no secret key belongs in this file. */
(() => {
  const config = window.AD_CONFIG || {};
  const apiBase = String(config.connectApiBase || "").replace(/\/$/, "");
  const byId = (id) => document.getElementById(id);
  const message = (id, text, bad = false) => {
    const node = byId(id);
    if (!node) return;
    node.textContent = text;
    node.classList.toggle("error", bad);
  };
  const request = async (path, options = {}) => {
    const sessionToken = sessionStorage.getItem("grudgePublisherSession") || "";
    const response = await fetch(apiBase + path, {
      credentials: "omit",
      ...options,
      headers: { "Content-Type": "application/json", ...(sessionToken ? { Authorization: "Bearer " + sessionToken } : {}), ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "The request could not be completed.");
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  };
  const ready = () => {
    if (!apiBase || !/^https:\/\//.test(apiBase)) {
      message("connect-config-message", "Publisher checkout is not connected yet. The secure payment API must be deployed and its HTTPS address configured.", true);
      return false;
    }
    return true;
  };

  byId("publisher-login")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ready()) return;
    const password = byId("publisher-password").value;
    try {
      const login = await request("/api/publisher/login", { method: "POST", body: JSON.stringify({ password }) });
      if (!login.token) throw new Error("Publisher login did not return a session.");
      sessionStorage.setItem("grudgePublisherSession", login.token);
      byId("publisher-password").value = "";
      message("publisher-message", "Signed in. Checking your Stripe account…");
      await refreshPublisherStatus();
    } catch (error) {
      message("publisher-message", error.message, true);
    }
  });

  async function refreshPublisherStatus() {
    try {
      const status = await request("/api/publisher/status");
      byId("publisher-status").hidden = false;
      message("publisher-message", status.ready
        ? "Your Stripe account is ready to accept advertising payments."
        : "Your Stripe account still needs information. Continue Stripe-hosted onboarding to complete the outstanding requirements.", !status.ready);
      byId("publisher-onboard").hidden = false;
      byId("publisher-onboard").textContent = status.ready ? "Review Stripe account details" : "Continue Stripe onboarding";
      byId("publisher-activity").hidden = !status.ready;
      if (status.ready) await refreshPublisherActivity();
    } catch (error) {
      if (error.status === 401) {
        byId("publisher-status").hidden = true;
        message("publisher-message", "Sign in to manage the publisher Stripe account.");
      } else {
        message("publisher-message", error.message, true);
      }
    }
  }

  byId("publisher-onboard")?.addEventListener("click", async () => {
    if (!ready()) return;
    try {
      message("publisher-message", "Preparing a secure Stripe-hosted onboarding link…");
      const result = await request("/api/publisher/onboard", { method: "POST", body: "{}" });
      window.location.assign(result.url);
    } catch (error) {
      message("publisher-message", error.message, true);
    }
  });


  async function refreshPublisherActivity() {
    const area = byId("publisher-activity");
    if (!area) return;
    try {
      const [ordersResult, payoutsResult] = await Promise.all([
        request("/api/publisher/orders"),
        request("/api/publisher/payouts"),
      ]);
      const orders = ordersResult.orders || [];
      const payouts = payoutsResult.payouts || [];
      const money = (amount, currency) => new Intl.NumberFormat("en-US", { style: "currency", currency: String(currency || "usd").toUpperCase() }).format(Number(amount || 0) / 100);
      const renderRows = (targetId, rows, columns, empty) => {
        const target = byId(targetId);
        target.replaceChildren();
        if (!rows.length) { target.textContent = empty; return; }
        const table = document.createElement("table");
        const head = document.createElement("tr");
        columns.forEach(column => { const th = document.createElement("th"); th.textContent = column.label; head.appendChild(th); });
        const thead = document.createElement("thead"); thead.appendChild(head); table.appendChild(thead);
        const tbody = document.createElement("tbody");
        rows.forEach(row => {
          const tr = document.createElement("tr");
          columns.forEach(column => { const td = document.createElement("td"); td.textContent = column.value(row); tr.appendChild(td); });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody); target.appendChild(table);
      };
      renderRows("publisher-orders", orders, [
        { label: "Date", value: row => new Date(row.created_at + "Z").toLocaleString() },
        { label: "Advertiser", value: row => row.buyer_email },
        { label: "Hours", value: row => String(row.hours) },
        { label: "Amount", value: row => money(row.amount, row.currency) },
        { label: "Status", value: row => row.status },
      ], "No advertising orders have been placed yet.");
      renderRows("publisher-payouts", payouts, [
        { label: "Payout", value: row => row.id },
        { label: "Amount", value: row => money(row.amount, row.currency) },
        { label: "Status", value: row => row.status },
        { label: "Expected arrival", value: row => row.arrivalDate ? new Date(row.arrivalDate * 1000).toLocaleDateString() : "—" },
        { label: "Failure", value: row => row.failureCode || "—" },
      ], "No payouts are available yet.");
    } catch (error) {
      message("publisher-activity-message", error.message, true);
    }
  }
  byId("publisher-refresh-activity")?.addEventListener("click", refreshPublisherActivity);

  byId("publisher-logout")?.addEventListener("click", async () => {
    try {
      await request("/api/publisher/logout", { method: "POST", body: "{}" });
      sessionStorage.removeItem("grudgePublisherSession");
      byId("publisher-status").hidden = true;
      message("publisher-message", "Signed out.");
    } catch (error) {
      message("publisher-message", error.message, true);
    }
  });

  byId("ad-order-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ready()) return;
    const email = byId("advertiser-email").value.trim();
    const hours = Number(byId("advertising-hours").value);
    const button = byId("ad-order-submit");
    button.disabled = true;
    try {
      const order = await request("/api/orders", {
        method: "POST",
        body: JSON.stringify({ email, hours }),
      });
      if (!order.publishableKey || !order.clientSecret || !order.connectedAccountId) {
        throw new Error("Stripe checkout configuration is incomplete.");
      }
      const stripe = window.Stripe(order.publishableKey, { stripeAccount: order.connectedAccountId });
      const elements = stripe.elements({ clientSecret: order.clientSecret });
      const paymentElement = elements.create("payment");
      byId("payment-element").replaceChildren();
      paymentElement.mount("#payment-element");
      byId("payment-box").hidden = false;
      byId("ad-order-form").hidden = true;
      const total = new Intl.NumberFormat("en-US", { style: "currency", currency: String(order.currency || "usd").toUpperCase() }).format(Number(order.amount || 0) / 100);
      message("payment-message", "Order total: " + total + ". Complete payment securely below.");
      byId("payment-submit").onclick = async () => {
        const submit = byId("payment-submit");
        submit.disabled = true;
        try {
          const result = await stripe.confirmPayment({
            elements,
            confirmParams: { return_url: window.location.href.split("?")[0] + "?payment=return" },
            redirect: "if_required",
          });
          if (result.error) {
            message("payment-message", result.error.message || "Your payment could not be completed.", true);
            submit.disabled = false;
            return;
          }
          message("payment-message", "Payment submitted. Final confirmation is recorded by the secure Stripe webhook. Keep this page open while the payment completes.");
        } catch (error) {
          message("payment-message", "A connection problem interrupted checkout. You can safely retry the payment confirmation.", true);
          submit.disabled = false;
        }
      };
    } catch (error) {
      message("checkout-message", error.message, true);
      button.disabled = false;
    }
  });

  if (apiBase) refreshPublisherStatus();
  const params = new URLSearchParams(window.location.search);
  if (params.get("connect") === "return") message("publisher-message", "Stripe onboarding returned. Sign in and refresh account status; payment access is enabled only after Stripe reports the card_payments capability as active.");
  if (params.get("connect") === "refresh") message("publisher-message", "Your onboarding link expired or needs to be refreshed. Sign in and request a new secure link.");
})();

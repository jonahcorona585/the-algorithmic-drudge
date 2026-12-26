export default {
  async fetch() {
    return new Response(JSON.stringify({
      error: "This payment endpoint has been retired.",
      payment_method: "Cash App",
      cash_app: "$TheJonahCorona",
      note: "Advertising bookings continue through Perch Ads."
    }), {
      status: 410,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
};

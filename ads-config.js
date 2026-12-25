/* Public configuration only. Never place Stripe secret keys or private API keys here. */
window.AD_CONFIG = {
  /* Google AdSense: enter your approved publisher ID and the slot IDs created in AdSense. */
  adsenseClient: "ca-pub-REPLACE_WITH_YOUR_PUBLISHER_ID",
  adsenseSlots: {
    leaderboard: "REPLACE_WITH_TOP_SLOT_ID",
    midpage: "REPLACE_WITH_MIDPAGE_SLOT_ID",
    footer: "REPLACE_WITH_FOOTER_SLOT_ID"
  },
  /* Add the live Stripe Payment Link after account activation.
     Configure its $5 USD price per hour, adjustable quantity, and automatic_tax disabled. */
  stripePaymentLinks: {
    hourlyAdvertising: ""
  },
  sponsorContactEmail: ""
};

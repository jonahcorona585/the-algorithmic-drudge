/* Public configuration only. Never place Stripe secret keys or private API keys here. */
window.AD_CONFIG = {
  /* Google AdSense: enter your approved publisher ID and the slot IDs created in AdSense. */
  adsenseClient: "ca-pub-REPLACE_WITH_YOUR_PUBLISHER_ID",
  adsenseSlots: {
    leaderboard: "REPLACE_WITH_TOP_SLOT_ID",
    midpage: "REPLACE_WITH_MIDPAGE_SLOT_ID",
    footer: "REPLACE_WITH_FOOTER_SLOT_ID"
  },
  /* Stripe Payment Links: create these in Stripe Dashboard → Payment Links.
     The buyer pays Stripe directly; Stripe handles checkout and receipts. */
  stripePaymentLinks: {
    weeklyBanner: "",
    monthlyBanner: "",
    sponsoredStory: ""
  },
  sponsorContactEmail: ""
};

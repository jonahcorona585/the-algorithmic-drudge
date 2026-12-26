/* Public configuration only. Never place Stripe secret keys or private API keys here. */
window.AD_CONFIG = {
  /* Replace only with your approved Google AdSense publisher ID. */
  adsenseClient: "ca-pub-REPLACE_WITH_YOUR_PUBLISHER_ID",
  /* Create responsive display ad units in AdSense and paste each numeric slot ID.
     No ad network requests are made until both publisher ID and slot ID are valid. */
  adsenseSlots: {
    topBanner: "REPLACE_TOP_SLOT_ID",
    forecastBreak: "REPLACE_FORECAST_SLOT_ID",
    footer: "REPLACE_FOOTER_SLOT_ID",
    feed01: "REPLACE_FEED01_SLOT_ID",
    feed02: "REPLACE_FEED02_SLOT_ID",
    feed03: "REPLACE_FEED03_SLOT_ID",
    feed04: "REPLACE_FEED04_SLOT_ID",
    feed05: "REPLACE_FEED05_SLOT_ID",
    feed06: "REPLACE_FEED06_SLOT_ID",
    feed07: "REPLACE_FEED07_SLOT_ID",
    feed08: "REPLACE_FEED08_SLOT_ID",
    feed09: "REPLACE_FEED09_SLOT_ID",
    feed10: "REPLACE_FEED10_SLOT_ID",
    feed11: "REPLACE_FEED11_SLOT_ID",
    feed12: "REPLACE_FEED12_SLOT_ID",
    feed13: "REPLACE_FEED13_SLOT_ID",
    feed14: "REPLACE_FEED14_SLOT_ID",
    feed15: "REPLACE_FEED15_SLOT_ID",
    feed16: "REPLACE_FEED16_SLOT_ID",
    feed17: "REPLACE_FEED17_SLOT_ID"
  },
  /* Set to the deployed Cloudflare Worker HTTPS origin after deployment. */
  connectApiBase: "",
  /* Legacy hosted payment links are not used by the Connect direct-charge flow. */
  stripePaymentLinks: {},
  sponsorContactEmail: ""
};
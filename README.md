# The Algorithmic Drudge

**Yesterday's news. One hour early.**

An independent AI-assisted news intelligence publication. It separates verified reporting from probabilistic forecasts, links to original sources, and is designed to evaluate its predictions over time. Not affiliated with Drudge Report.

## Configure the AI forecast engine
1. Open **Settings → Secrets and variables → Actions**.
2. Add a repository secret named **OPENAI_API_KEY** with an API key from your OpenAI account.
3. Enable GitHub Actions if prompted.
4. The hourly research workflow runs at minute 7 of each hour. You can also run it manually from the Actions tab.

Without the secret, current RSS reporting can still publish; the forecast desk stays disabled rather than fabricating predictions. API usage may incur charges.

## Enable GitHub Pages
1. Open **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Save. The Pages workflow will deploy the site on the next push to main.

## Data and methodology
The research pipeline ingests public RSS feeds from NPR, The Guardian, and Dow Jones/WSJ Markets across politics, world, business, technology, crime, entertainment, science, sports, and New York. It deduplicates stories, retains short descriptions, and links to the publisher.

When configured, the AI model receives the current source snapshot and may propose up to six falsifiable developments for the next 60 minutes. Forecasts must cite URLs found in the source snapshot. Confidence is an AI estimate, not a validated probability. A future release should add outcome adjudication and calibration before confidence scores are treated as statistically meaningful.

GitHub scheduled workflows may be delayed; hourly automation is not guaranteed real-time delivery. RSS availability and publisher terms may change.

## Editorial integrity
Verified reporting and AI forecasts are displayed separately. A forecast is never presented as an event that has already happened. The project links to publishers rather than republishing full articles.

Independent publication; not affiliated with, endorsed by, or associated with Drudge Report.

## Advertising and revenue setup

The site includes reserved ad placements (top banner, mid-page, footer, and in-feed) plus an advertiser page. By default, unconfigured placements show a clearly labeled house ad pointing to the advertising page.

### Google AdSense
1. Apply for and obtain approval for an AdSense account and site.
2. In `ads-config.js`, replace `adsenseClient` with your approved `ca-pub-...` publisher ID.
3. Replace each ad slot placeholder with the numeric slot ID for the matching responsive display ad unit in AdSense.
4. Do not enable ads until the site is approved and the required publisher disclosures/privacy information are in place.

### Direct sponsorships and payment collection
1. Connect your Stripe account (or use your Stripe Dashboard directly).
2. Create three Stripe Payment Links for Weekly Banner, Monthly Banner, and Sponsored Story. Set the actual prices, terms, and availability in Stripe.
3. Paste the resulting public `https://buy.stripe.com/...` links into `stripePaymentLinks` in `ads-config.js`.
4. Add a monitored advertising contact address to `sponsorContactEmail`.
5. Test each payment link in Stripe test mode before switching to live mode.

Stripe Payment Links host checkout and collect payment directly; no Stripe secret key is needed on this static site. Never put a Stripe secret key in GitHub or browser JavaScript. This implementation does not create refunds, subscriptions, tax settings, invoices, or automatic ad activation. Those are configured in Stripe and fulfilled/managed by the publisher.

### Ad policy and transparency
Every placement is labeled as advertising. Sponsored stories must be disclosed. Ads must not resemble editorial headlines or AI forecasts. Add a privacy policy and cookie/consent controls appropriate to the ad network and your audience before enabling personalized advertising. Ad network approval and traffic are not guaranteed, and revenue is not guaranteed.

# The Grudge Report

**The news. With an attitude.**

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

### Direct hourly advertising and Stripe
The current offer is **$5 USD per advertising hour**, one-time purchase, with the buyer choosing the number of hours at checkout. The public advertising page is prepared, but checkout remains disabled until the Stripe account is fully activated and a live Payment Link has been created with adjustable quantity and automatic tax disabled.

After Stripe activation:
1. Create a $5 USD one-time price per hour.
2. Enable adjustable quantity (minimum 1 hour) on the Payment Link.
3. Keep automatic tax disabled as requested.
4. Add the public `https://buy.stripe.com/...` Payment Link to `stripePaymentLinks.hourlyAdvertising` in `ads-config.js`.
5. Test in test mode before accepting live payments.

Stripe Payment Links host checkout and collect payment directly; no Stripe secret key is needed on this static site. Never put a Stripe secret key in GitHub or browser JavaScript. Ad placement still requires manual review and fulfillment; payment does not automatically insert an ad.

### Operations agents
The daily **Growth Agent** prepares share-ready drafts from current published stories. The **Sales Agent** maintains a researched prospect list using public business contact channels. The **Pricing Agent** recommends a rate from measured monthly unique visitors. Their reports are written to `marketing/` and the workflow runs daily or on manual dispatch.

Initial pricing guidance is $5/hour at launch, then $6 at 1,000 monthly unique visitors, $8 at 5,000, $12 at 10,000, $20 at 25,000, and $30 at 50,000. These are proposed tiers, not market-validated rates. Populate `data/audience_metrics.json` only with verified analytics. The agent recommends prices but never changes the public price or Stripe link automatically.

The agents do not auto-post, send unsolicited email, purchase traffic, or claim unverified audience numbers. Outreach must be personalized and comply with applicable law and opt-out requests.

### Ad policy and transparency
Every placement is labeled as advertising. Sponsored stories must be disclosed. Ads must not resemble editorial headlines or AI forecasts. Add a privacy policy and cookie/consent controls appropriate to the ad network and your audience before enabling personalized advertising. Ad network approval and traffic are not guaranteed, and revenue is not guaranteed.


## Twenty-position advertising inventory

The homepage reserves up to **20 placements**: one masthead banner, one below the forecast desk, up to 17 in-feed positions (after every fifth headline, capped at 17), and one below the news feed. The layout inserts clearly labeled ad containers; it does not scrape or copy ads from other websites.

### Programmatic ad serving

Google AdSense can serve ads from its advertiser network and handle publisher earnings after the account and site are approved. The site currently has no approved publisher ID or ad-unit IDs configured, so the 20 positions show clearly labeled availability placeholders / house promotions rather than claiming to earn revenue.

1. Apply for AdSense and add `https://jonahcorona585.github.io/the-algorithmic-drudge/` as a site.
2. Complete Google's ownership verification, payment profile, privacy disclosures and site review.
3. Create responsive display ad units and copy their numeric slot IDs into the matching fields in `ads-config.js`; enter the approved `ca-pub-...` publisher ID.
4. Google-served ads will only load when both the publisher ID and the relevant slot ID are valid.

Do not copy, scrape, hotlink, or re-sell creatives from other publishers' websites. Advertisers supply creatives to an authorized ad network or directly under a placement agreement. Google may limit or reject ad serving if advertising exceeds publisher content, content is thin/replicated, or the site otherwise fails policy review. The current news feed relies heavily on linked third-party headlines and summaries, so the publication should add substantial original reporting, analysis, and context before expecting AdSense approval.

Google's guidance: [AdSense eligibility](https://support.google.com/adsense/answer/9724), [site readiness](https://support.google.com/adsense/answer/7299563), [ad placement policies](https://support.google.com/adsense/answer/1346295), and [ads vs. publisher content](https://support.google.com/publisherpolicies/answer/11169917).

Programmatic network earnings are paid by the network according to its payment terms and threshold; this is separate from direct advertiser invoices or Stripe Payment Links. Direct checkout remains disabled until the Stripe account is activated and a live payment link is configured.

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

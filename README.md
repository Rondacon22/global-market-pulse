# Global Market Pulse

A single-page dashboard that tracks global market trends as they happen. It's built for business analysts and students. It has a live heatmap of the world, a demographics module, smart alerts, sector tracking and a tool for comparing countries side by side.

**Stack:** React 18 · Vite · Tailwind CSS · Leaflet (self-contained world-atlas country polygons, no tile server or API key) · Recharts · html-to-image

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production bundle in dist/
```

### Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions** once. The build uses relative paths (`base: './'`), so it works at any sub-path, such as `https://<user>.github.io/<repo>/`.

## What's inside

| Area | Highlights |
|---|---|
| **Live map** | Heatmap of 45 countries colored by market growth, consumer spending, stock performance, inflation or sector demand. 37 city pins. Pulsing rings mark fast-moving locations. Places with alerts flash amber or red. Includes hover tooltips, zoom and pan, region focus, and a time slider that replays the last 30 days, 6 months or 1 year. |
| **Detail panel** | Click a country or city to see a written trend summary, key metrics, active alerts, a 12-month sparkline, sector rankings, and a demographic breakdown (pyramid, urban/rural split, gender, internet and smartphone use, income, education). |
| **Demographics** | Filter by region, focus country, age group, income bracket and gender. Includes population pyramids, 100% stacked bars (income, education, age), a bubble chart of demographics against spending, an e-commerce-by-age chart, and plain-language insights such as "Youth 18–34 drive X% of e-commerce growth in …". |
| **Smart alerts** | Seven built-in rules: index drop, index surge, inflation spike, devaluation, falling confidence, supply-chain stress and negative sentiment. Each has 🟢 Watch, 🟠 Warning and 🔴 Critical levels. Also includes a live feed, toasts, custom rules (e.g. *"Pakistan's retail sector falls below 2% growth"*), a history log you can filter, and CSV export. |
| **Phone alerts** | Installable web app (PWA) with browser notifications. Pick a minimum severity, limit alerts to watchlist countries, and turn on vibration. Tapping a notification opens the affected country. Works on Android (Chrome, Edge, Samsung Internet, Firefox) and on iPhone/iPad (iOS 16.4+) once the app is added to the home screen. Notifications arrive while the app is open or in the background. Push while fully closed would need a backend (`public/sw.js` already handles Web Push payloads). |
| **Sectors & trends** | KPI cards, a tracker for 8 sectors with trend arrows and sparklines, a "Trending now" list (products, industries, behaviours), regional line charts, a sector bar chart, and best/worst country leaderboards. |
| **Compare** | Pick 2–4 countries. Shows overlaid time series (stocks and FX rebased to 100, plus growth, inflation, spending and confidence), a table of key metrics, and grouped sector bars. |
| **UX** | Global search (press `/` or `⌘K`), filter sidebar (a drawer on mobile), dark/light themes, a colour-blind-safe map palette, a LIVE indicator with countdown, pause, and 60s/15s/5s refresh. Any card exports as PNG or CSV. The watchlist is saved in localStorage. |
| **Scenario lab** | Inject a shock (crash, devaluation, inflation spike…) into any country to watch alerts, pulses and toasts fire. |

## Architecture

```
src/
├── data/            static reference data (countries, cities, sectors, trend catalog)
├── engine/
│   ├── simulator.js     seeded random-walk market simulator + shocks
│   ├── metrics.js       metric definitions, accessors, aggregation, fast-move detection
│   ├── demographics.js  pyramid / income / education / adoption models + insights
│   └── alertEngine.js   threshold rules, severity escalation, custom-rule evaluation
├── services/
│   ├── config.js        data-source + API-key configuration (env vars)
│   ├── dataService.js   the single data entry point used by the UI
│   └── adapters/        worldBank.js · imf.js · markets.js (Alpha Vantage, Finnhub) · news.js
├── store/MarketContext.jsx   app state, refresh loop, replay, alerts, persistence
├── components/      MapView · DetailPanel · AlertPanel · AlertsCenter · DemographicsPanel ·
│                    SectorDashboard · ComparisonTool · FilterBar · Header · KpiCards · …
└── utils/           colours (validated palettes), export (PNG/CSV), formatting, storage
```

### Simulated data

`MarketSimulator` gives every country daily series for growth, inflation, spending, a stock index, FX, confidence, sentiment, supply-chain stress and 8 sector growth rates. Each series is a mean-reverting random walk anchored on realistic baselines, and the series are linked: inflation weakens FX, sentiment moves the stock index, and supply stress drags on retail. Random **shocks** (crashes, devaluations, inflation spikes, supply disruptions, sector booms and busts…) play out over several days and set off alerts. Each refresh appends one trading session.

### Plugging in real APIs

Copy `.env.example` to `.env.local` and set `VITE_DATA_SOURCE=hybrid`.

* **World Bank** (no key): population, GDP per capita, urban share, female share, internet use, tertiary enrolment, Gini, CPI and GDP growth. These fill in each country's `meta`.
* **IMF DataMapper** (no key): inflation forecasts replace the baseline inflation.
* **Finnhub / Alpha Vantage**: ETF proxies stand in for benchmark indices (`INDEX_PROXIES`). The latest quotes are blended into the newest data point on each refresh.
* **News API**: headline sentiment (a simple lexicon scorer you can replace) feeds the sentiment series.

The UI only depends on the store shape (`countries[iso3].hist / sectorHist / meta`, `cities`, `trending`) plus `refresh()`. A fully live provider just has to fill that same shape. Keep paid API keys server-side and route calls through `VITE_API_PROXY` in production.

### Colour

Status colours are reserved: green = growth, red = decline, amber = warning. Each always comes with an icon or label. Chart series use a categorical palette whose colour-blind contrast has been checked, and every country keeps the same colour when you add or remove others in Compare. The map's diverging scale can switch to blue↔red for colour-blind readers.

*All data is simulated unless real APIs are configured. Not investment advice.*

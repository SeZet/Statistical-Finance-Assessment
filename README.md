# Statistical Stock Assessment

A website that assesses a US stock's past performance and tests a dozen statistical approaches for
short-term to medium-term direction (10, 20, 30, 60 and 126 trading days, i.e. 2, 4, 6 and 12 weeks and half a year), honestly: walk-forward, after costs, against
buy-and-hold, with a correction for multiple testing. It includes an in-app help guide (`/guide`) that
explains every indicator, model and metric in plain language.

> **Not investment advice.** Short-term stock returns are close to unpredictable. The tool's main job is
> to tell you when a pattern is likely just noise.

## What it computes

| Area | Methods |
| --- | --- |
| Past performance | Total return, CAGR, volatility, Sharpe, Sortino, max drawdown, Calmar, VaR/CVaR, skew, kurtosis, trailing and calendar-year returns vs SPY, beta/alpha, autocorrelation, Lo–MacKinlay variance ratios |
| Momentum & mean reversion | RSI(14), 20-day MA z-score, Bollinger %B, 5-day reversal, 6-month momentum, distance to 200-day MA |
| Time-series models | AR(p)/ARIMA(p,1,0) return forecast (AIC order selection), GARCH(1,1) volatility with expected price ranges and an out-of-sample coverage test |
| Regime detection | 2-state Gaussian Hidden Markov Model (Baum–Welch), real-time and smoothed probabilities |
| Seasonality & events | Day of week, month of year, turn of month, shock follow-through (proxy for earnings/news) |
| Machine learning | L2-regularised logistic regression on 9 features, walk-forward retrained quarterly; accuracy, AUC, Brier score, calibration |
| Summary & outlook | Rule-based plain-text summary on the Overview (`lib/outlook.ts`): current state, return outlook from the forecast cone, fundamentals, earnings, insiders and dividends, and a verdict that only counts tested evidence (signals with "Evidence of edge" and cone horizons with out-of-sample skill). No LLM; sections whose data is missing are listed as not included |
| Backtesting | Walk-forward bucket forecasts (monthly refit, no look-ahead), staggered h-day holding, configurable costs, optional shorting, hit rate vs base rate, strategy vs buy-and-hold CAGR/Sharpe/drawdown, t-stats with overlap-adjusted sample sizes, Benjamini–Hochberg q-values |

All models are written in dependency-free TypeScript (`lib/`) and run in the browser. The only server code
is `app/api/history`, which fetches prices so the browser avoids CORS problems.

## Index screeners

`/screener?index=ndx|spx|sx5e|rut100` runs every stock of the Nasdaq 100, S&P 500, EURO STOXX 50 or the
100 largest Russell 2000 stocks through the forecast cone on the last 12 years of data and ranks them by
chance of a rise, risk-adjusted outlook, signal tilt or expected return for 4 weeks, 6 weeks, 12 weeks and
half a year.

- Members come from `/api/universe?index=...` (cached for a day): GitHub CSVs for the Nasdaq 100
  (Gary-Strauss/NASDAQ100_Constituents) and S&P 500 (datasets/s-and-p-500-companies), and the iShares IWM
  holdings file (top 100 equities by weight) for the Russell 2000. EURO STOXX 50 uses a built-in list. Every
  index has a bundled fallback in `lib/universes/`.
- The browser requests `/api/screen?symbols=...` in sorted batches of five, eight at a time; responses use a
  compact format and are cached at Vercel's edge for 6 hours, so identical batches are shared by all
  visitors. The S&P 500's first run of the day takes a few minutes.
- European tickers use Yahoo suffixes (`SAP.DE`, `MC.PA`, ...), are priced in EUR and are compared with
  `^STOXX50E` on the detail page. Tiingo (US only) is skipped for them.
- `?index=sectors` is a sector overview: the 11 Select Sector SPDR ETFs (past returns, forecast, skill) plus
  breadth from each sector's 100 largest stocks (`?index=sector-<id>`, e.g. `sector-tech`). Sector members
  come from the iShares Russell 3000 (IWV) holdings, top 100 by weight per GICS sector, with the S&P 500
  members of the sector as a fallback.
- A cross-sectional check (month-end rank IC and top-minus-bottom quintile spread, walk-forward) shows
  whether the ranking has worked historically. Add `&demo=1` for synthetic data.

## Data

* **Tiingo** (recommended): set `TIINGO_API_KEY` in Vercel (free key from https://www.tiingo.com). When set, Tiingo is tried first.
* **Yahoo Finance** chart API: free, no key (unofficial), used when there is no Tiingo key or Tiingo fails.
* **Stooq** CSV: free, no key, last fallback.
* Every source is checked for genuinely daily bars and at least ~3 years of history before it is used.
* Troubleshooting: open `/api/history?symbol=AAPL&debug=1` on your site to see what each source returned
  and whether the Tiingo key is configured (the key itself is never shown).
* Enter `DEMO` as ticker for synthetic random-walk data (no network needed).

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests, including a no-look-ahead check
npm run build
```

## Earnings and analyst estimates (EODHD)

With `EODHD_API_KEY` set, `/api/earnings?symbol=` and the screener batches load the EODHD earnings calendar and
Earnings Trends (2 API calls per batch). Three walk-forward signals are added (`lib/earnings.ts`): earnings
surprise (SUE, post-earnings drift), earnings-day reaction, and 90-day consensus revisions. The analyser gets an
"Earnings & analysts" tab. `.github/workflows/estimate-snapshots.yml` saves the consensus for all screened stocks
every weekday to the `estimate-snapshots` branch (`data/estimates/YYYY/YYYY-MM-DD.csv.gz`) to build a
point-in-time revision history; `vercel.json` stops that branch from triggering deployments.

## Insiders, dividends, splits and index history

- **Insider transactions** (EODHD Fundamentals plan, US only): `/api/corporate?symbol=` and the screener batches load SEC Form 4
  open-market purchases and sales since 2005 (`insider-transactions`, 10 API calls per stock, cached 6 hours). Two walk-forward
  signals (`lib/corporate.ts`): insider buying in the last 3 months (cluster buying = 3+ insiders) and insider net trading over 6
  months. Filings count from the trading day after the filing date.
- **Dividends and splits** come with the prices from Yahoo (`events=div,split`) or Tiingo (`divCash`, `splitFactor`); the
  Fundamentals plan does not include EODHD's dividend/split API. Signals: dividend yield (quintiles of the stock's own history),
  dividend trend (raised / held / cut or suspended / initiated) and splits in the past year. Split dates are also used to repair
  histories the feed forgot to adjust (`repairSplits`).
- **Historical index members** (`/api/universe/history?index=spx`, EODHD `GSPC.INDX` HistoricalTickerComponents, cached a day):
  the S&P 500 screener's "Bias-free history" option screens the stocks that left the index in the last 12 years and re-runs the
  cross-sectional check with point-in-time members, next to the biased version (`lib/survivorship.ts`). The analyser gets an
  index membership signal. EODHD has no membership history for the EURO STOXX 50 on this plan.
- The analyser's **Insiders & dividends** tab shows the trades, dividends by year, splits, membership and the signals' backtests.

## Fundamentals and life cycle phases (EODHD)

With the same `EODHD_API_KEY` (Fundamentals plan), `/api/fundamentals?symbol=` and the screener batches load quarterly and
yearly statements (`/fundamentals`, 10 API calls per ticker, cached for a day). `lib/fundamentals.ts` builds point-in-time
snapshots (statements count from the close after their filing date; 12-month flows; split-safe market value), 16 metrics in
four pillars (value, quality, financial health, growth) and classifies each quarter into five life cycle phases: Start up,
Hyper growth, Operating leverage, Capital return and Decline (cash-flow sign patterns after Dickinson 2011, plus sales growth,
margin change and payouts). Each phase has its own metric weights (`PHASE_WEIGHTS`).

* The analyser gets a "Fundamentals & life cycle" tab and three walk-forward signals: a plain composite, a life-cycle-weighted
  composite (both as percentiles of the stock's own history) and the phase itself.
* The screeners get a "Fundamentals & life cycle" view (`&view=fund`): sector-relative percentiles per month, plain vs
  life-cycle composite, and a cross-sectional check (`lib/factors.ts`: rank IC, top-minus-bottom quintile, BH q-values, a paired
  test of life cycle vs plain, and results per phase).
* The portfolio's per-holding table shows each holding's phase and the portfolio's phase mix. Crypto, ETFs and indices are skipped.

## Deploy to Vercel

1. Sign in at https://vercel.com with your GitHub account (the free Hobby plan is enough).
2. Click **Add New… → Project**, pick the `Statistical-Finance-Assessment` repository and click **Import**.
   If it isn't listed, click **Adjust GitHub App Permissions** and grant Vercel access to the repo.
3. Vercel detects Next.js automatically. Keep the defaults (build `next build`, output `.next`) and click **Deploy**.
4. Recommended: under **Settings → Environment Variables** add `TIINGO_API_KEY` (all environments), then
   **Deployments → ⋯ → Redeploy**. Environment variables only reach deployments made after they were added.
5. Optional, for the earnings and analyst signals: add `EODHD_API_KEY` (EODHD Fundamentals or Calendar plan) the
   same way and redeploy. For the daily consensus snapshots, also add it on GitHub under **Settings → Secrets and
   variables → Actions → New repository secret** with the name `EODHD_API_KEY`.
6. Every push to `main` redeploys production; every pull request gets its own preview URL.

## Project layout

```
app/page.tsx            analyser UI
app/guide/page.tsx      help guide (content in lib/guide-content.ts)
app/api/history         price data proxy (Yahoo → Tiingo → Stooq)
components/             report tabs, charts (Recharts), small UI parts
lib/analyze.ts          orchestration: signals, models, report
lib/backtest.ts         walk-forward engine and statistics
lib/garch.ts, hmm.ts, ar.ts, logistic.ts, indicators.ts, performance.ts, seasonality.ts, stats.ts
tests/                  vitest unit tests
```

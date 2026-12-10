// Content of the in-app help guide (/guide). Every "?" link in the app points to one of these entry ids.

export interface GuideEntry {
  id: string;
  title: string;
  tagline: string;
  what?: string[];
  formula?: string;
  read?: string[];
  pitfalls?: string[];
  inApp?: string;
}

export interface GuideSection {
  id: string;
  title: string;
  intro: string;
  entries: GuideEntry[];
}

export const GUIDE: GuideSection[] = [
  /* ------------------------------------------------------------------ 1 */
  {
    id: "start",
    title: "Start here: using this tool honestly",
    intro:
      "Read this section first. It explains what the tool can and cannot do, and the workflow that gives you the best chance of finding a real, if small, statistical edge.",
    entries: [
      {
        id: "honesty",
        title: "Why the tool is so cautious",
        tagline: "Short-term stock returns are close to unpredictable. Any real edge is small, and fake edges are everywhere.",
        what: [
          "Over days to weeks, most of a stock's price movement is noise: news, order flow and sentiment that no historical pattern anticipates. Academic research finds that the predictable part of daily returns is typically a few percent of the total variation at best. Many published anomalies shrink by half or more once they become known, and many vanish after trading costs.",
          "The danger is not that statistics finds nothing. The danger is that it always finds something. Test enough indicators on enough stocks and some will look brilliant purely by luck. This tool is built around protecting you from that: every directional signal is tested walk-forward (only on data it had not seen), after costs, against simply holding the stock, and with a correction for the number of tests run at once.",
        ],
        read: [
          "Treat the base rate (how often the stock historically rose over the horizon) as your default forecast. Only move away from it when a signal has a supported backtest, the effect is economically meaningful after costs, and it makes sense for a reason you can explain.",
          "\"No evidence\" is the most common and the most honest result. It is useful: it stops you from trading on noise.",
        ],
        pitfalls: [
          "Do not cherry-pick the one green signal out of 60 and ignore the rest.",
          "Do not re-run the analysis with different settings until something looks good. That is data snooping, and the correction for multiple testing cannot protect you from tests you ran in your head.",
          "Nothing here is investment advice. Position sizing, diversification and risk management matter far more than any short-term signal.",
        ],
      },
      {
        id: "workflow",
        title: "A sensible workflow",
        tagline: "From ticker to decision in six steps.",
        what: [
          "1. Overview: read the summary card first for the big picture, then look at the five horizon cards. Note the base rate, the typical price range, and whether any signal with a supported backtest leans one way.",
          "2. Past performance: understand the stock's character. How volatile is it? How deep were its drawdowns? Does it trend (variance ratio above 1) or mean-revert (below 1)?",
          "3. Signals & backtests: pick a horizon. Look first at the Verdict column, then at Strategy vs buy & hold. Click a row to see the equity curve: a real edge should produce steady out-performance, not one lucky year.",
          "4. Volatility: use the GARCH ranges to size positions and set stop or target levels that respect the stock's normal noise.",
          "5. Regimes and Seasonality: context. Turbulent regimes widen ranges; seasonal effects are usually weak and should only nudge, not drive, decisions.",
          "6. Machine learning: check whether the model has any out-of-sample skill (AUC above ~0.53 and Brier score below the base-rate Brier). If not, ignore its probability.",
        ],
        pitfalls: ["A signal that works on one stock may not work on others. Check related stocks and the index (SPY) before trusting a pattern."],
      },
      {
        id: "horizon-summary",
        title: "Horizon cards (2, 4, 6 and 12 weeks, half a year)",
        tagline: "The one-glance summary for each forecast horizon.",
        what: [
          "Horizons are counted in trading days (about 5 per calendar week, 252 per year): 10 trading days ≈ 2 weeks, 20 ≈ 4 weeks (one month), 30 ≈ 6 weeks, 60 ≈ 12 weeks (one quarter) and 126 ≈ half a year. Longer horizons have fewer independent observations (a 20-year history holds only about 40 non-overlapping half-years), so their statistics are much noisier and their confidence intervals wider, even though the percentages look larger. Each card shows: the historical chance of a rise (base rate); the machine learning model's probability; the typical 68% price range from the GARCH model; how many signals tilt up or down today; and how many of those also have a backtest that beat chance.",
          "The headline sentence summarises only signals with at least weak backtest evidence. If none exist, it tells you to fall back on the base rate.",
        ],
        read: ["A strong case needs several supported signals pointing the same way and an ML model with demonstrated skill. That combination is rare. Mixed or empty results are normal."],
      },
      {
        id: "random-walk",
        title: "Random walk",
        tagline: "The benchmark model in which future price changes cannot be predicted from past prices.",
        what: [
          "In a random walk each day's return is an independent draw from the same distribution. The best forecast of tomorrow's price is today's price plus a small average drift. The efficient market hypothesis implies prices should be close to a random walk, because any obvious pattern would be traded away.",
          "Use the DEMO ticker to see the tool run on a synthetic random walk. You will still see \"bullish tilts\", RSI readings and occasionally a low p-value, which shows how easily noise produces patterns.",
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ outlook */
  {
    id: "outlook-section",
    title: "Summary and outlook",
    intro:
      "The text summary at the top of the Overview tab. It turns the numbers from every tab into a few plain sentences. It is generated by fixed rules from the data on the page, not written by a person or an AI model, and it is not financial advice.",
    entries: [
      {
        id: "outlook",
        title: "Summary and outlook: how the verdict is made",
        tagline: "One badge and one paragraph that answer: is there a tested reason to trade this stock right now?",
        what: [
          "The verdict only counts tested evidence. A vote comes from (a) a signal with the verdict \"Evidence of edge\" (it beat chance after costs and after the correction for multiple testing, and beat buy-and-hold) that leans up or down today, and (b) a horizon where the forecast cone's combined signal has shown out-of-sample skill (positive information coefficient with p below 0.05) and tilts by at least 0.05 standard deviations from the stock's usual return.",
          "No votes gives \"No tested edge\": short-term trading would be betting on noise, and the stock's long-run return and worst drawdown are the realistic expectation for holding it. More up votes than down gives \"Mild upward tilt\", more down votes \"Mild downward tilt\", and a tie \"Mixed evidence\".",
          "Cautions are listed separately because they matter whatever the direction: elevated volatility (GARCH volatility above the 80th percentile of its own history), a turbulent regime, results due within about 10 trading days, the decline phase of the life cycle, and a recent dividend cut.",
        ],
        read: [
          "\"No tested edge\" is the normal and honest result for most single stocks. It is not a sell signal; it says that timing trades on this stock has no statistical support.",
          "Even a tilt is small. It can justify a modest position sized to the 90% range, never a large bet.",
        ],
        pitfalls: [
          "The summary cannot know your goals, taxes, other holdings or time horizon. Use it as a reading aid for the tabs, not as a recommendation.",
          "When data is missing (for example no EODHD key, or an ETF without financial statements), the affected sentences are left out and listed under \"Not included\". The verdict then rests on the price-based signals only.",
        ],
        inApp: "Overview tab, top card.",
      },
      {
        id: "outlook-state",
        title: "Summary: current state",
        tagline: "Trend, recent performance, distance from the high, volatility and regime in one paragraph.",
        what: [
          "Trend: price vs its 200-day moving average (within ±2% counts as no clear trend). Recent performance: the 6-month return next to the benchmark. Distance from the highest price of the last year. RSI(14) is mentioned only when it is above 70 (overbought) or below 30 (oversold).",
          "Volatility: today's GARCH volatility vs its long-run level and its percentile in the stock's own history (above 80% is elevated, below 20% unusually low). Regime: the Hidden Markov Model's probability that the stock is in its turbulent state. Finally the long-run CAGR, Sharpe ratio and worst drawdown of the analysed history.",
        ],
        read: ["This paragraph is description, not prediction. A stock in a down trend or near its high is not, by itself, more likely to fall or rise. The tested signals decide that."],
      },
      {
        id: "outlook-returns",
        title: "Summary: return outlook",
        tagline: "The forecast cone at 4 weeks and half a year, and whether any of it has a track record.",
        what: [
          "For two horizons the summary quotes the cone's median return, its 90% range and the probability of a rise next to the usual probability for that stock. It then says whether the combined signal has shown out-of-sample skill at any horizon, and lists every signal with the verdict \"Evidence of edge\" that is active (bullish or bearish tilt) today.",
        ],
        read: ["Without skill, read the numbers as a risk range around the stock's normal drift. The width of the 90% range is the most reliable number in the paragraph."],
      },
      {
        id: "outlook-fundamentals",
        title: "Summary: fundamentals",
        tagline: "Life cycle phase and the four pillars, compared with the company's own history.",
        what: [
          "Names the company's current life cycle phase and every pillar (value, quality, financial health, growth) whose score is in the top 30% (strong; for value: cheap) or bottom 30% (weak; for value: expensive) of the company's own history. Needs financial statements from EODHD.",
        ],
      },
      {
        id: "outlook-earnings",
        title: "Summary: earnings and analysts",
        tagline: "Last surprise, analyst estimate revisions and the next report date.",
        what: [
          "Says whether the last report beat, met (within 2%) or missed the consensus estimate, how analysts changed their estimate for the current quarter over 90 days, and when the next report is due. A report within about 10 trading days adds a caution, because prices often jump far outside the normal range on that day. Needs the EODHD earnings data.",
        ],
      },
      {
        id: "outlook-corporate",
        title: "Summary: insiders and dividends",
        tagline: "Recent insider purchases and the dividend.",
        what: [
          "Counts distinct insiders who bought on the open market in the last 3 months (insider purchases are the informative side; sales are common for tax and diversification reasons), notes when sellers clearly outnumber buyers over 6 months, and gives the 12-month dividend yield and whether the latest dividend was raised, cut or started. Insider data needs EODHD and covers US stocks only.",
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ cone */
  {
    id: "fan-section",
    title: "Forecast cone (all signals combined)",
    intro:
      "The chart at the top of the Overview combines every signal into one forecast per horizon and draws the range the price is expected to stay within, out to half a year.",
    entries: [
      {
        id: "fan-chart",
        title: "Forecast cone (fan chart)",
        tagline: "Price history followed by a widening band of plausible future prices.",
        what: [
          "The solid blue line is the median forecast: half of the outcomes are expected above it and half below. The darker band is the 50% range (between the 25th and 75th percentile) and the lighter band the 90% range (5th to 95th percentile). The dashed orange line is the median the stock's usual drift alone would give, without any signal, so the gap between the two lines is the signals' combined tilt.",
          "Dashed vertical lines mark 4 weeks (20 trading days), 6 weeks (30), 12 weeks (60) and half a year (126). The table below the chart gives the exact numbers, plus the chance of a rise implied by the cone compared with the stock's usual chance.",
          "Future dates skip weekends but not exchange holidays, so marked dates can be a day or two early.",
        ],
        read: [
          "The width of the cone is the main message: it shows how far the price can plausibly move from noise alone. In almost every case the cone is far wider than the tilt from the signals is large. A cone that widens to ±30% over half a year means a 3% tilt is small next to the uncertainty.",
          "Use the 90% band to judge risk, for example where a stop-loss would rarely be hit by normal noise, and the 50% band as a typical outcome.",
        ],
        pitfalls: [
          "The cone assumes the future resembles the past few years. Earnings surprises, takeovers or market crashes can push the price outside even the 90% band. That should happen about 1 time in 10 if the bands are calibrated, more often in crises.",
          "Bands for different horizons are not a path. The price will not move smoothly along the median.",
        ],
      },
      {
        id: "signal-fusion",
        title: "Signal fusion (stacking with shrinkage)",
        tagline: "How twelve separate signals become one expected return per horizon.",
        formula: "expected log return = usual drift + Σ wᵢ × (standardised forecast of signal i)\nweights w from ridge regression, penalty λ = 2 per observation, refitted quarterly on past data only",
        what: [
          "Each signal already produces a walk-forward forecast: how much better or worse than usual the stock has done after similar readings. A second-stage model (a 'stacking' model) learns how to weigh these forecasts by regressing what actually happened on what each signal predicted, using only outcomes that were known at the time. This is better than a simple vote because it learns which signals were useful for this stock and horizon, and it handles signals that say the same thing (RSI, z-score and Bollinger %B overlap heavily).",
          "Ridge regression adds a penalty that pulls every weight toward zero. The penalty is deliberately strong because overlapping multi-day returns contain much less independent information than their count suggests. If no signal has a reliable relationship with future returns, the weights end up near zero and the forecast collapses to the stock's usual drift. That is the honest default.",
          "Two safeguards keep the combination stable. A signal only joins once it has at least a year of real values in the training data, so signals that start late (fundamentals and earnings often begin years after the price history) cannot get extreme weights from a handful of readings. And the combined tilt is capped at one standard deviation of the horizon's return: daily signals never justify a larger shift, and without the cap a single bad fit could blow up the bands.",
          "The 'Tilt from signals' column is the difference between the combined median and the no-signal median, in percent.",
        ],
        read: ["A tilt of a fraction of a percent is normal. Only take a tilt seriously if the fused-signal skill column also shows skill for that horizon."],
        pitfalls: ["Weights are re-estimated as data arrives and can change sign. Look at them to understand the forecast, not as stable truths about the stock."],
      },
      {
        id: "fan-bands",
        title: "How the bands are built (filtered historical simulation)",
        tagline: "GARCH sets the width; the stock's own past forecast errors set the shape.",
        formula: "band = price × exp(expected log return + q × σ_h)\nσ_h = GARCH forecast of h-day volatility;  q = empirical quantile of past standardised errors",
        what: [
          "For every past day, the app takes the error of the combined forecast (actual minus predicted h-day log return) and divides it by the GARCH volatility forecast made that day. These standardised errors have a stable shape, and their empirical 5th, 25th, 50th, 75th and 95th percentiles are used instead of the normal distribution. Today's bands then scale that shape by today's GARCH volatility.",
          "This keeps the fat tails of real returns and any asymmetry. Many stocks fall faster than they rise, which makes the lower band reach further than the upper one. It also means the cone is wider in turbulent times and narrower in calm ones.",
          "Between the marked horizons the drift and band shape are interpolated and the volatility follows the GARCH term structure day by day.",
        ],
      },
      {
        id: "fan-calibration",
        title: "Do the bands hold? (calibration)",
        tagline: "How often the 50% and 90% ranges really contained the price, out of sample.",
        what: [
          "The full procedure (signal fusion, GARCH volatility and error quantiles) was run walk-forward through history, using only information available on each day. The column shows the share of days on which the actual price h days later landed inside the 50% band (target 50%) and inside the 90% band (target 90%).",
          "\"n≈… independent\" is the number of non-overlapping periods behind the figure. For half a year it is only about 30–40 over 20 years, so even well-calibrated bands can show 85% or 95% by chance.",
        ],
        read: ["Values near the targets mean the cone's width can be trusted. A 90% band that only held 80% of the time is too narrow: mentally widen it. In testing, the 12-week and half-year bands tend to hold slightly less often than their targets, because volatility regimes can shift within such long windows."],
      },
      {
        id: "fan-skill",
        title: "Fused-signal skill (information coefficient)",
        tagline: "Did the combined tilt actually predict better- or worse-than-usual returns?",
        formula: "IC = correlation(predicted excess return, realised excess return), walk-forward;  p-value uses n / h independent observations",
        what: [
          "The information coefficient (IC) measures whether days with a higher predicted tilt were followed by higher returns relative to the stock's usual drift. 0 means no relationship. Professional quant signals across many stocks often have ICs of only 0.02–0.05, which can still be valuable when applied to hundreds of positions. For one stock it is mostly noise.",
          "'Some skill' requires a positive IC with p < 0.05. Because five horizons are tested, one may pass by luck.",
        ],
        read: ["If the skill column says No skill, read the cone as a pure volatility forecast and ignore the tilt."],
      },
    ],
  },

  /* ------------------------------------------------------------------ screener */
  {
    id: "screener-section",
    title: "Screeners: indices and sectors",
    intro: "The Screeners page runs every stock of an index or sector through the forecast cone and ranks them, so you can spot stocks whose current setup looks better than usual. There is one tab per index (Nasdaq 100, S&P 500, EURO STOXX 50, the 100 largest Russell 2000 stocks) and a Sectors tab with an overview of the 11 sectors and a ranking of each sector's 100 largest stocks.",
    entries: [
      {
        id: "screener",
        title: "How the screener works",
        tagline: "The same models as the detail page, run on every stock of the selected index and ranked by horizon.",
        what: [
          "For each stock, the server downloads daily prices (Yahoo Finance first, then Stooq, then Tiingo, so the screen doesn't use up the free Tiingo quota) and runs all signals, GARCH, the HMM, the ML model and the signal fusion on the last 12 years of data. The browser asks for the stocks in small batches and fills the table as results arrive.",
          "Results are cached on Vercel's servers for 6 hours. The browser always asks for the same alphabetical batches of five tickers, so every visitor reuses the cached batches. The first run of the day takes up to about a minute for the 50- and 100-stock indices and a few minutes for the S&P 500; later visits load almost instantly. Prices are end-of-day. Switching tabs keeps the results you already loaded.",
          "The member list is loaded fresh once a day where a free source exists (see each index below). If that source is down, a built-in list bundled with the app is used and a note says so. Built-in lists live in lib/universes/ and may need an update after index changes.",
          "If some stocks fail (usually because a data source rate-limited the request), a button under the table retries just those stocks.",
          "The View switch at the top of an index or sector tab changes between the statistical forecast and the Fundamentals & life cycle view, which ranks the same stocks against their sector peers on value, quality, financial health and growth and tests both the plain and the life-cycle-aware composite.",
        ],
        pitfalls: [
          "Survivorship bias: the ranking itself uses today's constituents, which is correct for today's decision. But the historical numbers, including the cross-sectional check, are flattered when only today's members are tested. For the S&P 500 the screener corrects this with the members at each date (see 'Survivorship bias check'); for the other lists it cannot.",
        ],
      },
      {
        id: "index-ndx",
        title: "Nasdaq 100 tab",
        tagline: "The 100 largest non-financial companies listed on the Nasdaq.",
        what: [
          "Members come from a public, regularly updated constituents file on GitHub (Gary-Strauss/NASDAQ100_Constituents), with a built-in list as fallback. The index is reconstituted every December, with occasional changes in between. Prices are in US dollars.",
        ],
        pitfalls: ["Heavily tilted towards technology. Many stocks move together, so a 'favourable' flag on several of them is often one sector bet, not several independent ones."],
      },
      {
        id: "index-spx",
        title: "S&P 500 tab",
        tagline: "All ~503 share lines of the S&P 500 (a few companies, such as Alphabet, have two share classes).",
        what: [
          "Members come from the public datasets/s-and-p-500-companies file on GitHub, which tracks the official list, with a built-in list as fallback. Share-class tickers are written with a dash (BRK-B, BF-B), as Yahoo Finance expects.",
          "Five times as many stocks means five times as many downloads and model runs. The browser runs eight batches at a time, so the first screen of the day takes roughly 2–4 minutes, and rows appear as they finish. After that the cache makes it fast for everyone for 6 hours. If you leave the page while it runs, the screen continues where Vercel has already cached batches.",
          "Free data sources can rate-limit a burst of 500 requests. Failed stocks are listed under the table with a retry button. Tiingo is only used as a last resort here, so the screen does not use up its small free quota.",
        ],
        pitfalls: [
          "More stocks means more false positives: with 500 stocks, around a dozen will look 'skilled' by luck. The cross-sectional check is more reliable here, because each month it ranks hundreds of stocks.",
          "Sorting by chance of a rise favours low-volatility stocks with steady past returns (utilities, staples) as much as momentum names. Use the risk-adjusted outlook or the signal tilt to compare across sectors.",
        ],
      },
      {
        id: "index-sx5e",
        title: "EURO STOXX 50 tab",
        tagline: "The 50 largest euro-area blue chips, priced in euros on their home exchanges.",
        what: [
          "Tickers carry Yahoo Finance's exchange suffix: .DE Xetra (Germany), .PA Paris, .AS Amsterdam, .MI Milan, .MC Madrid, .BR Brussels, .HE Helsinki. Prices and the 'Price' column are in euros. You can also type such a ticker, for example SAP.DE, into the analyser.",
          "Data comes from Yahoo Finance (Stooq as a fallback). Tiingo only covers US stocks, so it is never used for these tickers.",
          "On the detail page, euro-area stocks are compared with the EURO STOXX 50 index (^STOXX50E) instead of SPY, so beta, alpha, correlation and the 'vs market' columns refer to the European market.",
          "There is no free machine-readable member list, so this tab uses a built-in list (reviewed every September by STOXX). It lives in lib/universes/sx5e.ts.",
        ],
        pitfalls: [
          "The EURO STOXX 50 benchmark is a price index: unlike the stocks' adjusted prices it does not include dividends, so relative performance looks about 3% a year better for the stocks than it really is.",
          "European markets close at 17:30 CET, hours before the US. The latest bar can be a day 'ahead' of a US stock you compare it with, and exchange holidays differ.",
          "Returns are in euros. For a dollar-based investor, the EUR/USD exchange rate adds its own gains, losses and volatility, which none of these numbers include.",
        ],
      },
      {
        id: "index-rut100",
        title: "Russell 2000 top 100 tab",
        tagline: "The 100 largest small-cap stocks of the Russell 2000, by weight in the iShares Russell 2000 ETF (IWM).",
        what: [
          "The list is taken from the IWM fund's daily holdings file published by iShares: equity holdings sorted by portfolio weight, top 100. If that file cannot be loaded, an approximate built-in list is used and a note says so; it is likely to be out of date.",
          "The Russell 2000 is reconstituted every June. Stocks that grow too large move to the Russell 1000 and leave this list, which is why the top 100 changes more than other indices.",
          "On the detail page these stocks are still compared with SPY; to compare with small caps, open IWM in the analyser.",
        ],
        pitfalls: [
          "Small caps are more volatile and less liquid. Real trading costs (wider bid–ask spreads) are often higher than the default 5 bps used in the backtests, so raise the cost setting on the detail page.",
          "Many of the largest Russell 2000 stocks got there by rising sharply, often recently. Their history is short or dominated by one big run, so signals and skill estimates are less reliable, and some will have too little history to screen at all.",
          "Survivorship bias is strongest here: today's biggest small caps are, by construction, recent winners.",
        ],
      },
      {
        id: "sector-overview",
        title: "Sector overview",
        tagline: "The 11 GICS sectors side by side: how they performed, what the models expect, and how broad that view is.",
        what: [
          "Each sector is represented by its Select Sector SPDR ETF (XLK technology, XLC communication services, XLY consumer discretionary, XLP consumer staples, XLV health care, XLF financials, XLI industrials, XLE energy, XLB materials, XLRE real estate, XLU utilities). The ETF is analysed exactly like a stock: the same signals, volatility model and forecast cone, so 'chance of a rise', 'expected', 'signal tilt' and 'skill' mean the same as in the stock tables. The S&P 500 (SPY) is shown at the bottom as the market reference.",
          "Past performance columns: total return (with dividends) over 1 month, 3 months, year to date and 1 year, the annualised return over 3 years, the forecast volatility, and 'From high', the distance from the highest price of the last 52 weeks (0% = at a new high).",
          "Click a column header to sort. Click a sector name to rank its 100 largest stocks with the same table as the index tabs.",
        ],
        read: [
          "Momentum across sectors (the strongest sectors of the last 3–12 months continuing to outperform) is one of the better documented effects in finance, but it is weak, slow and prone to sharp reversals. Look for sectors where the ETF's outlook and the breadth of its stocks agree.",
          "A sector with a high chance of a rise but a negative signal tilt is rising on its long-run habit, not on today's signals.",
        ],
        pitfalls: [
          "There are only 11 sectors, so differences between them are noisy. A ranking that looks clear today is often reshuffled next quarter.",
          "XLC only exists since 2018 and XLRE since 2015, so their walk-forward tests rest on fewer years.",
        ],
      },
      {
        id: "sector-breadth",
        title: "Sector breadth",
        tagline: "Summary of the forecasts for a sector's 100 largest stocks: is the whole sector in good shape, or only a few giants?",
        what: [
          "Sector ETFs are weighted by market value, so a handful of giants (for example Apple, Microsoft and Nvidia in technology) can dominate them. Breadth looks at the individual stocks instead, each counting equally.",
          "Median chance: the middle value of the stocks' chance of a rise at the selected horizon. Tilting up: the share of stocks whose current signals push the outlook above their usual drift. Favourable: how many stocks meet the favourable-setup filter. Median 3 mo: the typical stock's return over the last 3 months, and the share of stocks within 5% of their 52-week high.",
          "Breadth is filled in when you screen a sector's stocks, either by opening the sector, clicking 'Screen its stocks', or 'Screen the stocks of all 11 sectors' (about 1,100 stocks, several minutes on the first run of the day, then cached for 6 hours).",
        ],
        read: [
          "ETF outlook strong and breadth strong: the move is broad-based. ETF strong but breadth weak: a few large stocks carry the sector, which tends to be more fragile.",
        ],
      },
      {
        id: "sector-stocks",
        title: "Sector stock lists",
        tagline: "The 100 largest US-listed stocks of each sector.",
        what: [
          "The list comes from the daily holdings file of the iShares Russell 3000 ETF (IWV), which covers about 98% of the US stock market and labels each holding with its GICS sector. Holdings are sorted by weight, which is proportional to free-float market value, and the top 100 per sector are kept. This includes mid caps beyond the S&P 500, especially in smaller sectors such as utilities or materials.",
          "If that file is unavailable, the app falls back to the S&P 500 members of the sector (20–80 stocks depending on the sector) and shows a note.",
          "Each sector tab works exactly like an index tab: ranking table, favourable setups and the cross-sectional check, here within the sector. Ranking within one sector removes most of the sector effect, so the check tests stock selection rather than sector timing.",
        ],
        pitfalls: [
          "The smaller stocks in a 100-stock sector list can be mid caps with higher trading costs and shorter histories.",
          "Survivorship bias applies as for the indices: the list is today's largest stocks, and there is no membership history to correct it.",
        ],
      },
      {
        id: "sector-rotation-check",
        title: "Did ranking sectors work? (sector check)",
        tagline: "The cross-sectional check applied to the 11 sector ETFs.",
        what: [
          "Same method as the check for stocks: at each past month-end, rank the sector ETFs by the selected metric (as it was known then) and compare with their realised returns over the horizon. Because there are only 11 sectors, the top and bottom groups are the top two and bottom two sectors.",
        ],
        pitfalls: [
          "With 11 sectors the monthly rank correlations are very noisy, so even a genuinely useful ranking often shows 'no clear evidence'. Treat a positive result as a hint and a negative one as inconclusive.",
        ],
      },
      {
        id: "screener-columns",
        title: "Screener columns",
        tagline: "What each column of the ranking table means.",
        what: [
          "Chance of a rise: the probability that the price is higher at the horizon, from the forecast cone. 'Usual' is the same probability using only the stock's normal drift.",
          "Expected / median: the average and median price change implied by the cone. The average is above the median because gains compound and big up moves pull the mean up.",
          "90% range: the 5th and 95th percentile price change, the band the price should stay inside 9 times out of 10.",
          "Risk-adjusted outlook: the expected log return divided by its forecast volatility. Comparable across calm and volatile stocks, like a Sharpe ratio for the horizon.",
          "Signal tilt: how much today's combined signals move the expectation away from the stock's usual drift, in units of volatility. This is the part that reflects the current setup rather than the stock's history.",
          "Signal skill: whether the combined signal predicted this stock's better- or worse-than-usual returns in the walk-forward test (IC > 0, p < 0.05).",
          "Bands held: how often the cone's 90% band contained the outcome in the walk-forward test (target 90%).",
        ],
        read: [
          "Click a column header to sort. Blue cells are above typical, red below. The colour scales are fixed (not relative to today's list), so a mostly blue column means most stocks look above typical.",
        ],
      },
      {
        id: "favourable-setup",
        title: "Favourable setup",
        tagline: "A strict filter for stocks where several conditions line up.",
        what: [
          "A stock is flagged when three things hold at the selected horizon: the combined signal tilts upward; that combined signal has shown statistically significant skill for this stock; and the chance of a rise is at least 55%.",
        ],
        pitfalls: [
          "About 1 in 40 stocks will show 'skill' at p < 0.05 with an upward tilt purely by chance: two or three in a 100-stock list and around a dozen in the S&P 500. A flag is a reason to open the detail page and look closer, not a buy signal.",
        ],
      },
      {
        id: "cross-sectional-check",
        title: "Did the ranking work? (cross-sectional check)",
        tagline: "Tests the ranking itself, not each stock on its own.",
        formula: "Each month-end: rank stocks by the selected metric (walk-forward value at the time) and by their realised return over the horizon.\nRank IC = correlation of the two rankings;  spread = average return of top fifth − bottom fifth",
        what: [
          "A per-stock forecast can be well calibrated while the ranking across stocks is useless, and vice versa. So the screener runs a separate check. It reconstructs, for every past month-end, what the screen would have shown using only data available then, and asks whether the stocks it ranked highest actually did better than the ones it ranked lowest over the following period.",
          "The rank IC (information coefficient) is the average correlation between predicted and realised rankings. Values around 0.02–0.05 are typical of useful cross-sectional signals in professional quant investing. The top-minus-bottom spread shows what that meant in returns. The p-value accounts for overlapping periods at longer horizons.",
          "'Chance of a rise', 'Risk-adjusted outlook' and 'Expected return' are all checked using the risk-adjusted outlook, which orders stocks almost the same way. 'Signal tilt' is checked on its own.",
        ],
        read: [
          "If the check shows no clear evidence, the ranking is not reliably better than random. Use the screen to find interesting charts, not to pick winners.",
          "Rankings by chance of a rise largely reward past winners, which is a momentum bet. Momentum has historically worked across stocks over 3–12 months but suffers sharp crashes when markets turn.",
        ],
        pitfalls: [
          "With 'Bias-free history' ticked (S&P 500), the check counts each stock only while it was in the index and includes former members, so it is no longer limited to today's survivors. For the other lists it covers only stocks that are in the index today and is optimistic. The short history of some stocks adds to that.",
        ],
      },
      {
        id: "survivorship-check",
        title: "Survivorship bias check (S&P 500)",
        tagline: "The cross-sectional check re-run with the stocks that were in the index at each date, next to the biased version.",
        formula: "Point-in-time: at each past month-end, include a stock only if it was an index member on that date\nSurvivor premium = average return of today's members − average return of the members at the time",
        what: [
          "With 'Bias-free history (members at the time)' ticked, the screener loads the S&P 500's membership history, screens every stock that left the index in the last 12 years (with the same models as today's members), and then re-runs the cross-sectional check counting each stock only on the month-ends when it was in the index. Today's members are also dropped before the date they joined.",
          "The table compares both versions: the number of stocks per month, the equal-weight average return per horizon, the top-minus-bottom spread, the rank IC and the verdict. The survivor premium is how much higher the average stock's return looks when only today's members are used, which is the size of the bias.",
          "When ticked, the headline 'Did this ranking work?' box uses the bias-free version. Former members are screened once per visit and cached like any other batch; the first run of the day takes a few extra minutes.",
        ],
        read: [
          "A positive survivor premium of a few percent a year is typical: today's list leaves out the stocks that did badly enough to be removed.",
          "If the ranking's evidence disappears in the bias-free column, the apparent skill came from knowing which stocks would survive.",
        ],
        pitfalls: [
          "Former members without price data (mostly bankruptcies and old takeovers) are still missing, so the bias-free numbers still lean slightly optimistic. The coverage line says how many.",
          "Only available for the S&P 500, where the data provider has membership history.",
        ],
      },
    ],
  },

  {
    id: "portfolio-section",
    title: "My portfolio",
    intro: "The My portfolio page analyses the stocks you own as one combined position, with the same signals, backtests and forecast cone as a single stock.",
    entries: [
      {
        id: "portfolio",
        title: "How the portfolio is analysed",
        tagline: "Your current holdings, carried back through history as if you had held them all along.",
        formula: "Weight_i = shares_i × last price_i (in USD) ÷ total value\nPortfolio return(day) = Σ weight_i × return_i(day)   (adjusted prices, converted to USD)",
        what: [
          "Enter each stock and the number of shares. The list is saved in your browser only (nothing is sent to a server except the tickers needed to load prices). Clearing the browser's site data removes it.",
          "The app downloads each holding's daily history, converts non-USD stocks to US dollars with the daily exchange rate (for example EUR→USD for SAP.DE), and builds one daily series: today's weights applied to every past day's returns. This is a constant-weight portfolio rebalanced daily, the standard way to ask how today's mix would have behaved. Dividends are included through adjusted prices. The series is scaled so its last value equals your portfolio's current value.",
          "That series then goes through the full analysis: past performance against SPY, all price-based signals with walk-forward backtests and q-values, GARCH volatility, the market regime model, seasonality, machine learning and the forecast cone for 2 weeks to half a year. The cone shows a range for the total value of your portfolio.",
          "The series starts on the first day when holdings worth at least 80% of today's value have prices. Stocks that listed later are left out (and the others re-weighted) until their first trading day. On days when one exchange is closed (for example a European holiday), that holding counts as unchanged.",
        ],
        pitfalls: [
          "The history is hypothetical: you probably did not own this exact mix in the past, and today's weights partly reflect which stocks rose the most (a form of hindsight). Past performance numbers flatter recent winners.",
          "Earnings signals are not run on the portfolio as a whole; open individual holdings for those.",
          "Exchange-rate moves are part of the USD return for non-US stocks. A euro holding can lose value in dollars even if its euro price is flat.",
        ],
      },
      {
        id: "portfolio-holdings",
        title: "Outlook per holding and contribution",
        tagline: "Each holding's own forecast, and how much it adds to the portfolio's expected return.",
        what: [
          "The table runs each holding through the same models as the screeners (last 12 years of data) and shows its chance of a rise, expected change, 90% range, signal tilt and skill for the selected horizon.",
          "Contribution = weight × the holding's expected return. The sum over all holdings is a simple bottom-up expectation. The portfolio analysis below instead models the combined series directly; it accounts for diversification (holdings that move together or offset each other), so its range is usually narrower than the holdings' ranges suggest.",
        ],
        read: ["A holding with a large weight and a weak outlook is where the portfolio's risk is concentrated. Compare weights with the 90% ranges to see which positions drive the swings."],
      },
    ],
  },

  /* ------------------------------------------------------------------ crypto */
  {
    id: "crypto-section",
    title: "Crypto",
    intro: "The Crypto page runs Bitcoin, Ethereum and Solana through the same price-based analysis as stocks. A few things work differently because crypto trades around the clock, every day of the year.",
    entries: [
      {
        id: "crypto",
        title: "How crypto is analysed",
        tagline: "Same models and tests as for stocks, on a 7-day calendar, without earnings signals.",
        formula: "Horizons: 14, 28, 42, 84 and 182 calendar days (2, 4, 6, 12 weeks, half a year)\nAnnualised return = daily mean × 365;  annualised volatility = daily σ × √365",
        what: [
          "Stocks trade about 252 days a year, Monday to Friday. Crypto trades every day, so one week is 7 daily prices instead of 5. The app therefore counts crypto horizons in calendar days: 2 weeks is 14 days rather than 10 trading days, half a year is 182 days rather than 126. Returns, volatility, Sharpe ratios and backtest results are annualised over 365 days, and the forecast cone's future dates include weekends.",
          "Look-back windows that stand for a period of time are converted too: 6-month momentum uses 182 days, the volatility-level signal compares with the last 365 days, and the machine learning model trains on up to 10 years. Indicator settings that are conventionally counted in bars (RSI 14, 20-day bands, 50- and 200-day moving averages) keep their usual lengths, as crypto traders use them.",
          "All price-based parts run as usual: the forecast cone, all signals with walk-forward backtests and q-values, GARCH volatility, the calm/turbulent regime model, seasonality (with Saturday and Sunday in the weekday table) and machine learning. Earnings and analyst signals are left out because coins have no earnings.",
          "Ethereum and Solana are compared with Bitcoin, the crypto market's benchmark. Bitcoin is compared with the S&P 500 (SPY); its beta and correlation use only days on which both traded.",
          "Prices come from Yahoo Finance (BTC-USD, ETH-USD, SOL-USD), with Tiingo's crypto prices as a fallback when a Tiingo key is configured. Daily prices close at midnight UTC. You can also type any Yahoo crypto pair such as DOGE-USD into the Analyser, and it is analysed the same way.",
        ],
        read: [
          "Expect much wider cones than for stocks: Bitcoin's volatility is typically 40–70% a year and Solana's often above 80%, against 15–20% for the S&P 500. Use the 90% range and the volatility tab for position sizing before anything else.",
          "The At a glance table compares the three coins on figures that need no models (returns, volatility, distance from the all-time high, worst fall ever, correlation with Bitcoin). Its 4-week columns fill in once you have opened a coin and the full analysis has run.",
        ],
        pitfalls: [
          "History is short. Bitcoin's Yahoo data starts in 2014, Ethereum's in late 2017 and Solana's in 2020. A half-year horizon then has only about 10–20 independent observations, so backtests and the cone's skill test have little power, and one boom or crash dominates every statistic.",
          "Crypto went through extreme regimes (bubbles, exchange collapses, regulation news). Patterns from those periods may not repeat, and the regime model can switch abruptly.",
          "Trading costs are higher than for large stocks: exchange fees plus spread are often 0.1–0.5% per trade. The Crypto page defaults to 10 bps; raise it to match your exchange.",
          "In My portfolio, coins held next to stocks are valued on stock trading days, so a Monday return includes the weekend's move. A portfolio of only coins uses the 7-day calendar.",
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 2 */
  {
    id: "data-section",
    title: "Data",
    intro: "Where the numbers come from and how they are prepared.",
    entries: [
      {
        id: "data",
        title: "Data source",
        tagline: "Free daily prices from Yahoo Finance, with Stooq as a fallback.",
        what: [
          "The app downloads daily open, high, low, close, adjusted close and volume for up to the full history of the ticker, then analyses at most the last 20 years. The S&P 500 ETF (SPY) is loaded as a benchmark for US stocks, the EURO STOXX 50 index for euro-area stocks (tickers ending in .DE, .PA, .AS, .MI, .MC, .BR, .HE and similar). Data is cached for an hour.",
          "Yahoo Finance's chart service is free and needs no key but is unofficial and can change or rate-limit without notice. If it fails, the app tries Stooq. Optionally, the site owner can add a free Tiingo API key as an extra fallback.",
        ],
        pitfalls: [
          "Free data can contain errors (bad ticks, missing days, wrong split adjustments). An absurd best or worst day is a hint of a data problem.",
          "Data is end-of-day. The latest bar may be the previous close or an intraday snapshot depending on when you load it.",
        ],
      },
      {
        id: "adjusted-prices",
        title: "Adjusted prices",
        tagline: "Prices corrected for splits and dividends, so returns are total returns.",
        what: [
          "When a company splits its stock 4-for-1 the price drops by 75% overnight without anyone losing money. When it pays a dividend the price drops by the dividend amount. Adjusted prices rescale history so that these events don't appear as returns. All statistics and signals in the app use adjusted closing prices.",
        ],
        pitfalls: ["The latest closing price shown in the header is the actual (unadjusted) close, so it matches what your broker shows. Older adjusted prices will differ from historical quotes."],
      },
      {
        id: "survivorship",
        title: "Survivorship bias",
        tagline: "Testing only on the companies that are still around today makes the past look too good.",
        what: [
          "Survivorship bias means drawing conclusions only from the survivors. Today's S&P 500 and EURO STOXX 50 are lists of winners: companies that shrank, went bankrupt or were taken over were dropped along the way, and fast risers were added. A backtest that uses today's members for the whole history picks from a list that already excludes the losers, which no investor could have done at the time.",
          "It matters most where a strategy chooses between stocks: the screeners' rankings, the cross-sectional check, and value or fundamental signals (cheap-looking companies that later collapsed are exactly the ones missing). For a single stock you already hold it matters much less, because you are not choosing between stocks.",
          "The fix is point-in-time data: on every past date, use only the stocks that were in the index on that date. The S&P 500 screener does this (see 'Point-in-time index members' and 'Survivorship bias check').",
        ],
        pitfalls: [
          "Companies that went bankrupt or were bought often have no price history left in free data sources, so even point-in-time tests miss some of the worst cases.",
          "Long-run performance numbers of any single stock you look up are survivors by construction: you would not be looking at a company that no longer exists.",
        ],
      },
      {
        id: "point-in-time-members",
        title: "Point-in-time index members",
        tagline: "Who was in the index on each past date, from EODHD's membership history.",
        what: [
          "EODHD's Fundamentals plan includes the full membership history of the S&P 500 since 2000: every company that has been in the index, with the dates it joined and left, and whether it has since been delisted. The app loads it once a day (10 API calls) and uses it in three places: the screener's survivorship bias check, the analyser's index membership signal, and the membership line on the Insiders & dividends tab.",
          "Former members are matched to price tickers by their symbol. Symbols that now belong to a different company (for example after a takeover the ticker is reused) are detected by comparing company names and left out.",
        ],
        pitfalls: [
          "EODHD only provides membership history for the S&P 500 on this plan. For the EURO STOXX 50, Nasdaq 100 and Russell 2000 lists the app can only use today's members, so their checks remain biased.",
          "Former members' prices come from Yahoo Finance (Stooq, Tiingo as fallbacks), which usually has no data for companies that went bankrupt or were taken over long ago. Those stocks stay missing; the check counts and lists them.",
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 3 */
  {
    id: "performance-section",
    title: "Past performance metrics",
    intro: "Descriptive statistics about how the stock has behaved. They describe the past. They do not forecast the future on their own.",
    entries: [
      {
        id: "total-return",
        title: "Total return",
        tagline: "How much $1 invested at the start grew, including dividends.",
        formula: "Total return = P_end / P_start − 1",
        read: ["+300% means $1 became $4. Compare with SPY over the same period to see whether the stock beat the market."],
        pitfalls: ["Highly sensitive to the start and end dates. A start at a market bottom flatters the number."],
      },
      {
        id: "cagr",
        title: "CAGR (compound annual growth rate)",
        tagline: "The constant yearly return that would produce the same total return.",
        formula: "CAGR = (1 + total return)^(1 / years) − 1",
        read: ["Lets you compare periods of different length. The long-run US stock market CAGR is roughly 7–10% per year."],
        pitfalls: ["CAGR hides the path. Two stocks with the same CAGR can have very different volatility and drawdowns."],
      },
      {
        id: "volatility",
        title: "Volatility (annualised)",
        tagline: "How much returns typically swing, scaled to a year.",
        formula: "Annual vol = std(daily returns) × √252",
        what: ["252 is the approximate number of trading days in a year. Volatility scales with the square root of time, so a 30% annual vol implies roughly 30% / √252 ≈ 1.9% on a typical day and 30% × √(20/252) ≈ 8.5% over a month."],
        read: ["Broad index: ~15–20%. Large stable companies: ~20–30%. Growth and tech: 35–60%. Small speculative stocks: 60%+."],
        pitfalls: ["Volatility is not constant: it clusters (see GARCH). The full-period number averages calm and turbulent times."],
      },
      {
        id: "sharpe",
        title: "Sharpe ratio",
        tagline: "Return per unit of risk.",
        formula: "Sharpe = (mean daily return × 252) / annual volatility",
        what: ["The app uses a zero risk-free rate for simplicity, so values are slightly higher than a textbook Sharpe in periods of high interest rates. In the backtest table, compare the strategy Sharpe with the buy-and-hold Sharpe over the same period: that comparison is unaffected by the risk-free rate."],
        read: ["Long-run stock market ≈ 0.4–0.6. Above 1 for a single stock over many years is excellent. A backtest Sharpe above 2 on daily signals usually means a bug, look-ahead or overfitting."],
        pitfalls: ["Assumes returns are roughly symmetric. Strategies that sell insurance can show high Sharpe until they blow up."],
      },
      {
        id: "sortino",
        title: "Sortino ratio",
        tagline: "Like Sharpe, but only counts downside volatility as risk.",
        formula: "Sortino = (mean daily return × 252) / (√mean(min(r, 0)²) × √252)",
        read: ["Higher than Sharpe when big moves are mostly upward. Useful for stocks with positive skew."],
      },
      {
        id: "max-drawdown",
        title: "Maximum drawdown",
        tagline: "The worst peak-to-trough loss.",
        formula: "Drawdown_t = P_t / max(P_0..P_t) − 1;  Max drawdown = min over t",
        what: ["The drawdown chart shows, for every day, how far the price was below its previous all-time high. The dates shown are the peak before and the trough of the worst episode."],
        read: ["A −50% drawdown needs a +100% gain to recover. Ask yourself honestly whether you would have held through the worst drawdown shown."],
        pitfalls: ["The worst drawdown in your sample is not the worst possible. Future drawdowns can be deeper."],
      },
      {
        id: "calmar",
        title: "Calmar ratio",
        tagline: "CAGR divided by the absolute maximum drawdown.",
        read: ["Return earned per unit of worst-case pain. Above 0.5 over a long period is good for a single stock."],
      },
      {
        id: "distribution",
        title: "Return distribution",
        tagline: "The shape of daily returns: best and worst days, skew, fat tails, VaR.",
        what: ["Stock returns are not normally distributed. They have more extreme days than a bell curve predicts (fat tails) and often a longer left tail (crashes). These statistics quantify that."],
      },
      {
        id: "best-worst",
        title: "Best and worst day",
        tagline: "The single largest daily gain and loss in the period.",
        read: ["Tells you what one bad day can do. Often linked to earnings announcements or market crashes."],
        pitfalls: ["An implausible value (e.g. +400% in a large company) usually indicates a data error."],
      },
      {
        id: "up-days",
        title: "Share of up days",
        tagline: "The fraction of trading days with a positive return.",
        read: ["Usually 50–54% for stocks. Even very profitable stocks lose on almost half of all days, which is why daily direction is so hard to call."],
      },
      {
        id: "skew",
        title: "Skewness",
        tagline: "Whether big moves tend to be up (positive) or down (negative).",
        formula: "Skew = mean(((r − mean) / std)³)",
        read: ["0 is symmetric. Negative skew (common for indices) means occasional large drops. Positive skew (common for small growth stocks) means occasional large jumps up."],
      },
      {
        id: "kurtosis",
        title: "Excess kurtosis",
        tagline: "How fat the tails are compared with a normal distribution.",
        formula: "Excess kurtosis = mean(((r − mean) / std)⁴) − 3",
        read: ["0 = normal. Daily stock returns typically show 3–20. High kurtosis means extreme days happen far more often than a bell curve suggests, so normal-based ranges (like the 95% range) are too narrow in the tails."],
      },
      {
        id: "var",
        title: "Value at Risk (VaR 95%, daily)",
        tagline: "A loss you should expect to exceed on about 1 day in 20.",
        what: ["Historical VaR: the 5th percentile of all daily returns in the sample."],
        read: ["A VaR of −3% means on 5% of days the stock fell more than 3%."],
        pitfalls: ["VaR says nothing about how bad the bad days are. That is what CVaR measures."],
      },
      {
        id: "cvar",
        title: "Conditional VaR (CVaR / expected shortfall)",
        tagline: "The average loss on the worst 5% of days.",
        read: ["Always worse than VaR. A better measure of tail risk."],
      },
      {
        id: "trailing",
        title: "Trailing returns",
        tagline: "Returns over the last week, month, quarter, year and multiple years, next to the market benchmark.",
        what: ["Periods of 3 years and longer are annualised (p.a. = per annum). The difference column shows out- or under-performance versus the benchmark: the S&P 500 ETF (SPY) for US stocks, the EURO STOXX 50 for euro-area stocks."],
        pitfalls: ["Recent performance is the most emotionally salient and the least statistically informative. A great last year says little about next month."],
      },
      {
        id: "calendar-years",
        title: "Calendar-year returns",
        tagline: "Return in each calendar year versus the benchmark (SPY, or the EURO STOXX 50 for euro-area stocks). The current year is year-to-date (YTD).",
        read: ["Look for consistency. A stock that beat the market in most years is different from one that beat it once by a huge margin."],
      },
      {
        id: "beta",
        title: "Beta",
        tagline: "How strongly the stock moves with the market.",
        formula: "Beta = correlation(stock, market) × std(stock) / std(market)   (last 3 years, daily; market = SPY or EURO STOXX 50)",
        read: ["1 = moves with the market on average. 1.5 = tends to move 1.5% when the market moves 1%. Below 1 = defensive. Most of a stock's short-term direction is often explained by the market's direction."],
        pitfalls: ["Beta changes over time and is estimated with noise."],
      },
      {
        id: "alpha",
        title: "Alpha (annual)",
        tagline: "Return not explained by market exposure (beta).",
        formula: "Alpha = (mean(stock) − beta × mean(market)) × 252",
        read: ["Positive alpha means the stock earned more than its market risk alone would suggest over the window. It is backward-looking and noisy: a few years of alpha is weak evidence of anything persistent."],
      },
      {
        id: "correlation",
        title: "Correlation with the market",
        tagline: "How closely daily moves line up with the market, from −1 to +1.",
        read: ["0.7+ means the stock is mostly a market bet. Below 0.4 means company-specific news dominates."],
      },
      {
        id: "r-squared",
        title: "R²",
        tagline: "Share of the stock's daily variance explained by the market.",
        read: ["Correlation squared. R² of 0.5 means half of the day-to-day variation is market-driven."],
      },
      {
        id: "autocorrelation",
        title: "Autocorrelation of returns",
        tagline: "Does today's return predict tomorrow's?",
        formula: "ρ(k) = corr(r_t, r_{t−k});  p-value from z = ρ√n",
        read: [
          "Positive ρ at lag 1 = continuation (up days followed by up days). Negative = reversal. For large stocks values are usually within ±0.05 and statistically insignificant, consistent with an efficient market.",
          "With 10 lags tested, expect one to look significant at p < 0.05 roughly half the time by chance.",
        ],
        pitfalls: ["Even a \"significant\" autocorrelation of 0.03 explains 0.09% of variance, far too little to trade profitably after costs on its own."],
      },
      {
        id: "variance-ratio",
        title: "Variance ratio test (Lo–MacKinlay)",
        tagline: "Is the stock trending, mean-reverting or a random walk over q-day horizons?",
        formula: "VR(q) = Var(q-day returns) / (q × Var(1-day returns))",
        what: ["In a random walk, variance grows linearly with time so VR = 1. If returns tend to continue, q-day moves are bigger than q one-day moves (VR > 1). If they tend to reverse, VR < 1. The z statistic is robust to changing volatility."],
        read: ["VR(10) = 1.15 with p < 0.05 suggests 10-day trending, which favours momentum signals. VR < 1 favours mean-reversion signals (RSI, z-score, Bollinger)."],
        pitfalls: ["Over long samples these effects can come and go. The test summarises the whole period."],
      },
      {
        id: "moving-averages",
        title: "Moving averages (50-day and 200-day)",
        tagline: "The average closing price over the last 50 or 200 trading days.",
        what: ["Smooth out noise to show the trend. The 200-day average is the classic long-term trend line; price above it is often called an uptrend. A 50-day crossing above the 200-day is called a golden cross, below a death cross."],
        pitfalls: ["Moving averages lag by construction. Crossovers are widely watched but their standalone predictive power for individual stocks is weak."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 4 */
  {
    id: "signals-section",
    title: "Directional signals",
    intro:
      "Each signal is a number computed from past prices. For each one the app asks: when the signal was in a similar state before, what happened over the next 2, 4, 6 or 12 weeks, or half a year? And would trading on it have beaten holding the stock, out of sample and after costs?",
    entries: [
      {
        id: "rsi",
        title: "RSI (Relative Strength Index, 14 days)",
        tagline: "A 0–100 gauge of recent up-moves versus down-moves. Classic overbought/oversold indicator.",
        formula: "RS = average gain / average loss (Wilder smoothing, 14 days);  RSI = 100 − 100 / (1 + RS)",
        what: ["The app groups RSI into five zones: oversold (< 30), weak (30–45), neutral (45–55), strong (55–70) and overbought (≥ 70)."],
        read: [
          "Mean-reversion reading: oversold stocks bounce, overbought ones pull back. Momentum reading: strong RSI reflects strength that persists. Which one applies differs by stock and horizon, which is exactly what the bucket table measures.",
          "Short-term reversal effects in large US stocks are generally weak and may disappear after costs.",
        ],
        pitfalls: ["In a strong trend RSI can stay above 70 for weeks. \"Overbought\" is not a sell signal by itself.", "Extreme zones have few observations, so their averages are noisy. Check n in the table."],
      },
      {
        id: "zscore",
        title: "Moving-average z-score (20 days)",
        tagline: "How many standard deviations the price sits above or below its 20-day average.",
        formula: "z = (P − SMA20) / std20(P)",
        read: ["z = +2 means the price is stretched two standard deviations above its recent average. Mean-reversion traders fade such extremes; trend followers see them as strength."],
        pitfalls: ["The z-score assumes the 20-day mean is a fair value. After news (earnings, guidance) the fair value itself may have moved."],
      },
      {
        id: "bollinger",
        title: "Bollinger %B (20 days, 2 standard deviations)",
        tagline: "Where the price sits within its Bollinger bands.",
        formula: "Upper/lower band = SMA20 ± 2 × std20;  %B = (P − lower) / (upper − lower)",
        read: ["0 = at the lower band, 0.5 = at the average, 1 = at the upper band. Below 0 or above 1 means outside the bands. %B is a rescaled z-score (%B = 0.5 + z/4), so it usually agrees with the z-score signal."],
        pitfalls: ["Band touches happen in strong trends (\"walking the band\"). Bands widen in volatile periods, so a touch means different things in calm and turbulent regimes."],
      },
      {
        id: "reversal",
        title: "Short-term reversal (5-day return)",
        tagline: "Last week's losers tend to bounce and winners tend to give back, on average and across many stocks.",
        what: ["The signal is the return over the last 5 trading days, split into five equal-sized groups (quintiles) using only history available at the time. Q1 = the weakest weeks, Q5 = the strongest."],
        read: ["If the bucket table shows higher forward returns for Q1 than Q5, the stock has shown reversal. The effect is documented across the cross-section of stocks; for a single stock it is much noisier."],
        pitfalls: ["Reversal profits are concentrated in small, illiquid stocks where trading costs are high."],
      },
      {
        id: "momentum",
        title: "Momentum (6 months, skipping the last week)",
        tagline: "Stocks that rose over the past months tend to keep rising for a while.",
        formula: "Momentum = P_{t−5} / P_{t−126} − 1",
        what: ["The most recent week is skipped because short-term reversal works in the opposite direction. Values are split into quintiles using only past data."],
        read: ["Momentum is one of the most robust anomalies in finance, but it is mostly documented as a cross-sectional effect (ranking many stocks) over 3–12 month holding periods. For one stock it is much weaker; the 12-week and half-year horizons are the closest match to how momentum is usually studied."],
        pitfalls: ["Momentum crashes: after market sell-offs, past losers can rebound violently and momentum strategies lose heavily."],
      },
      {
        id: "trend200",
        title: "Trend: distance to the 200-day moving average",
        tagline: "How far, in percent, the price is above or below its 200-day average.",
        formula: "Distance = P / SMA200 − 1",
        read: ["Trend-following rules (\"only hold when above the 200-day\") mainly reduce drawdowns rather than raise returns. Look at the strategy's max drawdown compared with buy & hold in the detail view."],
        pitfalls: ["Trend rules whipsaw in sideways markets, generating many small losses and trading costs."],
      },
      {
        id: "arima",
        title: "AR / ARIMA return forecast",
        tagline: "A linear time-series model that forecasts returns from the last few returns.",
        formula: "r_t = c + φ₁ r_{t−1} + … + φ_p r_{t−p} + ε_t   (p = 1..5 chosen by AIC)",
        what: [
          "ARIMA(p, d, q) stands for AutoRegressive Integrated Moving Average. Modelling daily log returns with an AR(p) is the same as an ARIMA(p, 1, 0) on log prices. The order p is chosen by the Akaike Information Criterion (AIC), which rewards fit but penalises extra parameters. The model is refitted every month on the last ~4 years of returns, and its multi-day forecast is the sum of iterated one-day forecasts.",
          "The forecast is compared with the stock's average return at that time: above average → long, below → cash (or short if allowed and the forecast is negative).",
        ],
        read: ["Forecasts are almost always tiny (fractions of a percent) because return autocorrelations are tiny. ARIMA is a good tool to confirm that there is little linear predictability in past returns."],
        pitfalls: ["ARIMA assumes a stable linear relationship. Stock returns violate this: their volatility changes over time (handled by GARCH) and relationships drift."],
      },
      {
        id: "garch-signal",
        title: "Volatility level signal (GARCH vs its 1-year average)",
        tagline: "Does the stock tend to do better or worse after periods of unusually high or low volatility?",
        what: ["The signal is the walk-forward GARCH volatility forecast divided by its average over the past year. Values above 1 mean volatility is elevated. Split into quintiles."],
        read: ["Results vary by stock. Some show higher subsequent returns after high-volatility periods (compensation for risk, or rebounds after sell-offs); others show the opposite. Low-volatility periods often coincide with steady uptrends."],
      },
      {
        id: "hmm",
        title: "Regime detection (Hidden Markov Model)",
        tagline: "A statistical model that assumes the market switches between hidden calm and turbulent states.",
        formula: "State s_t ∈ {Calm, Turbulent},  P(s_t = j | s_{t−1} = i) = A_ij,  r_t | s_t ~ Normal(μ_s, σ_s)",
        what: [
          "We cannot observe the state directly, only returns. The model, fitted with the Baum–Welch (expectation-maximisation) algorithm, learns each state's average return and volatility and how likely it is to switch. It then infers the probability that each day belongs to the turbulent state.",
          "As a signal, the probability of being in the turbulent state today is grouped into four zones. The model is refitted every six months using only past data.",
        ],
        read: ["Turbulent regimes typically have 2–3× the volatility of calm ones and lower or negative average returns, but also sharp rebounds. The most reliable use is risk management: expect wider swings when P(turbulent) is high."],
        pitfalls: ["Regimes are much clearer in hindsight (smoothed probability) than in real time (filtered). The backtest uses the real-time version.", "Two states is a simplification. Labels are assigned by volatility, so \"calm\" is not necessarily \"bullish\"."],
      },
      {
        id: "month-signal",
        title: "Calendar signal (month of year)",
        tagline: "Does the stock have historically better or worse months?",
        what: ["The signal is simply the current calendar month. For each month the app looks at the average forward return that followed days in that month."],
        read: ["Well-known effects like \"Sell in May\" or the January effect are weak and inconsistent for individual large stocks. Each month has only one observation per year, so 20 years gives just 20 independent data points per month."],
        pitfalls: ["With 12 categories, one month will look special by chance almost every time."],
      },
      {
        id: "shock",
        title: "Shock follow-through (event proxy)",
        tagline: "What happened after unusually large daily moves, a stand-in for earnings and news events.",
        formula: "z_t = r_t / EWMA volatility_{t−1};  signal = the largest |z| of the last 5 days (with its sign)",
        what: [
          "A free data source does not provide earnings dates, so big moves are used as a proxy for news. A move larger than 2.5 times the stock's recent typical daily move is classed as a shock. After an up shock, continued drift supports post-earnings-announcement drift (PEAD); a reversal suggests overreaction.",
        ],
        read: ["Shocks are rare, so the up- and down-shock groups have few observations. Treat their averages with extra caution."],
        pitfalls: ["Not every big move is an earnings event; market-wide crashes create shocks across all stocks at once."],
      },
      {
        id: "ml",
        title: "Machine learning: logistic regression",
        tagline: "Combines nine features into a single probability that the stock will be higher after the horizon.",
        formula: "P(up) = 1 / (1 + exp(−(w₀ + w₁x₁ + … + w₉x₉)))",
        what: [
          "Features: RSI, MA z-score, 5-day return, 20-day return, 6-month momentum, distance to the 200-day average, short/long volatility ratio, HMM turbulent probability and GARCH volatility. Features are standardised and the model uses L2 regularisation (a penalty on large weights) to reduce overfitting.",
          "Walk-forward: every quarter the model is retrained on up to 10 years of past data, using only outcomes that were already known at that date, and then predicts the next quarter. As a trading signal: long when P(up) exceeds the stock's historical up-rate at that time.",
          "Logistic regression was chosen over more complex models (gradient boosting, neural networks) on purpose: with a weak signal and limited data, simpler models overfit less and are easier to interpret.",
        ],
        read: [
          "Only trust the probability if the model shows out-of-sample skill (AUC clearly above 0.5 and Brier score below the base-rate Brier). Otherwise its probability is no better than the base rate.",
          "Probabilities between 45% and 60% are normal. A model claiming 80% for a large stock over two weeks should make you suspicious, not excited.",
        ],
        pitfalls: ["Features are correlated (RSI, z-score and 5-day return overlap), so individual weights can be unstable even when predictions are stable."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 5 */
  {
    id: "readings-section",
    title: "Reading the signals table",
    intro: "What each column of the Signals & backtests table means.",
    entries: [
      {
        id: "similar-situations",
        title: "Today's reading and similar past situations",
        tagline: "The signal's current value and the group (bucket) it falls into.",
        what: ["The app finds all past days when the signal was in the same bucket and measures what happened over the next h days. This is an in-sample, descriptive analysis using all history: it answers \"what usually followed readings like today's?\""],
        pitfalls: ["Because it uses all history, it is optimistic. The backtest columns are the honest test."],
      },
      {
        id: "buckets",
        title: "Buckets (zones and quintiles)",
        tagline: "How continuous signals are grouped so we can compare outcomes.",
        what: [
          "Some signals use fixed, conventional zones (RSI 30/70, z-score ±1 and ±2, Bollinger band edges, HMM probability 20/50/80%). Others are split into quintiles: five groups with equal numbers of observations, Q1 lowest to Q5 highest. In the walk-forward backtest quintile edges are recomputed at each refit using only past data.",
          "In the detail view the bar chart shows the average forward return for each bucket; today's bucket is outlined.",
        ],
        read: ["A meaningful signal shows a monotonic pattern (returns rising or falling steadily from Q1 to Q5) rather than one random bucket standing out."],
      },
      {
        id: "confidence-interval",
        title: "Average forward return and its 95% confidence interval",
        tagline: "The range in which the true average plausibly lies, given the noise.",
        formula: "CI = mean ± 1.96 × std / √(n / h)",
        what: ["Overlapping windows (an h-day return starting every day) share most of their days, so they are not independent. The app divides the count by h to get an effective sample size, which widens the interval honestly."],
        read: ["If the interval includes the stock's usual return, the bucket is not reliably different from average. Most intervals are wide, which is the point: short-term averages are noisy."],
      },
      {
        id: "base-rate",
        title: "Base rate (historical chance of a rise)",
        tagline: "How often the stock was higher after h days, across all history.",
        what: ["For a stock that went up over time this is usually 52–60%. This is the bar every signal must beat. A signal that is \"right 56% of the time\" is worthless if the stock rose 56% of the time anyway."],
        read: ["\"Rose afterwards\" in the table is the same measure restricted to similar situations. Compare it with \"usual\" below it."],
      },
      {
        id: "lean",
        title: "Lean (bullish tilt / bearish tilt / neutral)",
        tagline: "Whether today's bucket historically did better or worse than average.",
        formula: "z = (bucket mean − overall mean) / standard error;  tilt if |z| > 1 and n ≥ 30",
        read: ["A tilt is a weak, descriptive hint, not a recommendation. It becomes interesting only if the same signal also has a supported backtest (Verdict column)."],
      },
      {
        id: "verdict",
        title: "Verdict",
        tagline: "Does the walk-forward backtest support the signal?",
        what: [
          "Evidence of edge: the difference in forward returns between \"long\" and \"not long\" days is positive and significant after the multiple-testing correction (q < 0.05), and the strategy's Sharpe ratio beats buy-and-hold.",
          "Weak evidence: significant on its own (p < 0.05) but not after correcting for the number of tests. Could easily be luck.",
          "No evidence: indistinguishable from chance.",
        ],
        read: ["Even \"Evidence of edge\" is a statement about the past. Edges decay. Use it as a reason to investigate further, not as a trading instruction."],
      },
      {
        id: "decision-rule",
        title: "The decision rule behind each strategy",
        tagline: "How a forecast becomes a position.",
        what: [
          "Every day the signal's forecast is compared with the stock's average outcome known at that time. Better than average → long. Otherwise → cash. If short selling is enabled and the forecast is outright negative → short.",
          "Comparing with the average (instead of with zero) matters: for a rising stock almost every bucket has a positive average, so a \"positive forecast\" rule would just mean \"always own the stock\" and would teach us nothing about the signal.",
        ],
      },
      {
        id: "hit-rate",
        title: "Hit rate vs base rate",
        tagline: "How often the strategy's position was on the right side of the h-day move.",
        what: ["Hit rate counts only days with a position (long or short). A long is a hit if the stock rose over the next h days; a short is a hit if it fell. The base rate shows what \"always long\" would have scored."],
        read: ["A hit rate a few points above the base rate can be valuable; below it means the signal picked worse-than-average moments."],
        pitfalls: ["Hit rate ignores the size of wins and losses. A strategy can win 60% of the time and still lose money if the losses are bigger."],
      },
      {
        id: "strategy-cagr",
        title: "Strategy vs buy & hold (CAGR)",
        tagline: "The yearly growth of $1 following the signal, after costs, versus simply holding the stock over the same test period.",
        what: ["A long-or-cash strategy that is in cash part of the time will often have a lower CAGR than buy and hold even if it adds value per unit of risk. That is why Sharpe and max drawdown are shown too."],
      },
      {
        id: "buy-and-hold",
        title: "Buy and hold",
        tagline: "Buy the stock at the start of the test period and do nothing.",
        read: ["The default alternative to any strategy. It has no trading costs and captures the stock's full drift. Beating it consistently is hard."],
      },
      {
        id: "t-stat",
        title: "t-statistic",
        tagline: "How many standard errors apart two averages are.",
        formula: "t = (mean fwd return when long − mean when not long) / √(s₁² / (n₁/h) + s₂² / (n₂/h))",
        read: ["|t| around 2 corresponds to p ≈ 0.05. Effective sample sizes (n/h) account for overlapping returns."],
      },
      {
        id: "p-value",
        title: "p-value",
        tagline: "How surprising the result would be if the signal had no real effect.",
        read: ["p = 0.03 means: if the signal were useless, a difference at least this large would appear about 3% of the time by chance. It is not the probability that the signal works."],
        pitfalls: ["With many tests, small p-values appear by chance. See q-value."],
      },
      {
        id: "q-value",
        title: "q-value (false discovery rate)",
        tagline: "A p-value corrected for running many tests at once.",
        what: ["The app runs 12 price-based signals × 5 horizons = 60 tests, or 75 when the three earnings signals are available. Using the Benjamini–Hochberg procedure, each p-value is converted into a q-value: the expected share of false discoveries if you accepted all results with a q-value at least this small."],
        read: ["q < 0.05 is the bar for \"Evidence of edge\". Expect most q-values to be well above 0.1 for liquid US stocks."],
      },
      {
        id: "multiple-testing",
        title: "Multiple testing and data snooping",
        tagline: "Test 20 useless ideas and one will look significant at the 5% level.",
        what: [
          "This is the single biggest source of false trading edges. It also applies across stocks: if you scan 50 tickers and pick the one with the best-looking signal, you have run 50 × 60 tests, and the q-values shown for that stock understate the problem.",
          "Defences: prefer signals that work across many stocks and horizons, have an economic rationale, show a monotonic bucket pattern, and keep working after the date you first noticed them.",
        ],
      },
    ],
  },

  /* ------------------------------------------------------------------ 6 */
  {
    id: "backtest-section",
    title: "Backtesting methodology",
    intro: "How the app tests signals without cheating, and the traps that remain.",
    entries: [
      {
        id: "walk-forward",
        title: "Walk-forward testing",
        tagline: "Every forecast is made using only information available on that day.",
        what: [
          "The test starts after about two years of warm-up. Every 21 trading days (about a month) the bucket statistics are recomputed using only past signal values and only forward returns that had fully completed by then. Those statistics produce forecasts for the next month. The models (AR, GARCH, HMM, ML) are re-estimated the same way on their own schedules.",
          "All signals are evaluated over the same common test period for each horizon so they can be compared fairly.",
        ],
        pitfalls: ["Walk-forward prevents look-ahead in the calculations, but not in your choices: the selection of indicators and their standard settings (RSI 14, 20-day bands) was itself made by people who had seen decades of data."],
      },
      {
        id: "lookahead",
        title: "Look-ahead bias",
        tagline: "Using information in a backtest that would not have been known at the time.",
        what: ["Classic examples: computing quantile cut-offs on the full sample; including a 10-day return that ends after the forecast date in the training data; fitting a model on all data and then \"testing\" it on the same data. The app avoids all of these, and includes an automated test that changes future prices and checks that past forecasts stay identical."],
      },
      {
        id: "staggered",
        title: "Holding period and the equity curve (staggered tranches)",
        tagline: "How an h-day signal is turned into daily returns.",
        what: [
          "A 10-day signal formed every day would need 10 overlapping positions. The app splits capital into h equal tranches. Each day one tranche is re-decided and then held for h days. The daily position is the average of the last h decisions, which smooths turnover and uses every day's forecast.",
          "The chart shows the growth of $1 on a log scale for the strategy (after costs) and for buy and hold over the same period. Strategy returns earn nothing while in cash.",
        ],
        read: ["A trustworthy edge shows a strategy line that pulls ahead steadily across many years. If all the out-performance comes from one episode (e.g. sitting out one crash), it is fragile."],
      },
      {
        id: "costs",
        title: "Transaction costs",
        tagline: "Every change in position pays a cost, set in basis points (bps).",
        formula: "Daily cost = |position_t − position_{t−1}| × cost in bps / 10,000",
        what: [
          "1 bp = 0.01%. For a large, liquid US stock, a round of commission-free trading still costs the bid-ask spread and some slippage: roughly 2–10 bps per trade. Small or illiquid stocks can cost 20–50 bps or more. Taxes on short-term gains are not modelled.",
          "Turnover per year counts how many times the full position is traded. Cost drag per year is the total cost paid, as a share of capital.",
        ],
        read: ["Try raising the cost. An edge that disappears at 10 bps is unlikely to survive real trading."],
      },
      {
        id: "shorting",
        title: "Short selling",
        tagline: "Betting on a fall by borrowing and selling the stock.",
        what: ["Off by default: strategies are long or in cash. When enabled, a strategy goes short when a signal's forecast is outright negative. Borrowing fees, dividends owed on short positions and margin requirements are not modelled, so short results are optimistic."],
        pitfalls: ["Short positions have unlimited loss potential and stocks drift upward over time, which works against shorts."],
      },
      {
        id: "overfitting",
        title: "Overfitting",
        tagline: "A model that learns the noise in the past instead of the signal.",
        what: ["Signs of overfitting: great in-sample results with poor out-of-sample results; many tuned parameters; results that collapse when a setting changes slightly. The app uses standard textbook settings and does not tune them per stock, precisely to avoid this."],
      },
      {
        id: "regime-change",
        title: "Regime change and edge decay",
        tagline: "Markets change. Yesterday's pattern may not be tomorrow's.",
        what: ["Rule changes, new market participants, high-frequency trading and the publication of anomalies all erode edges. A signal that worked from 2005 to 2015 may have stopped since. Look at the equity curve's recent years specifically."],
      },
    ],
  },

  /* ------------------------------------------------------------------ earnings */
  {
    id: "earnings-section",
    title: "Earnings & analyst estimates",
    intro:
      "Three signals built from company reports and analyst forecasts (data from EODHD). They are backtested exactly like the price-based signals and fed into the combined forecast. They appear only when the site has an EODHD key and the stock has at least 8 reported quarters.",
    entries: [
      {
        id: "earnings-data",
        title: "Earnings data source",
        tagline: "Report dates, reported vs expected earnings per share (EPS), and the analyst consensus, from EODHD.",
        what: [
          "Two EODHD services are used: the earnings calendar (every past and upcoming report with its date, whether it came before the open or after the close, actual EPS, consensus estimate and the surprise) and Earnings Trends (for each fiscal quarter and year: the consensus EPS now and 7, 30, 60 and 90 days ago, the number of analysts, and how many raised or cut their estimate in the last 7 and 30 days).",
          "Both are requested for a whole screener batch at once, so the S&P 500 costs about 200 API calls, far below the plan's daily limit. Results are cached for 6 hours. The 'Earnings' column in the screeners shows the next report date, the last surprise and the 90-day change in the consensus.",
          "Point in time: a report counts only from the first close at which it was public. Reports released after the close or at an unknown time count from the next trading day. This avoids using news before you could have traded on it.",
          "A scheduled job saves the full consensus for all screened stocks every weekday to a separate branch of the repository. EODHD keeps only 'now and up to 90 days ago', so these snapshots build a true day-by-day history of estimate revisions for future backtests.",
        ],
        pitfalls: [
          "EODHD has no history of individual analyst upgrades and downgrades or price-target changes; only the consensus numbers.",
          "Some companies report adjusted EPS, others GAAP EPS, and the data source does not always say which. Surprises compare like with like within one company, but levels are not comparable across companies.",
          "European coverage of estimates can be thinner than for US stocks.",
        ],
      },
      {
        id: "pead",
        title: "Earnings surprise (post-earnings drift)",
        tagline: "After a clear beat, prices have tended to keep drifting up for weeks; after a clear miss, down.",
        formula: "SUE = (actual EPS − consensus) ÷ spread of the previous 8 surprises (at least 4)\nLive for 63 trading days after the report",
        what: [
          "Post-earnings announcement drift (PEAD) is one of the longest-documented anomalies in finance (Ball & Brown 1968, Bernard & Thomas 1989): markets under-react to earnings news, so part of the move comes after the announcement. SUE (standardised unexpected earnings) measures how surprising a result was relative to this company's usual surprises, so a 5% beat at a company that always beats by 5% is 'in line'.",
          "The backtest groups days by the SUE of the latest report (big miss, miss, in line, beat, big beat) and checks, walk-forward, whether returns over the following weeks differed. Outside the 63 days after a report the signal is off.",
        ],
        read: ["A bullish lean after a big beat that also shows 'Evidence of edge' for this stock is the strongest form of this signal. Many studies find the drift has weakened for large, heavily followed US stocks since the 2000s."],
        pitfalls: ["Most large companies 'beat' most of the time because companies guide analysts low. That is why the surprise is measured against the company's own history of surprises, not against zero."],
      },
      {
        id: "earnings-reaction",
        title: "Earnings-day price reaction",
        tagline: "How strongly the price reacted to the report, in units of normal daily volatility.",
        formula: "Reaction = log return from the last close before the news to the close one day after it ÷ (normal daily vol × √days)",
        what: [
          "The market's own verdict on the report, which also captures guidance, revenue and margins that the EPS surprise misses. A large reaction relative to the stock's normal volatility has historically been followed by drift in the same direction (Chan, Jegadeesh & Lakonishok 1996). The signal starts after the reaction is complete and stays on for 63 trading days.",
        ],
        pitfalls: ["Reactions on days with big market moves mix company news with market news; the reaction is not market-adjusted."],
      },
      {
        id: "estimate-revisions",
        title: "Analyst estimate revisions",
        tagline: "Whether analysts have been raising or cutting their EPS forecasts over the last 90 days.",
        formula: "Revision = (consensus now − consensus 90 days ago) ÷ |consensus 90 days ago|   (denominator at least 0.10)",
        what: [
          "Analysts tend to revise slowly and in steps, so a consensus that has been rising tends to keep rising, and prices have historically followed. Estimate-revision momentum is a standard factor in professional quant models.",
          "Today's value uses the live consensus for the next quarter to be reported. For the backtest the app uses the consensus record EODHD kept for each past quarter, which reflects the 90 days before that quarter's report, and only from the report date on. This is an approximation of a point-in-time history: the exact date EODHD froze each record is not documented. The daily snapshots will gradually replace this with exact history.",
          "The Earnings & analysts tab shows the full consensus table (current and next quarter and fiscal year, low–high range, analyst count, 7/30/60/90 days ago, up/down revisions in the last 30 days).",
        ],
        pitfalls: ["With only one value per quarter, the revision backtest rests on few independent observations. Treat it as weaker evidence than the price-based signals."],
      },
      {
        id: "earnings-signals",
        title: "Earnings signals in the analysis",
        tagline: "How the three earnings signals are tested and combined.",
        what: [
          "They are bucket signals like RSI or momentum: walk-forward, refitted every 21 days, with costs, Benjamini–Hochberg q-values (now over 75 tests) and the same verdicts. They also enter the signal fusion behind the forecast cone and the screeners, where the ridge regression gives them weight only if they added predictive value for that stock in the past.",
        ],
        pitfalls: ["The tests need at least 8 reported quarters, and 20 years of data gives only about 80 reports, so confidence intervals are wide."],
      },
    ],
  },

  /* ------------------------------------------------------------------ insiders, dividends, index membership */
  {
    id: "corporate-section",
    title: "Insiders, dividends & index membership",
    intro:
      "Signals from what company insiders do with their own shares, from dividend and split decisions, and from joining or leaving the S&P 500. They are backtested exactly like the price-based signals and feed the combined forecast. You find them on the analyser's Insiders & dividends tab.",
    entries: [
      {
        id: "insider-data",
        title: "Insider transactions (SEC Form 4)",
        tagline: "Purchases and sales of a company's shares by its own officers, directors and large shareholders.",
        what: [
          "US law requires company insiders (officers, directors and owners of more than 10%) to report every trade in their company's shares to the SEC within two business days, on Form 4. The app loads these filings from EODHD (part of the Fundamentals plan) since 2005 and keeps only open-market purchases (code P) and sales (code S). Share grants, option exercises and gifts are not investment decisions and are left out.",
          "Point in time: a trade counts from the first trading day after its filing date, not from the trade date. Insiders may file up to two days late, and the public only learns about the trade from the filing.",
          "Each stock costs 10 EODHD API calls per request, cached for 6 hours. A full S&P 500 screen therefore uses about 5,000 calls and all 11 sector screens about 11,000, well inside the plan's 100,000 calls a day.",
        ],
        pitfalls: [
          "Only US-listed companies file Form 4, so European stocks have no insider signals.",
          "The data provider returns at most 1,000 filings per stock. For the few companies with more, the oldest filings are missing and the insider signals start later; the tab says so.",
          "The app assumes the provider's filings are complete from 2005. If older years are thinner, the signal sees 'no insider activity' there, which makes it weaker but never uses future information.",
        ],
      },
      {
        id: "insider-buying",
        title: "Insider buying and cluster buying",
        tagline: "How many different insiders bought shares on the open market in the last 3 months.",
        formula: "Value = number of distinct insiders with open-market purchases filed in the last 91 days\nBuckets: none · 1 · 2 · 3 or more (cluster buying)",
        what: [
          "Insiders sell for many reasons (diversification, taxes, planned sales), but they usually buy for one: they think the shares are undervalued. Studies since the 1970s (Jaffe 1974, Seyhun 1986, Lakonishok & Lee 2001) found that stocks with insider purchases did better than average over the following 6 to 12 months, especially smaller companies.",
          "Several insiders buying at about the same time (cluster buying) is a stronger signal than one person buying, because it is less likely to be a personal decision. Purchases by the CEO or CFO are listed separately on the tab.",
        ],
        read: ["Most large companies have no insider purchases most of the time, so 'No insider purchases' is the usual bucket. Look at the backtest's verdict and the number of days in each bucket before trusting a reading."],
        pitfalls: ["A cluster can be a show of confidence after bad news (insiders 'buying the dip' to calm the market). It is a hint, not a guarantee."],
      },
      {
        id: "insider-net",
        title: "Insider net trading",
        tagline: "Insiders who bought minus insiders who sold over the last 6 months.",
        formula: "Value = distinct buyers − distinct sellers, filings of the last 182 days\nBuckets: broad selling (≤ −3) · some net selling · balanced or none · net buying",
        what: [
          "A broader view of insider sentiment that also counts sales. Many executives sell regularly under pre-arranged trading plans (Rule 10b5-1), so selling carries much less information than buying. The signal mainly distinguishes broad selling by many insiders from quiet periods.",
        ],
        pitfalls: ["Large grants of shares make routine selling more common at some companies than others; compare a stock with its own history (which the backtest does), not with other stocks."],
      },
      {
        id: "dividend-yield",
        title: "Dividend yield",
        tagline: "Dividends paid over the last 12 months divided by today's price.",
        formula: "Yield = sum of dividends with ex-date in the last 365 days ÷ close\nBuckets: quintiles of the stock's own past yields",
        what: [
          "For a regular payer, the yield rises when the price falls and falls when the price rises, so it measures how cheap the stock is compared with its own history. The backtest splits the stock's past yields into five equal groups and checks, walk-forward, whether high-yield periods were followed by better returns.",
          "Dividends come from the price feed (Yahoo Finance, or Tiingo as a fallback), at no extra API cost. Amounts are per share, adjusted for later splits, in the same units as the price.",
        ],
        pitfalls: [
          "A very high yield often means the market expects a cut. Check the dividend trend next to it.",
          "Special one-off dividends inflate the yield for a year.",
          "Only tested for stocks that paid dividends almost all the time; for occasional payers the dividend trend signal is used instead.",
        ],
      },
      {
        id: "dividend-trend",
        title: "Dividend trend (raises, cuts, suspensions)",
        tagline: "Compares the latest dividend with the one paid about a year earlier.",
        formula: "Latest dividend ÷ the dividend about 365 days earlier (±60 days):\n< 0.95 cut · 0.95–1.02 held · > 1.02 raised\nNo dividend for 400+ days after paying: suspended (counted with cuts) · first payment after 400+ days without: initiated or resumed",
        what: [
          "Boards avoid cutting dividends, so a dividend change carries information about how management sees future earnings. Research found that prices tend to drift in the direction of dividend changes for months after the announcement (Michaely, Thaler & Womack 1995), with cuts and omissions the strongest.",
          "Comparing with the payment a year earlier, rather than the previous one, handles companies that pay a smaller interim and a larger final dividend (common in Europe).",
          "Each state counts from the ex-dividend date. Dividends are announced weeks earlier, so the information was public by then.",
        ],
        pitfalls: [
          "A special dividend can look like a raise and the next normal one like a cut.",
          "Most stocks change their dividend once a year at most, so there are few independent cases per stock.",
        ],
      },
      {
        id: "stock-splits",
        title: "Stock splits",
        tagline: "Whether the stock split (or reverse-split) its shares in the past year.",
        what: [
          "A split changes the number of shares, not the value of the company. Companies usually split after a strong rise, and some studies found a further drift up in the year after a split (Ikenberry, Rankine & Stice 1996), although later work found the effect much weaker. A reverse split (fewer, pricier shares) usually happens after a collapse in the share price, often to avoid delisting.",
          "The signal is on for 365 days after the split's effective date and is only tested for stocks that split in the analysed period.",
        ],
        pitfalls: ["Most stocks split at most once or twice in 20 years, so this test rests on very few events. Expect 'No evidence'."],
      },
      {
        id: "split-repair",
        title: "Split check of the price history",
        tagline: "Using the split dates to catch prices the data source forgot to adjust.",
        what: [
          "Adjusted prices should show no jump on a split date. Free data sources sometimes miss a recent split, so a 4-for-1 split appears as a 75% crash that would distort every statistic. For every known split the app checks the price change on the effective date: if it matches the split ratio almost exactly, all earlier prices are divided by the ratio. Repaired splits are marked on the Insiders & dividends tab.",
        ],
        pitfalls: ["Only splits the data source reports can be checked. A missing split with no split record still shows up as an extreme day in Past performance."],
      },
      {
        id: "index-membership-signal",
        title: "Index membership signal",
        tagline: "The months after a stock joins or leaves the S&P 500.",
        formula: "Categories: not in the index · added in the last 6 months · member · removed in the last 6 months",
        what: [
          "When a stock joins the S&P 500, index funds must buy it, and when it leaves they must sell. Prices used to jump on the announcement and partly reverse in the following months (the 'index effect'). The signal compares returns in the six months after an addition or removal with other periods.",
          "Dates are the effective dates from EODHD's membership history. Changes are announced about a week earlier, so the information was public by then.",
        ],
        pitfalls: ["A stock joins or leaves the index once or twice at most, so this is a test of one or two events. It is only added when the stock changed membership during the analysed period."],
      },
      {
        id: "corporate-signals",
        title: "These signals in the analysis",
        tagline: "How the insider, dividend, split and index signals are tested and combined.",
        what: [
          "They are bucket signals like RSI or momentum: walk-forward, refitted every 21 days, after costs, with Benjamini–Hochberg q-values across all tests and the same verdicts. They also enter the signal fusion behind the forecast cone and the screeners, where they get weight only if they added predictive value for that stock in the past.",
          "A signal is only added when it changes during the analysed period (for example, a stock that never paid a dividend gets no dividend signals), so the number of tests differs from stock to stock.",
        ],
        pitfalls: ["All of these are rare events for one stock. Their published track records come from studies across thousands of stocks; a single stock's backtest can only confirm or question that weakly."],
      },
    ],
  },

  /* ------------------------------------------------------------------ fundamentals */
  {
    id: "fundamentals-section",
    title: "Fundamentals & life cycle",
    intro:
      "Signals built from the financial statements (income statement, balance sheet and cash flow, from EODHD) instead of the price chart. Each company is placed in one of five life cycle phases, scored on value, quality, financial health and growth, and the scores are backtested like every other signal: per stock on the analysis page, and against sector peers in the screeners.",
    entries: [
      {
        id: "fundamentals-data",
        title: "Fundamental data and point-in-time care",
        tagline: "Quarterly statements from EODHD, used only from the day they were published.",
        what: [
          "The EODHD fundamentals endpoint returns every quarterly and yearly income statement, balance sheet and cash-flow statement, with the date each was filed. A request costs 10 API calls and is cached for a day, so a full S&P 500 screen uses about 5,000 of the plan's 100,000 daily calls.",
          "Point in time: a statement counts only from the first close after its filing date. When EODHD has no filing date, the app assumes the regulatory deadline (45 days after a quarter, 90 after a fiscal year). Flows such as revenue and cash flow are summed over the last 12 months (four quarters, or two half-years for companies that report semi-annually), so seasonality does not distort the numbers.",
          "Market value uses the share count from the latest known balance sheet times a split-adjusted price on each day. Stock splits are detected in both the share counts and the price series and removed, so a 4-for-1 split does not make a stock look four times cheaper.",
          "When the statements are in a different currency than the share price (typical for ADRs such as a Taiwanese company listed in New York), valuation ratios are skipped and the other pillars still work.",
        ],
        pitfalls: [
          "EODHD stores the latest version of each statement, so later restatements are mixed into history. This is a small look-ahead that no budget data source avoids.",
          "Banks and insurers have no gross profit or current ratio, so their scores rest on fewer metrics. Ranking within the sector keeps them comparable with each other.",
          "Crypto, ETFs and indices have no statements, so this tab is empty for them.",
        ],
      },
      {
        id: "life-cycle",
        title: "The five life cycle phases",
        tagline: "Start up, hyper growth, operating leverage, capital return and decline, classified from the numbers each quarter.",
        what: [
          "The same number means different things at different stages. A young company with no profit and a high P/E is not 'expensive' the way a mature utility with the same P/E would be, and a declining business with a low P/E is often a value trap. The phase tells the score which metrics matter.",
          "Each quarter the phase is re-classified with the statements known at that time, using the last 12 months: sales growth, operating profit and its change, the signs of operating, investing and financing cash flow, and how much cash went to dividends and buybacks. The rules are applied in this order:",
          "1. Decline: sales fell more than 10%, or sales fell and the operating margin shrank or operating cash flow turned negative.",
          "2. Start up: operating profit or operating cash flow is negative.",
          "3. Hyper growth: profitable and sales grew at least 20%.",
          "4. Capital return: profitable, and half or more of operating cash flow went to dividends and buybacks, or sales grew less than 5%.",
          "5. Operating leverage: everything else, i.e. profitable, growing 5–20% and reinvesting most of its cash. Margins typically expand in this phase because costs grow more slowly than sales.",
          "The approach follows Dickinson (2011), who showed that the sign pattern of the three cash flows sorts companies into life cycle stages with different profitability and future returns. The app adds sales growth, margin change and payouts so that the stages match the five phases investors commonly use.",
        ],
        read: [
          "The timeline on the Fundamentals & life cycle tab shows how a company moved through the phases. Moves are normal: the backtest re-classifies every quarter and never assumes that a company stays in one phase.",
          "Phases are a lens, not a verdict. A company can be a great investment in any phase if the price is right.",
        ],
        pitfalls: [
          "One bad quarter (a large write-off, a recession) can flip a mature company into 'Start up' or 'Decline' for a while. Look at the timeline, not just today's label.",
          "Thresholds such as 20% growth are conventions, not laws. Companies near a boundary can alternate between two phases.",
        ],
      },
      {
        id: "phase-startup",
        title: "Phase: Start up",
        tagline: "Losing money or burning cash while building the business.",
        what: ["Typically negative operating cash flow, heavy investment and money raised from investors (cash-flow signs − / − / +). Survival and traction matter most: the life-cycle score weights sales growth, gross profitability (unit economics), cash runway and the balance sheet, and values the company on sales because it has no earnings."],
        pitfalls: ["Start ups as a group have had poor average returns with a few huge winners. Cash runway below about two years often means dilution ahead."],
      },
      {
        id: "phase-hypergrowth",
        title: "Phase: Hyper growth",
        tagline: "Profitable or cash-generative, with sales growing 20% a year or more.",
        what: ["Cash-flow signs are usually + / − / + or + / − / −: the business funds part of its growth itself. The score weights sales growth, gross profitability and margin trend most, and valuation on sales to enterprise value."],
        pitfalls: ["High expectations are priced in, so a growth slowdown can hit the price hard even while the company still grows fast."],
      },
      {
        id: "phase-opleverage",
        title: "Phase: Operating leverage",
        tagline: "Growth is slowing but profits scale faster than sales.",
        what: ["Fixed costs are spread over more sales, so margins expand. The score weights margin change and profit growth most, followed by return on equity, sales growth and earnings and cash-flow yield."],
        pitfalls: ["Operating leverage works in reverse too: when sales stall, profits fall faster than sales."],
      },
      {
        id: "phase-capreturn",
        title: "Phase: Capital return",
        tagline: "Mature: slow growth, and a large share of cash returned to shareholders.",
        what: ["Cash-flow signs + / − / − (financing outflows are dividends, buybacks and debt repayment). This is where classic value investing works best, so the score weights free-cash-flow yield, earnings yield and shareholder yield, plus quality (return on equity, low accruals) and a solid balance sheet."],
        pitfalls: ["Buybacks financed with debt raise the shareholder yield but weaken the balance sheet; check debt / assets and interest cover."],
      },
      {
        id: "phase-decline",
        title: "Phase: Decline",
        tagline: "Sales shrinking, with margins or cash flow deteriorating.",
        what: ["Cheap-looking stocks in decline are the classic value trap. The score therefore puts the balance sheet first (debt / assets, interest cover, current ratio), then free-cash-flow yield and book value, and rewards stabilising margins."],
        pitfalls: ["Turnarounds exist, but most declining companies keep declining for a while. A low P/E alone is not a reason to buy."],
      },
      {
        id: "cash-flow-patterns",
        title: "Cash-flow sign patterns",
        tagline: "Operating / investing / financing cash flow: + means cash comes in, − means cash goes out.",
        what: [
          "Dickinson's (2011) mapping: − / − / + introduction (start up), + / − / + growth, + / − / − maturity, and the remaining patterns shake-out or decline (for example − / + / ± when a company sells assets to survive).",
          "Operating: cash from the business itself. Investing: capex and acquisitions (usually negative) or asset sales (positive). Financing: new shares and loans (positive) or dividends, buybacks and repayments (negative).",
        ],
      },
      {
        id: "fundamental-metrics",
        title: "The fundamental metrics",
        tagline: "Sixteen ratios in four pillars, all from 12-month figures and the latest balance sheet.",
        what: [
          "Value: earnings yield (1 / P/E), book to market (1 / P/B), free-cash-flow yield, sales to enterprise value, shareholder yield (dividends plus net buybacks over market value).",
          "Quality: return on equity, gross profit / assets, operating margin, margin change over a year, accruals (profits not backed by cash; lower is better).",
          "Financial health: debt / assets (lower is better), interest cover, current ratio, cash runway (years of cash at the current burn; 10 when free cash flow is positive).",
          "Growth: revenue growth and net income growth over a year.",
          "Each metric is turned into a percentile (0 = worst, 100 = best, already flipped where lower is better). A pillar score is the average of its metrics' percentiles; missing metrics are skipped.",
        ],
        pitfalls: ["Extreme values are capped (for example interest cover at 100×) so one odd quarter cannot dominate. Percentiles also make the scores robust to outliers."],
      },
      {
        id: "pillar-value",
        title: "Value pillar",
        tagline: "Is the stock cheap relative to what the company earns, owns and pays out?",
        what: ["Value is the oldest documented factor (Graham & Dodd; Fama & French 1992): cheap stocks have on average outperformed expensive ones over long periods, though with long dry spells such as 2007–2020. Cash-flow-based measures have held up better than book value."],
        pitfalls: ["Cheap is often cheap for a reason. Combine value with quality and health to avoid value traps."],
      },
      {
        id: "pillar-quality",
        title: "Quality pillar",
        tagline: "Is it a profitable, efficient business with earnings backed by cash?",
        what: ["Gross profitability (Novy-Marx 2013), low accruals (Sloan 1996) and stable, high returns on capital (Asness, Frazzini & Pedersen, 'Quality minus junk') have all been linked to higher risk-adjusted returns. Margin change captures operating leverage."],
      },
      {
        id: "pillar-health",
        title: "Financial health pillar",
        tagline: "Can the company carry its debt and survive a bad year?",
        what: ["Highly indebted, financially distressed companies have historically delivered lower, not higher, returns (Campbell, Hilscher & Szilagyi 2008). The pillar matters most for start ups (runway) and declining companies (solvency)."],
      },
      {
        id: "pillar-growth",
        title: "Growth pillar",
        tagline: "How fast are sales and profits rising?",
        what: ["Past growth on its own is a weak predictor of returns, because the market usually prices it in. It matters most in the early phases, where it shows whether the business is gaining traction, and as a check that a cheap stock is not shrinking."],
      },
      {
        id: "sector-relative",
        title: "Sector-relative scores (screeners)",
        tagline: "Each stock is ranked against companies in the same sector, not against the whole market.",
        what: [
          "A software company and a utility have very different 'normal' margins, debt levels and valuations. Comparing each stock with its sector peers removes those structural differences, so a high score means 'good for its industry'.",
          "In the screeners, switch the view to Fundamentals & life cycle. On an index tab every stock is ranked within its GICS sector (sectors with fewer than 6 members in the index fall back to the whole index). On a sector tab all stocks are peers.",
          "The analysis page of a single stock compares the company with its own history instead, because sector peers need the whole sector's data. The Sector card there links to the matching sector screen.",
        ],
      },
      {
        id: "fund-score-plain",
        title: "Composite score (plain)",
        tagline: "Value, quality, health and growth weighted equally.",
        what: [
          "The plain composite averages the four pillar scores. In the screeners the pillars are sector percentiles; on the analysis page they are percentiles of the stock's own monthly history (is the business cheaper, more profitable or growing faster than usual for this company?).",
          "It is the benchmark the life-cycle version must beat.",
        ],
      },
      {
        id: "fund-score-lifecycle",
        title: "Composite score (life cycle aware)",
        tagline: "The same metric percentiles, weighted for the company's current phase.",
        what: [
          "Each phase has its own metric weights (shown in the metrics table on the Fundamentals & life cycle tab): growth, gross profitability and runway for start ups; growth and margins for hyper growth; margin expansion and profit growth for operating leverage; cash-flow yield, payouts and quality for capital return; balance sheet first for decline.",
          "Because the phase is re-classified every quarter, a company's weights change as it moves from one phase to the next. The backtest uses the phase known at each date, so moving between phases is part of the test, not a problem for it.",
        ],
        pitfalls: ["More choices (five weight sets) means more room to fit noise. That is why the app tests the life-cycle score against the plain one instead of assuming it is better."],
      },
      {
        id: "lifecycle-vs-plain",
        title: "Life cycle vs plain: which is better?",
        tagline: "A paired test of the monthly rank ICs of the two composites.",
        formula: "difference_m = rank IC(life cycle)_m − rank IC(plain)_m;  t = mean ÷ (std ÷ √(months ÷ overlap))",
        what: ["For each month both composites are scored on the same stocks, so their ICs can be compared month by month. A positive mean difference with p < 0.05 means the phase weighting added information in that universe and period; otherwise neither version is clearly better."],
        pitfalls: ["Results differ by index and period. A win in the Nasdaq 100 (full of growth companies) need not carry over to the EURO STOXX 50."],
      },
      {
        id: "fundamental-check",
        title: "Did the fundamental scores work? (factor check)",
        tagline: "Month-end rank IC and top-minus-bottom spread for each pillar and both composites.",
        what: [
          "At each month end every stock with statements is scored against its sector peers using only data published by then. The rank correlation between scores and the following h-day returns (rank IC) is averaged over all months. The top-minus-bottom column shows the average return gap between the best and worst fifth.",
          "p-values account for overlapping periods at longer horizons, and q-values correct for testing six scores at once (Benjamini–Hochberg).",
          "The table 'By life cycle phase' shows how each phase did relative to the whole universe and whether the life-cycle score ranked stocks well within the phase.",
        ],
        read: ["Fundamental factors work slowly: expect small ICs (0.02–0.05 is good) and the clearest results at the half-year horizon. One index over ten years is a small sample by academic standards."],
        pitfalls: ["Survivorship bias: the screen uses today's index members for the whole history. Companies that dropped out, often after declining, are missing, which flatters decline-phase and value results."],
      },
      {
        id: "fundamental-signals",
        title: "Fundamental signals on the analysis page",
        tagline: "Plain score, life-cycle score and the phase itself, tested on the stock's own history.",
        what: [
          "Three bucket signals: the plain composite and the life-cycle composite (quintiles of the score against the stock's own history) and the life cycle phase (one bucket per phase). They are walk-forward tested with costs like all signals, count in the multiple-testing correction, and enter the combined forecast cone if they helped in the past.",
          "They are only backtested when the statements cover the first year of the analysed window, so that they do not shorten the test period of every other signal. The tab still shows the phase and metrics otherwise.",
        ],
        pitfalls: ["For one stock, 20 years hold only about 80 quarterly reports and a handful of phase changes. Single-stock fundamental backtests are noisy; the cross-sectional check in the screeners is the stronger test."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 7 */
  {
    id: "volatility-section",
    title: "Volatility modelling (GARCH)",
    intro: "Volatility is far more predictable than direction. These tools tell you how big the next moves are likely to be, not which way.",
    entries: [
      {
        id: "garch",
        title: "GARCH(1,1) conditional volatility",
        tagline: "A model in which today's volatility depends on yesterday's shock and yesterday's volatility.",
        formula: "σ²_t = ω + α ε²_{t−1} + β σ²_{t−1}",
        what: [
          "GARCH stands for Generalised AutoRegressive Conditional Heteroskedasticity. It captures volatility clustering: calm days follow calm days, and turbulent days follow turbulent days. The model is fitted by maximum likelihood on the last ~6 years of daily returns.",
          "Current volatility is the model's forecast for tomorrow, annualised. The chart shows the model's estimate for each day.",
        ],
        read: ["When current volatility is well above long-run volatility, expect larger moves than usual and consider smaller positions. GARCH predicts that it will drift back toward the long-run level."],
        pitfalls: ["GARCH reacts to shocks after they happen; it cannot foresee a sudden jump such as an earnings surprise."],
      },
      {
        id: "garch-params",
        title: "GARCH parameters: ω, α, β, persistence and half-life",
        tagline: "What the fitted numbers mean.",
        what: [
          "α (alpha): how strongly volatility reacts to yesterday's surprise. Typical 0.05–0.15.",
          "β (beta): how much of yesterday's volatility carries over. Typical 0.80–0.95.",
          "Persistence α + β: how long volatility shocks last. Close to 1 (e.g. 0.98) means very persistent.",
          "Half-life: the number of days for half of a volatility shock to fade, ln(0.5) / ln(α + β).",
          "ω (omega): sets the long-run level together with α and β. μ: the average daily return.",
        ],
      },
      {
        id: "long-run-vol",
        title: "Long-run volatility",
        tagline: "The level GARCH volatility reverts to over time.",
        formula: "Long-run variance = ω / (1 − α − β)",
      },
      {
        id: "vol-percentile",
        title: "Volatility percentile",
        tagline: "Where today's volatility ranks within the stock's own history (0–100%).",
        read: ["90% means volatility has been lower than today on 90% of past days."],
      },
      {
        id: "expected-range",
        title: "Expected price range (68% and 95%)",
        tagline: "The band the price should stay within over the horizon most of the time, based on GARCH volatility.",
        formula: "σ_h = √(sum of forecast daily variances over h days);  range = P × exp(drift ± k × σ_h), k = 1 or 1.96",
        what: ["The ±1σ (68%) band is where the price should end up about two times out of three if returns were normal. The 95% band uses 1.96σ. The forecast accounts for volatility drifting back toward its long-run level over the horizon. At long horizons (12 weeks, half a year) the forecast is dominated by the long-run level, so today's calm or turbulence matters less."],
        read: ["Useful for sizing positions and setting stops outside normal noise. A stop-loss inside the 68% range will be hit frequently by noise alone."],
        pitfalls: ["Fat tails: real returns land outside the 95% band more often than 5% of the time, especially around earnings."],
      },
      {
        id: "coverage",
        title: "Coverage test (are the ranges honest?)",
        tagline: "Out of sample, how often did the actual move stay inside the forecast band?",
        what: ["Walk-forward: GARCH is re-estimated every quarter on past data only. For non-overlapping h-day windows, the app checks whether the actual move was within ±1σ (target 68%) and ±1.96σ (target 95%). It compares this with a naive forecast based on the last 60 days' volatility. The correlation shows whether bigger forecasts went with bigger actual moves."],
        read: ["Coverage close to the targets means the ranges are well calibrated. Much lower coverage means the model underestimates risk. A positive correlation (often 0.2–0.5) confirms that volatility really is forecastable."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 8 */
  {
    id: "regime-section",
    title: "Regimes (Hidden Markov Model)",
    intro: "More on the HMM outputs shown in the Regimes tab. The model itself is described under Directional signals.",
    entries: [
      {
        id: "transition-matrix",
        title: "Transition probabilities",
        tagline: "The chance of moving from one regime to the other from one day to the next.",
        what: ["Read each row: \"from Calm, there is a 98.5% chance of staying Calm tomorrow and 1.5% of switching to Turbulent\". Forecasts of P(turbulent) at each horizon are obtained by applying these probabilities repeatedly."],
        read: ["Over longer horizons the forecast drifts toward the long-run share of time spent in each regime."],
      },
      {
        id: "regime-duration",
        title: "Expected regime duration",
        tagline: "How long a regime typically lasts once entered.",
        formula: "Expected duration = 1 / (1 − probability of staying)",
      },
      {
        id: "smoothed-vs-filtered",
        title: "Smoothed vs walk-forward probabilities",
        tagline: "Hindsight versus real time.",
        what: [
          "Smoothed probabilities use the entire history, including days after the one being classified. They give clean, sharp regime boundaries but could never have been known at the time.",
          "Walk-forward probabilities use only data up to each day, and parameters estimated from past data only. They are noisier and switch later. These are what the backtest uses.",
        ],
        pitfalls: ["Never judge a regime model by the smoothed chart. It always looks impressive."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 9 */
  {
    id: "seasonality-section",
    title: "Seasonality and calendar effects",
    intro: "Recurring patterns tied to the calendar. Historically documented, but generally weak, unstable and prone to false discovery.",
    entries: [
      {
        id: "day-of-week",
        title: "Day-of-week effect",
        tagline: "Average daily return for each weekday.",
        what: ["Historically, US stocks had weaker Mondays (the \"weekend effect\"). This largely disappeared after it was published in the 1980s. The t-statistic compares each day with all other days."],
        pitfalls: ["Five weekdays means five tests. Effects of a few basis points per day are swamped by costs."],
      },
      {
        id: "month-of-year",
        title: "Month-of-year effect",
        tagline: "Average return for each calendar month.",
        what: ["Calculated from month-end to month-end prices. Famous examples: the January effect (small caps), \"Sell in May and go away\" (weaker May–October), and the weak September."],
        pitfalls: ["About 20 observations per month over 20 years: the averages are dominated by a few extreme months (e.g. October 2008, March 2020)."],
      },
      {
        id: "turn-of-month",
        title: "Turn-of-the-month effect",
        tagline: "Stocks have historically done better around the change of the month.",
        what: ["Defined here as the last trading day of a month plus the first three trading days of the next. A common explanation is the timing of salary payments and fund inflows."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 10 */
  {
    id: "ml-section",
    title: "Machine learning metrics",
    intro: "How to judge the logistic regression's predictions. All are measured out of sample.",
    entries: [
      {
        id: "accuracy",
        title: "Accuracy vs always-up accuracy",
        tagline: "How often the model's call (above or below 50%) was right, compared with always predicting \"up\".",
        read: ["If the stock rose 56% of the time, a model that always says \"up\" scores 56%. A model needs to beat that, not 50%."],
      },
      {
        id: "auc",
        title: "AUC (area under the ROC curve)",
        tagline: "How well the model ranks up-moves above down-moves, from 0 to 1.",
        what: ["AUC is the probability that a randomly chosen day that went up got a higher predicted probability than a randomly chosen day that went down. It ignores the overall level of the probabilities."],
        read: ["0.5 = no skill (coin flip). 0.52–0.55 is typical of a weak but possibly real edge in stock returns. Above 0.6 for short horizons is extraordinary and should be double-checked."],
      },
      {
        id: "brier",
        title: "Brier score",
        tagline: "The average squared error of the probabilities. Lower is better.",
        formula: "Brier = mean((P(up) − outcome)²),  outcome = 1 if rose, else 0",
        what: ["The base-rate Brier is what you would get by always predicting the stock's historical up-rate known at the time. The model has skill only if its Brier score is lower."],
        read: ["Around 0.25 is what coin-flip-level predictions score. Improvements in stock prediction are usually in the third or fourth decimal place."],
      },
      {
        id: "calibration",
        title: "Calibration",
        tagline: "When the model says 60%, does the stock rise about 60% of the time?",
        read: ["Predictions are grouped by probability. A calibrated model shows actual frequencies close to the average prediction, rising from the lowest to the highest group. Overconfident models show actual frequencies flatter than the predictions."],
      },
      {
        id: "coefficients",
        title: "Feature weights",
        tagline: "How each standardised feature pushes the probability up or down.",
        what: ["Features are standardised (mean 0, standard deviation 1), so weights are comparable: a weight of 0.10 means a one-standard-deviation increase in the feature raises the log-odds of a rise by 0.10, holding the other features fixed. The displayed weights come from a model fitted on all history."],
        pitfalls: ["Correlated features share credit unpredictably. Weights can flip sign between horizons or over time without the predictions changing much."],
      },
    ],
  },

  /* ------------------------------------------------------------------ 11 */
  {
    id: "glossary-section",
    title: "Glossary",
    intro: "Short definitions of other terms used in the app.",
    entries: [
      { id: "basis-point", title: "Basis point (bp)", tagline: "One hundredth of a percent: 1 bp = 0.01%, 100 bps = 1%." },
      { id: "annualise", title: "Annualise", tagline: "Scale a daily figure to a yearly one: returns × 252, volatility × √252 (approximately)." },
      { id: "log-return", title: "Log return", tagline: "ln(P_t / P_{t−1}). Close to the simple return for small moves, and adds up neatly over time. Used inside the AR, HMM and variance ratio calculations." },
      { id: "standard-deviation", title: "Standard deviation (σ)", tagline: "The typical distance of observations from their average. About 68% of a normal distribution lies within ±1σ and 95% within ±1.96σ." },
      { id: "quintile", title: "Quintile", tagline: "One of five equal-sized groups after sorting values from lowest (Q1) to highest (Q5)." },
      { id: "effective-sample", title: "Effective sample size", tagline: "The number of truly independent observations. Overlapping h-day returns starting every day contain only about n / h independent pieces of information." },
      { id: "stationarity", title: "Stationarity", tagline: "A series whose statistical properties don't change over time. Prices are not stationary; returns are closer. Most models here assume returns are roughly stationary, which is only approximately true." },
      { id: "regularisation", title: "Regularisation", tagline: "A penalty on large model weights that trades a little in-sample fit for better out-of-sample stability." },
      { id: "efficient-market", title: "Efficient market hypothesis", tagline: "The idea that prices already reflect available information, so predictable patterns are quickly arbitraged away. Markets are not perfectly efficient, but liquid US large caps come close at short horizons." },
    ],
  },
];

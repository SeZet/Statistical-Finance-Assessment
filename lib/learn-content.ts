// Content of the beginner course on the Learn page (/learn).
// Inline formatting in text: **bold** and [label](href). Guide links use /guide#<entry id>.

export type DemoKind = "random-walks" | "price-range" | "multiple-testing" | "diversification" | "drawdown" | "survivorship";

export type Block =
  | { t: "p"; text: string }
  | { t: "list"; items: string[] }
  | { t: "key"; text: string }
  | { t: "example"; title: string; text: string[] }
  | { t: "demo"; kind: DemoKind }
  | { t: "try"; steps: string[]; link?: { href: string; label: string } }
  | { t: "quiz"; q: string; options: string[]; answer: number; explain: string };

export interface Lesson {
  id: string;
  title: string;
  /** one-line promise shown in the lesson list */
  summary: string;
  minutes: number;
  blocks: Block[];
  /** help-guide entry ids for further reading */
  deeper?: string[];
}

export interface Part {
  id: string;
  title: string;
  intro: string;
  lessons: Lesson[];
}

export const COURSE: Part[] = [
  /* ================================================================ Part 1 */
  {
    id: "basics",
    title: "Part 1 · The basics of quantitative finance",
    intro: "No maths background needed. These lessons explain the handful of ideas that everything in the tool is built on.",
    lessons: [
      {
        id: "what-is-quant",
        title: "What quantitative finance is (and what this tool can do)",
        summary: "Thinking in probabilities instead of predictions.",
        minutes: 4,
        blocks: [
          { t: "p", text: "Quantitative finance means looking at markets with numbers and statistics instead of stories and gut feeling. Instead of asking \"Will Apple go up?\", a quant asks: **\"In situations like today's, how often did the price rise, by how much, and how sure can we be that this was not luck?\"**" },
          { t: "p", text: "This tool does exactly that for any stock, index or portfolio. It looks at up to 20 years of daily prices, measures how the stock behaved, tests dozens of well-known trading signals on that history, and draws a range of where the price could plausibly be in 2 weeks to half a year." },
          { t: "key", text: "Nobody can predict a single stock's price. What statistics can do is describe the **range of likely outcomes** and occasionally find a **small, tested tilt** in the odds. That is what the tool shows you." },
          { t: "p", text: "Throughout the app you will see three kinds of information:" },
          {
            t: "list",
            items: [
              "**Description**: what happened in the past (returns, volatility, drawdowns). This is reliable.",
              "**Risk estimates**: how far the price typically moves (volatility models, forecast ranges). These are fairly reliable.",
              "**Directional signals**: hints about up or down. These are weak, and the tool tests each one honestly before it gives it any weight.",
            ],
          },
          { t: "p", text: "Most of the time the honest answer to \"which way?\" is \"we can't tell\", and the tool will say so. That is a feature, not a bug: it protects you from acting on noise." },
          {
            t: "quiz",
            q: "Which question is the tool built to answer?",
            options: ["What will the price of this stock be in 4 weeks?", "What range of prices is plausible in 4 weeks, and is there tested evidence that the odds lean one way?", "Which stock will double this year?"],
            answer: 1,
            explain: "The tool describes ranges and tests whether any signal has shifted the odds in the past. It never gives a single price prediction, because that would be false precision.",
          },
        ],
        deeper: ["honesty", "random-walk"],
      },
      {
        id: "returns-risk",
        title: "Returns, compounding and risk",
        summary: "Return, CAGR, volatility and drawdown in plain words.",
        minutes: 6,
        blocks: [
          { t: "p", text: "A **return** is the percentage change in value. A stock bought at $100 and sold at $110 returned +10%. The tool uses prices adjusted for dividends and splits, so returns include dividends." },
          { t: "p", text: "Returns compound: +10% and then +10% is +21%, not +20%. That is why multi-year performance is quoted as **CAGR** (compound annual growth rate), the steady yearly return that would have produced the same end result." },
          { t: "p", text: "**Volatility** is how much the returns jump around, measured as the standard deviation of returns and quoted per year. A typical large US stock has a volatility of 20–35% a year, a broad index around 15–20%, and a speculative small cap can exceed 60%." },
          { t: "p", text: "A **drawdown** is the fall from the highest value so far. The maximum drawdown is the worst such fall in the history. It is the number that tells you how painful holding the stock has been." },
          { t: "demo", kind: "drawdown" },
          { t: "key", text: "Losses hurt more than equal gains help. A −50% drawdown needs a +100% gain just to get back to the start. That is why risk matters as much as return." },
          { t: "p", text: "**Risk-adjusted return** puts the two together. The **Sharpe ratio** divides the return above cash by the volatility. A Sharpe of 0.5 is decent for a single stock, 1.0 is very good over long periods, and anything above 2 over many years is rare and worth questioning." },
          {
            t: "example",
            title: "Example",
            text: ["Stock A: CAGR 12%, volatility 20%, max drawdown −30%.", "Stock B: CAGR 15%, volatility 55%, max drawdown −75%.", "B made more on paper, but an investor in B had to sit through losing three quarters of the money. Most people sell long before the recovery. A is the better holding for most people."],
          },
          {
            t: "try",
            steps: ["Open the Analyser with Apple.", "Go to the **Past performance** tab.", "Find CAGR, volatility, Sharpe and max drawdown, and compare them with the S&P 500 (SPY) row shown next to them."],
            link: { href: "/?t=AAPL", label: "Open AAPL in the Analyser" },
          },
          {
            t: "quiz",
            q: "A stock falls 40%. Roughly what gain does it need to get back to its old price?",
            options: ["+40%", "+67%", "+100%"],
            answer: 1,
            explain: "From 60 you need +40 to reach 100, which is 40 / 60 ≈ +67%. Losses need larger gains to recover.",
          },
        ],
        deeper: ["cagr", "volatility", "sharpe", "max-drawdown", "adjusted-prices"],
      },
      {
        id: "randomness",
        title: "Randomness: why charts fool us",
        summary: "Random walks, base rates, and why patterns appear in pure noise.",
        minutes: 6,
        blocks: [
          { t: "p", text: "Over days and weeks, stock prices behave a lot like a **random walk**: each day's move is close to a coin flip, plus a small upward drift over the long run. News is unpredictable, and any obvious pattern gets traded away by others." },
          { t: "p", text: "The charts below are **pure randomness**: every line is a coin-flip price path with zero expected return and a volatility like a normal stock. Press the button a few times." },
          { t: "demo", kind: "random-walks" },
          { t: "p", text: "You will see \"uptrends\", \"crashes\", \"support levels\" and \"breakouts\". None of them mean anything, because the next step is always a fresh coin flip. Real charts contain just as much of this noise, which is why the tool never draws conclusions from a chart's shape." },
          { t: "key", text: "The **base rate** is your starting point. If a stock rose in 56% of all past 4-week windows, then \"56% chance of a rise\" is the honest forecast unless a signal has proven it can do better." },
          { t: "p", text: "Most stocks have a base rate between 52% and 60% for short horizons, simply because markets drift up over time. So \"this stock rises 55% of the time\" is not a signal. It is the normal state of affairs." },
          {
            t: "try",
            steps: ["Open the synthetic DEMO ticker, which is generated by a random process like the one above.", "Look at the Overview and the Signals tab.", "Notice that some signals still \"lean\" up or down. That is what noise looks like in this tool. A good check is that they rarely pass the backtest."],
            link: { href: "/?t=DEMO", label: "Open the DEMO ticker" },
          },
          {
            t: "quiz",
            q: "A random-walk chart shows five straight weeks of gains. What is the chance the next week is up?",
            options: ["Higher than usual, because there is momentum", "Lower than usual, because it is due for a fall", "The same as any other week"],
            answer: 2,
            explain: "In a random walk the past says nothing about the next step. Real stocks are close to this at short horizons, which is why every claimed pattern has to be tested.",
          },
        ],
        deeper: ["random-walk", "base-rate", "efficient-market"],
      },
      {
        id: "ranges",
        title: "Probabilities and price ranges",
        summary: "How volatility turns into a range of plausible future prices.",
        minutes: 5,
        blocks: [
          { t: "p", text: "If you know a stock's volatility, you can estimate how far its price will typically move over a given time. Volatility grows with the **square root of time**: the range over 4 weeks is not 4 times the weekly range, but about 2 times (√4)." },
          { t: "p", text: "About **68%** of the time the price lands within ±1 standard deviation, and about **95%** of the time within ±2. Play with the numbers:" },
          { t: "demo", kind: "price-range" },
          { t: "key", text: "Even for a calm stock, the plausible range over a few months is wide. Any directional \"edge\" of 1–2% is small next to that range. The range is the main message." },
          { t: "p", text: "The tool estimates volatility with a **GARCH model**, which follows the fact that calm and turbulent periods come in clusters. After a market shock, the ranges widen, and in calm periods they shrink. It then checks how often the ranges actually held in the past (calibration), so you know whether to trust them." },
          {
            t: "quiz",
            q: "A stock at $100 has a 68% range of $92–$108 over 4 weeks. Roughly how often should it end up outside that range?",
            options: ["Almost never", "About 1 time in 3", "About 1 time in 20"],
            answer: 1,
            explain: "68% inside means 32%, about one time in three, outside. A 68% range is a typical outcome, not a safe boundary. Use the 90% or 95% range for risk limits.",
          },
        ],
        deeper: ["standard-deviation", "garch", "expected-range", "coverage"],
      },
      {
        id: "evidence",
        title: "Evidence: p-values and the multiple-testing trap",
        summary: "How to tell a real pattern from luck.",
        minutes: 7,
        blocks: [
          { t: "p", text: "Suppose a signal says \"buy when the RSI is below 30\", and in the past the stock did better after such days. Was it a real effect or luck? A **p-value** answers: **if the signal were useless, how likely would a result at least this good be by pure chance?** By convention, p < 0.05 (less than 5%) counts as \"significant\"." },
          { t: "p", text: "The trap: if you test many useless signals, about 5% of them will pass p < 0.05 by luck alone. Test 60 signals and you expect 3 false discoveries. Try it below, where every signal is a pure coin flip:" },
          { t: "demo", kind: "multiple-testing" },
          { t: "p", text: "The fix is a **multiple-testing correction**. The tool uses the Benjamini-Hochberg method, which turns p-values into **q-values** that account for how many tests were run. A signal with q < 0.05 is much more trustworthy than one with only p < 0.05." },
          { t: "key", text: "One green result among many tests is expected even when nothing works. Look for signals that pass **after** the correction, make economic sense, and agree with other evidence." },
          {
            t: "p",
            text: "The same applies to you: if you keep changing settings or tickers until something looks good, you are running hidden tests that no correction can see. Decide what you are looking for before you look.",
          },
          {
            t: "quiz",
            q: "You test 100 signals that are all useless. About how many will show p < 0.05?",
            options: ["0", "About 5", "About 50"],
            answer: 1,
            explain: "5% of 100 is 5. That is exactly what p < 0.05 means: a 5% false-alarm rate per test.",
          },
        ],
        deeper: ["p-value", "q-value", "multiple-testing", "t-stat"],
      },
      {
        id: "backtesting",
        title: "Backtesting the honest way",
        summary: "Walk-forward tests, trading costs and the buy-and-hold benchmark.",
        minutes: 6,
        blocks: [
          { t: "p", text: "A **backtest** simulates trading a rule on past data. It is easy to fool yourself, so the tool follows strict rules:" },
          {
            t: "list",
            items: [
              "**Walk-forward**: every decision uses only data that was available on that day. The thresholds of a signal are learned on the past and applied to the following period, never on the same data.",
              "**No look-ahead**: a signal computed from today's close is traded at the next opportunity, not at today's close.",
              "**Trading costs**: every trade pays a cost, because real trading does.",
              "**Benchmark**: the strategy is compared with simply buying and holding the stock. Beating cash is easy in a rising market. Beating buy-and-hold is the real test.",
            ],
          },
          { t: "p", text: "The result is summarised in a **verdict**: Evidence of edge, Weak evidence, or No evidence. \"No evidence\" is by far the most common verdict, and it is useful because it stops you from trading on noise." },
          { t: "key", text: "A real edge produces a steady out-performance over many years in the equity curve, not one lucky period. Always click a signal row and look at the curve." },
          { t: "p", text: "**Overfitting** is the biggest danger: a rule with many tuned settings can match the past perfectly and fail in the future. The tool's signals use few, standard settings for this reason." },
          {
            t: "quiz",
            q: "A strategy earned 9% a year in a backtest while buy-and-hold earned 12%. What does that tell you?",
            options: ["The strategy works, because 9% is a good return", "The strategy added nothing: you would have done better just holding the stock", "You should use more leverage"],
            answer: 1,
            explain: "The comparison that matters is against buy-and-hold. A strategy that is in the market only part of the time can still earn a positive return while losing to simply holding.",
          },
        ],
        deeper: ["walk-forward", "lookahead", "costs", "overfitting", "verdict", "buy-and-hold"],
      },
      {
        id: "survivorship",
        title: "Survivorship bias: the stocks you don't see",
        summary: "Why testing on today's index members makes the past look too good.",
        minutes: 5,
        blocks: [
          { t: "p", text: "**Survivorship bias** means drawing conclusions only from the things that survived. In investing it happens whenever you test a strategy on the companies that are in an index **today** and run the test over the past 10 or 20 years." },
          { t: "p", text: "Today's S&P 500 is a list of winners. Companies that shrank, went bankrupt or were taken over were dropped along the way and are missing from the list, while companies that grew strongly were added. A test that \"picks\" from today's list ten years ago is choosing from a list that already excludes the losers. No real investor could have done that." },
          { t: "demo", kind: "survivorship" },
          { t: "key", text: "If a test only uses stocks that are still around today, its past returns are too high. The fix is **point-in-time** data: on every past date, use only the stocks that were really in the index on that date." },
          { t: "p", text: "The tool does this for the S&P 500 using the index's full membership history. The screener re-runs its \"Did this ranking work?\" check with the members at each date, including companies that later left, and shows how much today's list flatters the result." },
          {
            t: "list",
            items: [
              "It matters most for strategies that **pick stocks from a list**: screeners, rankings, \"buy the cheapest 10%\".",
              "It also affects **value and fundamental signals**: the cheap-looking companies that later collapsed are exactly the ones missing from today's list.",
              "It matters less for analysing **one stock you already hold**, because you are not choosing between stocks.",
            ],
          },
          { t: "p", text: "Even point-in-time tests are not perfect. Companies that went bankrupt or were bought often have no price history left in free data sources, so a few of the worst cases are still missing. The tool counts them and tells you." },
          {
            t: "quiz",
            q: "A strategy picked the 20 cheapest stocks from today's S&P 500 every month since 2014 and beat the index by 4% a year. Why should you be suspicious?",
            options: [
              "Because cheap stocks never do well",
              "Because the test never saw the cheap stocks that later went bankrupt or left the index, so it skipped the worst picks",
              "Because 4% is too small to matter",
            ],
            answer: 1,
            explain: "Cheap stocks are often cheap for a reason. The ones that collapsed were removed from the index and are missing from today's list, so the test avoided them with hindsight.",
          },
        ],
        deeper: ["survivorship", "point-in-time-members", "survivorship-check"],
      },
    ],
  },

  /* ================================================================ Part 2 */
  {
    id: "using",
    title: "Part 2 · Using the tool step by step",
    intro: "A guided tour of every page, with what to look at first and how to read it.",
    lessons: [
      {
        id: "analyser-overview",
        title: "Analysing a stock: the Overview",
        summary: "Search, the summary, horizon cards and the forecast cone.",
        minutes: 8,
        blocks: [
          { t: "p", text: "Start on the **Analyser** page. Type a ticker (AAPL) or a company name (Apple) into the search box and pick a suggestion. European stocks use their exchange suffix (for example SAP.DE or ASML.AS)." },
          { t: "p", text: "The **Overview** tab shows the forecast cone at the top: the price history, followed by a widening band of plausible future prices." },
          {
            t: "list",
            items: [
              "The **solid blue line** is the median forecast, the middle of the outcomes.",
              "The **dark band** is the 50% range and the **light band** the 90% range.",
              "The **dashed orange line** is what the stock's normal drift alone would give. The gap between blue and orange is the combined tilt from all signals.",
            ],
          },
          { t: "p", text: "Below the chart a table gives the numbers per horizon and a **skill** column. Skill tells you whether the combined signal actually predicted better or worse returns in the past for this stock and horizon. If it says **No skill**, read the cone as a pure risk range and ignore the tilt. That is the usual case for single stocks, and it is not a bug." },
          { t: "p", text: "Further down, one **horizon card** per time frame (2, 4, 6, 12 weeks and half a year) summarises the base rate, the machine learning probability, the typical range and how many tested signals lean up or down." },
          { t: "p", text: "Right below the top note, the **Summary and outlook** card puts everything into words: the current trend and volatility, the return range the cone expects, the company's fundamentals, earnings and insider activity, and a verdict badge on whether trading the stock looks sensible. It is generated by fixed rules from the numbers on the page (see [how the verdict is made](/guide#outlook)) and is not financial advice." },
          { t: "p", text: "The verdict only counts **tested** evidence: signals with the verdict \"Evidence of edge\" that are active today, and horizons where the cone has shown skill. With neither, it says **No tested edge**, which is the usual result for single stocks. Warnings such as high volatility or results due within two weeks are listed separately, because they matter whichever way the price goes." },
          { t: "key", text: "Read the Overview in this order: summary (the big picture) → width of the cone (risk) → skill column (can the tilt be trusted?) → horizon cards (do supported signals agree?)." },
          {
            t: "try",
            steps: ["Open Microsoft in the Analyser.", "How wide is the 90% band at half a year, in percent?", "Does the skill column show skill for any horizon? If not, what should you conclude?"],
            link: { href: "/?t=MSFT", label: "Open MSFT in the Analyser" },
          },
          {
            t: "quiz",
            q: "The cone's median is 2% above the no-signal line, but the skill column says No skill. How should you read it?",
            options: ["As a 2% bullish forecast", "As a risk range; the 2% tilt has not proven useful for this stock", "As a sell signal"],
            answer: 1,
            explain: "Without demonstrated skill, the tilt is no better than noise. The width of the cone is still useful for judging risk.",
          },
          {
            t: "quiz",
            q: "The summary says \"No tested edge\" for a stock you own. What does that mean?",
            options: ["Sell it", "There is no statistical support for timing trades in it now; its long-run behaviour is the best guide", "It will go down"],
            answer: 1,
            explain: "\"No tested edge\" is not a sell signal. It says that none of the tested signals give a reason to expect better or worse than usual, so short-term trading would be betting on noise.",
          },
        ],
        deeper: ["outlook", "fan-chart", "fan-skill", "horizon-summary", "workflow"],
      },
      {
        id: "analyser-signals",
        title: "Signals & backtests",
        summary: "What the signals are and how to read the verdict table.",
        minutes: 8,
        blocks: [
          { t: "p", text: "The **Signals & backtests** tab lists every signal for the chosen horizon. They fall into a few families, each based on a well-researched idea:" },
          {
            t: "list",
            items: [
              "**Mean reversion** (RSI, z-score, Bollinger bands, short-term reversal): after a sharp move, prices sometimes partly snap back.",
              "**Momentum and trend** (12-month momentum, 200-day trend): stocks that have risen tend to keep rising for a while.",
              "**Volatility and regimes** (GARCH, hidden Markov model): calm and turbulent markets behave differently.",
              "**Time series models** (ARIMA): small leftovers of predictability in recent returns.",
              "**Calendar** (month of the year): seasonal patterns, usually weak.",
              "**Earnings** (surprises, reactions and analyst revisions, if available): prices often keep drifting after news.",
              "**Machine learning**: a model that combines many inputs at once.",
            ],
          },
          { t: "p", text: "For each signal the table shows today's reading, which way it currently **leans**, and the walk-forward backtest result with a **verdict**. Read from the right: check the verdict first, then the strategy against buy-and-hold, then the q-value." },
          { t: "p", text: "Click any row to open the detail: how the stock did after each range of signal values, and the equity curve of the strategy against buy-and-hold." },
          { t: "key", text: "A lean without a supported verdict is just a description of today. Only signals with **Evidence of edge** (or at least Weak evidence) deserve your attention, and only if the equity curve shows steady out-performance." },
          {
            t: "try",
            steps: ["Open SPY (the S&P 500 ETF) in the Analyser and go to Signals & backtests.", "Switch between horizons. How many signals have any evidence at each one?", "Click the 12-month momentum row and look at its equity curve."],
            link: { href: "/?t=SPY", label: "Open SPY in the Analyser" },
          },
          {
            t: "quiz",
            q: "RSI is at 25 (\"oversold\") and leans up, but its verdict is No evidence. What should you do with it?",
            options: ["Buy, because oversold stocks bounce", "Treat it as a description only; it has not worked reliably for this stock", "Sell, because the signal failed"],
            answer: 1,
            explain: "The backtest says this signal did not beat chance for this stock. Its reading tells you the stock fell recently, nothing more.",
          },
        ],
        deeper: ["rsi", "momentum", "trend200", "lean", "verdict", "hit-rate", "buckets"],
      },
      {
        id: "analyser-risk",
        title: "Volatility, regimes and position size",
        summary: "Use the risk tabs to decide how much to hold, not whether to hold.",
        minutes: 6,
        blocks: [
          { t: "p", text: "The **Volatility (GARCH)** tab shows how volatile the stock is today compared with its own history, and the expected price range per horizon. The **Regimes (HMM)** tab estimates whether the stock is in a calm or turbulent phase. **Seasonality** shows day-of-week and month-of-year averages, which are mostly noise." },
          { t: "p", text: "These tabs are most useful for **position sizing**, which matters more for your results than any signal. A simple rule many professionals use: decide how much of your account you are willing to lose on one idea, then size the position so a normal bad outcome stays within that." },
          {
            t: "example",
            title: "Example: sizing with the 90% range",
            text: [
              "Account €20,000. You accept losing at most 1% (€200) on one idea over the next 4 weeks.",
              "The tool's 90% range for the stock over 4 weeks reaches −12% on the downside.",
              "Position size ≈ €200 / 12% ≈ €1,670. A more volatile stock with −24% gets half that.",
            ],
          },
          { t: "key", text: "Volatile stocks deserve smaller positions. When the GARCH volatility is unusually high, ranges widen and the same position carries more risk." },
          {
            t: "try",
            steps: ["Open Tesla, a volatile stock, and look at the Volatility tab.", "Compare its expected 4-week range with that of SPY.", "Using the example above, how much smaller should a Tesla position be than an SPY position for the same risk?"],
            link: { href: "/?t=TSLA", label: "Open TSLA in the Analyser" },
          },
          {
            t: "quiz",
            q: "Stock X has twice the volatility of stock Y. For the same risk, how should the positions compare?",
            options: ["Same size", "X roughly half the size of Y", "X twice the size of Y"],
            answer: 1,
            explain: "Risk scales with position size times volatility, so halving the size of the more volatile stock keeps the risk about equal.",
          },
        ],
        deeper: ["garch", "vol-percentile", "hmm", "expected-range", "day-of-week"],
      },
      {
        id: "analyser-earnings",
        title: "Earnings and analysts",
        summary: "Earnings surprises, price reactions and estimate revisions.",
        minutes: 5,
        blocks: [
          { t: "p", text: "Companies report earnings every quarter. Analysts estimate the result in advance, and the difference is the **earnings surprise**. Research has found for decades that prices often keep drifting in the direction of a surprise for weeks afterwards (post-earnings announcement drift)." },
          { t: "p", text: "The **Earnings & analysts** tab shows past reports with their surprises and the price reaction, the next report date, and how analysts' estimates have changed recently. These feed three signals that are backtested like all the others." },
          { t: "key", text: "Around an earnings date the price can jump far outside the usual range. Check the next report date before acting, and expect ranges to be too narrow across it." },
          { t: "p", text: "Earnings data is only available for stocks the data provider covers. If the tab says no data is available, the other signals still work as usual." },
          {
            t: "quiz",
            q: "Why can the forecast cone be too narrow just before an earnings report?",
            options: ["Because the report can cause a jump much larger than a normal day's move", "Because analysts stop trading", "It cannot; the cone already includes earnings"],
            answer: 0,
            explain: "Earnings days produce some of the largest moves of the year, and a volatility model based on ordinary days can understate that risk.",
          },
        ],
        deeper: ["earnings-data", "pead", "earnings-reaction", "estimate-revisions"],
      },
      {
        id: "analyser-corporate",
        title: "Insiders, dividends and index changes",
        summary: "What company insiders, dividend decisions and index membership can tell you.",
        minutes: 6,
        blocks: [
          { t: "p", text: "Some of the best-informed people about a company are its own managers and directors. In the US they must report every purchase or sale of their company's shares to the SEC within two business days (**Form 4**). The **Insiders & dividends** tab lists these trades and turns them into two signals." },
          {
            t: "list",
            items: [
              "**Insider buying**: how many different insiders bought shares on the open market in the last 3 months. Insiders sell for many reasons (taxes, a new house, planned sales), but they usually buy for one: they think the shares are cheap. When three or more buy at about the same time it is called **cluster buying**, historically the strongest form of the signal.",
              "**Insider net trading**: insiders who bought minus insiders who sold in the last 6 months. Selling is much weaker evidence than buying, so expect this one to matter less.",
            ],
          },
          { t: "p", text: "A **dividend** is cash a company pays to its shareholders. Boards dislike cutting dividends, so a **raise** signals confidence and a **cut** often signals trouble. The tool tracks the **dividend yield** (dividends of the last 12 months ÷ price) and the **dividend trend** (latest dividend compared with the one a year earlier: raised, held, cut, suspended or initiated)." },
          { t: "p", text: "A **stock split** (for example 4-for-1) changes the number of shares but not the value of the company. Splits usually follow a strong rise, and some studies found prices kept drifting up afterwards. The tool also uses the split dates to check that the price history was adjusted correctly." },
          { t: "p", text: "Finally, **index membership**: when a stock joins the S&P 500, index funds must buy it, and when it leaves they must sell. The signal looks at the months around such changes." },
          { t: "key", text: "These are rare events for a single stock: a few insider clusters, a handful of dividend changes, one or two splits in 20 years. The backtests therefore rest on few independent cases, and \"No evidence\" is the usual verdict. They become more useful across many stocks, which is what the screener's combined forecast does." },
          { t: "p", text: "Insider data comes from US filings, so European stocks have no insider signals. Dividends and splits come with the price data and cost nothing extra." },
          {
            t: "quiz",
            q: "Three directors and the CFO of a company each bought shares in the same month. What does the tool call this, and how should you treat it?",
            options: [
              "Cluster buying: a historically stronger insider signal, but check its backtest for this stock before relying on it",
              "Insider selling: a bearish sign",
              "Nothing: insider trades are illegal",
            ],
            answer: 0,
            explain: "Legal insider purchases by several people at once are cluster buying. It has a good track record in studies across many stocks, but for any one stock the evidence is thin, so look at the verdict.",
          },
        ],
        deeper: ["insider-data", "insider-buying", "insider-net", "dividend-yield", "dividend-trend", "stock-splits", "index-membership-signal"],
      },
      {
        id: "fundamentals",
        title: "Fundamentals: value, quality, health and growth",
        summary: "Judging the business behind the stock from its financial statements.",
        minutes: 7,
        blocks: [
          { t: "p", text: "Every other signal in the app looks at the price chart. **Fundamental signals** look at the company itself: its income statement (sales, profits), balance sheet (what it owns and owes) and cash-flow statement (where the cash came from and went). The app reads them quarterly from EODHD." },
          { t: "p", text: "The numbers are grouped into four **pillars**:" },
          {
            t: "list",
            items: [
              "**Value**: is the stock cheap relative to what the company earns, owns and pays out? Earnings yield (the inverse of the P/E), free-cash-flow yield, book to market, sales to enterprise value, shareholder yield.",
              "**Quality**: is it a good business? Return on equity, gross profit relative to assets, operating margin and its change, and accruals (profits that are not backed by cash).",
              "**Financial health**: can it carry its debt and survive a bad year? Debt to assets, interest cover, current ratio, cash runway.",
              "**Growth**: how fast are sales and profits rising?",
            ],
          },
          {
            t: "example",
            title: "Example: earnings yield",
            text: [
              "A company earns $5 billion a year and the stock market values it at $100 billion. Its earnings yield is 5 / 100 = 5%, which is a P/E of 20.",
              "If the share price halves, the earnings yield doubles to 10%. Cheaper stock, higher yield, better value score, as long as the earnings hold up.",
            ],
          },
          { t: "p", text: "A ratio on its own says little: a 10% margin is excellent for a supermarket and weak for a software company. So the app turns every metric into a **percentile**. In the screeners each stock is ranked against **its sector peers** (100 = best in its sector). On a stock's analysis page it is compared with **its own history** (100 = the best this company has looked)." },
          { t: "key", text: "Value and quality are among the best-documented effects in finance research, but they work slowly, over months and years, and can disappoint for long stretches. Look at the half-year horizon first." },
          { t: "p", text: "One detail matters a lot for honest backtests: a quarterly report is only used from the day it was **published**, often 4–6 weeks after the quarter ended. Using it earlier would be cheating with information nobody had yet." },
          {
            t: "quiz",
            q: "Stock A has a P/E of 10, stock B a P/E of 25. Which statement is correct?",
            options: [
              "A is always the better investment",
              "A has the higher earnings yield (10% vs 4%), but whether it is better depends on quality, debt and growth too",
              "B is cheaper because its P/E is higher",
            ],
            answer: 1,
            explain: "A lower P/E means a higher earnings yield, so A looks cheaper. Cheap stocks can be cheap for good reasons (falling sales, high debt), which is why the app combines value with the other pillars.",
          },
        ],
        deeper: ["fundamentals-data", "fundamental-metrics", "pillar-value", "pillar-quality", "pillar-health", "pillar-growth"],
      },
      {
        id: "life-cycle",
        title: "The company life cycle: five phases",
        summary: "Why the same P/E means different things for a start up and a mature company.",
        minutes: 8,
        blocks: [
          { t: "p", text: "Companies go through a life cycle, and what makes them a good investment changes along the way. The app sorts every company into one of five phases, re-checked every quarter with the numbers known at that time:" },
          {
            t: "list",
            items: [
              "**Start up**: losing money or burning cash while building the business. What matters: sales growth, gross margins and how long the cash lasts.",
              "**Hyper growth**: profitable or cash-generative, with sales growing 20% a year or more. What matters: keeping growth up with healthy margins, at a price that is not absurd relative to sales.",
              "**Operating leverage**: growth slows to 5–20%, but profits rise faster than sales because costs grow more slowly. What matters: expanding margins and profit growth.",
              "**Capital return**: mature, slow growth, and half or more of the cash goes back to shareholders as dividends and buybacks. What matters: free-cash-flow yield, payouts and quality. This is where classic value investing works best.",
              "**Decline**: sales shrinking, with margins or cash flow deteriorating. What matters: the balance sheet. A low P/E here is often a value trap.",
            ],
          },
          { t: "p", text: "The classification uses sales growth, operating profit and its trend, payouts, and the signs of the three cash flows (operating / investing / financing). A start up typically shows − / − / +: the business burns cash, invests, and raises money. A mature company shows + / − / −: the business makes cash, invests some, and pays the rest out." },
          {
            t: "example",
            title: "Example: the same P/E, two phases",
            text: [
              "A fast-growing software company and a slow-growing utility both trade at a P/E of 30.",
              "For the software company, sales growing 35% a year can justify that price, so the life-cycle score looks mostly at growth and margins. For the utility, a P/E of 30 is expensive, and the score looks mostly at cash-flow yield, payouts and debt.",
            ],
          },
          { t: "p", text: "The app builds two versions of the fundamental score. The **plain** score weights value, quality, health and growth equally for every company. The **life-cycle** score uses the weights of the company's current phase. When a company moves from one phase to the next, its weights move with it; the backtest re-scores every stock at each date, so phase changes are part of the test." },
          { t: "key", text: "A smarter-sounding score is not automatically better. More choices give more room to fit noise. The screener tests both versions on the same stocks and months and shows whether the life-cycle version actually ranked future winners better." },
          {
            t: "try",
            steps: [
              "Open a stock (for example MSFT or KO) and go to the **Fundamentals & life cycle** tab. Look at the phase timeline: has the company changed phase over the years?",
              "In the Screeners, open the Nasdaq 100, switch **View** to Fundamentals & life cycle and wait for the check to finish.",
              "Compare the rank IC of Composite (plain) and Composite (life cycle) at the half-year horizon, and read the line 'Life cycle vs plain'.",
            ],
            link: { href: "/screener?index=ndx&view=fund", label: "Open the fundamental screener" },
          },
          {
            t: "quiz",
            q: "A company's sales fell 15% and its P/E is 6. What does the app classify it as, and what does its life-cycle score focus on?",
            options: [
              "Capital return; mainly the low P/E",
              "Decline; mainly the balance sheet (debt, interest cover), then cash-flow yield",
              "Start up; mainly sales growth",
            ],
            answer: 1,
            explain: "Sales falling more than 10% puts it in Decline. A low P/E in decline is a classic value trap, so the score checks first whether the company can carry its debt.",
          },
          {
            t: "quiz",
            q: "Does a company moving from Hyper growth to Operating leverage break the backtest?",
            options: [
              "Yes, the backtest assumes each company stays in one phase",
              "No, the phase and the scores are recomputed at every date with the data known then",
            ],
            answer: 1,
            explain: "A walk-forward backtest re-classifies and re-scores every stock at each month end, so moving between phases is simply part of what is tested.",
          },
        ],
        deeper: ["life-cycle", "cash-flow-patterns", "fund-score-lifecycle", "lifecycle-vs-plain", "sector-relative", "fundamental-check"],
      },
      {
        id: "screeners",
        title: "Screeners: indices and sectors",
        summary: "Find stocks with unusual setups, then check them one by one.",
        minutes: 6,
        blocks: [
          { t: "p", text: "The **Screeners** page runs the forecast cone on every stock of an index (Nasdaq 100, S&P 500, EURO STOXX 50, the 100 largest Russell 2000 stocks) or of a sector, and ranks them. Choose a horizon, then sort by any column." },
          { t: "p", text: "The most useful columns are the **chance of a rise** compared with the stock's normal chance, the **tilt**, and the **signal skill**. A stock is marked **Favourable** only when the tilt points up, the combined signal has shown skill for that stock and horizon, and the chance of a rise is at least 55%." },
          { t: "p", text: "Expect most stocks to show **no skill**. That is normal: single-stock signals are weak, and the tool would rather say so than invent confidence. A handful of favourable setups out of 100 is also roughly what chance alone would produce, so treat the list as a shortlist for closer study, not as buy recommendations." },
          { t: "p", text: "The **Sectors** tab compares the 11 sectors (via their ETFs) against the S&P 500 and lets you screen the 100 largest stocks in each sector. Use it to see which parts of the market have been strong, volatile or trending." },
          { t: "p", text: "For the S&P 500 the screener also runs a **survivorship bias check**. It screens the stocks that left the index in the last 12 years and re-runs \"Did this ranking work?\" with the stocks that were in the index at each date. The table next to it shows how much using today's list flatters the past. With the box \"Bias-free history\" ticked, the headline check uses the bias-free version." },
          { t: "p", text: "The **View** switch changes from the statistical forecast to **Fundamentals & life cycle**: the same stocks ranked against their sector peers on value, quality, financial health and growth, each labelled with its life cycle phase, plus a check of whether those scores picked future winners." },
          { t: "key", text: "Screeners find candidates. The Analyser checks them. Always open a shortlisted stock and go through the Overview and Signals tabs before drawing any conclusion." },
          {
            t: "try",
            steps: ["Open the Nasdaq 100 screener and wait for it to finish.", "Tick \"Only stocks where the combined signal showed skill\" and sort by Chance of a rise.", "Open the top stock in the Analyser and check whether its signals' backtests support the setup."],
            link: { href: "/screener?index=ndx", label: "Open the Nasdaq 100 screener" },
          },
          {
            t: "quiz",
            q: "The screener shows 4 favourable setups out of 100 stocks. What is the sensible next step?",
            options: ["Buy all four", "Open each one in the Analyser and check the evidence", "Ignore the screener"],
            answer: 1,
            explain: "Some of the four can be luck, because many stocks were tested at once. The Analyser lets you check the evidence behind each one.",
          },
        ],
        deeper: ["screener", "screener-columns", "favourable-setup", "sector-overview", "cross-sectional-check", "survivorship-check"],
      },
      {
        id: "crypto",
        title: "Crypto: same tools, wilder market",
        summary: "What changes when a market trades every day and moves four times as much.",
        minutes: 5,
        blocks: [
          { t: "p", text: "The **Crypto** page analyses Bitcoin, Ethereum and Solana with the same toolkit as stocks. Two things are different. Crypto trades **every day**, including weekends, so the tool counts horizons in calendar days (2 weeks = 14 days) and annualises over 365 days. And there are **no earnings**, so those signals are left out." },
          { t: "p", text: "The bigger difference is risk. Bitcoin's volatility is usually 40–70% a year, Solana's often above 80%. Use the range example from the earlier lesson: set the volatility to 70% and the horizon to half a year, and the 95% range for a $100 coin runs from about $38 to $263." },
          { t: "key", text: "Crypto has a **short history** (Solana only since 2020) and extreme booms and crashes. Fewer years of data mean weaker evidence, so expect \"No evidence\" and \"No skill\" even more often than for stocks, and keep positions small." },
          {
            t: "try",
            steps: ["Open the Crypto page and look at the At a glance table: compare volatility and the worst fall ever with what you saw for stocks.", "Open Bitcoin and look at the forecast cone. How wide is the 90% range at half a year?", "Switch to Solana. How many years of history does it have, and does any signal show evidence of edge?"],
            link: { href: "/crypto", label: "Open the Crypto page" },
          },
          {
            t: "quiz",
            q: "Why does the tool use 14 days, not 10, for a 2-week crypto horizon?",
            options: ["Because crypto is more volatile", "Because crypto trades 7 days a week, so 2 weeks contain 14 daily prices", "Because Bitcoin has a longer history"],
            answer: 1,
            explain: "Stocks trade 5 days a week, so 2 weeks are 10 trading days. Crypto trades every day, so the same calendar time is 14 days.",
          },
        ],
        deeper: ["crypto", "volatility", "effective-sample", "costs"],
      },
      {
        id: "portfolio",
        title: "Your portfolio and diversification",
        summary: "Why holding several stocks reduces risk, and how to analyse your own mix.",
        minutes: 6,
        blocks: [
          { t: "p", text: "**Diversification** is the one free lunch in finance: by holding several stocks that don't move perfectly together, you reduce risk without giving up expected return. How much it helps depends on the **correlation** between the stocks." },
          { t: "demo", kind: "diversification" },
          { t: "p", text: "Notice that the risk falls quickly for the first 10–15 stocks and then flattens. It never reaches zero, because all stocks share market risk. If your stocks are highly correlated (for example several chip makers), diversification helps much less." },
          { t: "p", text: "On the **My portfolio** page, add your holdings with the number of shares. The tool converts everything to US dollars, rebuilds the portfolio's past performance from the current weights, and runs the full analysis on it, including the forecast cone. A per-holding table shows each stock's weight, its own outlook, and its contribution to the portfolio's expected return." },
          { t: "key", text: "Check two things in your portfolio: whether one holding dominates the weights, and whether the portfolio's volatility and drawdown are ones you could live with." },
          {
            t: "try",
            steps: ["Open My portfolio and click \"load an example portfolio\".", "Press **Analyse portfolio** and compare the portfolio's volatility with that of its single holdings.", "Then enter your own holdings. They are saved only in your browser."],
            link: { href: "/portfolio", label: "Open My portfolio" },
          },
          {
            t: "quiz",
            q: "You own 10 stocks, all of them semiconductor companies. Why is your risk higher than the number 10 suggests?",
            options: ["Because they are highly correlated and tend to fall together", "Because 10 is too many", "It isn't; 10 stocks are always diversified"],
            answer: 0,
            explain: "Diversification depends on correlation. Ten stocks from one industry often move together, so the portfolio behaves more like 2–3 independent bets.",
          },
        ],
        deeper: ["portfolio", "portfolio-holdings", "correlation", "beta"],
      },
    ],
  },

  /* ================================================================ Part 3 */
  {
    id: "practice",
    title: "Part 3 · Putting it into practice",
    intro: "A routine to follow and the mistakes to avoid.",
    lessons: [
      {
        id: "routine",
        title: "A checklist for every stock",
        summary: "Ten minutes from ticker to an informed view.",
        minutes: 4,
        blocks: [
          { t: "p", text: "Use this routine every time. Doing the same steps in the same order protects you from seeing what you want to see." },
          {
            t: "list",
            items: [
              "**0. Big picture** (Overview summary): What does the summary say about trend, risk and tested evidence? Then check each point in its tab.",
              "**1. Character** (Past performance): How volatile is it? What was the worst drawdown? Could you live through that again?",
              "**2. Range** (Overview cone): What is the plausible 90% range over your horizon? Is the cone calibrated?",
              "**3. Skill** (Overview table): Does the combined signal show skill for your horizon? If not, stop looking for direction here.",
              "**4. Evidence** (Signals & backtests): Which signals have a supported verdict? Do they agree? Do their equity curves rise steadily?",
              "**5. Events** (Earnings): Is a report coming up that could move the price far outside the range?",
              "**5b. Business** (Fundamentals & life cycle): Which phase is the company in, and how do its value, quality and health compare with its sector?",
              "**6. Size** (Volatility): How large a position keeps a bad outcome within your loss limit?",
              "**7. Fit** (My portfolio): Does it add diversification, or more of what you already own?",
            ],
          },
          { t: "key", text: "Write your reason down before you act. If the reason is \"the chart looks good\" or \"one signal is green\", that is not enough." },
        ],
        deeper: ["workflow"],
      },
      {
        id: "mistakes",
        title: "Common beginner mistakes",
        summary: "The traps that cost people the most.",
        minutes: 4,
        blocks: [
          {
            t: "list",
            items: [
              "**Cherry-picking**: looking at 60 signals and trusting the one that agrees with you.",
              "**Re-running until it looks good**: changing tickers, horizons or settings until a result appears. Every try is a hidden test.",
              "**Ignoring the base rate**: \"55% chance of a rise\" sounds bullish but is just normal for many stocks.",
              "**Mistaking a range for a target**: the median is not a price target, and the price will not follow it smoothly.",
              "**Too-large positions**: being right on direction does not help if a normal swing forces you out.",
              "**Forgetting costs and taxes**: small edges vanish quickly with frequent trading.",
              "**Trusting the past blindly**: markets change. A pattern that worked for 15 years can stop working.",
            ],
          },
          { t: "key", text: "The tool is designed for learning and research. It is not investment advice, and its data comes from free sources that can be delayed or wrong." },
          {
            t: "quiz",
            q: "Which of these is the strongest case?",
            options: [
              "One signal with Evidence of edge, all others with No evidence",
              "Several signals with supported verdicts pointing the same way, skill in the cone, steady equity curves, and a reason that makes economic sense",
              "A stock that rose 8 days in a row",
            ],
            answer: 1,
            explain: "Independent, tested evidence that agrees, plus a sensible reason, is what a real edge looks like. Even then it is a small tilt in the odds, not a certainty.",
          },
          { t: "p", text: "Well done, you have finished the course. The [Help guide](/guide) explains every number in the app in more detail, and every **?** button in the app links straight to the matching entry." },
        ],
        deeper: ["honesty", "data", "survivorship", "regime-change"],
      },
    ],
  },
];

export const LESSONS: Lesson[] = COURSE.flatMap((p) => p.lessons);
export const TOTAL_MINUTES = LESSONS.reduce((s, l) => s + l.minutes, 0);

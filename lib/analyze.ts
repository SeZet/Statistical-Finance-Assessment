// Orchestrates every model: builds signals, runs walk-forward backtests, and assembles the report.
import { walkForwardAr } from "./ar";
import {
  BacktestOptions,
  BacktestResult,
  BucketRow,
  CurrentReading,
  DEFAULT_OPTIONS,
  Signal,
  bucketForecasts,
  expandingKnownMean,
  type Forecast,
  currentReading,
  evaluate,
  verdictFor,
} from "./backtest";
import { earningsSeries, type EarningsData, type EarningsSeries } from "./earnings";
import { corporateSignals, type CorporateInput, type CorporateSeries } from "./corporate";
import { PHASES, fundamentalSeries, type FundamentalSeries, type FundamentalsData } from "./fundamentals";
import { GarchResult, analyzeGarch } from "./garch";
import { buildFan, type FanResult } from "./forecast";
import { HmmResult, analyzeHmm } from "./hmm";
import {
  bollingerPctB,
  ewmaVol,
  forwardReturn,
  maZScore,
  realisedVol,
  rsi,
  simpleReturns,
  sma,
  trailingReturn,
} from "./indicators";
import { auc, fitLogistic, predictLogistic } from "./logistic";
import {
  AutocorrRow,
  BetaStats,
  PerfStats,
  TrailingRow,
  VarianceRatioRow,
  YearRow,
  autocorrelations,
  betaStats,
  calendarYearReturns,
  perfStats,
  randomWalkUpProbability,
  trailingReturns,
  varianceRatios,
} from "./performance";
import { MONTHS, SeasonRow, dayOfWeek, monthOfYear, turnOfMonth } from "./seasonality";
import { benjaminiHochberg, isNum, mean } from "./stats";
import { HORIZON_LABELS, STOCK_CALENDAR, scaleDays, type MarketCalendar } from "./calendar";

export { HORIZON_LABELS };

export interface Bar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

/** Stock horizons in trading days. Crypto uses calendar days (see lib/calendar.ts). */
export const HORIZONS = STOCK_CALENDAR.horizons;
export const MAX_YEARS = 20; // analyse at most the last 20 years
export const MAX_BARS = STOCK_CALENDAR.year * MAX_YEARS;

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

export interface MlReport {
  features: string[];
  coefficients: number[]; // standardised, per horizon of the final model
  byHorizon: {
    horizon: number;
    currentProb: number;
    accuracy: number;
    baseRate: number;
    auc: number;
    brier: number;
    brierBaseline: number;
    calibration: { bin: string; n: number; avgPred: number; realised: number }[];
    coefficients: number[];
  }[];
}

export interface Models {
  /** stock (252 trading days a year) or crypto (365 days) */
  calendar: MarketCalendar;
  dates: string[];
  prices: number[];
  closes: number[];
  volumes: number[];
  fwd: Record<number, number[]>;
  signals: Signal[];
  garch: GarchResult;
  hmm: HmmResult;
  ml: MlReport;
  arOrder: number;
  overlays: { sma50: number[]; sma200: number[]; bbUpper: number[]; bbLower: number[]; bbMid: number[]; rsi14: number[] };
  /** Walk-forward forecasts per signal and horizon (independent of cost / short settings). */
  forecasts: Record<string, Record<number, Forecast>>;
  /** Forecast cone fusing all signals (see lib/forecast.ts). */
  fan: FanResult;
  /** Earnings / estimate data (EODHD) if available, and the aligned signal series built from it. */
  earnings: { data: EarningsData; series: EarningsSeries } | null;
  /** Financial statements (EODHD) if available, with the walk-forward scores and life cycle phases. */
  fundamentals: { data: FundamentalsData; series: FundamentalSeries; signalsUsed: boolean } | null;
  /** Insider trades, dividends, splits and index membership, and the aligned series built from them. */
  corporate?: { input: CorporateInput; series: CorporateSeries } | null;
}

/** Fundamental signals are only tested when statements are known within the first year of the window. */
export const FUND_MAX_START = 252;

/** Earnings signals need enough reported quarters to estimate anything. */
export const MIN_EARNINGS_REPORTS = 8;

export interface SignalReport {
  signal: { id: string; name: string; family: string; guideAnchor: string; kind: string };
  byHorizon: Record<number, { backtest: BacktestResult; reading: CurrentReading; buckets: BucketRow[] }>;
}

export interface HorizonSummary {
  horizon: number;
  mlProb: number;
  baseUpRate: number;
  randomWalkUp: number;
  bullish: string[];
  bearish: string[];
  significantBullish: string[];
  significantBearish: string[];
  rangeLow68: number;
  rangeHigh68: number;
  moveSd: number;
  headline: string;
}

export interface Report {
  symbol: string;
  name: string;
  currency: string;
  /** Short column label and full name of the market benchmark (SPY for US stocks, EURO STOXX 50 for euro-area stocks). */
  benchmarkLabel: string;
  benchmarkName: string;
  lastDate: string;
  lastPrice: number;
  nBars: number;
  perf: PerfStats;
  trailing: TrailingRow[];
  years: YearRow[];
  beta: BetaStats | null;
  autocorr: AutocorrRow[];
  varianceRatios: VarianceRatioRow[];
  seasonality: { dayOfWeek: SeasonRow[]; monthOfYear: SeasonRow[]; turnOfMonth: SeasonRow[] };
  models: Models;
  signals: SignalReport[];
  summaries: HorizonSummary[];
  options: BacktestOptions;
  nTests: number;
}

/** Expensive, option-independent part: indicators and walk-forward model forecasts. */
export function buildModels(
  barsAll: Bar[],
  {
    calendar = STOCK_CALENDAR,
    maxBars,
    earnings = null,
    fundamentals = null,
    corporate = null,
    currency = "USD",
  }: { calendar?: MarketCalendar; maxBars?: number; earnings?: EarningsData | null; fundamentals?: FundamentalsData | null; corporate?: CorporateInput | null; currency?: string } = {},
): Models {
  const cal = calendar;
  const HORIZONS = cal.horizons;
  const YEAR = cal.year;
  const bars = barsAll.slice(-(maxBars ?? YEAR * MAX_YEARS));
  const dates = bars.map((b) => b.date);
  const prices = bars.map((b) => b.adjClose);
  const n = prices.length;
  const r = simpleReturns(prices);
  const fwd: Record<number, number[]> = {};
  HORIZONS.forEach((h) => (fwd[h] = forwardReturn(prices, h)));

  const rsi14 = rsi(prices, 14);
  const z20 = maZScore(prices, 20);
  const pctB = bollingerPctB(prices, 20, 2);
  const ret5 = trailingReturn(prices, 5);
  const ret20 = trailingReturn(prices, 20);
  const mom = trailingReturn(prices, scaleDays(cal, 126), scaleDays(cal, 5));
  const sma50 = sma(prices, 50);
  const sma200 = sma(prices, 200);
  const dist200 = prices.map((v, i) => (isNum(sma200[i]) ? Math.log(v / sma200[i]) : NaN));
  const rv20 = realisedVol(r, 20);
  const rv120 = realisedVol(r, 120);
  const volRatio = rv20.map((v, i) => (rv120[i] > 0 ? v / rv120[i] : NaN));
  const ev = ewmaVol(r);
  const zDaily = r.map((x, i) => (i > 0 && ev[i - 1] > 0 ? x / ev[i - 1] : NaN));
  const shock = prices.map((_, i) => {
    if (i < 5) return NaN;
    let best = 0;
    for (let k = i - 4; k <= i; k++) if (isNum(zDaily[k]) && Math.abs(zDaily[k]) > Math.abs(best)) best = zDaily[k];
    return isNum(zDaily[i]) ? best : NaN;
  });
  const month = dates.map((d) => Number(d.slice(5, 7)) - 1);

  const garch = analyzeGarch(prices, HORIZONS, { year: YEAR });
  const wfVol = garch.walkForwardVolDaily;
  const volLevel = wfVol.map((v, i) => {
    if (!isNum(v) || i < YEAR) return NaN;
    const past = wfVol.slice(i - YEAR + 1, i + 1).filter(isNum);
    if (past.length < 120) return NaN;
    return v / mean(past);
  });
  const hmm = analyzeHmm(prices, HORIZONS, { year: YEAR });
  const ar = walkForwardAr(prices, HORIZONS);

  // ---------- machine learning (logistic regression, walk-forward) ----------
  const featureNames = [
    "RSI(14)",
    "MA z-score (20d)",
    "5-day return",
    "20-day return",
    "6-month momentum",
    "Distance to 200d MA",
    "Vol ratio (20d / 120d)",
    "P(turbulent regime)",
    "GARCH daily vol",
  ];
  const feats: number[][] = prices.map((_, i) => [
    rsi14[i],
    z20[i],
    ret5[i],
    ret20[i],
    mom[i],
    dist200[i],
    volRatio[i],
    hmm.walkForwardTurbulent[i],
    wfVol[i],
  ]);
  const featOk = feats.map((f) => f.every(isNum));
  const mlScores: Record<number, number[]> = {};
  const mlCurrent: Record<number, number> = {};
  const mlReport: MlReport = { features: featureNames, coefficients: [], byHorizon: [] };
  const ML_REFIT = 63;
  const ML_WINDOW = 10 * YEAR;
  const ML_MIN = 504;
  for (const h of HORIZONS) {
    const probs = new Array(n).fill(NaN);
    const first = featOk.findIndex(Boolean);
    for (let R = first + ML_MIN + h; R < n; R += ML_REFIT) {
      const X: number[][] = [];
      const y: number[] = [];
      for (let t = Math.max(first, R - ML_WINDOW); t + h <= R; t++) {
        if (!featOk[t] || !isNum(fwd[h][t])) continue;
        X.push(feats[t]);
        y.push(fwd[h][t] > 0 ? 1 : 0);
      }
      if (X.length < ML_MIN) continue;
      const model = fitLogistic(X, y, 10);
      for (let t = R; t < Math.min(n, R + ML_REFIT); t++) if (featOk[t]) probs[t] = predictLogistic(model, feats[t]);
    }
    // final model on all labelled data (for today's probability and coefficient display)
    const X: number[][] = [];
    const y: number[] = [];
    for (let t = Math.max(first, n - 1 - h - ML_WINDOW); t + h < n; t++) {
      if (!featOk[t] || !isNum(fwd[h][t])) continue;
      X.push(feats[t]);
      y.push(fwd[h][t] > 0 ? 1 : 0);
    }
    const finalModel = X.length > 50 ? fitLogistic(X, y, 10) : null;
    mlCurrent[h] = finalModel && featOk[n - 1] ? predictLogistic(finalModel, feats[n - 1]) : NaN;
    mlScores[h] = probs.map((p) => (isNum(p) ? p - 0.5 : NaN));

    // out-of-sample diagnostics
    const ps: number[] = [];
    const ys: number[] = [];
    const baseline: number[] = [];
    let ups = 0;
    let seen = 0;
    let ptr = 0;
    for (let t = 0; t < n; t++) {
      // expanding base rate known at t (labels that completed by t)
      while (ptr + h <= t) {
        if (isNum(fwd[h][ptr])) {
          seen++;
          if (fwd[h][ptr] > 0) ups++;
        }
        ptr++;
      }
      if (!isNum(probs[t]) || !isNum(fwd[h][t])) continue;
      ps.push(probs[t]);
      ys.push(fwd[h][t] > 0 ? 1 : 0);
      baseline.push(seen ? ups / seen : 0.5);
    }
    const bins = [0, 0.45, 0.5, 0.55, 0.6, 1.01];
    const calibration = bins.slice(0, -1).map((lo, k) => {
      const hi = bins[k + 1];
      const idx = ps.map((p, i) => i).filter((i) => ps[i] >= lo && ps[i] < hi);
      return {
        bin: k === 0 ? "< 45%" : k === bins.length - 2 ? "≥ 60%" : `${Math.round(lo * 100)}–${Math.round(hi * 100)}%`,
        n: idx.length,
        avgPred: mean(idx.map((i) => ps[i])),
        realised: mean(idx.map((i) => ys[i])),
      };
    });
    mlReport.byHorizon.push({
      horizon: h,
      currentProb: mlCurrent[h],
      accuracy: mean(ps.map((p, i) => ((p > 0.5 ? 1 : 0) === ys[i] ? 1 : 0))),
      baseRate: mean(ys),
      auc: auc(ps, ys),
      brier: mean(ps.map((p, i) => (p - ys[i]) ** 2)),
      brierBaseline: mean(baseline.map((p, i) => (p - ys[i]) ** 2)),
      calibration,
      coefficients: finalModel ? finalModel.weights.slice(1) : [],
    });
  }
  mlReport.coefficients = mlReport.byHorizon[0]?.coefficients ?? [];

  // Relative scores: forecast minus the typical outcome known at that date.
  const arRel: Record<number, number[]> = {};
  const mlRel: Record<number, number[]> = {};
  for (const h of HORIZONS) {
    const logFwd = fwd[h].map((v) => (isNum(v) ? Math.log(1 + v) : NaN));
    const baseLog = expandingKnownMean(logFwd, h);
    arRel[h] = ar.forecasts[h].map((f, t) => f - baseLog[t]);
    const baseUp = expandingKnownMean(fwd[h].map((v) => (isNum(v) ? (v > 0 ? 1 : 0) : NaN)), h);
    mlRel[h] = mlScores[h].map((s, t) => s + 0.5 - baseUp[t]);
  }

  const fmtNum = (d: number) => (v: number) => v.toFixed(d);
  const signals: Signal[] = [
    {
      id: "rsi",
      name: "RSI (14)",
      family: "Momentum & mean reversion",
      guideAnchor: "rsi",
      kind: "bucket",
      values: rsi14,
      bucketing: { type: "fixed", edges: [30, 45, 55, 70], labels: ["Oversold (< 30)", "Weak (30–45)", "Neutral (45–55)", "Strong (55–70)", "Overbought (≥ 70)"] },
      formatValue: fmtNum(1),
    },
    {
      id: "zscore",
      name: "MA z-score (20d)",
      family: "Momentum & mean reversion",
      guideAnchor: "zscore",
      kind: "bucket",
      values: z20,
      bucketing: { type: "fixed", edges: [-2, -1, 1, 2], labels: ["≤ −2σ (stretched low)", "−2σ to −1σ", "−1σ to +1σ", "+1σ to +2σ", "≥ +2σ (stretched high)"] },
      formatValue: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}σ`,
    },
    {
      id: "bollinger",
      name: "Bollinger %B (20, 2)",
      family: "Momentum & mean reversion",
      guideAnchor: "bollinger",
      kind: "bucket",
      values: pctB,
      bucketing: { type: "fixed", edges: [0, 0.2, 0.8, 1], labels: ["Below lower band (< 0)", "Near lower band (0–0.2)", "Inside bands (0.2–0.8)", "Near upper band (0.8–1)", "Above upper band (> 1)"] },
      formatValue: fmtNum(2),
    },
    {
      id: "reversal",
      name: "Short-term reversal (5-day return)",
      family: "Momentum & mean reversion",
      guideAnchor: "reversal",
      kind: "bucket",
      values: ret5,
      bucketing: { type: "quantile", bins: 5 },
      formatValue: (v) => pct(v),
    },
    {
      id: "momentum",
      name: "Momentum (6 months, skip last week)",
      family: "Momentum & mean reversion",
      guideAnchor: "momentum",
      kind: "bucket",
      values: mom,
      bucketing: { type: "quantile", bins: 5 },
      formatValue: (v) => pct(v),
    },
    {
      id: "trend200",
      name: "Trend: distance to 200-day MA",
      family: "Momentum & mean reversion",
      guideAnchor: "trend200",
      kind: "bucket",
      values: dist200,
      bucketing: { type: "quantile", bins: 5 },
      formatValue: (v) => pct(Math.exp(v) - 1),
    },
    {
      id: "ar",
      name: `AR / ARIMA forecast`,
      family: "Time-series models",
      guideAnchor: "arima",
      kind: "model",
      values: ar.forecasts[HORIZONS[0]],
      scores: ar.forecasts,
      relScores: arRel,
      currentScore: ar.current,
      describeScore: (s, h) => `Model forecasts ${s >= 0 ? "+" : ""}${pct(Math.exp(s) - 1, 2)} over ${h} days`,
      formatValue: (v) => `${v >= 0 ? "+" : ""}${pct(Math.exp(v) - 1, 2)}`,
    },
    {
      id: "vollevel",
      name: "Volatility level (GARCH vs 1-year average)",
      family: "Time-series models",
      guideAnchor: "garch-signal",
      kind: "bucket",
      values: volLevel,
      bucketing: { type: "quantile", bins: 5 },
      formatValue: (v) => `${v.toFixed(2)}× average`,
    },
    {
      id: "regime",
      name: "Regime: probability of turbulent state (HMM)",
      family: "Regime detection",
      guideAnchor: "hmm",
      kind: "bucket",
      values: hmm.walkForwardTurbulent,
      bucketing: { type: "fixed", edges: [0.2, 0.5, 0.8], labels: ["Clearly calm (< 20%)", "Leaning calm (20–50%)", "Leaning turbulent (50–80%)", "Clearly turbulent (≥ 80%)"] },
      formatValue: (v) => pct(v, 0),
    },
    {
      id: "month",
      name: "Calendar: month of year",
      family: "Seasonality & events",
      guideAnchor: "month-signal",
      kind: "bucket",
      values: month,
      bucketing: { type: "category", labels: MONTHS },
      formatValue: (v) => MONTHS[v] ?? "",
    },
    {
      id: "shock",
      name: "Shock follow-through (largest move in last 5 days)",
      family: "Seasonality & events",
      guideAnchor: "shock",
      kind: "bucket",
      values: shock,
      bucketing: { type: "fixed", edges: [-2.5, 2.5], labels: ["Big down shock (≤ −2.5σ)", "No big shock", "Big up shock (≥ +2.5σ)"] },
      formatValue: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}σ`,
    },
    {
      id: "ml",
      name: "Machine learning: logistic regression",
      family: "Machine learning",
      guideAnchor: "ml",
      kind: "model",
      values: mlScores[HORIZONS[0]],
      scores: mlScores,
      relScores: mlRel,
      currentScore: Object.fromEntries(HORIZONS.map((h) => [h, mlCurrent[h] - 0.5])),
      describeScore: (s, h) => `Model gives ${pct(s + 0.5, 0)} probability of a rise over ${h} days`,
      formatValue: (v) => `P(up) ${pct(v + 0.5, 0)}`,
    },
  ];

  // ---------- earnings & analyst signals (EODHD) ----------
  let earn: Models["earnings"] = null;
  if (earnings && earnings.reports.filter((x) => x.actual !== null).length >= MIN_EARNINGS_REPORTS) {
    const series = earningsSeries(dates, prices, ev, earnings);
    earn = { data: earnings, series };
    const has = (xs: number[]) => xs.filter(isNum).length >= YEAR;
    if (has(series.sue))
      signals.push({
        id: "pead",
        name: "Earnings surprise (post-earnings drift)",
        family: "Earnings & analysts",
        guideAnchor: "pead",
        kind: "bucket",
        values: series.sue,
        bucketing: { type: "fixed", edges: [-1.5, -0.5, 0.5, 1.5], labels: ["Big miss (SUE ≤ −1.5)", "Miss (−1.5 to −0.5)", "In line (±0.5)", "Beat (0.5 to 1.5)", "Big beat (SUE ≥ 1.5)"] },
        formatValue: (v) => `SUE ${v >= 0 ? "+" : ""}${v.toFixed(2)}`,
      });
    if (has(series.reaction))
      signals.push({
        id: "earnreact",
        name: "Earnings-day price reaction",
        family: "Earnings & analysts",
        guideAnchor: "earnings-reaction",
        kind: "bucket",
        values: series.reaction,
        bucketing: { type: "fixed", edges: [-2, -0.75, 0.75, 2], labels: ["Sharp drop (≤ −2σ)", "Drop (−2σ to −0.75σ)", "Muted (±0.75σ)", "Rise (0.75σ to 2σ)", "Sharp rise (≥ 2σ)"] },
        formatValue: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}σ`,
      });
    if (has(series.revision))
      signals.push({
        id: "revision",
        name: "Analyst estimate revisions (90 days)",
        family: "Earnings & analysts",
        guideAnchor: "estimate-revisions",
        kind: "bucket",
        values: series.revision,
        bucketing: { type: "fixed", edges: [-0.05, -0.01, 0.01, 0.05], labels: ["Cut > 5%", "Cut 1–5%", "Unchanged (±1%)", "Raised 1–5%", "Raised > 5%"] },
        formatValue: (v) => `${v >= 0 ? "+" : ""}${pct(v)}`,
      });
  }

  // ---------- fundamentals & life cycle (EODHD statements) ----------
  let fund: Models["fundamentals"] = null;
  if (fundamentals && (fundamentals.quarterly.length || fundamentals.yearly.length)) {
    const series = fundamentalSeries(dates, bars.map((b) => b.close), prices, fundamentals, currency);
    // Only test the signals when statements cover (almost) the whole window, so that they do not
    // shorten the common evaluation period of every other signal.
    const firstIdx = series.firstKnown ? dates.indexOf(series.firstKnown) : -1;
    const signalsUsed = firstIdx >= 0 && firstIdx <= FUND_MAX_START && series.plain.filter(isNum).length >= 252 * 3;
    fund = { data: fundamentals, series, signalsUsed };
    if (signalsUsed) {
      const fmtScore = (v: number) => `${Math.round(v * 100)}th pct. of own history`;
      signals.push(
        {
          id: "fundplain",
          name: "Fundamental score (plain)",
          family: "Fundamentals & life cycle",
          guideAnchor: "fund-score-plain",
          kind: "bucket",
          values: series.plain,
          bucketing: { type: "quantile", bins: 5 },
          formatValue: fmtScore,
        },
        {
          id: "fundlc",
          name: "Fundamental score (life cycle aware)",
          family: "Fundamentals & life cycle",
          guideAnchor: "fund-score-lifecycle",
          kind: "bucket",
          values: series.lifeCycle,
          bucketing: { type: "quantile", bins: 5 },
          formatValue: fmtScore,
        },
        {
          id: "phase",
          name: "Life cycle phase",
          family: "Fundamentals & life cycle",
          guideAnchor: "life-cycle",
          kind: "bucket",
          values: series.phase,
          bucketing: { type: "category", labels: PHASES.map((p) => p.name) },
          formatValue: (v) => PHASES[v]?.name ?? "",
        },
      );
    }
  }

  // ---------- insiders, dividends & splits, index membership ----------
  const corp = corporateSignals(dates, bars.map((b) => b.close), corporate);
  signals.push(...corp.signals);

  const bands = { upper: [] as number[], lower: [] as number[], mid: sma(prices, 20) };
  const sd20 = prices.map((_, i) => (i >= 19 ? stdOf(prices.slice(i - 19, i + 1)) : NaN));
  bands.upper = bands.mid.map((m, i) => m + 2 * sd20[i]);
  bands.lower = bands.mid.map((m, i) => m - 2 * sd20[i]);

  const forecasts: Models["forecasts"] = {};
  for (const sig of signals) {
    forecasts[sig.id] =
      sig.kind === "bucket"
        ? bucketForecasts(sig, fwd, HORIZONS)
        : Object.fromEntries(HORIZONS.map((h) => [h, { rel: sig.relScores[h], abs: sig.scores[h] }]));
  }

  const models: Omit<Models, "fan"> = {
    calendar: cal,
    forecasts,
    dates,
    prices,
    closes: bars.map((b) => b.close),
    volumes: bars.map((b) => b.volume),
    fwd,
    signals,
    garch,
    hmm,
    ml: mlReport,
    arOrder: ar.model?.p ?? 0,
    overlays: { sma50, sma200, bbUpper: bands.upper, bbLower: bands.lower, bbMid: bands.mid, rsi14 },
    earnings: earn,
    fundamentals: fund,
    corporate: corporate ? { input: corporate, series: corp.series } : null,
  };
  return { ...models, fan: buildFan(models as Models, HORIZONS) };
}

function stdOf(xs: number[]) {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Cheap, option-dependent part: walk-forward evaluation of every signal × horizon. */
export function runBacktests(models: Models, options: Partial<BacktestOptions> = {}) {
  const opt = { ...DEFAULT_OPTIONS, ...options };
  const HORIZONS = models.calendar.horizons;
  const { prices, dates, fwd, signals } = models;
  const forecastsBy = models.forecasts;
  // Common evaluation window per horizon so every signal is judged over the same period.
  const startBy: Record<number, number> = {};
  for (const h of HORIZONS) {
    startBy[h] = Math.max(...signals.map((s) => forecastsBy[s.id][h].rel.findIndex(isNum)).map((i) => (i < 0 ? 0 : i)));
  }
  const reports: SignalReport[] = signals.map((sig) => {
    const byHorizon: SignalReport["byHorizon"] = {};
    for (const h of HORIZONS) {
      const backtest = evaluate(sig.id, h, forecastsBy[sig.id][h], prices, dates, fwd[h], startBy[h], opt, models.calendar.year);
      const values = sig.kind === "model" ? sig.scores[h] : sig.values;
      const { rows, reading } = currentReading(sig, fwd[h], h, values);
      byHorizon[h] = { backtest, reading, buckets: rows };
    }
    return {
      signal: { id: sig.id, name: sig.name, family: sig.family, guideAnchor: sig.guideAnchor, kind: sig.kind },
      byHorizon,
    };
  });
  // Multiple-testing correction across every signal × horizon.
  const all = reports.flatMap((r) => HORIZONS.map((h) => r.byHorizon[h].backtest));
  const q = benjaminiHochberg(all.map((b) => b.pValue));
  all.forEach((b, i) => {
    b.qValue = q[i];
    b.verdict = verdictFor(b);
  });
  return { reports, options: opt, nTests: all.length };
}

export function summarise(models: Models, reports: SignalReport[]): HorizonSummary[] {
  const cal = models.calendar;
  return cal.horizons.map((h) => {
    const bull: string[] = [];
    const bear: string[] = [];
    const sBull: string[] = [];
    const sBear: string[] = [];
    for (const r of reports) {
      const { reading, backtest } = r.byHorizon[h];
      const sig = backtest.verdict !== "No evidence";
      if (reading.lean === "Bullish tilt") {
        bull.push(r.signal.name);
        if (sig) sBull.push(r.signal.name);
      } else if (reading.lean === "Bearish tilt") {
        bear.push(r.signal.name);
        if (sig) sBear.push(r.signal.name);
      }
    }
    const ml = models.ml.byHorizon.find((m) => m.horizon === h)!;
    const g = models.garch.forecasts.find((f) => f.horizon === h)!;
    const base = reports[0].byHorizon[h].reading.uncondUpRate;
    let headline: string;
    if (!sBull.length && !sBear.length) {
      headline = `No signal with a statistically supported track record points either way. Historically ${cal.id === "crypto" ? "this coin" : "this stock"} rose over ${h} ${cal.dayWord} ${pct(base, 0)} of the time; treat that base rate as the best estimate.`;
    } else if (sBull.length > sBear.length) {
      headline = `${sBull.length} signal(s) with some historical support lean bullish (${sBull.join(", ")}). Edges like this are small and fragile.`;
    } else if (sBear.length > sBull.length) {
      headline = `${sBear.length} signal(s) with some historical support lean bearish (${sBear.join(", ")}). Edges like this are small and fragile.`;
    } else {
      headline = `Supported signals disagree (${sBull.length} bullish vs ${sBear.length} bearish). No clear statistical lean.`;
    }
    return {
      horizon: h,
      mlProb: ml.currentProb,
      baseUpRate: base,
      randomWalkUp: randomWalkUpProbability(models.prices, h),
      bullish: bull,
      bearish: bear,
      significantBullish: sBull,
      significantBearish: sBear,
      rangeLow68: g.low68,
      rangeHigh68: g.high68,
      moveSd: g.volPct,
      headline,
    };
  });
}

export function buildReport(
  symbol: string,
  name: string,
  bars: Bar[],
  benchmark: Bar[],
  models: Models,
  options: Partial<BacktestOptions> = {},
  meta: { currency?: string; benchmarkLabel?: string; benchmarkName?: string } = {},
): Report {
  const { dates, prices } = models;
  const bDates = benchmark.map((b) => b.date);
  const bp = benchmark.map((b) => b.adjClose);
  const { reports, options: opt, nTests } = runBacktests(models, options);
  return {
    symbol,
    name,
    currency: meta.currency ?? "USD",
    benchmarkLabel: meta.benchmarkLabel ?? "SPY",
    benchmarkName: meta.benchmarkName ?? "S&P 500 (SPY)",
    lastDate: dates[dates.length - 1],
    lastPrice: models.closes[models.closes.length - 1],
    nBars: dates.length,
    perf: perfStats(dates, prices, models.calendar.year),
    trailing: trailingReturns(dates, prices, bDates, bp),
    years: calendarYearReturns(dates, prices, bDates, bp),
    beta: betaStats(dates, prices, bDates, bp, 3, models.calendar.year),
    autocorr: autocorrelations(prices),
    varianceRatios: varianceRatios(prices),
    seasonality: {
      dayOfWeek: dayOfWeek(dates, prices, models.calendar.weekdays),
      monthOfYear: monthOfYear(dates, prices),
      turnOfMonth: turnOfMonth(dates, prices),
    },
    models,
    signals: reports,
    summaries: summarise(models, reports),
    options: opt,
    nTests,
  };
}

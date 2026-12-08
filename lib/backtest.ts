// Walk-forward evaluation engine shared by every directional signal.
//
// Two kinds of signals:
//  * "bucket" signals (RSI, z-score, month of year, ...): at each re-fit date we split the signal's
//    PAST values into buckets and measure the average forward return that followed each bucket,
//    using only forward returns that were fully known at that date. The forecast for today is the
//    historical average of today's bucket.
//  * "model" signals (AR forecast, ML probability): the model itself produces a walk-forward score.
//
// Every forecast is turned into a decision (+1 long, 0 flat, -1 short) and traded with an
// h-day holding period using h staggered tranches (each day 1/h of capital is re-decided).
import { TRADING_DAYS, isNum, mean, quantileSorted, std, twoSidedP } from "./stats";

export type Bucketing =
  | { type: "quantile"; bins: number }
  | { type: "fixed"; edges: number[]; labels: string[] }
  | { type: "category"; labels: string[] };

interface SignalBase {
  id: string;
  name: string;
  family: string;
  guideAnchor: string;
  values: number[]; // signal value at each date (NaN if undefined)
  formatValue: (v: number) => string;
}

export interface BucketSignal extends SignalBase {
  kind: "bucket";
  bucketing: Bucketing;
}

export interface ModelSignal extends SignalBase {
  kind: "model";
  /** Walk-forward score per horizon. Positive = expects a rise. Same index as prices. */
  scores: Record<number, number[]>;
  /** Walk-forward score relative to the stock's typical outcome known at that date. Positive = better than average. */
  relScores: Record<number, number[]>;
  /** Score for today from a model fitted on all data. */
  currentScore: Record<number, number>;
  /** Human readable forecast for today. */
  describeScore: (score: number, h: number) => string;
}

export type Signal = BucketSignal | ModelSignal;

/**
 * A walk-forward forecast series.
 *  rel: expected outcome minus the stock's average outcome known at that date (> 0 = better than usual)
 *  abs: expected outcome itself (> 0 = expects a rise)
 * Decision rule: long when rel > 0; short (if allowed) when abs < 0; otherwise flat.
 */
export interface Forecast {
  rel: number[];
  abs: number[];
}

/** Expanding mean of x[t'] over t' with t' + h <= t (i.e. outcomes already known at t). */
export function expandingKnownMean(x: number[], h: number): number[] {
  const out = new Array(x.length).fill(NaN);
  let s = 0;
  let c = 0;
  for (let t = 0; t < x.length; t++) {
    const j = t - h;
    if (j >= 0 && isNum(x[j])) {
      s += x[j];
      c++;
    }
    if (c > 0) out[t] = s / c;
  }
  return out;
}

export interface BacktestOptions {
  costBps: number; // one-way cost per unit of position change, in basis points
  allowShort: boolean;
  refit: number;
  minTrain: number;
  minBucket: number;
}

export const DEFAULT_OPTIONS: BacktestOptions = {
  costBps: 5,
  allowShort: false,
  refit: 21,
  minTrain: 504,
  minBucket: 40,
};

export interface EquityStats {
  totalReturn: number;
  cagr: number;
  vol: number;
  sharpe: number;
  maxDrawdown: number;
}

export interface BucketRow {
  label: string;
  n: number;
  meanFwd: number;
  upRate: number;
  isCurrent: boolean;
}

export interface CurrentReading {
  valueText: string;
  bucketLabel: string;
  n: number;
  meanFwd: number;
  ciLow: number;
  ciHigh: number;
  upRate: number;
  uncondMean: number;
  uncondUpRate: number;
  z: number;
  lean: "Bullish tilt" | "Bearish tilt" | "Neutral";
  modelText?: string;
}

export interface BacktestResult {
  signalId: string;
  horizon: number;
  startDate: string;
  endDate: string;
  nDecisions: number;
  longShare: number;
  shortShare: number;
  hitRate: number;
  baseUpRate: number;
  avgFwdLong: number;
  avgFwdNotLong: number;
  tStat: number;
  pValue: number;
  qValue: number;
  strategy: EquityStats;
  buyHold: EquityStats;
  costDragAnnual: number;
  turnoverAnnual: number;
  equity: { i: number; strat: number; bh: number }[];
  verdict: "Evidence of edge" | "Weak evidence" | "No evidence";
}

function makeBucketer(
  b: Bucketing,
  sortedHistory: number[] | null,
  fmt: (x: number) => string = (x) => (Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(0)),
): { bucket: (v: number) => number; labels: string[] } {
  if (b.type === "category") return { bucket: (v) => (isNum(v) ? Math.round(v) : -1), labels: b.labels };
  if (b.type === "fixed") {
    return {
      bucket: (v) => {
        if (!isNum(v)) return -1;
        let k = 0;
        while (k < b.edges.length && v >= b.edges[k]) k++;
        return k;
      },
      labels: b.labels,
    };
  }
  const s = sortedHistory ?? [];
  const edges = Array.from({ length: b.bins - 1 }, (_, k) => quantileSorted(s, (k + 1) / b.bins));
  const labels = Array.from({ length: b.bins }, (_, k) => {
    const name = `Q${k + 1}`;
    if (k === 0) return `${name} (< ${fmt(edges[0])})`;
    if (k === b.bins - 1) return `${name} (≥ ${fmt(edges[k - 1])})`;
    return `${name} (${fmt(edges[k - 1])} – ${fmt(edges[k])})`;
  });
  return {
    bucket: (v) => {
      if (!isNum(v)) return -1;
      let k = 0;
      while (k < edges.length && v >= edges[k]) k++;
      return k;
    },
    labels,
  };
}

/**
 * Walk-forward bucket forecasts (expected forward h-day return) for one signal, for several horizons.
 * At each re-fit date R only signal values up to R and forward returns that ended by R are used.
 */
export function bucketForecasts(
  sig: BucketSignal,
  fwdBy: Record<number, number[]>,
  horizons: number[],
  opt: Pick<BacktestOptions, "refit" | "minTrain" | "minBucket"> = DEFAULT_OPTIONS,
): Record<number, Forecast> {
  const n = sig.values.length;
  const out: Record<number, Forecast> = {};
  horizons.forEach((h) => (out[h] = { rel: new Array(n).fill(NaN), abs: new Array(n).fill(NaN) }));
  const firstValid = sig.values.findIndex(isNum);
  if (firstValid < 0) return out;
  for (let R = firstValid + opt.minTrain; R < n; R += opt.refit) {
    const hist = sig.bucketing.type === "quantile" ? sig.values.slice(0, R + 1).filter(isNum).sort((a, b) => a - b) : null;
    const { bucket, labels } = makeBucketer(sig.bucketing, hist);
    const buckets = new Int16Array(R + 1);
    for (let t = 0; t <= R; t++) buckets[t] = bucket(sig.values[t]);
    for (const h of horizons) {
      const fwd = fwdBy[h];
      const sums = new Array(labels.length).fill(0);
      const counts = new Array(labels.length).fill(0);
      let tot = 0;
      let totN = 0;
      for (let t = 0; t + h <= R; t++) {
        if (!isNum(fwd[t])) continue;
        tot += fwd[t];
        totN++;
        const k = buckets[t];
        if (k < 0) continue;
        sums[k] += fwd[t];
        counts[k]++;
      }
      const base = tot / totN;
      for (let t = R; t < Math.min(n, R + opt.refit); t++) {
        const k = bucket(sig.values[t]);
        if (k >= 0 && counts[k] >= opt.minBucket) {
          out[h].abs[t] = sums[k] / counts[k];
          out[h].rel[t] = sums[k] / counts[k] - base;
        }
      }
    }
  }
  return out;
}

function equityStats(daily: number[], year = TRADING_DAYS): EquityStats {
  let eq = 1;
  let peak = 1;
  let mdd = 0;
  for (const r of daily) {
    eq *= 1 + r;
    peak = Math.max(peak, eq);
    mdd = Math.min(mdd, eq / peak - 1);
  }
  const years = daily.length / year;
  const vol = std(daily) * Math.sqrt(year);
  return {
    totalReturn: eq - 1,
    cagr: Math.pow(eq, 1 / years) - 1,
    vol,
    sharpe: vol > 0 ? (mean(daily) * year) / vol : NaN,
    maxDrawdown: mdd,
  };
}

/** Evaluate a forecast series between `start` and the end of the data. */
export function evaluate(
  signalId: string,
  h: number,
  forecast: Forecast,
  prices: number[],
  dates: string[],
  fwd: number[],
  start: number,
  opt: BacktestOptions,
  year = TRADING_DAYS,
): BacktestResult {
  const n = prices.length;
  const d = forecast.rel.map((rel, t) => {
    if (!isNum(rel)) return 0;
    if (rel > 0) return 1;
    return opt.allowShort && forecast.abs[t] < 0 ? -1 : 0;
  });
  const cost = opt.costBps / 10000;

  // --- staggered-tranche portfolio, daily returns from close t to close t+1 ---
  const strat: number[] = [];
  const bh: number[] = [];
  const equity: { i: number; strat: number; bh: number }[] = [];
  let prevPos = 0;
  let turnover = 0;
  let costPaid = 0;
  let eqS = 1;
  let eqB = 1;
  let windowSum = 0;
  for (let t = start; t < n - 1; t++) {
    windowSum += d[t];
    if (t - h >= start) windowSum -= d[t - h];
    const pos = windowSum / Math.min(h, t - start + 1);
    const r = prices[t + 1] / prices[t] - 1;
    const tc = Math.abs(pos - prevPos) * cost;
    turnover += Math.abs(pos - prevPos);
    costPaid += tc;
    const rs = pos * r - tc;
    strat.push(rs);
    bh.push(r);
    eqS *= 1 + rs;
    eqB *= 1 + r;
    equity.push({ i: t + 1, strat: eqS, bh: eqB });
    prevPos = pos;
  }

  // --- decision quality on labelled days ---
  let nDec = 0;
  let longs = 0;
  let shorts = 0;
  let hits = 0;
  let active = 0;
  let ups = 0;
  const fl: number[] = [];
  const fn: number[] = [];
  for (let t = start; t < n; t++) {
    if (!isNum(fwd[t])) continue;
    nDec++;
    if (fwd[t] > 0) ups++;
    if (d[t] === 1) longs++;
    if (d[t] === -1) shorts++;
    if (d[t] !== 0) {
      active++;
      if (Math.sign(fwd[t]) === d[t]) hits++;
    }
    (d[t] === 1 ? fl : fn).push(fwd[t]);
  }
  // overlapping h-day returns → effective sample size n / h
  const se = Math.sqrt(std(fl) ** 2 / Math.max(1, fl.length / h) + std(fn) ** 2 / Math.max(1, fn.length / h));
  const tStat = fl.length > 2 * h && fn.length > 2 * h ? (mean(fl) - mean(fn)) / se : NaN;
  const years = strat.length / year;

  return {
    signalId,
    horizon: h,
    startDate: dates[start],
    endDate: dates[n - 1],
    nDecisions: nDec,
    longShare: longs / nDec,
    shortShare: shorts / nDec,
    hitRate: active ? hits / active : NaN,
    baseUpRate: ups / nDec,
    avgFwdLong: mean(fl),
    avgFwdNotLong: mean(fn),
    tStat,
    pValue: twoSidedP(tStat),
    qValue: NaN,
    strategy: equityStats(strat, year),
    buyHold: equityStats(bh, year),
    costDragAnnual: costPaid / years,
    turnoverAnnual: turnover / years,
    equity,
    verdict: "No evidence",
  };
}

/** Full-sample bucket table and today's reading for a signal (descriptive; uses all labelled data). */
export function currentReading(
  sig: Signal,
  fwd: number[],
  h: number,
  values: number[],
): { rows: BucketRow[]; reading: CurrentReading } {
  const n = fwd.length;
  const last = n - 1;
  const bucketing: Bucketing = sig.kind === "bucket" ? sig.bucketing : { type: "quantile", bins: 5 };
  const hist = bucketing.type === "quantile" ? values.filter(isNum).sort((a, b) => a - b) : null;
  const { bucket, labels } = makeBucketer(bucketing, hist, sig.formatValue);
  const groups: number[][] = labels.map(() => []);
  const all: number[] = [];
  for (let t = 0; t < n; t++) {
    if (!isNum(fwd[t])) continue;
    all.push(fwd[t]);
    const k = bucket(values[t]);
    if (k >= 0) groups[k].push(fwd[t]);
  }
  const curValue = sig.kind === "model" ? sig.currentScore[h] : values[last];
  const curK = bucket(curValue);
  const rows: BucketRow[] = labels.map((label, k) => ({
    label,
    n: groups[k].length,
    meanFwd: mean(groups[k]),
    upRate: groups[k].filter((x) => x > 0).length / (groups[k].length || NaN),
    isCurrent: k === curK,
  }));
  const g = curK >= 0 ? groups[curK] : [];
  const m = mean(g);
  const se = std(g) / Math.sqrt(Math.max(1, g.length / h));
  const uncondMean = mean(all);
  const z = (m - uncondMean) / se;
  const lean: CurrentReading["lean"] = !isNum(z) || g.length < 30 ? "Neutral" : z > 1 ? "Bullish tilt" : z < -1 ? "Bearish tilt" : "Neutral";
  const reading: CurrentReading = {
    valueText: isNum(curValue) ? sig.formatValue(curValue) : "n/a",
    bucketLabel: curK >= 0 ? labels[curK] : "n/a",
    n: g.length,
    meanFwd: m,
    ciLow: m - 1.96 * se,
    ciHigh: m + 1.96 * se,
    upRate: g.filter((x) => x > 0).length / (g.length || NaN),
    uncondMean,
    uncondUpRate: all.filter((x) => x > 0).length / all.length,
    z,
    lean,
  };
  if (sig.kind === "model") reading.modelText = sig.describeScore(sig.currentScore[h], h);
  return { rows, reading };
}

export function verdictFor(r: BacktestResult): BacktestResult["verdict"] {
  const beatsBh = r.strategy.sharpe > r.buyHold.sharpe;
  if (isNum(r.qValue) && r.qValue < 0.05 && r.tStat > 0 && beatsBh) return "Evidence of edge";
  if (isNum(r.pValue) && r.pValue < 0.05 && r.tStat > 0) return "Weak evidence";
  return "No evidence";
}

// Descriptive "how has this stock behaved" statistics.
import { drawdown, simpleReturns, logReturns } from "./indicators";
import {
  TRADING_DAYS,
  correlation,
  excessKurtosis,
  isNum,
  mean,
  normCdf,
  skewness,
  std,
  twoSidedP,
  variance,
} from "./stats";

export interface PerfStats {
  start: string;
  end: string;
  years: number;
  totalReturn: number;
  cagr: number;
  annVol: number;
  sharpe: number;
  sortino: number;
  maxDrawdown: number;
  maxDrawdownPeak: string;
  maxDrawdownTrough: string;
  calmar: number;
  bestDay: { date: string; ret: number };
  worstDay: { date: string; ret: number };
  pctUpDays: number;
  skew: number;
  kurtosis: number;
  var95: number;
  cvar95: number;
}

export interface TrailingRow {
  label: string;
  stock: number;
  benchmark: number;
}

export interface YearRow {
  year: number;
  stock: number;
  benchmark: number;
}

export interface AutocorrRow {
  lag: number;
  rho: number;
  pValue: number;
}

export interface VarianceRatioRow {
  q: number;
  vr: number;
  z: number;
  pValue: number;
}

export interface BetaStats {
  beta: number;
  correlation: number;
  alphaAnnual: number;
  rSquared: number;
  window: string;
}

export function perfStats(dates: string[], p: number[]): PerfStats {
  const r = simpleReturns(p).slice(1);
  const n = r.length;
  const years = n / TRADING_DAYS;
  const total = p[p.length - 1] / p[0] - 1;
  const cagr = Math.pow(1 + total, 1 / years) - 1;
  const vol = std(r) * Math.sqrt(TRADING_DAYS);
  const downside = Math.sqrt(mean(r.map((x) => Math.min(x, 0) ** 2))) * Math.sqrt(TRADING_DAYS);
  const dd = drawdown(p);
  let trough = 0;
  for (let i = 1; i < dd.length; i++) if (dd[i] < dd[trough]) trough = i;
  let peak = trough;
  while (peak > 0 && dd[peak] < 0) peak--;
  let best = 0;
  let worst = 0;
  for (let i = 1; i < n; i++) {
    if (r[i] > r[best]) best = i;
    if (r[i] < r[worst]) worst = i;
  }
  const sorted = [...r].sort((a, b) => a - b);
  const k = Math.max(1, Math.floor(0.05 * n));
  const annMean = mean(r) * TRADING_DAYS;
  return {
    start: dates[0],
    end: dates[dates.length - 1],
    years,
    totalReturn: total,
    cagr,
    annVol: vol,
    sharpe: annMean / vol,
    sortino: annMean / downside,
    maxDrawdown: dd[trough],
    maxDrawdownPeak: dates[peak],
    maxDrawdownTrough: dates[trough],
    calmar: cagr / Math.abs(dd[trough] || NaN),
    bestDay: { date: dates[best + 1], ret: r[best] },
    worstDay: { date: dates[worst + 1], ret: r[worst] },
    pctUpDays: r.filter((x) => x > 0).length / n,
    skew: skewness(r),
    kurtosis: excessKurtosis(r),
    var95: sorted[k - 1],
    cvar95: mean(sorted.slice(0, k)),
  };
}

function priceOnOrBefore(dates: string[], p: number[], target: string): number {
  let lo = 0;
  let hi = dates.length - 1;
  if (dates[0] > target) return NaN;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (dates[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  return p[lo];
}

function shiftDate(d: string, { days = 0, months = 0, years = 0 }): string {
  const dt = new Date(d + "T00:00:00Z");
  dt.setUTCFullYear(dt.getUTCFullYear() + years, dt.getUTCMonth() + months, dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function trailingReturns(
  dates: string[],
  p: number[],
  bDates: string[],
  bp: number[],
): TrailingRow[] {
  const end = dates[dates.length - 1];
  const last = p[p.length - 1];
  const bLast = priceOnOrBefore(bDates, bp, end);
  const specs: [string, string][] = [
    ["1 week", shiftDate(end, { days: -7 })],
    ["1 month", shiftDate(end, { months: -1 })],
    ["3 months", shiftDate(end, { months: -3 })],
    ["6 months", shiftDate(end, { months: -6 })],
    ["Year to date", `${Number(end.slice(0, 4)) - 1}-12-31`],
    ["1 year", shiftDate(end, { years: -1 })],
    ["3 years (p.a.)", shiftDate(end, { years: -3 })],
    ["5 years (p.a.)", shiftDate(end, { years: -5 })],
    ["10 years (p.a.)", shiftDate(end, { years: -10 })],
  ];
  return specs.map(([label, from]) => {
    const yrs = label.includes("p.a.") ? Number(label[0] === "1" ? 10 : label[0]) : 1;
    const ann = (x: number) => (label.includes("p.a.") ? Math.pow(1 + x, 1 / yrs) - 1 : x);
    const s0 = dates[0] <= from ? priceOnOrBefore(dates, p, from) : NaN;
    const b0 = bDates.length && bDates[0] <= from ? priceOnOrBefore(bDates, bp, from) : NaN;
    return { label, stock: ann(last / s0 - 1), benchmark: ann(bLast / b0 - 1) };
  });
}

export function calendarYearReturns(
  dates: string[],
  p: number[],
  bDates: string[],
  bp: number[],
): YearRow[] {
  const firstYear = Number(dates[0].slice(0, 4));
  const lastYear = Number(dates[dates.length - 1].slice(0, 4));
  const rows: YearRow[] = [];
  for (let y = firstYear + 1; y <= lastYear; y++) {
    const endDate = y === lastYear ? dates[dates.length - 1] : `${y}-12-31`;
    const s = priceOnOrBefore(dates, p, endDate) / priceOnOrBefore(dates, p, `${y - 1}-12-31`) - 1;
    const b =
      bDates.length && bDates[0] <= `${y - 1}-12-31`
        ? priceOnOrBefore(bDates, bp, endDate) / priceOnOrBefore(bDates, bp, `${y - 1}-12-31`) - 1
        : NaN;
    rows.push({ year: y, stock: s, benchmark: b });
  }
  return rows.reverse();
}

/** Beta / correlation versus a benchmark over the last `years` of overlapping daily data. */
export function betaStats(
  dates: string[],
  p: number[],
  bDates: string[],
  bp: number[],
  years = 3,
): BetaStats | null {
  const bMap = new Map<string, number>();
  bDates.forEach((d, i) => bMap.set(d, bp[i]));
  const rs: number[] = [];
  const rb: number[] = [];
  const startIdx = Math.max(1, dates.length - years * TRADING_DAYS);
  for (let i = startIdx; i < dates.length; i++) {
    const b1 = bMap.get(dates[i]);
    const b0 = bMap.get(dates[i - 1]);
    if (b1 && b0) {
      rs.push(p[i] / p[i - 1] - 1);
      rb.push(b1 / b0 - 1);
    }
  }
  if (rs.length < 60) return null;
  const beta = (correlation(rs, rb) * std(rs)) / std(rb);
  const alphaDaily = mean(rs) - beta * mean(rb);
  const rho = correlation(rs, rb);
  return {
    beta,
    correlation: rho,
    alphaAnnual: alphaDaily * TRADING_DAYS,
    rSquared: rho * rho,
    window: `last ${Math.round(rs.length / TRADING_DAYS)} years of daily returns`,
  };
}

/** Autocorrelation of daily returns at lags 1..maxLag with large-sample p-values (SE ≈ 1/√n). */
export function autocorrelations(p: number[], maxLag = 10): AutocorrRow[] {
  const r = logReturns(p).slice(1);
  const n = r.length;
  const m = mean(r);
  const v = variance(r, 0);
  const rows: AutocorrRow[] = [];
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += (r[i] - m) * (r[i - lag] - m);
    const rho = s / (n * v);
    rows.push({ lag, rho, pValue: twoSidedP(rho * Math.sqrt(n)) });
  }
  return rows;
}

/**
 * Lo–MacKinlay variance ratio test with heteroskedasticity-robust z statistic.
 * VR(q) > 1 suggests trending (positive serial correlation), < 1 mean reversion.
 */
export function varianceRatios(p: number[], qs = [2, 5, 10, 20]): VarianceRatioRow[] {
  const lp = p.map(Math.log);
  const r = lp.slice(1).map((v, i) => v - lp[i]);
  const n = r.length;
  const mu = (lp[n] - lp[0]) / n;
  const s1 = r.reduce((s, x) => s + (x - mu) ** 2, 0) / (n - 1);
  return qs.map((q) => {
    let sq = 0;
    for (let t = q; t <= n; t++) sq += (lp[t] - lp[t - q] - q * mu) ** 2;
    const m = q * (n - q + 1) * (1 - q / n);
    const vr = sq / m / s1;
    // heteroskedasticity-consistent variance of VR - 1
    const denom = r.reduce((s, x) => s + (x - mu) ** 2, 0) ** 2;
    let theta = 0;
    for (let j = 1; j < q; j++) {
      let num = 0;
      for (let t = j; t < n; t++) num += (r[t] - mu) ** 2 * (r[t - j] - mu) ** 2;
      const delta = (n * num) / denom;
      theta += ((2 * (q - j)) / q) ** 2 * delta;
    }
    const z = (vr - 1) / Math.sqrt(theta / n);
    return { q, vr, z, pValue: twoSidedP(z) };
  });
}

/** Probability of a non-negative h-day move under a random walk with the stock's historical drift/vol. */
export function randomWalkUpProbability(p: number[], h: number): number {
  const r = logReturns(p).slice(1);
  const m = mean(r);
  const s = std(r);
  return normCdf((m * h) / (s * Math.sqrt(h)));
}

export function drawdownSeries(p: number[]): number[] {
  return drawdown(p);
}

export const _internal = { priceOnOrBefore, shiftDate, isNum };

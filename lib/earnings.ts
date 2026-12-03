// Earnings and analyst-estimate data (EODHD) and the signals built from it.
//
// Two EODHD endpoints, 1 API call per request each, several tickers per request:
//   /calendar/earnings?symbols=...  every past and upcoming report: report date, timing, EPS actual vs estimate
//   /calendar/trends?symbols=...    per fiscal period: consensus EPS now and 7/30/60/90 days earlier, revision counts
//
// Point-in-time care: a report is only "known" from the first close after it was published
// (after-market and unknown timing => next trading day). Trend records of past periods are frozen
// snapshots whose capture date is not documented, so they are only used from that period's report date on.
import { isNum, std } from "./stats";

export interface EarningsReport {
  reportDate: string;
  periodEnd: string;
  timing: "BeforeMarket" | "AfterMarket" | null;
  actual: number | null;
  estimate: number | null;
  surprisePct: number | null;
}

export interface EstimateTrend {
  periodEnd: string;
  period: string; // 0q, +1q, 0y, +1y (as recorded by EODHD)
  epsAvg: number | null;
  epsLow: number | null;
  epsHigh: number | null;
  analysts: number | null;
  growth: number | null;
  revenueAvg: number | null;
  current: number | null;
  d7: number | null;
  d30: number | null;
  d60: number | null;
  d90: number | null;
  up7: number | null;
  up30: number | null;
  down30: number | null;
}

export interface EarningsData {
  symbol: string;
  /** EODHD code used, e.g. AAPL.US, SAP.XETRA */
  code: string;
  reports: EarningsReport[]; // sorted by report date, upcoming ones included (actual null)
  trends: EstimateTrend[]; // sorted by period end
  source: string;
}

// ---------- EODHD ticker mapping and parsing ----------

const SUFFIX_MAP: Record<string, string> = { DE: "XETRA", F: "F", PA: "PA", AS: "AS", MI: "MI", MC: "MC", BR: "BR", HE: "HE", LS: "LS", VI: "VI", IR: "IR" };

/** Yahoo-style ticker -> EODHD code, or null if EODHD has no earnings for it (indices). */
export function eodhdCode(symbol: string): string | null {
  const s = symbol.toUpperCase();
  if (s.startsWith("^") || s.startsWith("DEMO")) return null;
  const m = s.match(/^(.+)\.([A-Z]{1,3})$/);
  if (m) {
    const ex = SUFFIX_MAP[m[2]];
    return ex ? `${m[1]}.${ex}` : null;
  }
  return `${s}.US`;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
};
const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

export function parseEarnings(json: unknown): Map<string, EarningsReport[]> {
  const out = new Map<string, EarningsReport[]>();
  const list = (json as { earnings?: unknown[] })?.earnings;
  if (!Array.isArray(list)) return out;
  for (const e of list as Record<string, unknown>[]) {
    const code = String(e.code ?? "").toUpperCase();
    const reportDate = day(e.report_date);
    if (!code || !reportDate) continue;
    const t = String(e.before_after_market ?? "").toLowerCase();
    const actual = num(e.actual);
    const estimate = num(e.estimate);
    let surprisePct = num(e.percent);
    if (surprisePct === null && actual !== null && estimate !== null && Math.abs(estimate) > 1e-9) surprisePct = ((actual - estimate) / Math.abs(estimate)) * 100;
    const r: EarningsReport = {
      reportDate,
      periodEnd: day(e.date) ?? reportDate,
      timing: t.startsWith("before") ? "BeforeMarket" : t.startsWith("after") ? "AfterMarket" : null,
      actual,
      estimate,
      surprisePct: actual === null ? null : surprisePct,
    };
    const arr = out.get(code) ?? [];
    arr.push(r);
    out.set(code, arr);
  }
  for (const [k, arr] of out) {
    // one record per fiscal period (keep the latest report date), sorted
    const byPeriod = new Map<string, EarningsReport>();
    for (const r of arr) {
      const prev = byPeriod.get(r.periodEnd);
      const better = !prev || (r.actual !== null && prev.actual === null) || ((r.actual !== null) === (prev.actual !== null) && r.reportDate > prev.reportDate);
      if (better) byPeriod.set(r.periodEnd, r);
    }
    out.set(k, [...byPeriod.values()].sort((a, b) => (a.reportDate < b.reportDate ? -1 : 1)));
  }
  return out;
}

export function parseTrends(json: unknown): Map<string, EstimateTrend[]> {
  const out = new Map<string, EstimateTrend[]>();
  const groups = (json as { trends?: unknown[] })?.trends;
  if (!Array.isArray(groups)) return out;
  for (const g of groups) {
    const items = (Array.isArray(g) ? g : [g]) as Record<string, unknown>[];
    for (const e of items) {
      if (!e || typeof e !== "object") continue;
      const code = String(e.code ?? "").toUpperCase();
      const periodEnd = day(e.date);
      if (!code || !periodEnd) continue;
      const arr = out.get(code) ?? [];
      arr.push({
        periodEnd,
        period: String(e.period ?? ""),
        epsAvg: num(e.earningsEstimateAvg),
        epsLow: num(e.earningsEstimateLow),
        epsHigh: num(e.earningsEstimateHigh),
        analysts: num(e.earningsEstimateNumberOfAnalysts),
        growth: num(e.earningsEstimateGrowth ?? e.growth),
        revenueAvg: num(e.revenueEstimateAvg),
        current: num(e.epsTrendCurrent ?? e.earningsEstimateAvg),
        d7: num(e.epsTrend7daysAgo),
        d30: num(e.epsTrend30daysAgo),
        d60: num(e.epsTrend60daysAgo),
        d90: num(e.epsTrend90daysAgo),
        up7: num(e.epsRevisionsUpLast7days),
        up30: num(e.epsRevisionsUpLast30days),
        down30: num(e.epsRevisionsDownLast30days),
      });
      out.set(code, arr);
    }
  }
  for (const [k, arr] of out) out.set(k, arr.sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : a.periodEnd > b.periodEnd ? 1 : a.period < b.period ? -1 : 1)));
  return out;
}

// ---------- derived measures ----------

/** Relative change of the consensus over 90 days (falls back to 60/30), with a floor on the denominator for tiny EPS. */
export function revision90(t: EstimateTrend): number | null {
  const now = t.current;
  const then = t.d90 ?? t.d60 ?? t.d30;
  if (now === null || then === null) return null;
  return (now - then) / Math.max(Math.abs(then), 0.1);
}

/** Net share of analysts revising up in the last 30 days, in [-1, 1]. */
export function revisionBreadth(t: EstimateTrend): number | null {
  const up = t.up30 ?? 0;
  const down = t.down30 ?? 0;
  if (t.up30 === null && t.down30 === null) return null;
  const n = Math.max(t.analysts ?? 0, up + down, 1);
  return (up - down) / n;
}

const isQuarter = (p: string) => /q$/i.test(p);

/** Index of the first bar on which a report is known at the close. */
function activationIndex(dates: string[], r: EarningsReport): number {
  // BeforeMarket: known at the report day's close. AfterMarket or unknown timing: from the next session.
  let i = lowerBound(dates, r.reportDate);
  if (i < dates.length && dates[i] === r.reportDate && r.timing !== "BeforeMarket") i++;
  return i;
}

function lowerBound(a: string[], x: string) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export const EARNINGS_WINDOW = 63; // trading days after a report during which its signals are "live"

export interface EarningsSeries {
  /** Standardised unexpected earnings of the latest report, live for 63 trading days. */
  sue: number[];
  /** Price reaction around the latest report in units of normal volatility, live for 63 days. */
  reaction: number[];
  /** 90-day consensus revision of the latest reported quarter (historical) / current quarter (today). */
  revision: number[];
  /** Index of the latest report activation per bar (for display), -1 if none. */
  lastReport: number[];
  reportsUsed: number;
}

/**
 * Build the walk-forward earnings signal series aligned to `dates`.
 * @param prices adjusted closes, @param dailyVol EWMA daily vol known at each bar (for the reaction z-score)
 */
export function earningsSeries(dates: string[], prices: number[], dailyVol: number[], data: EarningsData): EarningsSeries {
  const n = dates.length;
  const sue = new Array(n).fill(NaN);
  const reaction = new Array(n).fill(NaN);
  const revision = new Array(n).fill(NaN);
  const lastReport = new Array(n).fill(-1);
  const reported = data.reports.filter((r) => r.actual !== null);
  const diffs: number[] = [];
  let used = 0;

  // trends of past quarters, keyed by period end
  const trendByPeriod = new Map<string, EstimateTrend>();
  for (const t of data.trends) if (isQuarter(t.period) && !trendByPeriod.has(t.periodEnd)) trendByPeriod.set(t.periodEnd, t);

  for (let k = 0; k < reported.length; k++) {
    const r = reported[k];
    const a = activationIndex(dates, r);
    if (a >= n) continue;
    const next = k + 1 < reported.length ? Math.min(n, activationIndex(dates, reported[k + 1])) : n;
    const end = Math.min(next, a + EARNINGS_WINDOW);

    // SUE: surprise scaled by the spread of the previous (up to 8) surprises, all known before this report
    let s = NaN;
    if (r.estimate !== null && r.actual !== null) {
      const d = r.actual - r.estimate;
      const past = diffs.slice(-8);
      if (past.length >= 4) {
        const sd = std(past);
        const floor = Math.max(0.01, 0.02 * Math.abs(r.estimate));
        s = d / Math.max(sd, floor);
        s = Math.max(-6, Math.min(6, s));
      }
      diffs.push(d);
    }

    // reaction: log return from the close before the news to the close one day after it is known
    const pre = a - 1;
    const post = Math.min(n - 1, a + 1);
    let z = NaN;
    if (pre >= 1 && post > pre && isNum(dailyVol[pre - 1]) && dailyVol[pre - 1] > 0) {
      z = Math.log(prices[post] / prices[pre]) / (dailyVol[pre - 1] * Math.sqrt(post - pre));
      z = Math.max(-8, Math.min(8, z));
    }

    const tr = trendByPeriod.get(r.periodEnd);
    const rev = tr ? revision90(tr) : null;

    for (let t = a; t < end; t++) {
      lastReport[t] = a;
      if (isNum(s)) sue[t] = s;
      if (rev !== null) revision[t] = rev;
      if (isNum(z) && t >= post) reaction[t] = z;
    }
    used++;
  }

  // Today: the live consensus of the next unreported quarter replaces the stale historical value
  const live = currentQuarterTrend(data, dates[n - 1]);
  if (live) {
    const rev = revision90(live);
    if (rev !== null) revision[n - 1] = rev;
  }
  return { sue, reaction, revision, lastReport, reportsUsed: used };
}

/** The consensus record of the next quarter to be reported, as of `asOf`. */
export function currentQuarterTrend(data: EarningsData, asOf: string): EstimateTrend | null {
  const reportedPeriods = new Set(data.reports.filter((r) => r.actual !== null).map((r) => r.periodEnd));
  const q = data.trends.filter((t) => isQuarter(t.period) && !reportedPeriods.has(t.periodEnd) && t.current !== null);
  // the earliest unreported quarter that is not far in the past
  const cutoff = new Date(Date.parse(asOf) - 120 * 86400000).toISOString().slice(0, 10);
  return q.filter((t) => t.periodEnd >= cutoff).sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1))[0] ?? null;
}

export function nextReport(data: EarningsData, asOf: string): EarningsReport | null {
  return data.reports.find((r) => r.actual === null && r.reportDate >= asOf) ?? null;
}

// ---------- synthetic data for demos and tests ----------

/** Quarterly reports for a synthetic price series; surprises are random (no real drift). */
export function syntheticEarnings(dates: string[], seed = 1): EarningsData {
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const reports: EarningsReport[] = [];
  const trends: EstimateTrend[] = [];
  let eps = 1;
  for (let i = 40; i < dates.length + 60; i += 63) {
    const period = dates[Math.min(i, dates.length - 1)];
    const future = i >= dates.length;
    const periodEnd = future ? addDays(dates[dates.length - 1], 30) : period;
    const reportDate = future ? addDays(dates[dates.length - 1], 45) : dates[Math.min(i + 20, dates.length - 1)];
    const estimate = +(eps * (1 + 0.02 * (rnd() - 0.5))).toFixed(2);
    const actual = future ? null : +(estimate + 0.05 * (rnd() - 0.4)).toFixed(2);
    reports.push({
      reportDate,
      periodEnd,
      timing: rnd() < 0.5 ? "BeforeMarket" : "AfterMarket",
      actual,
      estimate,
      surprisePct: actual === null ? null : ((actual - estimate) / Math.abs(estimate)) * 100,
    });
    const d90 = +(estimate * (1 + 0.04 * (rnd() - 0.5))).toFixed(3);
    trends.push({
      periodEnd,
      period: "0q",
      epsAvg: estimate,
      epsLow: estimate * 0.9,
      epsHigh: estimate * 1.1,
      analysts: 20,
      growth: 0.05,
      revenueAvg: null,
      current: estimate,
      d7: estimate,
      d30: +(estimate * 0.995).toFixed(3),
      d60: d90,
      d90,
      up7: Math.floor(rnd() * 3),
      up30: Math.floor(rnd() * 6),
      down30: Math.floor(rnd() * 6),
    });
    eps *= 1.02;
  }
  if (reports.length && dates.length) {
    if (reports[reports.length - 1].reportDate <= dates[dates.length - 1]) {
      // ensure there is an upcoming report
      const last = dates[dates.length - 1];
      reports.push({ reportDate: addDays(last, 40), periodEnd: addDays(last, 20), timing: null, actual: null, estimate: +eps.toFixed(2), surprisePct: null });
    }
  }
  return { symbol: "DEMO", code: "DEMO", reports, trends, source: "Synthetic demo data" };
}

function addDays(d: string, k: number) {
  return new Date(Date.parse(d) + k * 86400000).toISOString().slice(0, 10);
}

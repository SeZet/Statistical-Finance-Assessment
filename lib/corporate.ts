// Corporate data and the walk-forward signals built from it:
//   * insider transactions (EODHD, from SEC Form 4 filings, US stocks only)
//   * dividend and split history (from the price feed: Yahoo Finance or Tiingo, no extra API calls)
//   * historical index membership (EODHD, S&P 500), used as a signal here and by the screeners'
//     survivorship-bias check (lib/survivorship.ts)
//
// Point-in-time rules:
//   * an insider trade counts from the first trading day AFTER its filing date (filings often arrive
//     after the close), never from the earlier trade date;
//   * a dividend counts from its ex-date, a split from its effective date, an index change from its
//     effective date (all are announced earlier, so they were known by then).
import type { Signal } from "./backtest";
import { isNum, rng } from "./stats";

// ---------------------------------------------------------------- types

export interface Dividend {
  /** ex-dividend date */
  date: string;
  /** cash per share, in the same units as the unadjusted (split-adjusted only) close */
  amount: number;
}

export interface Split {
  date: string;
  /** new shares per old share: 4 = 4-for-1 split, 0.1 = 1-for-10 reverse split */
  ratio: number;
}

export interface CorporateEvents {
  dividends: Dividend[];
  splits: Split[];
  /** first date the event history covers (the first price bar) */
  coverageStart: string;
  source: string;
  /** splits that the price feed had not adjusted for and that the app repaired */
  repaired?: Split[];
}

export interface InsiderTrade {
  /** date the filing became public: the point-in-time key */
  filed: string;
  traded: string;
  owner: string;
  title: string;
  /** a senior officer (CEO, CFO, COO, president, chair) */
  officer: boolean;
  /** P = open-market purchase, S = open-market sale */
  type: "P" | "S";
  shares: number | null;
  price: number | null;
  value: number | null;
}

export interface InsiderData {
  symbol: string;
  code: string;
  trades: InsiderTrade[]; // sorted by filing date
  /** first filing date the data is assumed to cover completely */
  coverageStart: string;
  /** true when the API returned its maximum number of records, so older filings may be missing */
  truncated: boolean;
  source: string;
}

export interface MembershipInterval {
  /** effective date the stock joined the index; null = before the data starts */
  start: string | null;
  /** effective date it left the index; null = still a member */
  end: string | null;
}

export interface Membership {
  index: string; // "spx" | "sx5e"
  indexName: string;
  intervals: MembershipInterval[];
  /** whether the stock has been a member at any time in the data */
  everMember: boolean;
  source: string;
}

export interface CorporateInput {
  events?: CorporateEvents | null;
  insiders?: InsiderData | null;
  membership?: Membership | null;
}

// ---------------------------------------------------------------- small helpers

const DAY = 86400000;
export const addDays = (d: string, k: number) => new Date(Date.parse(d) + k * DAY).toISOString().slice(0, 10);
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "" || v === "NA") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
};
const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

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

// ---------------------------------------------------------------- dividends and splits: parsing

interface YahooEvents {
  dividends?: Record<string, { amount?: number; date?: number }>;
  splits?: Record<string, { date?: number; numerator?: number; denominator?: number; splitRatio?: string }>;
}

/** Dividends and splits from the `events` part of Yahoo's chart response (requested with events=div,split). */
export function parseYahooEvents(ev: YahooEvents | undefined | null, gmtoffset: number, coverageStart: string): CorporateEvents {
  const toDate = (ts: number) => new Date(ts * 1000 + gmtoffset * 1000).toISOString().slice(0, 10);
  const dividends: Dividend[] = [];
  const splits: Split[] = [];
  for (const d of Object.values(ev?.dividends ?? {})) {
    const amount = num(d?.amount);
    if (amount !== null && amount > 0 && typeof d?.date === "number") dividends.push({ date: toDate(d.date), amount });
  }
  for (const s of Object.values(ev?.splits ?? {})) {
    const nu = num(s?.numerator);
    const de = num(s?.denominator);
    if (nu && de && nu > 0 && de > 0 && nu !== de && typeof s?.date === "number") splits.push({ date: toDate(s.date), ratio: nu / de });
  }
  return { dividends: dedupe(dividends), splits: splits.sort((a, b) => (a.date < b.date ? -1 : 1)), coverageStart, source: "Yahoo Finance" };
}

/** Tiingo daily rows carry divCash (cash dividend on the ex-date) and splitFactor (1 on normal days). */
export function parseTiingoEvents(rows: { date: string; divCash?: number; splitFactor?: number }[], coverageStart: string): CorporateEvents {
  const dividends: Dividend[] = [];
  const splits: Split[] = [];
  for (const r of rows) {
    const d = day(r.date);
    if (!d) continue;
    if (isNum(r.divCash ?? NaN) && (r.divCash as number) > 0) dividends.push({ date: d, amount: r.divCash as number });
    if (isNum(r.splitFactor ?? NaN) && r.splitFactor !== 1 && (r.splitFactor as number) > 0) splits.push({ date: d, ratio: r.splitFactor as number });
  }
  return { dividends: dedupe(dividends), splits, coverageStart, source: "Tiingo" };
}

function dedupe(divs: Dividend[]): Dividend[] {
  const by = new Map<string, Dividend>();
  for (const d of divs) {
    const prev = by.get(d.date);
    by.set(d.date, prev ? { date: d.date, amount: prev.amount + d.amount } : d);
  }
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// ---------------------------------------------------------------- split repair

interface PriceBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

/**
 * Free price feeds occasionally miss a split: the history before it is not rescaled, so a 4-for-1 split
 * shows up as a −75% "crash". For every known split, if the price jumps by almost exactly the split ratio
 * on its effective date, rescale everything before it. Returns the repaired bars and the splits fixed.
 */
export function repairSplits<B extends PriceBar>(bars: B[], splits: Split[]): { bars: B[]; repaired: Split[] } {
  const repaired: Split[] = [];
  if (!splits.length || bars.length < 2) return { bars, repaired };
  let out = bars;
  const dates = bars.map((b) => b.date);
  for (const s of splits) {
    if (!(s.ratio > 0) || Math.abs(Math.log(s.ratio)) < Math.log(1.2)) continue; // tiny ratios are indistinguishable from noise
    const i = lowerBound(dates, s.date);
    if (i < 1 || i >= out.length) continue;
    const jumpAdj = Math.log(out[i].adjClose / out[i - 1].adjClose);
    const jumpClose = Math.log(out[i].close / out[i - 1].close);
    const lr = Math.log(s.ratio);
    // an unadjusted split moves the price by −log(ratio); allow ±25% for the day's own move
    const missing = (j: number) => Math.abs(j + lr) < 0.25 && Math.abs(j) > 0.5 * Math.abs(lr);
    const fixAdj = missing(jumpAdj);
    const fixClose = missing(jumpClose);
    if (!fixAdj && !fixClose) continue;
    if (out === bars) out = bars.map((b) => ({ ...b }));
    for (let k = 0; k < i; k++) {
      const b = out[k];
      if (fixAdj) b.adjClose /= s.ratio;
      if (fixClose) {
        b.open /= s.ratio;
        b.high /= s.ratio;
        b.low /= s.ratio;
        b.close /= s.ratio;
        b.volume *= s.ratio;
      }
    }
    repaired.push(s);
  }
  return { bars: out, repaired };
}

// ---------------------------------------------------------------- dividends and splits: series

export const DIV_TREND_LABELS = ["No dividend", "Cut or suspended", "Held", "Raised", "Initiated or resumed"];
export const SPLIT_LABELS = ["No split in the past year", "Split in the past year", "Reverse split in the past year"];

export interface DividendSeries {
  /** trailing 12-month dividends ÷ close */
  yieldTtm: number[];
  /** category index into DIV_TREND_LABELS: latest dividend vs the one about a year earlier */
  trend: number[];
  /** category index into SPLIT_LABELS */
  split: number[];
}

/**
 * Daily dividend and split series aligned to `dates`. `closes` must be in the same units as the dividend
 * amounts (split-adjusted but not dividend-adjusted closes, as Yahoo reports them).
 */
export function dividendSeries(dates: string[], closes: number[], ev: CorporateEvents): DividendSeries {
  const n = dates.length;
  const yieldTtm = new Array(n).fill(NaN);
  const trend = new Array(n).fill(NaN);
  const split = new Array(n).fill(NaN);
  const divs = ev.dividends;
  const dd = divs.map((d) => d.date);
  const cum = [0];
  for (const d of divs) cum.push(cum[cum.length - 1] + d.amount);
  const sumBetween = (from: string, to: string) => {
    // dividends with from < date <= to
    const a = lowerBound(dd, addDays(from, 1));
    const b = lowerBound(dd, addDays(to, 1));
    return { sum: cum[b] - cum[a], count: b - a, lastIdx: b - 1 };
  };
  for (let t = 0; t < n; t++) {
    const D = dates[t];
    // yield: needs a full year of event coverage
    if (addDays(D, -365) >= ev.coverageStart && closes[t] > 0) {
      const y = sumBetween(addDays(D, -365), D).sum / closes[t];
      yieldTtm[t] = Math.min(y, 0.5); // a value above 50% is a data error or a huge special dividend
    }
    // trend: needs a bit over a year of coverage
    if (addDays(D, -400) >= ev.coverageStart) trend[t] = divTrendAt(divs, dd, D, ev.coverageStart);
    // splits: effective date known in advance, live for a year
    let s = 0;
    for (const sp of ev.splits) {
      if (sp.date <= D && sp.date > addDays(D, -365)) s = sp.ratio > 1 ? 1 : 2;
    }
    if (D >= ev.coverageStart) split[t] = s;
  }
  return { yieldTtm, trend, split };
}

function divTrendAt(divs: Dividend[], dd: string[], D: string, coverageStart: string): number {
  const k = lowerBound(dd, addDays(D, 1)) - 1; // latest dividend with ex-date <= D
  const recent = k >= 0 && dd[k] > addDays(D, -400);
  if (!recent) {
    // nothing in the last ~13 months: suspended if there was one in the year before that
    // (a "cut" is only visible inside the data; before that it counts as no dividend)
    const j = lowerBound(dd, addDays(D, -800));
    return k >= 0 && j <= k ? 1 : 0;
  }
  const last = divs[k];
  const target = Date.parse(last.date) - 365 * DAY;
  let best = -1;
  let bestGap = Infinity;
  for (let i = k - 1; i >= 0; i--) {
    const gap = Math.abs(Date.parse(dd[i]) - target) / DAY;
    if (dd[i] < addDays(last.date, -500)) break;
    if (gap <= 60 && gap < bestGap) {
      best = i;
      bestGap = gap;
    }
  }
  if (best < 0) {
    // no payment about a year earlier: "initiated or resumed" while the current run of payments (no gap
    // over 400 days) is younger than about a year and we can see that nothing was paid before it
    let run = k;
    while (run > 0 && Date.parse(dd[run]) - Date.parse(dd[run - 1]) <= 400 * DAY) run--;
    const young = dd[run] > addDays(last.date, -425);
    return young && addDays(dd[run], -400) >= coverageStart ? 4 : 2;
  }
  const ratio = last.amount / divs[best].amount;
  if (ratio < 0.95) return 1;
  if (ratio > 1.02) return 3;
  return 2;
}

// ---------------------------------------------------------------- insiders: parsing

const OFFICER = /\b(chief|ceo|cfo|coo|president|chair(man|woman|person)?)\b/i;

/**
 * Parse EODHD insider transactions. Accepts the /insider-transactions list (fields date, reportDate,
 * transactionDate, transactionCode, transactionAmount, transactionPrice, ownerName, ownerTitle) and the
 * newer /sec-filings/{code}/form4 format (data[].filed_at, non_derivative[].transaction_code, ...).
 * Only open-market purchases (P) and sales (S) are kept; grants, option exercises and gifts are not
 * investment decisions.
 */
export function parseInsiders(json: unknown): InsiderTrade[] {
  const out: InsiderTrade[] = [];
  type Raw = Omit<Partial<InsiderTrade>, "filed" | "type"> & { filed: string | null; type: string };
  const push = (t: Raw) => {
    const type = t.type.toUpperCase();
    if (!t.filed || (type !== "P" && type !== "S")) return;
    const title = (t.title ?? "").trim();
    out.push({
      filed: t.filed,
      traded: t.traded ?? t.filed,
      owner: (t.owner ?? "").trim() || "Unknown insider",
      title,
      officer: OFFICER.test(title),
      type,
      shares: t.shares ?? null,
      price: t.price ?? null,
      value: t.value ?? (t.shares !== null && t.shares !== undefined && t.price !== null && t.price !== undefined ? t.shares * t.price : null),
    });
  };
  const list: unknown[] = Array.isArray(json) ? json : Array.isArray((json as { data?: unknown[] })?.data) ? (json as { data: unknown[] }).data : [];
  for (const raw of list as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object") continue;
    if (Array.isArray(raw.non_derivative)) {
      const filed = day(raw.filed_at) ?? day(raw.period_of_report);
      for (const x of raw.non_derivative as Record<string, unknown>[]) {
        const officerTitle = typeof x.officer_title === "string" ? x.officer_title : "";
        const title = officerTitle || (x.is_director ? "Director" : x.is_ten_percent_owner ? "10% owner" : "");
        push({
          filed,
          traded: day(x.transaction_date) ?? filed ?? undefined,
          owner: String(x.reporting_owner_name ?? ""),
          title,
          type: String(x.transaction_code ?? ""),
          shares: num(x.shares_amount),
          price: num(x.price_per_share),
          value: num(x.total_value),
        });
      }
      continue;
    }
    const filed = day(raw.reportDate) ?? day(raw.date) ?? day(raw.transactionDate);
    push({
      filed,
      traded: day(raw.transactionDate) ?? filed ?? undefined,
      owner: String(raw.ownerName ?? ""),
      title: String(raw.ownerTitle ?? raw.ownerRelationship ?? ""),
      type: String(raw.transactionCode ?? ""),
      shares: num(raw.transactionAmount),
      price: num(raw.transactionPrice),
      value: null,
    });
  }
  return out.sort((a, b) => (a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : 0));
}

// ---------------------------------------------------------------- insiders: series

export const INSIDER_BUY_WINDOW = 91; // calendar days
export const INSIDER_NET_WINDOW = 182;

export interface InsiderSeries {
  /** distinct insiders with open-market purchases filed in the last 91 days */
  buyers: number[];
  /** distinct buyers − distinct sellers, filings of the last 182 days */
  net: number[];
}

/** Sliding window over the filings sorted by filing date. A filing counts from the first bar dated after it. */
export function insiderSeries(dates: string[], data: InsiderData): InsiderSeries {
  const n = dates.length;
  const buyers = new Array(n).fill(NaN);
  const net = new Array(n).fill(NaN);
  const tr = data.trades;
  const filed = tr.map((x) => x.filed);
  const b90 = new Map<string, number>();
  const b182 = new Map<string, number>();
  const s182 = new Map<string, number>();
  const inc = (m: Map<string, number>, k: string, d: number) => {
    const v = (m.get(k) ?? 0) + d;
    if (v <= 0) m.delete(k);
    else m.set(k, v);
  };
  let add = 0; // next trade to enter the windows
  let out90 = 0; // next trade to leave the 91-day window
  let out182 = 0;
  for (let t = 0; t < n; t++) {
    const D = dates[t];
    const hi = lowerBound(filed, D);
    while (add < hi) {
      const x = tr[add++];
      if (x.type === "P") {
        inc(b90, x.owner, 1);
        inc(b182, x.owner, 1);
      } else inc(s182, x.owner, 1);
    }
    const c90 = addDays(D, -INSIDER_BUY_WINDOW);
    const c182 = addDays(D, -INSIDER_NET_WINDOW);
    while (out90 < add && filed[out90] < c90) {
      const x = tr[out90++];
      if (x.type === "P") inc(b90, x.owner, -1);
    }
    while (out182 < add && filed[out182] < c182) {
      const x = tr[out182++];
      if (x.type === "P") inc(b182, x.owner, -1);
      else inc(s182, x.owner, -1);
    }
    if (c182 < data.coverageStart) continue;
    buyers[t] = b90.size;
    net[t] = b182.size - s182.size;
  }
  return { buyers, net };
}

// ---------------------------------------------------------------- index membership

export const MEMBERSHIP_LABELS = ["Not in the index", "Added in the last 6 months", "Member", "Removed in the last 6 months"];

export function isMemberOn(intervals: MembershipInterval[], d: string): boolean {
  return intervals.some((iv) => (iv.start === null || iv.start <= d) && (iv.end === null || d < iv.end));
}

/** Category series (MEMBERSHIP_LABELS) from effective dates, which are announced about a week ahead. */
export function membershipSeries(dates: string[], intervals: MembershipInterval[]): number[] {
  return dates.map((D) => {
    const cut = addDays(D, -182);
    if (isMemberOn(intervals, D)) return intervals.some((iv) => iv.start !== null && iv.start <= D && iv.start > cut && (iv.end === null || D < iv.end)) ? 1 : 2;
    return intervals.some((iv) => iv.end !== null && iv.end <= D && iv.end > cut) ? 3 : 0;
  });
}

// ---------------------------------------------------------------- signals

export interface CorporateSeries {
  dividends: DividendSeries | null;
  insiders: InsiderSeries | null;
  membership: number[] | null;
}

export const CORPORATE_FAMILIES = { insiders: "Insider trading", dividends: "Dividends & splits", index: "Index membership" };

/** Counts of valid values per category / bucket edge, to skip signals that never change. */
function distinctStates(values: number[], bucket: (v: number) => number, min = 40): number {
  const counts = new Map<number, number>();
  for (const v of values) if (isNum(v)) counts.set(bucket(v), (counts.get(bucket(v)) ?? 0) + 1);
  return [...counts.values()].filter((c) => c >= min).length;
}

const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

/**
 * Build the corporate series for the analysis window and the bucket signals worth testing. A signal is
 * only added when it has at least a year of values and takes at least two different states for 40+ days
 * (a stock that never paid a dividend gets no dividend signals).
 */
export function corporateSignals(dates: string[], closes: number[], input: CorporateInput | null | undefined): { series: CorporateSeries; signals: Signal[] } {
  const series: CorporateSeries = { dividends: null, insiders: null, membership: null };
  const signals: Signal[] = [];
  if (!input) return { series, signals };
  const enough = (xs: number[]) => xs.filter(isNum).length >= 252;

  if (input.insiders) {
    const s = insiderSeries(dates, input.insiders);
    series.insiders = s;
    const buyEdges = [0.5, 1.5, 2.5];
    const bk = (e: number[]) => (v: number) => e.filter((x) => v >= x).length;
    if (enough(s.buyers) && distinctStates(s.buyers, bk(buyEdges)) >= 2)
      signals.push({
        id: "insiderbuy",
        name: "Insider buying (last 3 months)",
        family: CORPORATE_FAMILIES.insiders,
        guideAnchor: "insider-buying",
        kind: "bucket",
        values: s.buyers,
        bucketing: { type: "fixed", edges: buyEdges, labels: ["No insider purchases", "1 insider bought", "2 insiders bought", "Cluster: 3+ insiders bought"] },
        formatValue: (v) => (v === 0 ? "no purchases" : `${v} insider${v === 1 ? "" : "s"} bought`),
      });
    const netEdges = [-2.5, -0.5, 0.5];
    if (enough(s.net) && distinctStates(s.net, bk(netEdges)) >= 2)
      signals.push({
        id: "insidernet",
        name: "Insider net trading (last 6 months)",
        family: CORPORATE_FAMILIES.insiders,
        guideAnchor: "insider-net",
        kind: "bucket",
        values: s.net,
        bucketing: { type: "fixed", edges: netEdges, labels: ["Broad selling (3+ more sellers)", "Some net selling", "Balanced or no trades", "Net buying"] },
        formatValue: (v) => `${v >= 0 ? "+" : ""}${v} buyers − sellers`,
      });
  }

  if (input.events) {
    const s = dividendSeries(dates, closes, input.events);
    series.dividends = s;
    const payingShare = s.yieldTtm.filter((v) => isNum(v) && v > 0).length / Math.max(1, s.yieldTtm.filter(isNum).length);
    // yield relative to the stock's own history (quintiles): only for regular payers
    if (enough(s.yieldTtm) && payingShare > 0.9)
      signals.push({
        id: "divyield",
        name: "Dividend yield (trailing 12 months)",
        family: CORPORATE_FAMILIES.dividends,
        guideAnchor: "dividend-yield",
        kind: "bucket",
        values: s.yieldTtm,
        bucketing: { type: "quantile", bins: 5 },
        formatValue: (v) => pct(v, 2),
      });
    const cat = (v: number) => Math.round(v);
    if (enough(s.trend) && distinctStates(s.trend, cat) >= 2)
      signals.push({
        id: "divtrend",
        name: "Dividend trend (latest vs a year earlier)",
        family: CORPORATE_FAMILIES.dividends,
        guideAnchor: "dividend-trend",
        kind: "bucket",
        values: s.trend,
        bucketing: { type: "category", labels: DIV_TREND_LABELS },
        formatValue: (v) => DIV_TREND_LABELS[v] ?? "",
      });
    if (enough(s.split) && distinctStates(s.split, cat) >= 2)
      signals.push({
        id: "split",
        name: "Stock split in the past year",
        family: CORPORATE_FAMILIES.dividends,
        guideAnchor: "stock-splits",
        kind: "bucket",
        values: s.split,
        bucketing: { type: "category", labels: SPLIT_LABELS },
        formatValue: (v) => SPLIT_LABELS[v] ?? "",
      });
  }

  if (input.membership && input.membership.everMember) {
    const s = membershipSeries(dates, input.membership.intervals);
    series.membership = s;
    if (distinctStates(s, (v) => v) >= 2)
      signals.push({
        id: "indexmember",
        name: `Index membership (${input.membership.indexName})`,
        family: CORPORATE_FAMILIES.index,
        guideAnchor: "index-membership-signal",
        kind: "bucket",
        values: s,
        bucketing: { type: "category", labels: MEMBERSHIP_LABELS },
        formatValue: (v) => MEMBERSHIP_LABELS[v] ?? "",
      });
  }
  return { series, signals };
}

// ---------------------------------------------------------------- synthetic data for DEMO tickers

/** Quarterly dividends with occasional raises and one cut, plus one 2-for-1 split. No real edge. */
export function syntheticEvents(dates: string[], closes: number[], seed = 1): CorporateEvents {
  const r = rng(seed * 7 + 3);
  const dividends: Dividend[] = [];
  let amt = closes[0] * 0.006;
  for (let i = 30; i < dates.length; i += 63) {
    if (r.uniform() < 0.25) amt *= 1.05 + 0.1 * r.uniform();
    else if (r.uniform() < 0.04) amt *= 0.5;
    dividends.push({ date: dates[i], amount: +amt.toFixed(4) });
  }
  const mid = dates[Math.floor(dates.length * 0.6)];
  return { dividends, splits: mid ? [{ date: mid, ratio: 2 }] : [], coverageStart: dates[0], source: "Synthetic demo data" };
}

/** Random insider purchases and sales (no relation to later returns). */
export function syntheticInsiders(dates: string[], seed = 1): InsiderData {
  const r = rng(seed * 13 + 5);
  const owners = ["A. Example (CEO)", "B. Example (CFO)", "C. Example (Director)", "D. Example (Director)", "E. Example (President)", "F. Example (Director)"];
  const trades: InsiderTrade[] = [];
  for (let i = 0; i < dates.length; i += 5) {
    const u = r.uniform();
    if (u > 0.06) continue;
    const who = owners[Math.floor(r.uniform() * owners.length)];
    const buy = r.uniform() < 0.35;
    const shares = Math.round(1000 + 20000 * r.uniform());
    trades.push({
      filed: dates[Math.min(dates.length - 1, i + 2)],
      traded: dates[i],
      owner: who,
      title: who.slice(who.indexOf("(") + 1, -1),
      officer: OFFICER.test(who),
      type: buy ? "P" : "S",
      shares,
      price: null,
      value: null,
    });
  }
  return { symbol: "DEMO", code: "DEMO", trades, coverageStart: dates[0], truncated: false, source: "Synthetic demo data" };
}

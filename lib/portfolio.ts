// Turns a set of holdings (ticker + number of shares) into one price series that the normal analysis
// can run on: the "current portfolio held through history".
//
// Method: today's weights (shares × last price, converted to USD) are applied to every past day's
// returns, i.e. a constant-mix portfolio rebalanced daily to today's weights. Dividends are included
// through adjusted prices. On a day when a holding has no quote (exchange holiday) its return is 0.
// Before a holding's first quote, the remaining holdings are re-weighted; the series starts once
// holdings worth at least MIN_COVERAGE of today's value have data.
import { isCryptoSymbol } from "./calendar";
import type { Bar } from "./analyze";
import { isNum } from "./stats";

export interface Holding {
  symbol: string;
  shares: number;
  name?: string;
}

export interface HoldingData {
  symbol: string;
  name: string;
  shares: number;
  currency: string;
  bars: Bar[];
}

export interface FxSeries {
  /** USD per unit of the holding's quote currency, by date */
  dates: string[];
  rate: number[];
  scale: number; // e.g. 0.01 for prices quoted in pence (GBp)
}

export interface PortfolioLine {
  symbol: string;
  name: string;
  shares: number;
  currency: string;
  price: number; // last close, own currency
  valueUsd: number;
  weight: number;
  firstDate: string;
}

export interface PortfolioSeries {
  bars: Bar[];
  lines: PortfolioLine[];
  totalUsd: number;
  start: string;
  /** holdings whose history starts after the portfolio series starts (re-weighted before that) */
  late: string[];
}

export const MIN_COVERAGE = 0.8;
export const MAX_HOLDINGS = 40;

/** Yahoo FX ticker that converts a quote currency to USD. */
export function fxTicker(currency: string): { symbol: string; scale: number } | null {
  if (!currency || currency === "USD") return null;
  if (currency === "GBp" || currency === "GBX") return { symbol: "GBPUSD=X", scale: 0.01 };
  if (currency === "ILA") return { symbol: "ILSUSD=X", scale: 0.01 };
  if (currency === "ZAc") return { symbol: "ZARUSD=X", scale: 0.01 };
  return { symbol: `${currency.toUpperCase()}USD=X`, scale: 1 };
}

/** Value of `x` (forward-filled) at each date of `dates`; NaN before the first observation. */
function alignFfill(dates: string[], srcDates: string[], src: number[]): number[] {
  const out = new Array(dates.length).fill(NaN);
  let j = 0;
  let last = NaN;
  for (let i = 0; i < dates.length; i++) {
    while (j < srcDates.length && srcDates[j] <= dates[i]) {
      if (isNum(src[j]) && src[j] > 0) last = src[j];
      j++;
    }
    out[i] = last;
  }
  return out;
}

export function buildPortfolio(holdings: HoldingData[], fx: Record<string, FxSeries | undefined> = {}): PortfolioSeries {
  const usable = holdings.filter((h) => h.shares > 0 && h.bars.length > 1);
  if (!usable.length) throw new Error("Add at least one holding with a positive number of shares.");

  // calendar: union of all trading days. Crypto trades at weekends too; when the portfolio also holds
  // stocks, coins are sampled on stock trading days (a Monday return then includes the weekend).
  const dateSet = new Set<string>();
  const stocks = usable.filter((h) => !isCryptoSymbol(h.symbol));
  for (const h of stocks.length ? stocks : usable) for (const b of h.bars) dateSet.add(b.date);
  const dates = [...dateSet].sort();
  const n = dates.length;

  // aligned adjusted prices (own currency) and USD conversion factors
  const adj: number[][] = [];
  const conv: number[][] = [];
  const lines: PortfolioLine[] = [];
  for (const h of usable) {
    adj.push(alignFfill(dates, h.bars.map((b) => b.date), h.bars.map((b) => b.adjClose)));
    const f = fx[h.currency];
    const c = f ? alignFfill(dates, f.dates, f.rate).map((r) => r * f.scale) : new Array(n).fill(1);
    // before the first FX quote, use the first available rate
    const firstFx = c.find(isNum) ?? 1;
    conv.push(c.map((v) => (isNum(v) ? v : firstFx)));
    const lastBar = h.bars[h.bars.length - 1];
    lines.push({
      symbol: h.symbol,
      name: h.name,
      shares: h.shares,
      currency: h.currency,
      price: lastBar.close,
      valueUsd: h.shares * lastBar.close * conv[conv.length - 1][n - 1],
      weight: 0,
      firstDate: h.bars[0].date,
    });
  }
  const totalUsd = lines.reduce((s, l) => s + l.valueUsd, 0);
  if (!(totalUsd > 0)) throw new Error("Could not value the portfolio (no prices).");
  lines.forEach((l) => (l.weight = l.valueUsd / totalUsd));

  // first date with enough coverage
  let start = 0;
  while (start < n - 1) {
    const cov = lines.reduce((s, l, i) => s + (isNum(adj[i][start]) ? l.weight : 0), 0);
    if (cov >= MIN_COVERAGE) break;
    start++;
  }

  // daily constant-mix returns in USD
  const level = new Array(n).fill(NaN);
  level[start] = 1;
  for (let t = start + 1; t < n; t++) {
    let r = 0;
    let w = 0;
    for (let i = 0; i < lines.length; i++) {
      const p0 = adj[i][t - 1];
      const p1 = adj[i][t];
      if (!isNum(p0) || !isNum(p1)) continue;
      const ri = ((p1 * conv[i][t]) / (p0 * conv[i][t - 1])) - 1;
      r += lines[i].weight * ri;
      w += lines[i].weight;
    }
    level[t] = level[t - 1] * (1 + (w > 0 ? r / w : 0));
  }
  const k = totalUsd / level[n - 1];
  const bars: Bar[] = [];
  for (let t = start; t < n; t++) {
    const v = level[t] * k;
    bars.push({ date: dates[t], open: v, high: v, low: v, close: v, adjClose: v, volume: 0 });
  }
  const startDate = dates[start];
  return {
    bars,
    lines: lines.sort((a, b) => b.valueUsd - a.valueUsd),
    totalUsd,
    start: startDate,
    late: lines.filter((l) => l.firstDate > startDate).map((l) => l.symbol),
  };
}

// ---------- persistence (browser) ----------

const KEY = "sfa.portfolio.v1";

export function loadHoldings(): Holding[] {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    const list = raw ? (JSON.parse(raw) as Holding[]) : [];
    return Array.isArray(list) ? list.filter((h) => h && typeof h.symbol === "string" && Number.isFinite(h.shares)) : [];
  } catch {
    return [];
  }
}

export function saveHoldings(h: Holding[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* private mode etc. */
  }
}

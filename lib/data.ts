// Server-side market data fetchers. Runs inside the Vercel serverless function (app/api/history).
// Primary source: Yahoo Finance chart API (free, no key, unofficial).
// Fallbacks: Stooq CSV (free, no key) and Tiingo (free key, optional: set TIINGO_API_KEY).
import type { Bar } from "./analyze";
import { currencyOf, isNonUs } from "./markets";
import { parseTiingoEvents, parseYahooEvents, repairSplits, type CorporateEvents } from "./corporate";
import { isCryptoSymbol } from "./calendar";

export interface History {
  symbol: string;
  name: string;
  currency: string;
  source: string;
  bars: Bar[];
  /** Dividends and splits from the same feed (Yahoo, Tiingo); absent for Stooq. */
  events?: CorporateEvents;
}

/** Attach the feed's dividends and splits, repairing any split the feed forgot to adjust for. */
function withEvents(h: History, events: CorporateEvents): History {
  const { bars, repaired } = repairSplits(h.bars, events.splits);
  return { ...h, bars, events: repaired.length ? { ...events, repaired } : events };
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export const SYMBOL_RE = /^[A-Za-z0-9.\-^=]{1,15}$/;

function clean(bars: Bar[]): Bar[] {
  const seen = new Set<string>();
  return bars
    .filter((b) => Number.isFinite(b.adjClose) && b.adjClose > 0 && Number.isFinite(b.close) && b.close > 0)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .filter((b) => (seen.has(b.date) ? false : (seen.add(b.date), true)));
}

interface YahooChart {
  chart: {
    result?: {
      meta: { symbol: string; currency?: string; longName?: string; shortName?: string; gmtoffset?: number };
      timestamp?: number[];
      indicators: {
        quote: { open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[]; volume: (number | null)[] }[];
        adjclose?: { adjclose: (number | null)[] }[];
      };
      events?: Parameters<typeof parseYahooEvents>[0];
    }[];
    error?: { description?: string } | null;
  };
}

export async function fetchYahoo(symbol: string): Promise<History> {
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
  let lastErr: unknown;
  for (const host of hosts) {
    try {
      // Note: "range=max" makes Yahoo silently downgrade to monthly bars, so request an explicit
      // daily window via period1/period2 instead.
      const period2 = Math.floor(Date.now() / 1000);
      const period1 = period2 - 25 * 365 * 86400;
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${period2}&interval=1d&events=div%2Csplit&includeAdjustedClose=true`;
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, next: { revalidate: 3600 } });
      if (res.status === 404) throw new Error(`Unknown ticker "${symbol}"`);
      if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
      const json = (await res.json()) as YahooChart;
      const r = json.chart.result?.[0];
      if (!r || !r.timestamp) throw new Error(json.chart.error?.description || `No data for "${symbol}"`);
      const q = r.indicators.quote[0];
      const adj = r.indicators.adjclose?.[0]?.adjclose ?? q.close;
      const offset = (r.meta.gmtoffset ?? -18000) * 1000;
      const bars: Bar[] = r.timestamp.map((ts, i) => ({
        date: new Date(ts * 1000 + offset).toISOString().slice(0, 10),
        open: q.open[i] ?? NaN,
        high: q.high[i] ?? NaN,
        low: q.low[i] ?? NaN,
        close: q.close[i] ?? NaN,
        adjClose: adj[i] ?? NaN,
        volume: q.volume[i] ?? 0,
      }));
      const cleaned = clean(bars);
      const h: History = {
        symbol: r.meta.symbol,
        name: r.meta.longName || r.meta.shortName || r.meta.symbol,
        currency: r.meta.currency || "USD",
        source: "Yahoo Finance",
        bars: cleaned,
      };
      return cleaned.length ? withEvents(h, parseYahooEvents(r.events, r.meta.gmtoffset ?? -18000, cleaned[0].date)) : h;
    } catch (e) {
      lastErr = e;
      if (e instanceof Error && e.message.startsWith("Unknown ticker")) throw e;
    }
  }
  throw lastErr;
}

export async function fetchStooq(symbol: string): Promise<History> {
  const s = symbol.includes(".") ? symbol.toLowerCase() : `${symbol.toLowerCase()}.us`;
  const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(s)}&i=d`, {
    headers: { "User-Agent": UA },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`Stooq HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.trim().split(/\r?\n/);
  if (!lines[0]?.toLowerCase().startsWith("date")) throw new Error("Stooq returned no data");
  const bars: Bar[] = lines.slice(1).map((line) => {
    const [date, open, high, low, close, volume] = line.split(",");
    // Stooq prices are already split- and dividend-adjusted
    return { date, open: +open, high: +high, low: +low, close: +close, adjClose: +close, volume: +(volume ?? 0) };
  });
  if (bars.length < 10) throw new Error(`No data for "${symbol}"`);
  return { symbol: symbol.toUpperCase(), name: symbol.toUpperCase(), currency: currencyOf(symbol), source: "Stooq", bars: clean(bars) };
}

export async function fetchTiingo(symbol: string, key: string): Promise<History> {
  const t = encodeURIComponent(symbol.toLowerCase().replace(".", "-"));
  const headers = { "Content-Type": "application/json", Authorization: `Token ${key}` };
  const [res, metaRes] = await Promise.all([
    fetch(`https://api.tiingo.com/tiingo/daily/${t}/prices?startDate=${startDate()}&resampleFreq=daily`, { headers, cache: "no-store" }),
    fetch(`https://api.tiingo.com/tiingo/daily/${t}`, { headers, next: { revalidate: 86400 } }).catch(() => null),
  ]);
  if (res.status === 404) throw new Error(`Unknown ticker "${symbol}"`);
  if (res.status === 401 || res.status === 403) throw new Error("Tiingo rejected the API key (check TIINGO_API_KEY)");
  if (res.status === 429) throw new Error("Tiingo rate limit reached (free tier: 50 tickers per hour, 1,000 requests per day)");
  if (!res.ok) throw new Error(`Tiingo HTTP ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const rows = (await res.json()) as {
    date: string;
    close: number;
    adjClose: number;
    volume: number;
    open: number;
    high: number;
    low: number;
    divCash?: number;
    splitFactor?: number;
  }[];
  if (!Array.isArray(rows)) throw new Error("Tiingo returned an unexpected response");
  let name = symbol.toUpperCase();
  try {
    if (metaRes?.ok) name = ((await metaRes.json()) as { name?: string }).name || name;
  } catch {
    /* name is optional */
  }
  const bars: Bar[] = rows.map((r) => ({
    date: r.date.slice(0, 10),
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    adjClose: r.adjClose,
    volume: r.volume,
  }));
  const cleaned = clean(bars);
  const h: History = { symbol: symbol.toUpperCase(), name, currency: "USD", source: "Tiingo", bars: cleaned };
  // Tiingo's close is unadjusted and divCash is the cash paid, so dividend yields use the same units.
  return cleaned.length ? { ...h, events: parseTiingoEvents(rows, cleaned[0].date) } : h;
}

/** Crypto daily prices from Tiingo (e.g. BTC-USD → btcusd). Needs the same free TIINGO_API_KEY. */
export async function fetchTiingoCrypto(symbol: string, key: string): Promise<History> {
  const t = symbol.toLowerCase().replace("-", "");
  const res = await fetch(`https://api.tiingo.com/tiingo/crypto/prices?tickers=${encodeURIComponent(t)}&startDate=${startDate()}&resampleFreq=1day`, {
    headers: { "Content-Type": "application/json", Authorization: `Token ${key}` },
    next: { revalidate: 3600 },
  });
  if (res.status === 401 || res.status === 403) throw new Error("Tiingo rejected the API key (check TIINGO_API_KEY)");
  if (!res.ok) throw new Error(`Tiingo HTTP ${res.status}`);
  const json = (await res.json()) as { priceData?: { date: string; open: number; high: number; low: number; close: number; volume: number }[] }[];
  const rows = Array.isArray(json) ? json[0]?.priceData ?? [] : [];
  if (!rows.length) throw new Error(`No data for "${symbol}"`);
  const bars: Bar[] = rows.map((r) => ({ date: r.date.slice(0, 10), open: r.open, high: r.high, low: r.low, close: r.close, adjClose: r.close, volume: r.volume }));
  return { symbol: symbol.toUpperCase(), name: symbol.toUpperCase(), currency: "USD", source: "Tiingo", bars: clean(bars) };
}

function startDate(): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - 25);
  return d.toISOString().slice(0, 10);
}

export const MIN_BARS = 800;

/** Median gap in calendar days between consecutive bars (≈1.4 for daily data, ≈30 for monthly). */
export function medianGapDays(bars: Bar[]): number {
  const gaps: number[] = [];
  for (let i = Math.max(1, bars.length - 300); i < bars.length; i++) {
    gaps.push((Date.parse(bars[i].date) - Date.parse(bars[i - 1].date)) / 86400000);
  }
  gaps.sort((a, b) => a - b);
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : NaN;
}

/** Why a history is unusable for the analysis, or null if it is fine. */
export function problemWith(h: History): string | null {
  if (h.bars.length < 30) return `only ${h.bars.length} bars`;
  const gap = medianGapDays(h.bars);
  if (!(gap <= 4)) return `data is not daily (median gap ${gap.toFixed(0)} days)`;
  if (h.bars.length < MIN_BARS) return `only ${h.bars.length} daily bars`;
  // a source that has gone stale (e.g. a delisted coin or a dead feed) is worse than a shorter fresh one
  if (Date.now() - Date.parse(h.bars[h.bars.length - 1].date) > 14 * 86400000 && isCryptoSymbol(h.symbol)) return "data is more than two weeks old";
  return null;
}

export interface Attempt {
  source: string;
  ok: boolean;
  bars?: number;
  first?: string;
  last?: string;
  medianGapDays?: number;
  error?: string;
}

export function sources(symbol: string, preferFree = false): [string, () => Promise<History>][] {
  const key = process.env.TIINGO_API_KEY?.trim();
  const tiingo: [string, () => Promise<History>] | null = key ? ["Tiingo", () => fetchTiingo(symbol, key)] : null;
  // Crypto trades every day: Yahoo (e.g. BTC-USD) first, then Tiingo's crypto endpoint. Stooq has no matching symbols.
  if (isCryptoSymbol(symbol)) return [["Yahoo", () => fetchYahoo(symbol)], ...(key ? [["Tiingo", () => fetchTiingoCrypto(symbol, key)] as [string, () => Promise<History>]] : [])];
  const free: [string, () => Promise<History>][] = [
    ["Yahoo", () => fetchYahoo(symbol)],
    ["Stooq", () => fetchStooq(symbol)],
  ];
  // Single-stock lookups use Tiingo first (official API, full daily history). The screener prefers the
  // free sources so 100 tickers don't exhaust Tiingo's free quota (about 50 requests per hour).
  // Tiingo only covers US listings; European tickers (e.g. SAP.DE) and indices come from Yahoo/Stooq.
  if (!tiingo || isNonUs(symbol)) return free;
  return preferFree ? [...free, tiingo] : [tiingo, ...free];
}

export async function fetchHistory(symbol: string, log?: Attempt[], { preferFree = false } = {}): Promise<History> {
  const errors: string[] = [];
  let best: History | null = null;
  let unknown = false;
  for (const [name, fn] of sources(symbol, preferFree)) {
    try {
      const h = await fn();
      const problem = problemWith(h);
      log?.push({ source: name, ok: !problem, bars: h.bars.length, first: h.bars[0]?.date, last: h.bars.at(-1)?.date, medianGapDays: medianGapDays(h.bars), error: problem ?? undefined });
      if (!problem) return h;
      errors.push(`${name}: ${problem}`);
      if (medianGapDays(h.bars) <= 4 && (!best || h.bars.length > best.bars.length)) best = h;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      log?.push({ source: name, ok: false, error: msg });
      if (msg.startsWith("Unknown ticker")) unknown = true;
      errors.push(`${name}: ${msg}`);
    }
  }
  // A genuinely young stock: return the longest daily history we found and let the UI explain.
  if (best) return best;
  if (unknown) throw new Error(`Unknown ticker "${symbol}"`);
  throw new Error(`Could not load data for "${symbol}". ${errors.join("; ")}`);
}

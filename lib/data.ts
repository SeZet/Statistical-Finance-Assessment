// Server-side market data fetchers. Runs inside the Vercel serverless function (app/api/history).
// Primary source: Yahoo Finance chart API (free, no key, unofficial).
// Fallbacks: Stooq CSV (free, no key) and Tiingo (free key, optional: set TIINGO_API_KEY).
import type { Bar } from "./analyze";

export interface History {
  symbol: string;
  name: string;
  currency: string;
  source: string;
  bars: Bar[];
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
    }[];
    error?: { description?: string } | null;
  };
}

export async function fetchYahoo(symbol: string): Promise<History> {
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
  let lastErr: unknown;
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=max&interval=1d&events=div%2Csplit&includeAdjustedClose=true`;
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
      return {
        symbol: r.meta.symbol,
        name: r.meta.longName || r.meta.shortName || r.meta.symbol,
        currency: r.meta.currency || "USD",
        source: "Yahoo Finance",
        bars: clean(bars),
      };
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
  return { symbol: symbol.toUpperCase(), name: symbol.toUpperCase(), currency: "USD", source: "Stooq", bars: clean(bars) };
}

export async function fetchTiingo(symbol: string, key: string): Promise<History> {
  const res = await fetch(
    `https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol.toLowerCase())}/prices?startDate=1990-01-01&token=${encodeURIComponent(key)}`,
    { headers: { "Content-Type": "application/json" }, next: { revalidate: 3600 } },
  );
  if (!res.ok) throw new Error(`Tiingo HTTP ${res.status}`);
  const rows = (await res.json()) as {
    date: string;
    adjOpen: number;
    adjHigh: number;
    adjLow: number;
    close: number;
    adjClose: number;
    volume: number;
    open: number;
    high: number;
    low: number;
  }[];
  const bars: Bar[] = rows.map((r) => ({
    date: r.date.slice(0, 10),
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    adjClose: r.adjClose,
    volume: r.volume,
  }));
  return { symbol: symbol.toUpperCase(), name: symbol.toUpperCase(), currency: "USD", source: "Tiingo", bars: clean(bars) };
}

export async function fetchHistory(symbol: string): Promise<History> {
  const errors: string[] = [];
  const attempts: [string, () => Promise<History>][] = [
    ["Yahoo", () => fetchYahoo(symbol)],
    ["Stooq", () => fetchStooq(symbol)],
  ];
  const key = process.env.TIINGO_API_KEY;
  if (key) attempts.splice(1, 0, ["Tiingo", () => fetchTiingo(symbol, key)]);
  for (const [name, fn] of attempts) {
    try {
      const h = await fn();
      if (h.bars.length >= 30) return h;
      errors.push(`${name}: too little data`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.startsWith("Unknown ticker")) throw e;
      errors.push(`${name}: ${msg}`);
    }
  }
  throw new Error(`Could not load data for "${symbol}". ${errors.join("; ")}`);
}

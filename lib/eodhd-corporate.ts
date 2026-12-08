// Server-side EODHD calls for insider transactions and historical index members (needs EODHD_API_KEY,
// both are part of the Fundamentals plan). Each request costs 10 API calls; responses are cached.
import { eodhdCode } from "./earnings";
import { parseInsiders, type InsiderData } from "./corporate";
import { indexById } from "./universe";
import { parseHistoricalComponents, usSymbol, type IndexHistory } from "./survivorship";

const BASE = "https://eodhd.com/api";

/** Fixed start date so every request for a ticker has the same URL (and hits the cache). */
export const INSIDER_FROM = "2005-01-01";
const INSIDER_LIMIT = 1000;

async function get(path: string, key: string, revalidate: number): Promise<unknown> {
  const url = `${BASE}/${path}${path.includes("?") ? "&" : "?"}api_token=${encodeURIComponent(key)}&fmt=json`;
  const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 401) throw new Error("EODHD rejected the API key (check EODHD_API_KEY)");
  if (res.status === 403) throw new Error("The EODHD plan on this key does not include this data (needs the Fundamentals plan)");
  if (res.status === 402) throw new Error("EODHD daily API limit used up");
  if (res.status === 429) throw new Error("EODHD rate limit reached, try again in a minute");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`EODHD HTTP ${res.status}`);
  return res.json();
}

/** Insider purchases and sales (SEC Form 4) of a US stock since 2005, or null for non-US tickers. */
export async function fetchInsiderData(symbol: string, key: string): Promise<InsiderData | null> {
  const code = eodhdCode(symbol);
  if (!code || !code.endsWith(".US")) return null; // Form 4 filings exist only for US-listed companies
  const json = await get(`insider-transactions?code=${encodeURIComponent(code)}&from=${INSIDER_FROM}&limit=${INSIDER_LIMIT}`, key, 21600);
  const raw = Array.isArray(json) ? json.length : 0;
  const trades = parseInsiders(json);
  const truncated = raw >= INSIDER_LIMIT;
  // When the response is cut off at the limit, only the period the returned filings span is complete.
  const coverageStart = truncated && trades.length ? trades[0].filed : INSIDER_FROM;
  return { symbol, code, trades, coverageStart, truncated, source: "EODHD (SEC Form 4)" };
}

const INDEX_CODES: Record<string, string> = { spx: "GSPC.INDX", sx5e: "SX5E.INDX" };

/** Every stock that has been in the index, with join and leave dates. Only the S&P 500 is known to have history on EODHD. */
export async function fetchIndexHistory(index: string, key: string): Promise<IndexHistory | null> {
  const code = INDEX_CODES[index];
  if (!code) return null;
  const def = indexById(index);
  const json = await get(`fundamentals/${code}?filter=HistoricalTickerComponents`, key, 86400);
  let toSymbol: (c: string, ex: string | null) => string | null = (c) => usSymbol(c);
  if (index === "sx5e") {
    // Euro listings need the home-exchange suffix; known only for current members of the built-in list.
    const known = new Map(def.fallback.map((m) => [m.symbol.split(".")[0], m.symbol]));
    toSymbol = (c) => known.get(c.split(".")[0]) ?? null;
  }
  const rows = parseHistoricalComponents(json, toSymbol);
  if (!rows.length) return null;
  return { index, indexName: def.name, source: `EODHD (${code} historical components)`, asOf: new Date().toISOString().slice(0, 10), rows };
}

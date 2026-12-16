// Server-side EODHD client (needs EODHD_API_KEY). Two calendar endpoints, each 1 API call per request
// for up to ~50 tickers, so a whole screener batch costs 2 calls. Financial statements come from
// /fundamentals, which costs 10 API calls per ticker and is cached for a day.
import { eodhdCode, parseEarnings, parseTrends, type EarningsData } from "./earnings";
import { describeShape, isFundamentalsSymbol, parseFundamentals, type FundamentalsData } from "./fundamentals";

const BASE = "https://eodhd.com/api";

/** Variable names accepted for the key, in order. EODHD_API_KEY is the documented one; the others catch common variants. */
export const EODHD_KEY_NAMES = ["EODHD_API_KEY", "EODHD_API_TOKEN", "EODHD_TOKEN", "EODHD_KEY", "EOD_API_KEY", "EOD_API_TOKEN", "EODHD_APIKEY", "NEXT_PUBLIC_EODHD_API_KEY"];

/** Name of the environment variable that holds the key, or null. */
export function eodhdKeyName(): string | null {
  for (const n of EODHD_KEY_NAMES) if (clean(process.env[n])) return n;
  // tolerate a different spelling or casing, e.g. "Eodhd_Api_Key" or "EODHD_API_KEY " with a trailing space
  const loose = Object.keys(process.env).find((k) => /^\s*eod(hd)?[_-]?(api)?[_-]?(key|token)\s*$/i.test(k) && clean(process.env[k]));
  return loose ?? null;
}

const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim() || null;

export const eodhdKey = () => {
  const n = eodhdKeyName();
  return n ? clean(process.env[n]) : null;
};

async function get(path: string, key: string, revalidate = 21600): Promise<unknown> {
  const url = `${BASE}/${path}${path.includes("?") ? "&" : "?"}api_token=${encodeURIComponent(key)}&fmt=json`;
  const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(25_000) });
  if (res.status === 401) throw new Error("EODHD rejected the API key (check EODHD_API_KEY)");
  if (res.status === 403)
    throw new Error(
      path.startsWith("fundamentals")
        ? "The EODHD plan on this key does not include fundamental data (needs the Fundamentals plan)"
        : "The EODHD plan on this key does not include earnings data (needs Fundamentals or Calendar)",
    );
  if (res.status === 404) throw new Error("EODHD has no data for this ticker");
  if (res.status === 402) throw new Error("EODHD daily API limit used up");
  if (res.status === 429) throw new Error("EODHD rate limit reached, try again in a minute");
  if (!res.ok) throw new Error(`EODHD HTTP ${res.status}`);
  return res.json();
}

/** Earnings history and estimate trends for several tickers (Yahoo-style symbols). Missing tickers are omitted. */
export async function fetchEarningsData(symbols: string[], key: string): Promise<Map<string, EarningsData>> {
  const codes = new Map<string, string>();
  for (const s of symbols) {
    const c = eodhdCode(s);
    if (c) codes.set(c, s);
  }
  const out = new Map<string, EarningsData>();
  if (!codes.size) return out;
  const list = [...codes.keys()].map(encodeURIComponent).join(",");
  const [earn, trends] = await Promise.all([
    get(`calendar/earnings?symbols=${list}`, key),
    get(`calendar/trends?symbols=${list}`, key).catch(() => null), // trends are optional
  ]);
  const reports = parseEarnings(earn);
  const tr = trends ? parseTrends(trends) : new Map();
  for (const [code, symbol] of codes) {
    const r = reports.get(code) ?? [];
    const t = tr.get(code) ?? [];
    if (!r.length && !t.length) continue;
    out.set(symbol, { symbol, code, reports: r, trends: t, source: "EODHD" });
  }
  return out;
}

/** Financial statements for one ticker (10 API calls, cached for a day). Null for ETFs, indices and crypto.
 *  Asks for the needed sections only; if that response cannot be read, retries once with the full object. */
export async function fetchFundamentals(symbol: string, key: string, debug?: Record<string, unknown>): Promise<FundamentalsData | null> {
  const code = eodhdCode(symbol);
  if (!code || !isFundamentalsSymbol(symbol)) return null;
  const path = `fundamentals/${encodeURIComponent(code)}`;
  const filtered = await get(`${path}?filter=General,Financials,outstandingShares`, key, 86400).catch((e) => ({ __error: e instanceof Error ? e.message : String(e) }));
  if (debug) debug.filtered = describeShape(filtered);
  const parsed = (filtered as { __error?: string }).__error ? null : parseFundamentals(filtered, symbol, code);
  if (parsed) return parsed;
  const full = await get(path, key, 86400);
  if (debug) debug.full = describeShape(full);
  return parseFundamentals(full, symbol, code);
}

/** Statements for several tickers in parallel; tickers that fail or have none are omitted. */
export async function fetchFundamentalsMany(symbols: string[], key: string): Promise<Map<string, FundamentalsData>> {
  const out = new Map<string, FundamentalsData>();
  await Promise.all(
    symbols.map(async (s) => {
      const f = await fetchFundamentals(s, key).catch(() => null);
      if (f) out.set(s, f);
    }),
  );
  return out;
}

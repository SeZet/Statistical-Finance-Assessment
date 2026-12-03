// Server-side EODHD client (needs EODHD_API_KEY). Two calendar endpoints, each 1 API call per request
// for up to ~50 tickers, so a whole screener batch costs 2 calls.
import { eodhdCode, parseEarnings, parseTrends, type EarningsData } from "./earnings";

const BASE = "https://eodhd.com/api";

export const eodhdKey = () => process.env.EODHD_API_KEY?.trim() || null;

async function get(path: string, key: string): Promise<unknown> {
  const url = `${BASE}/${path}${path.includes("?") ? "&" : "?"}api_token=${encodeURIComponent(key)}&fmt=json`;
  const res = await fetch(url, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 401) throw new Error("EODHD rejected the API key (check EODHD_API_KEY)");
  if (res.status === 403) throw new Error("The EODHD plan on this key does not include earnings data (needs Fundamentals or Calendar)");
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

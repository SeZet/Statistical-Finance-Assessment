import { NextRequest, NextResponse } from "next/server";
import { SYMBOL_RE, fetchHistory } from "@/lib/data";
import { syntheticBars } from "@/lib/demo";
import { currencyOf } from "@/lib/markets";
import { syntheticEarnings, type EarningsData } from "@/lib/earnings";
import { eodhdKey, fetchEarningsData, fetchFundamentalsMany } from "@/lib/eodhd";
import { syntheticFundamentals, type FundamentalsData } from "@/lib/fundamentals";
import { compactRow, screenStock, type CompactRow } from "@/lib/screen";
import { syntheticEvents, syntheticInsiders } from "@/lib/corporate";
import { fetchInsiderData } from "@/lib/eodhd-corporate";
import { isCryptoSymbol } from "@/lib/calendar";

export const runtime = "nodejs";
// Each request screens a handful of tickers; the browser fans out over the whole index.
export const maxDuration = 60;

const MAX_PER_REQUEST = 6;

export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (!symbols.length || symbols.length > MAX_PER_REQUEST || !symbols.every((s) => SYMBOL_RE.test(s))) {
    return NextResponse.json({ error: `Pass 1–${MAX_PER_REQUEST} valid tickers in ?symbols=` }, { status: 400 });
  }
  // Earnings and estimates for the whole batch (2 EODHD calls) and financial statements (10 calls per
  // stock, cached for a day). Screening continues without them on any error.
  const key = eodhdKey();
  let earnings = new Map<string, EarningsData>();
  let fundamentals = new Map<string, FundamentalsData>();
  if (key)
    [earnings, fundamentals] = await Promise.all([
      fetchEarningsData(symbols, key).catch(() => earnings),
      fetchFundamentalsMany(symbols, key).catch(() => fundamentals),
    ]);
  const results = await Promise.all(
    symbols.map(async (symbol): Promise<{ symbol: string; row?: CompactRow; error?: string }> => {
      try {
        if (symbol.startsWith("DEMO")) {
          // DEMO<n> = synthetic random walk; a suffix such as DEMO3.DE marks it as a euro listing
          const seed = parseInt(symbol.slice(4), 10) || 42;
          const bars = syntheticBars(3100, seed);
          const dates = bars.map((b) => b.date);
          const earn = syntheticEarnings(dates, seed);
          const fund = syntheticFundamentals(dates, seed, symbol);
          const corporate = { events: syntheticEvents(dates, bars.map((b) => b.close), seed), insiders: syntheticInsiders(dates, seed) };
          return { symbol, row: compactRow(screenStock(symbol, `Synthetic demo stock ${seed}`, "Synthetic", bars, currencyOf(symbol), earn, fund, corporate)) };
        }
        const h = await fetchHistory(symbol, undefined, { preferFree: true });
        if (h.bars.length < 800) return { symbol, error: `Only ${h.bars.length} trading days of history` };
        // Insider filings (US stocks only, 10 API calls per stock, cached 6 hours); screening continues without them on any error
        const insiders = key && !isCryptoSymbol(symbol) ? await fetchInsiderData(symbol, key).catch(() => null) : null;
        const corporate = { events: h.events ?? null, insiders };
        return {
          symbol,
          row: compactRow(screenStock(symbol, h.name, h.source, h.bars, h.currency || "USD", earnings.get(symbol) ?? null, fundamentals.get(symbol) ?? null, corporate)),
        };
      } catch (e) {
        return { symbol, error: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
  // Cache at Vercel's edge for 6 hours (serve stale for a day while refreshing) so later visitors
  // get the screen instantly and the data sources are not hit again.
  return NextResponse.json(
    { generatedAt: new Date().toISOString(), results },
    { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } },
  );
}

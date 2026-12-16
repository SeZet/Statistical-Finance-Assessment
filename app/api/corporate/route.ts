import { NextRequest, NextResponse } from "next/server";
import { SYMBOL_RE } from "@/lib/data";
import { syntheticBars } from "@/lib/demo";
import { syntheticEvents, syntheticInsiders, type CorporateEvents, type InsiderData, type Membership } from "@/lib/corporate";
import { eodhdKey } from "@/lib/eodhd";
import { fetchIndexHistory, fetchInsiderData } from "@/lib/eodhd-corporate";
import { isEuropean } from "@/lib/markets";
import { intervalsBySymbol } from "@/lib/survivorship";

export const runtime = "nodejs";

type Part<T> = { available: boolean; reason?: string; data?: T };
export interface CorporateResponse {
  insiders: Part<InsiderData>;
  membership: Part<Membership>;
  /** only for DEMO tickers; real tickers get dividends and splits with their prices from /api/history */
  events?: CorporateEvents;
}

// /api/corporate?symbol=: insider trades (US, EODHD Form 4) and S&P 500 / EURO STOXX 50 membership history.
export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) return NextResponse.json({ error: "Invalid ticker" }, { status: 400 });
  if (symbol.startsWith("DEMO")) {
    const seed = parseInt(symbol.slice(4), 10) || 42;
    const bars = syntheticBars(symbol === "DEMO" ? 5040 : 3100, seed);
    const dates = bars.map((b) => b.date);
    const body: CorporateResponse = {
      insiders: { available: true, data: { ...syntheticInsiders(dates, seed), symbol } },
      membership: {
        available: true,
        data: { index: "spx", indexName: "S&P 500", intervals: [{ start: dates[Math.floor(dates.length / 3)], end: null }], everMember: true, source: "Synthetic demo data" },
      },
      events: syntheticEvents(dates, bars.map((b) => b.close), seed),
    };
    return NextResponse.json(body);
  }
  const key = eodhdKey();
  if (!key) {
    const reason = "The EODHD key is not visible to the server (see /api/eodhd-status).";
    return NextResponse.json({ insiders: { available: false, reason }, membership: { available: false, reason } } satisfies CorporateResponse);
  }
  const index = isEuropean(symbol) ? "sx5e" : "spx";
  const [ins, hist] = await Promise.all([
    symbol.startsWith("^") ? Promise.resolve(null) : fetchInsiderData(symbol, key).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
    fetchIndexHistory(index, key).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
  ]);
  const insiders: Part<InsiderData> =
    ins instanceof Error
      ? { available: false, reason: ins.message }
      : ins
        ? { available: true, data: ins }
        : { available: false, reason: "Insider filings (SEC Form 4) exist only for US-listed companies." };
  let membership: Part<Membership>;
  if (hist instanceof Error) membership = { available: false, reason: hist.message };
  else if (!hist) membership = { available: false, reason: `EODHD has no membership history for the ${index === "sx5e" ? "EURO STOXX 50" : "S&P 500"} on this plan.` };
  else {
    const intervals = intervalsBySymbol(hist.rows).get(symbol) ?? [];
    membership = { available: true, data: { index, indexName: hist.indexName, intervals, everMember: intervals.length > 0, source: hist.source } };
  }
  const body: CorporateResponse = { insiders, membership };
  return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } });
}

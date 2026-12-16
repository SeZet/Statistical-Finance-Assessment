import { NextRequest, NextResponse } from "next/server";
import { SYMBOL_RE } from "@/lib/data";
import { syntheticBars } from "@/lib/demo";
import { eodhdKey, fetchFundamentals } from "@/lib/eodhd";
import { isFundamentalsSymbol, syntheticFundamentals } from "@/lib/fundamentals";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) return NextResponse.json({ error: "Invalid ticker" }, { status: 400 });
  if (symbol.startsWith("DEMO")) {
    const seed = parseInt(symbol.slice(4), 10) || 42;
    const dates = syntheticBars(symbol === "DEMO" ? 5040 : 3100, seed).map((b) => b.date);
    return NextResponse.json({ available: true, data: syntheticFundamentals(dates, seed, symbol) });
  }
  if (!isFundamentalsSymbol(symbol)) return NextResponse.json({ available: false, reason: "Indices, currencies and crypto have no financial statements." });
  const key = eodhdKey();
  if (!key) return NextResponse.json({ available: false, reason: "The EODHD key is not visible to the server (see /api/eodhd-status), so fundamental signals are off." });
  const debug = req.nextUrl.searchParams.get("debug") ? ({ code: symbol } as Record<string, unknown>) : undefined;
  try {
    const data = await fetchFundamentals(symbol, key, debug);
    if (debug)
      return NextResponse.json({
        ...debug,
        parsed: data ? { sector: data.sector, currency: data.currency, quarterly: data.quarterly.length, yearly: data.yearly.length, last: data.quarterly.at(-1) ?? data.yearly.at(-1) ?? null } : null,
      });
    if (!data)
      return NextResponse.json(
        { available: false, reason: `EODHD has no financial statements for ${symbol} (ETFs and indices have none).` },
        { headers: { "Cache-Control": "public, s-maxage=86400" } },
      );
    return NextResponse.json({ available: true, data }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ available: false, reason: e instanceof Error ? e.message : String(e), ...(debug ?? {}) });
  }
}

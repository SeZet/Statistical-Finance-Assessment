import { NextRequest, NextResponse } from "next/server";
import { SYMBOL_RE } from "@/lib/data";
import { syntheticBars } from "@/lib/demo";
import { syntheticEarnings } from "@/lib/earnings";
import { eodhdKey, fetchEarningsData } from "@/lib/eodhd";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") || "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) return NextResponse.json({ error: "Invalid ticker" }, { status: 400 });
  if (symbol.startsWith("DEMO")) {
    const seed = parseInt(symbol.slice(4), 10) || 42;
    const dates = syntheticBars(symbol === "DEMO" ? 5040 : 3100, seed).map((b) => b.date);
    return NextResponse.json({ available: true, data: { ...syntheticEarnings(dates, seed), symbol } });
  }
  const key = eodhdKey();
  if (!key) return NextResponse.json({ available: false, reason: "The EODHD key is not visible to the server (see /api/eodhd-status), so earnings and estimate signals are off." });
  try {
    const data = (await fetchEarningsData([symbol], key)).get(symbol);
    if (!data) return NextResponse.json({ available: false, reason: `EODHD has no earnings data for ${symbol} (ETFs and indices have none).` }, { headers: { "Cache-Control": "public, s-maxage=21600" } });
    return NextResponse.json({ available: true, data }, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ available: false, reason: e instanceof Error ? e.message : String(e) });
  }
}

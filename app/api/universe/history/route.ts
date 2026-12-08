import { NextRequest, NextResponse } from "next/server";
import { eodhdKey } from "@/lib/eodhd";
import { fetchIndexHistory } from "@/lib/eodhd-corporate";
import { syntheticIndexHistory } from "@/lib/survivorship";
import { indexById } from "@/lib/universe";

export const runtime = "nodejs";

// /api/universe/history?index=spx|sx5e: every stock that has been in the index, with join and leave
// dates (EODHD, 10 API calls, cached for a day). ?demo=1&symbols=DEMO1,DEMO2 returns synthetic history.
export async function GET(req: NextRequest) {
  const index = req.nextUrl.searchParams.get("index") ?? "";
  if (req.nextUrl.searchParams.get("demo")) {
    const symbols = (req.nextUrl.searchParams.get("symbols") ?? "").split(",").filter(Boolean).slice(0, 600);
    return NextResponse.json({ available: true, history: { ...syntheticIndexHistory(index, symbols), indexName: indexById(index).name } });
  }
  if (index !== "spx" && index !== "sx5e")
    return NextResponse.json({ available: false, reason: "Historical members are only available for the S&P 500 (and, where EODHD has it, the EURO STOXX 50)." });
  const key = eodhdKey();
  if (!key) return NextResponse.json({ available: false, reason: "The EODHD key is not visible to the server (see /api/eodhd-status), so historical index members are not available." });
  try {
    const history = await fetchIndexHistory(index, key);
    if (!history)
      return NextResponse.json(
        { available: false, reason: `EODHD has no membership history for this index on the current plan (it provides it for the S&P 500 only).` },
        { headers: { "Cache-Control": "public, s-maxage=86400" } },
      );
    return NextResponse.json({ available: true, history }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ available: false, reason: e instanceof Error ? e.message : String(e) });
  }
}

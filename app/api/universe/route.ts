import { NextRequest, NextResponse } from "next/server";
import { indexById, parseConstituentsCsv, parseIsharesHoldings, type Member } from "@/lib/universe";

export const runtime = "nodejs";

/** Minimum plausible list size per index; anything smaller means the live source changed format. */
const MIN_SIZE: Record<string, number> = { ndx: 95, spx: 480, rut100: 90 };

export async function GET(req: NextRequest) {
  const idx = indexById(req.nextUrl.searchParams.get("index"));
  let members: Member[] = idx.fallback;
  let source = `Built-in list (${idx.fallbackAsOf})`;
  let warning: string | undefined;
  if (idx.liveUrl) {
    try {
      const res = await fetch(idx.liveUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (statistical-finance-assessment)", Accept: "text/csv,*/*" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const live = idx.top ? parseIsharesHoldings(text, idx.top) : parseConstituentsCsv(text);
      if (live.length < (MIN_SIZE[idx.id] ?? 1)) throw new Error(`only ${live.length} members parsed`);
      members = live;
      source = idx.id === "rut100" ? "Live: iShares IWM holdings, top 100 by weight" : `Live: ${new URL(idx.liveUrl).pathname.split("/").slice(1, 3).join("/")} on GitHub`;
    } catch (e) {
      warning = `Live constituent list unavailable (${e instanceof Error ? e.message : String(e)}); using the built-in list.`;
    }
  }
  return NextResponse.json(
    { index: idx.id, source, warning, fetchedAt: new Date().toISOString(), members },
    { headers: { "Cache-Control": warning ? "public, s-maxage=3600" : "public, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}

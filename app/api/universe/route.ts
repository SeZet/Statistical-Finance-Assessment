import { NextRequest, NextResponse } from "next/server";
import { SECTORS, SECTOR_MARKET, sectorById } from "@/lib/sectors";
import { SP500_FALLBACK } from "@/lib/universes/sp500";
import {
  INDICES,
  IWV_HOLDINGS_URL,
  SECTOR_TOP,
  parseConstituentsCsv,
  parseIsharesEquities,
  parseIsharesHoldings,
  topBySector,
  type Member,
} from "@/lib/universe";

export const runtime = "nodejs";

/** Minimum plausible list size per index; anything smaller means the live source changed format. */
const MIN_SIZE: Record<string, number> = { ndx: 95, spx: 480, rut100: 90 };

async function fetchText(url: string, revalidate = 0): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (statistical-finance-assessment)", Accept: "text/csv,*/*" },
    signal: AbortSignal.timeout(15_000),
    ...(revalidate ? { next: { revalidate } } : { cache: "no-store" as const }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function respond(body: { index: string; source: string; warning?: string; members: Member[] }) {
  return NextResponse.json(
    { ...body, fetchedAt: new Date().toISOString() },
    { headers: { "Cache-Control": body.warning ? "public, s-maxage=3600" : "public, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}

async function sectorMembers(id: string) {
  const errors: string[] = [];
  // 1) Russell 3000 (IWV) holdings: the whole US market, sorted by weight (≈ free-float market cap)
  try {
    const all = parseIsharesEquities(await fetchText(IWV_HOLDINGS_URL, 86400));
    if (all.length < 1500) throw new Error(`only ${all.length} holdings parsed`);
    const members = topBySector(all, id);
    if (members.length >= 10) return { members, source: `Live: iShares Russell 3000 (IWV) holdings, ${members.length} largest by weight` };
    throw new Error(`only ${members.length} stocks in this sector`);
  } catch (e) {
    errors.push(`IWV: ${e instanceof Error ? e.message : e}`);
  }
  // 2) S&P 500 members of the sector (fewer than 100 for most sectors)
  let sp = SP500_FALLBACK;
  let spSource = "built-in S&P 500 list";
  try {
    const live = parseConstituentsCsv(await fetchText(INDICES.find((x) => x.id === "spx")!.liveUrl!, 86400));
    if (live.length >= 480 && live.some((m) => m.sector)) {
      sp = live;
      spSource = "live S&P 500 list";
    }
  } catch {
    /* keep the bundled list */
  }
  const members = topBySector(sp, id);
  return {
    members,
    source: `Fallback: the ${members.length} ${spSource} members of this sector`,
    warning: `The Russell 3000 holdings file was unavailable (${errors.join("; ")}), so only S&P 500 members of this sector are screened.`,
  };
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("index") ?? "ndx";

  if (id === "sectors") {
    const members: Member[] = [
      ...SECTORS.map((s) => ({ symbol: s.etf, name: s.name, sector: s.name })),
      { symbol: SECTOR_MARKET.symbol, name: SECTOR_MARKET.name },
    ];
    return respond({ index: id, source: "Select Sector SPDR ETFs", members });
  }

  if (id.startsWith("sector-")) {
    const sec = sectorById(id.slice(7));
    if (!sec) return NextResponse.json({ error: "Unknown sector" }, { status: 400 });
    const r = await sectorMembers(sec.id);
    return respond({ index: id, ...r, members: r.members.slice(0, SECTOR_TOP) });
  }

  const idx = INDICES.find((x) => x.id === id) ?? INDICES[0];
  let members: Member[] = idx.fallback;
  let source = `Built-in list (${idx.fallbackAsOf})`;
  let warning: string | undefined;
  if (idx.liveUrl) {
    try {
      const text = await fetchText(idx.liveUrl);
      const live = idx.top ? parseIsharesHoldings(text, idx.top) : parseConstituentsCsv(text);
      if (live.length < (MIN_SIZE[idx.id] ?? 1)) throw new Error(`only ${live.length} members parsed`);
      members = live;
      source = idx.id === "rut100" ? "Live: iShares IWM holdings, top 100 by weight" : `Live: ${new URL(idx.liveUrl).pathname.split("/").slice(1, 3).join("/")} on GitHub`;
    } catch (e) {
      warning = `Live constituent list unavailable (${e instanceof Error ? e.message : String(e)}); using the built-in list.`;
    }
  }
  return respond({ index: idx.id, source, warning, members });
}

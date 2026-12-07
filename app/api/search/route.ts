import { NextRequest, NextResponse } from "next/server";
import { mergeHits, parseYahooSearch, searchLocal, type SearchHit } from "@/lib/search";

export const runtime = "nodejs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 60);
  if (!q) return NextResponse.json({ hits: [] });
  const local = searchLocal(q, 8);
  let remote: SearchHit[] = [];
  try {
    const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&listsCount=0&enableFuzzyQuery=true`;
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } });
    if (res.ok) remote = parseYahooSearch(await res.json());
  } catch {
    /* built-in matches only */
  }
  return NextResponse.json(
    { hits: mergeHits(q, local, remote, 8) },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  );
}

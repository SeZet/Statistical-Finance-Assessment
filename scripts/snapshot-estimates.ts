// Daily snapshot of analyst consensus (EODHD Earnings Trends) for every stock the screeners cover.
// EODHD only keeps the consensus now and 7/30/60/90 days ago, so saving it every day builds a true
// point-in-time history that later backtests can use. Run by .github/workflows/estimate-snapshots.yml:
//   EODHD_API_KEY=... OUT_DIR=snap/data/estimates npx tsx scripts/snapshot-estimates.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { eodhdCode, parseTrends } from "../lib/earnings";
import { SECTORS } from "../lib/sectors";
import { INDICES, IWV_HOLDINGS_URL, parseConstituentsCsv, parseIsharesEquities, parseIsharesHoldings, topBySector, type Member } from "../lib/universe";

const key = process.env.EODHD_API_KEY?.trim();
const outDir = process.env.OUT_DIR || "data/estimates";
const BATCH = 50;

async function text(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (statistical-finance-assessment snapshot)" }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function universe(): Promise<string[]> {
  const all = new Set<string>();
  for (const idx of INDICES) {
    let members: Member[] = idx.fallback;
    if (idx.liveUrl) {
      try {
        const t = await text(idx.liveUrl);
        const live = idx.top ? parseIsharesHoldings(t, idx.top) : parseConstituentsCsv(t);
        if (live.length > idx.fallback.length * 0.8) members = live;
      } catch (e) {
        console.warn(`${idx.id}: live list failed (${e}); using the built-in list`);
      }
    }
    members.forEach((m) => all.add(m.symbol));
  }
  try {
    const iwv = parseIsharesEquities(await text(IWV_HOLDINGS_URL));
    for (const s of SECTORS) topBySector(iwv, s.id).forEach((m) => all.add(m.symbol));
  } catch (e) {
    console.warn(`sector lists: IWV failed (${e})`);
  }
  return [...all].sort();
}

const COLS = ["symbol", "code", "period", "period_end", "eps_avg", "eps_low", "eps_high", "analysts", "eps_now", "eps_7d", "eps_30d", "eps_60d", "eps_90d", "up_7d", "up_30d", "down_30d", "growth", "revenue_avg"] as const;

async function main() {
  if (!key) {
    console.log("::warning::EODHD_API_KEY secret is not set, skipping the estimate snapshot.");
    return;
  }
  const date = new Date().toISOString().slice(0, 10);
  const symbols = await universe();
  const codeOf = new Map(symbols.map((s) => [eodhdCode(s), s] as const).filter((x): x is [string, string] => !!x[0]));
  const codes = [...codeOf.keys()];
  console.log(`${symbols.length} symbols, ${codes.length} with an EODHD code`);
  const lines = [COLS.join(",")];
  let ok = 0;
  for (let i = 0; i < codes.length; i += BATCH) {
    const batch = codes.slice(i, i + BATCH);
    const url = `https://eodhd.com/api/calendar/trends?symbols=${batch.map(encodeURIComponent).join(",")}&api_token=${encodeURIComponent(key)}&fmt=json`;
    let json: unknown = null;
    for (let attempt = 0; attempt < 3 && json === null; attempt++) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        json = await res.json();
      } catch (e) {
        console.warn(`batch ${i / BATCH}: ${e}`);
        await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
      }
    }
    if (json === null) continue;
    for (const [code, trends] of parseTrends(json)) {
      const symbol = codeOf.get(code) ?? code;
      // keep the periods that are still estimates (not long past), which is what changes day to day
      const cutoff = new Date(Date.now() - 200 * 86400000).toISOString().slice(0, 10);
      const keep = trends.filter((t) => t.periodEnd >= cutoff);
      if (keep.length) ok++;
      for (const t of keep) {
        const v = [symbol, code, t.period, t.periodEnd, t.epsAvg, t.epsLow, t.epsHigh, t.analysts, t.current, t.d7, t.d30, t.d60, t.d90, t.up7, t.up30, t.down30, t.growth, t.revenueAvg];
        lines.push(v.map((x) => (x === null || x === undefined ? "" : String(x))).join(","));
      }
    }
  }
  const dir = join(outDir, date.slice(0, 4));
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${date}.csv.gz`);
  writeFileSync(file, gzipSync(lines.join("\n") + "\n"));
  console.log(`Wrote ${lines.length - 1} rows for ${ok} stocks to ${file}`);
  if (ok < codes.length * 0.5) {
    console.error("Fewer than half of the stocks returned estimates; failing so the problem is visible.");
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

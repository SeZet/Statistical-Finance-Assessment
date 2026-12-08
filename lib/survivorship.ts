// Historical index membership and the screeners' survivorship-bias check.
//
// Survivorship bias: testing on today's index members for the whole history leaves out every company
// that shrank, went bankrupt or was taken over and dropped out. The point-in-time version counts a
// stock at a past month-end only if it was in the index on that date, including former members.
import { crossSectionCheck, type CrossSectionCheck, type RankMetric } from "./crossSection";
import type { MembershipInterval } from "./corporate";
import { isMemberOn } from "./corporate";
import type { ScreenRow } from "./screen";
import { isNum, mean } from "./stats";

export interface IndexMemberRow {
  /** Yahoo-style ticker, or null when the code cannot be mapped to a price ticker */
  symbol: string | null;
  code: string;
  name: string;
  start: string | null;
  end: string | null;
  /** EODHD marks the ticker as delisted (no longer trading anywhere) */
  delisted: boolean;
  activeNow: boolean;
}

export interface IndexHistory {
  index: string;
  indexName: string;
  source: string;
  asOf: string;
  rows: IndexMemberRow[];
}

const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** Parse EODHD's fundamentals/{INDEX}.INDX?filter=HistoricalTickerComponents (an object keyed "0", "1", ... or an array). */
export function parseHistoricalComponents(json: unknown, toSymbol: (code: string, exchange: string | null) => string | null): IndexMemberRow[] {
  const src = (json as { HistoricalTickerComponents?: unknown })?.HistoricalTickerComponents ?? json;
  if (!src || typeof src !== "object") return [];
  const list = (Array.isArray(src) ? src : Object.values(src)) as Record<string, unknown>[];
  const out: IndexMemberRow[] = [];
  for (const x of list) {
    if (!x || typeof x !== "object") continue;
    const code = String(x.Code ?? "").trim().toUpperCase();
    if (!code) continue;
    const exchange = typeof x.Exchange === "string" ? x.Exchange : null;
    out.push({
      symbol: toSymbol(code, exchange),
      code,
      name: String(x.Name ?? code),
      start: day(x.StartDate),
      end: day(x.EndDate),
      delisted: Number(x.IsDelisted) === 1,
      activeNow: Number(x.IsActiveNow) === 1,
    });
  }
  return out;
}

/** US codes as Yahoo writes them: BRK.B -> BRK-B. Codes with other characters (old_XXX, numbers-only) are unmappable. */
export function usSymbol(code: string): string | null {
  const s = code.toUpperCase().replace(/\.US$/, "").replace(/[./ ]/g, "-");
  return /^[A-Z][A-Z0-9-]{0,9}$/.test(s) ? s : null;
}

export function intervalsBySymbol(rows: IndexMemberRow[]): Map<string, MembershipInterval[]> {
  const m = new Map<string, MembershipInterval[]>();
  for (const r of rows) {
    if (!r.symbol) continue;
    const list = m.get(r.symbol) ?? [];
    list.push({ start: r.start, end: r.end });
    m.set(r.symbol, list);
  }
  return m;
}

/** Members that left the index after `since` and are not members today: the stocks today's list leaves out. */
export function formerMembers(rows: IndexMemberRow[], current: Set<string>, since: string): IndexMemberRow[] {
  const byCode = new Map<string, IndexMemberRow>();
  for (const r of rows) {
    if (r.end === null || r.end < since) continue;
    if (r.symbol && current.has(r.symbol)) continue;
    if (rows.some((o) => o.code === r.code && o.end === null)) continue; // rejoined since
    const prev = byCode.get(r.code);
    if (!prev || (prev.end ?? "") < r.end) byCode.set(r.code, r);
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

const STOP = /\b(inc|corp|corporation|co|company|ltd|plc|holdings?|group|the|class [a-z]|cl [a-z]|sa|se|nv|ag|llc|lp|trust|international|intl)\b/g;
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(STOP, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Loose company-name match, to catch tickers that now belong to a different company. */
export function sameCompany(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return true; // nothing to compare: give the benefit of the doubt
  if (x.includes(y) || y.includes(x)) return true;
  const wx = x.split(" ").filter((w) => w.length > 2);
  const wy = new Set(y.split(" ").filter((w) => w.length > 2));
  return wx.some((w) => wy.has(w));
}

/** Keep only the month-end snapshots at which the stock was an index member. */
export function pointInTimeRows(rows: ScreenRow[], intervals: Map<string, MembershipInterval[]>, assumeMember: Set<string> = new Set()): ScreenRow[] {
  return rows
    .map((r) => {
      const iv = intervals.get(r.symbol);
      if (!iv) return assumeMember.has(r.symbol) ? r : null;
      return { ...r, horizons: r.horizons.map((h) => ({ ...h, history: h.history.filter((s) => isMemberOn(iv, s.d)) })) };
    })
    .filter((r): r is ScreenRow => r !== null && r.horizons.some((h) => h.history.length > 0));
}

export interface UniverseReturn {
  /** average over month-ends of the equal-weight average h-day return of the stocks included */
  avgReturn: number;
  months: number;
  avgStocks: number;
}

/** What an equal-weight investor in "the index stocks" would have earned per horizon, from the screen snapshots. */
export function universeReturn(rows: ScreenRow[], horizon: number, minStocks = 10): UniverseReturn | null {
  const byDate = new Map<string, number[]>();
  for (const r of rows) {
    const h = r.horizons.find((x) => x.horizon === horizon);
    for (const s of h?.history ?? []) {
      if (s.real === null || !isNum(s.real)) continue;
      const list = byDate.get(s.d) ?? [];
      list.push(Math.exp(s.real) - 1);
      byDate.set(s.d, list);
    }
  }
  const avgs: number[] = [];
  const counts: number[] = [];
  for (const list of byDate.values()) {
    if (list.length < minStocks) continue;
    avgs.push(mean(list));
    counts.push(list.length);
  }
  if (avgs.length < 6) return null;
  return { avgReturn: mean(avgs), months: avgs.length, avgStocks: mean(counts) };
}

export interface SurvivorshipComparison {
  todays: { check: CrossSectionCheck | null; universe: UniverseReturn | null };
  pointInTime: { check: CrossSectionCheck | null; universe: UniverseReturn | null };
}

export function compareSurvivorship(
  current: ScreenRow[],
  former: ScreenRow[],
  intervals: Map<string, MembershipInterval[]>,
  horizon: number,
  metric: RankMetric,
): SurvivorshipComparison {
  const assume = new Set(current.map((r) => r.symbol)); // current members missing from the history: members throughout
  const pit = pointInTimeRows([...current, ...former], intervals, assume);
  return {
    todays: { check: crossSectionCheck(current, horizon, metric), universe: universeReturn(current, horizon) },
    pointInTime: { check: crossSectionCheck(pit, horizon, metric), universe: universeReturn(pit, horizon) },
  };
}

/**
 * Synthetic membership history for the demo screener (?demo=1): some current members joined late, and
 * 20 former members (DEMO201…) left the index. The demo price series run from 2000 to about 2012.
 */
export function syntheticIndexHistory(index: string, current: string[]): IndexHistory {
  const rows: IndexMemberRow[] = current.map((symbol, i) => ({
    symbol,
    code: symbol,
    name: `Synthetic demo stock ${i + 1}`,
    start: i % 3 === 0 ? `${2003 + (i % 6)}-0${1 + (i % 9)}-15` : null,
    end: null,
    delisted: false,
    activeNow: true,
  }));
  const suffix = current[0]?.includes(".") ? current[0].slice(current[0].indexOf(".")) : "";
  for (let k = 0; k < 20; k++) {
    rows.push({
      symbol: `DEMO${201 + k}${suffix}`,
      code: `DEMO${201 + k}`,
      name: `Synthetic demo stock ${201 + k}`,
      start: k % 2 ? `${2001 + (k % 3)}-03-15` : null,
      end: `${2005 + (k % 7)}-0${1 + (k % 9)}-20`,
      delisted: k % 4 === 0,
      activeNow: false,
    });
  }
  for (let k = 0; k < 5; k++)
    rows.push({ symbol: null, code: `OLD${k}_D`, name: `Bankrupt demo company ${k + 1}`, start: null, end: `2008-0${k + 1}-10`, delisted: true, activeNow: false });
  return { index, indexName: index.toUpperCase(), source: "Synthetic demo history", asOf: "demo", rows };
}

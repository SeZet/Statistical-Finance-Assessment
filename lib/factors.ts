// Cross-sectional fundamental scores for the screeners: every stock is ranked against its sector peers
// on each metric at each month end, the ranks are combined into pillar scores and two composites
// (plain and life-cycle aware), and a walk-forward check measures whether higher scores were followed by
// higher returns.
import {
  METRICS,
  PHASE_IDS,
  PILLARS,
  lifeCycleScore,
  pillarScore,
  plainScore,
  type PhaseId,
  type Pillar,
} from "./fundamentals";
import type { ScreenRow } from "./screen";
import { benjaminiHochberg, isNum, mean, std, twoSidedP } from "./stats";

/** Sector groups smaller than this are ranked against the whole universe instead. */
export const MIN_PEERS = 6;

export type ScoreId = Pillar | "plain" | "lifecycle";
export const SCORE_IDS: ScoreId[] = ["value", "quality", "health", "growth", "plain", "lifecycle"];
export const SCORE_NAMES: Record<ScoreId, string> = {
  value: "Value",
  quality: "Quality",
  health: "Financial health",
  growth: "Growth",
  plain: "Composite (plain)",
  lifecycle: "Composite (life cycle)",
};

export interface StockScores {
  symbol: string;
  sector: string;
  phase: PhaseId | null;
  /** sector percentile of each metric, 0..1, oriented so that higher is better */
  pct: number[];
  scores: Record<ScoreId, number>;
  peers: number;
  /** "sector" when ranked within the sector, "universe" when the sector had too few members */
  group: "sector" | "universe";
}

interface Obs {
  symbol: string;
  sector: string;
  phase: PhaseId | null;
  x: number[];
}

/** Rank every metric within sector groups (falling back to the universe) and build the scores. */
export function scoreCrossSection(obs: Obs[]): StockScores[] {
  const bySector = new Map<string, Obs[]>();
  for (const o of obs) {
    const list = bySector.get(o.sector) ?? [];
    list.push(o);
    bySector.set(o.sector, list);
  }
  const universePct = percentiles(obs);
  const out: StockScores[] = [];
  for (const [, list] of bySector) {
    const own = list.length >= MIN_PEERS;
    const pm = own ? percentiles(list) : universePct;
    list.forEach((o) => {
      const pct = pm.get(o)!;
      const scores = {} as Record<ScoreId, number>;
      for (const p of PILLARS) scores[p.id] = pillarScore(pct, p.id);
      scores.plain = plainScore(pct);
      scores.lifecycle = lifeCycleScore(pct, o.phase);
      out.push({ symbol: o.symbol, sector: o.sector, phase: o.phase, pct, scores, peers: own ? list.length : obs.length, group: own ? "sector" : "universe" });
    });
  }
  return out;
}

/** Percentile rank (0..1, ties averaged) of each metric across a group; NaN where the metric is missing. */
function percentiles(list: Obs[]): Map<Obs, number[]> {
  const out = new Map<Obs, number[]>(list.map((o) => [o, METRICS.map(() => NaN)]));
  METRICS.forEach((m, k) => {
    const have = list.filter((o) => isNum(o.x[k]));
    if (have.length < 3) return;
    const sorted = [...have].sort((a, b) => a.x[k] - b.x[k]);
    let i = 0;
    while (i < sorted.length) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1].x[k] === sorted[i].x[k]) j++;
      const r = (i + j) / 2 / (sorted.length - 1);
      for (let q = i; q <= j; q++) out.get(sorted[q])![k] = m.dir === 1 ? r : 1 - r;
      i = j + 1;
    }
  });
  return out;
}

const sectorOf = (r: ScreenRow) => r.fund?.sector || "Unknown";

/** Today's sector-relative scores for every stock with fundamentals. */
export function currentScores(rows: ScreenRow[]): Map<string, StockScores> {
  const obs: Obs[] = rows
    .filter((r) => r.fund && r.fund.now.some(isNum))
    .map((r) => ({ symbol: r.symbol, sector: sectorOf(r), phase: r.fund!.phase === null ? null : PHASE_IDS[r.fund!.phase], x: r.fund!.now }));
  return new Map(scoreCrossSection(obs).map((s) => [s.symbol, s]));
}

// ---------------------------------------------------------------- walk-forward check

export interface FactorCheck {
  id: ScoreId;
  months: number;
  nEff: number;
  meanRankIc: number;
  rankIcP: number;
  qValue: number;
  topMinusBottom: number;
  topBeatsBottomShare: number;
  avgStocks: number;
}

export interface PhaseRow {
  phase: PhaseId;
  avgStocks: number;
  /** average h-day return of stocks in this phase minus the universe average, per period */
  excess: number;
  p: number;
  /** rank IC of the life-cycle score within the phase */
  ic: number;
  months: number;
}

export interface FactorReport {
  horizon: number;
  checks: FactorCheck[];
  /** life cycle minus plain, monthly rank IC difference */
  diff: { mean: number; p: number; months: number } | null;
  phases: PhaseRow[];
  startMonth: string;
  endMonth: string;
}

function ranks(xs: number[]): number[] {
  const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const r = new Array(xs.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && xs[idx[j + 1]] === xs[idx[i]]) j++;
    for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}

function pearson(a: number[], b: number[]) {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}

const rankIc = (x: number[], y: number[]) => pearson(ranks(x), ranks(y));

/**
 * For each month end: score every stock against its sector peers using only data known then, then
 * compare the scores with the return over the following `horizon` trading days.
 */
export function factorCheck(rows: ScreenRow[], horizon: number, minStocks = 20): FactorReport | null {
  const byMonth = new Map<string, { o: Obs; y: number }[]>();
  for (const r of rows) {
    const f = r.fund;
    const fwd = f?.fwd[horizon];
    if (!f || !fwd) continue;
    f.m.forEach((month, i) => {
      const y = fwd[i];
      if (y === null || !isNum(y)) return;
      const x = f.x.map((col) => (col[i] === null ? NaN : col[i]!));
      if (!x.some(isNum)) return;
      const ph = f.ph[i];
      const list = byMonth.get(month) ?? [];
      list.push({ o: { symbol: r.symbol, sector: sectorOf(r), phase: ph === null ? null : PHASE_IDS[ph], x }, y });
      byMonth.set(month, list);
    });
  }
  const months = [...byMonth.keys()].sort();
  const ics: Record<ScoreId, number[]> = Object.fromEntries(SCORE_IDS.map((s) => [s, []])) as unknown as Record<ScoreId, number[]>;
  const spreads: Record<ScoreId, number[]> = Object.fromEntries(SCORE_IDS.map((s) => [s, []])) as unknown as Record<ScoreId, number[]>;
  const counts: Record<ScoreId, number[]> = Object.fromEntries(SCORE_IDS.map((s) => [s, []])) as unknown as Record<ScoreId, number[]>;
  const diffs: number[] = [];
  const phaseEx: Record<string, number[]> = {};
  const phaseIc: Record<string, number[]> = {};
  const phaseN: Record<string, number[]> = {};
  const used: string[] = [];
  for (const month of months) {
    const list = byMonth.get(month)!;
    if (list.length < minStocks) continue;
    used.push(month);
    const scored = scoreCrossSection(list.map((p) => p.o));
    const ySym = new Map(list.map((p) => [p.o.symbol, Math.exp(p.y) - 1]));
    const icThis: Partial<Record<ScoreId, number>> = {};
    for (const id of SCORE_IDS) {
      const pts = scored.filter((s) => isNum(s.scores[id])).map((s) => ({ x: s.scores[id], y: ySym.get(s.symbol)! }));
      if (pts.length < minStocks) continue;
      const ic = rankIc(pts.map((p) => p.x), pts.map((p) => p.y));
      if (!isNum(ic)) continue;
      const sorted = [...pts].sort((a, b) => a.x - b.x);
      const q = Math.max(1, Math.floor(sorted.length / 5));
      spreads[id].push(mean(sorted.slice(-q).map((p) => p.y)) - mean(sorted.slice(0, q).map((p) => p.y)));
      ics[id].push(ic);
      counts[id].push(pts.length);
      icThis[id] = ic;
    }
    if (isNum(icThis.lifecycle) && isNum(icThis.plain)) diffs.push(icThis.lifecycle! - icThis.plain!);
    const avgAll = mean(list.map((p) => Math.exp(p.y) - 1));
    for (const ph of PHASE_IDS) {
      const members = scored.filter((s) => s.phase === ph);
      if (members.length < 3) continue;
      (phaseEx[ph] ??= []).push(mean(members.map((s) => ySym.get(s.symbol)!)) - avgAll);
      (phaseN[ph] ??= []).push(members.length);
      const pts = members.filter((s) => isNum(s.scores.lifecycle));
      if (pts.length >= 8) {
        const ic = rankIc(pts.map((s) => s.scores.lifecycle), pts.map((s) => ySym.get(s.symbol)!));
        if (isNum(ic)) (phaseIc[ph] ??= []).push(ic);
      }
    }
  }
  if (used.length < 12) return null;
  const overlap = Math.max(1, Math.round(horizon / 21));
  const tP = (xs: number[]) => {
    const nEff = xs.length / overlap;
    return xs.length >= 6 && std(xs) > 0 ? twoSidedP(mean(xs) / (std(xs) / Math.sqrt(nEff))) : NaN;
  };
  const checks: FactorCheck[] = SCORE_IDS.filter((id) => ics[id].length >= 12).map((id) => ({
    id,
    months: ics[id].length,
    nEff: ics[id].length / overlap,
    meanRankIc: mean(ics[id]),
    rankIcP: tP(ics[id]),
    qValue: NaN,
    topMinusBottom: mean(spreads[id]),
    topBeatsBottomShare: spreads[id].filter((x) => x > 0).length / spreads[id].length,
    avgStocks: mean(counts[id]),
  }));
  const q = benjaminiHochberg(checks.map((c) => c.rankIcP));
  checks.forEach((c, i) => (c.qValue = q[i]));
  const phases: PhaseRow[] = PHASE_IDS.filter((ph) => (phaseEx[ph]?.length ?? 0) >= 6).map((ph) => ({
    phase: ph,
    avgStocks: mean(phaseN[ph]),
    excess: mean(phaseEx[ph]),
    p: tP(phaseEx[ph]),
    ic: phaseIc[ph]?.length >= 6 ? mean(phaseIc[ph]) : NaN,
    months: phaseEx[ph].length,
  }));
  return {
    horizon,
    checks,
    diff: diffs.length >= 12 ? { mean: mean(diffs), p: tP(diffs), months: diffs.length } : null,
    phases,
    startMonth: used[0],
    endMonth: used[used.length - 1],
  };
}

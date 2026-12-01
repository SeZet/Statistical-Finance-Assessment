// Cross-sectional check: did ranking the stocks by the screener's metric actually separate future
// winners from losers in the past? Uses each stock's month-end walk-forward snapshots.
import type { ScreenRow } from "./screen";
import { isNum, mean, std, twoSidedP } from "./stats";

export type RankMetric = "score" | "tilt";

export interface CrossSectionCheck {
  months: number;
  nEff: number;
  meanRankIc: number;
  rankIcP: number;
  topMinusBottom: number; // average simple-return spread between top and bottom quintile per period
  topBeatsBottomShare: number;
  avgStocks: number;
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

export function crossSectionCheck(rows: ScreenRow[], horizon: number, metric: RankMetric, minStocks = 20): CrossSectionCheck | null {
  const byDate = new Map<string, { x: number; y: number }[]>();
  for (const r of rows) {
    const h = r.horizons.find((x) => x.horizon === horizon);
    if (!h) continue;
    for (const s of h.history) {
      const x = metric === "score" ? s.score : s.tilt;
      if (s.real === null || !isNum(x)) continue;
      const list = byDate.get(s.d) ?? [];
      list.push({ x, y: s.real });
      byDate.set(s.d, list);
    }
  }
  const ics: number[] = [];
  const spreads: number[] = [];
  const counts: number[] = [];
  let beats = 0;
  for (const [, list] of [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (list.length < minStocks) continue;
    const ic = pearson(ranks(list.map((p) => p.x)), ranks(list.map((p) => p.y)));
    if (!isNum(ic)) continue;
    const sorted = [...list].sort((a, b) => a.x - b.x);
    const q = Math.max(1, Math.floor(sorted.length / 5));
    const bottom = mean(sorted.slice(0, q).map((p) => Math.exp(p.y) - 1));
    const top = mean(sorted.slice(-q).map((p) => Math.exp(p.y) - 1));
    ics.push(ic);
    spreads.push(top - bottom);
    counts.push(list.length);
    if (top > bottom) beats++;
  }
  if (ics.length < 6) return null;
  // month-end snapshots of an h-day return overlap when h > ~21 trading days
  const overlap = Math.max(1, Math.round(horizon / 21));
  const nEff = ics.length / overlap;
  const m = mean(ics);
  return {
    months: ics.length,
    nEff,
    meanRankIc: m,
    rankIcP: twoSidedP(m / (std(ics) / Math.sqrt(nEff))),
    topMinusBottom: mean(spreads),
    topBeatsBottomShare: beats / ics.length,
    avgStocks: mean(counts),
  };
}

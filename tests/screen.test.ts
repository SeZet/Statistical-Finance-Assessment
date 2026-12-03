import { describe, expect, it } from "vitest";
import { crossSectionCheck } from "@/lib/crossSection";
import { compactRow, expandRow, screenStock, SCREEN_HORIZONS, type ScreenRow } from "@/lib/screen";
import { rng } from "@/lib/stats";
import { syntheticBars } from "./helpers";

function fakeRows(predictive: boolean, seed: number): ScreenRow[] {
  const g = rng(seed);
  const dates = Array.from({ length: 120 }, (_, i) => `20${10 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-28`);
  return Array.from({ length: 60 }, (_, k) => ({
    symbol: `S${k}`,
    name: "",
    source: "",
    currency: "USD",
    lastDate: "",
    lastPrice: 1,
    bars: 3000,
    volAnnual: 0.3,
    regimeTurbulent: 0.1,
    perf: { m1: 0, m3: 0, m6: 0, y1: 0, ytd: 0, y3a: 0, dd52: 0 },
    horizons: [
      {
        horizon: 20,
        pUp: 0.5, pUpBaseline: 0.5, medianRet: 0, expectedRet: 0, downside: -0.1, upside: 0.1, riskAdj: 0, tiltZ: 0, ic: 0, icP: 1, in90: 0.9,
        history: dates.map((d) => {
          const score = g.normal();
          return { d, score, tilt: score, real: (predictive ? 0.3 * score : 0) * 0.05 + 0.05 * g.normal() };
        }),
      },
    ],
  }));
}

describe("cross-sectional check", () => {
  it("detects a predictive ranking", () => {
    const c = crossSectionCheck(fakeRows(true, 1), 20, "score")!;
    expect(c.meanRankIc).toBeGreaterThan(0.15);
    expect(c.rankIcP).toBeLessThan(0.001);
    expect(c.topMinusBottom).toBeGreaterThan(0);
  });
  it("finds nothing in noise", () => {
    const c = crossSectionCheck(fakeRows(false, 2), 20, "score")!;
    expect(Math.abs(c.meanRankIc)).toBeLessThan(0.05);
    expect(c.rankIcP).toBeGreaterThan(0.01);
  });
});

describe("screenStock", () => {
  it("summarises the screener horizons quickly", () => {
    const t0 = performance.now();
    const row = screenStock("DEMO", "Demo", "Synthetic", syntheticBars(4000, 5));
    const ms = performance.now() - t0;
    expect(row.horizons.map((h) => h.horizon)).toEqual(SCREEN_HORIZONS);
    expect(row.bars).toBe(3024);
    for (const h of row.horizons) {
      expect(h.pUp).toBeGreaterThan(0);
      expect(h.downside).toBeLessThan(h.upside);
      expect(h.history.length).toBeGreaterThan(50);
    }
    expect(ms).toBeLessThan(5000);
  });
});

describe("compact wire format", () => {
  it("round-trips a screened row and is much smaller", () => {
    const row = screenStock("SAP.DE", "SAP", "Synthetic", syntheticBars(3200, 9), "EUR");
    const c = compactRow(row);
    const back = expandRow(JSON.parse(JSON.stringify(c)));
    expect(back.currency).toBe("EUR");
    expect(JSON.stringify(c).length).toBeLessThan(JSON.stringify(row).length * 0.5);
    for (let i = 0; i < row.horizons.length; i++) {
      const a = row.horizons[i];
      const b = back.horizons[i];
      expect(b.horizon).toBe(a.horizon);
      expect(b.pUp).toBeCloseTo(a.pUp, 3);
      expect(b.history.length).toBe(a.history.length);
      expect(b.history.map((x) => x.d)).toEqual(a.history.map((x) => x.d));
      for (let j = 0; j < a.history.length; j += 7) {
        expect(b.history[j].score).toBeCloseTo(a.history[j].score, 2);
        expect(b.history[j].real === null).toBe(a.history[j].real === null);
      }
    }
    // cross-sectional statistics are unaffected by the rounding
    const rows = [1, 2, 3, 4, 5, 6].map((k) => screenStock(`D${k}`, "", "", syntheticBars(3100, k)));
    const c1 = crossSectionCheck(rows, 20, "score", 5)!;
    const c2 = crossSectionCheck(rows.map((r) => expandRow(compactRow(r))), 20, "score", 5)!;
    expect(c2.meanRankIc).toBeCloseTo(c1.meanRankIc, 2);
  });
});

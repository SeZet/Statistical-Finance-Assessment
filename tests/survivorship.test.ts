import { describe, expect, it } from "vitest";
import type { ScreenRow } from "@/lib/screen";
import {
  compareSurvivorship,
  formerMembers,
  intervalsBySymbol,
  parseHistoricalComponents,
  pointInTimeRows,
  sameCompany,
  syntheticIndexHistory,
  universeReturn,
  usSymbol,
} from "@/lib/survivorship";
import { rng } from "@/lib/stats";

const SAMPLE = {
  "0": { Code: "A", Name: "Agilent Technologies Inc", StartDate: "2000-06-05", EndDate: null, IsActiveNow: 1, IsDelisted: 0 },
  "1": { Code: "AAL", Name: "American Airlines Group", StartDate: "2015-03-23", EndDate: "2024-09-23", IsActiveNow: 0, IsDelisted: 0 },
  "2": { Code: "LEH", Name: "Lehman Brothers Holdings Inc", StartDate: null, EndDate: "2008-09-16", IsActiveNow: 0, IsDelisted: 1 },
  "3": { Code: "BRK.B", Name: "Berkshire Hathaway Inc", StartDate: "2010-02-16", EndDate: null, IsActiveNow: 1, IsDelisted: 0 },
  "4": { Code: "OLD_123", Name: "Something", StartDate: "2001-01-01", EndDate: "2019-01-01", IsActiveNow: 0, IsDelisted: 1 },
};

const months = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2014, i, 28)).toISOString().slice(0, 10));

function row(symbol: string, name: string, dates: string[], ret: (d: string, i: number) => number): ScreenRow {
  return {
    symbol,
    name,
    source: "t",
    currency: "USD",
    lastDate: dates.at(-1)!,
    lastPrice: 1,
    bars: 3000,
    volAnnual: 0.2,
    regimeTurbulent: 0,
    perf: { m1: 0, m3: 0, m6: 0, y1: 0, ytd: 0, y3a: 0, dd52: 0 },
    horizons: [
      {
        horizon: 20,
        pUp: 0.5,
        pUpBaseline: 0.5,
        medianRet: 0,
        expectedRet: 0,
        downside: 0,
        upside: 0,
        riskAdj: 0,
        tiltZ: 0,
        ic: 0,
        icP: 1,
        in90: 0.9,
        history: dates.map((d, i) => ({ d, score: ret(d, i) + 0.01 * Math.sin(i * 7 + symbol.length), tilt: 0, real: ret(d, i) })),
      },
    ],
  };
}

describe("historical index members", () => {
  it("parses EODHD's HistoricalTickerComponents", () => {
    const rows = parseHistoricalComponents(SAMPLE, usSymbol);
    expect(rows).toHaveLength(5);
    expect(rows[1]).toMatchObject({ symbol: "AAL", start: "2015-03-23", end: "2024-09-23", delisted: false, activeNow: false });
    expect(rows[2]).toMatchObject({ symbol: "LEH", start: null, end: "2008-09-16", delisted: true });
    expect(rows[3].symbol).toBe("BRK-B");
    expect(rows[4].symbol).toBeNull();
    expect(parseHistoricalComponents({ HistoricalTickerComponents: Object.values(SAMPLE) }, usSymbol)).toHaveLength(5);
  });

  it("lists the former members that today's list leaves out", () => {
    const rows = parseHistoricalComponents(SAMPLE, usSymbol);
    const former = formerMembers(rows, new Set(["A", "BRK-B"]), "2014-12-01");
    expect(former.map((f) => f.code)).toEqual(["AAL", "OLD_123"]); // Lehman left before the window
    const iv = intervalsBySymbol(rows);
    expect(iv.get("AAL")).toEqual([{ start: "2015-03-23", end: "2024-09-23" }]);
  });

  it("matches company names loosely", () => {
    expect(sameCompany("Lehman Brothers Holdings Inc", "Lehman Brothers Holdings Inc.")).toBe(true);
    expect(sameCompany("Facebook Inc Class A", "Meta Platforms, Inc.")).toBe(false);
    expect(sameCompany("Twitter Inc", "TWITTER, INC.")).toBe(true);
  });

  it("drops snapshots outside membership and shows the survivor premium", () => {
    const d = months(120);
    const g = rng(3);
    // 30 survivors that did well; 15 stocks that did badly while in the index, then were dropped
    const current = Array.from({ length: 30 }, (_, k) => row(`S${k}`, `Survivor ${k}`, d, () => 0.012 + 0.03 * g.normal()));
    const former = Array.from({ length: 15 }, (_, k) => row(`F${k}`, `Former ${k}`, d, () => -0.01 + 0.03 * g.normal()));
    const intervals = new Map<string, { start: string | null; end: string | null }[]>();
    for (const r of current) intervals.set(r.symbol, [{ start: null, end: null }]);
    for (const [k, r] of former.entries()) intervals.set(r.symbol, [{ start: null, end: d[60 + k * 3] }]);
    const pit = pointInTimeRows([...current, ...former], intervals);
    const f0 = pit.find((r) => r.symbol === "F0")!;
    expect(f0.horizons[0].history.at(-1)!.d < d[60]).toBe(true);
    const cmp = compareSurvivorship(current, former, intervals, 20, "score");
    expect(cmp.todays.universe!.avgReturn).toBeGreaterThan(cmp.pointInTime.universe!.avgReturn);
    expect(cmp.pointInTime.universe!.avgStocks).toBeGreaterThan(cmp.todays.universe!.avgStocks);
    expect(universeReturn(current, 20)!.months).toBe(120);
  });

  it("builds a synthetic history for the demo screener", () => {
    const h = syntheticIndexHistory("spx", ["DEMO1", "DEMO2", "DEMO3"]);
    expect(h.rows.filter((r) => r.activeNow)).toHaveLength(3);
    expect(formerMembers(h.rows, new Set(["DEMO1", "DEMO2", "DEMO3"]), "2000-01-01").length).toBe(25);
  });
});

describe("survivorship demo on the Learn page", () => {
  it("survivors look better than every stock, although nobody had skill", async () => {
    const { survivorshipDemo } = await import("@/lib/learn-demos");
    const d = survivorshipDemo(3, 10, 0.5);
    expect(d.survivors).toBeLessThan(d.total);
    expect(d.survivorCagr).toBeGreaterThan(d.allCagr);
    expect(Math.abs(d.allCagr)).toBeLessThan(0.03);
    expect(d.allPath[0]).toBe(100);
  });
});

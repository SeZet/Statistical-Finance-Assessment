import { describe, expect, it } from "vitest";
import { buildModels } from "@/lib/analyze";
import { factorCheck, scoreCrossSection } from "@/lib/factors";
import {
  METRICS,
  PHASE_IDS,
  classifyPhase,
  fundStateAt,
  fundamentalSeries,
  normaliseSplits,
  parseFundamentals,
  phaseTimeline,
  snapshot,
  splitAdjustedCloses,
  syntheticFundamentals,
  type FundPeriod,
} from "@/lib/fundamentals";
import { compactRow, expandRow, screenStock } from "@/lib/screen";
import { syntheticBars } from "./helpers";

function eodhdJson() {
  const q = (end: string, filed: string, rev: number, extra: Record<string, unknown> = {}) => ({ date: end, filing_date: filed, totalRevenue: String(rev), ...extra });
  const ends = ["2022-03-31", "2022-06-30", "2022-09-30", "2022-12-31", "2023-03-31", "2023-06-30", "2023-09-30", "2023-12-31"];
  const inc: Record<string, unknown> = {};
  const bal: Record<string, unknown> = {};
  const cf: Record<string, unknown> = {};
  ends.forEach((e, i) => {
    const filed = new Date(Date.parse(e) + 30 * 86400000).toISOString().slice(0, 10);
    const rev = 100 + i * 10;
    inc[e] = q(e, filed, rev, { grossProfit: rev * 0.4, operatingIncome: rev * 0.2, netIncome: rev * 0.15, interestExpense: "-2" });
    bal[e] = { date: e, filing_date: filed, totalAssets: "1000", totalStockholderEquity: "500", cash: "100", shortLongTermDebtTotal: "200", totalCurrentAssets: "300", totalCurrentLiabilities: "150", commonStockSharesOutstanding: i < 4 ? "25" : "100" };
    cf[e] = { date: e, filing_date: filed, totalCashFromOperatingActivities: String(rev * 0.25), capitalExpenditures: "-5", totalCashflowsFromInvestingActivities: "-5", totalCashFromFinancingActivities: "-10", dividendsPaid: "-3", salePurchaseOfStock: "-4" };
  });
  return {
    General: { Name: "Test Co", GicSector: "Information Technology", GicIndustry: "Software" },
    Financials: {
      Income_Statement: { currency_symbol: "USD", quarterly: inc, yearly: {} },
      Balance_Sheet: { currency_symbol: "USD", quarterly: bal, yearly: {} },
      Cash_Flow: { currency_symbol: "USD", quarterly: cf, yearly: {} },
    },
  };
}

describe("parsing EODHD statements", () => {
  const d = parseFundamentals(eodhdJson(), "TEST", "TEST.US")!;
  it("reads periods, sector, signs and filing dates", () => {
    expect(d.sector).toBe("Information Technology");
    expect(d.quarterly).toHaveLength(8);
    const p = d.quarterly[0];
    expect(p.known).toBe("2022-04-30");
    expect(p.capex).toBe(5);
    expect(p.dividends).toBe(3);
    expect(p.buybacks).toBe(4);
    expect(p.interest).toBe(2);
  });
  it("puts share counts before a 4-for-1 split on today's basis", () => {
    expect(d.quarterly[0].shares).toBe(100);
    expect(d.quarterly[7].shares).toBe(100);
  });
  it("uses only statements published before the date", () => {
    expect(fundStateAt(d, "2022-12-31")).toBeNull(); // only 3 quarters known: no 12-month total yet
    const st = fundStateAt(d, "2023-01-31")!; // Q4 2022 filed on 2023-01-30
    expect(st.end).toBe("2022-12-31");
    expect(st.ttm.revenue).toBe(100 + 110 + 120 + 130);
    expect(fundStateAt(d, "2023-01-30")).toBeNull(); // filing day itself: not yet usable at the close before
  });
  it("computes metrics and growth", () => {
    const st = fundStateAt(d, "2024-06-01")!;
    const s = snapshot(st, 10);
    const v = Object.fromEntries(METRICS.map((m, k) => [m.id, s.x[k]]));
    expect(v.revg).toBeCloseTo((140 + 150 + 160 + 170) / (100 + 110 + 120 + 130) - 1, 6);
    expect(v.opm).toBeCloseTo(0.2, 6);
    expect(v.lev).toBeCloseTo(0.2, 6);
    expect(v.ey).toBeCloseTo((0.15 * 620) / 1000, 6);
    expect(s.phase).toBe("hypergrowth"); // revenue +34.8%, profitable
  });
});

describe("splits in prices and share counts", () => {
  it("removes a 2-for-1 split from raw closes", () => {
    const close = [100, 102, 51, 52];
    const adj = [50, 51, 51, 52];
    const out = splitAdjustedCloses(close, adj);
    expect(out[0]).toBeCloseTo(50);
    expect(out[1]).toBeCloseTo(51);
    expect(out[3]).toBe(52);
  });
  it("leaves split-adjusted closes unchanged", () => {
    const c = [10, 11, 10.5, 12];
    expect(splitAdjustedCloses(c, c.map((x) => x * 0.9))).toEqual(c);
  });
  it("does not treat a 30% share issue as a split", () => {
    const ps = [{ shares: 100 }, { shares: 130 }] as FundPeriod[];
    expect(normaliseSplits(ps)[0].shares).toBe(100);
  });
});

describe("life cycle phases", () => {
  const base = { revg: 0.1, opInc: 10, ocf: 12, dopm: 0.01, payout: 0.2 };
  it("follows the five rules", () => {
    expect(classifyPhase({ ...base, opInc: -5 })).toBe("startup");
    expect(classifyPhase({ ...base, revg: 0.35 })).toBe("hypergrowth");
    expect(classifyPhase(base)).toBe("opleverage");
    expect(classifyPhase({ ...base, payout: 0.8 })).toBe("capreturn");
    expect(classifyPhase({ ...base, revg: 0.02 })).toBe("capreturn");
    expect(classifyPhase({ ...base, revg: -0.15 })).toBe("decline");
    expect(classifyPhase({ ...base, revg: -0.03, dopm: -0.02 })).toBe("decline");
    expect(classifyPhase({ ...base, revg: -0.03, dopm: 0.02 })).toBe("capreturn");
  });
  it("the synthetic company passes through several phases", () => {
    const dates = syntheticBars(5040, 3).map((b) => b.date);
    const tl = phaseTimeline(syntheticFundamentals(dates, 3));
    expect(new Set(tl.map((x) => x.phase)).size).toBeGreaterThanOrEqual(4);
  });
});

describe("walk-forward fundamental series", () => {
  const bars = syntheticBars(3000, 5);
  const dates = bars.map((b) => b.date);
  const data = syntheticFundamentals(dates, 5);
  it("has no look-ahead: truncating the future does not change the past", () => {
    const full = fundamentalSeries(dates, bars.map((b) => b.close), bars.map((b) => b.adjClose), data, "USD");
    const cut = 2000;
    const part = fundamentalSeries(dates.slice(0, cut), bars.slice(0, cut).map((b) => b.close), bars.slice(0, cut).map((b) => b.adjClose), data, "USD");
    for (let t = 0; t < cut - 1; t += 37) {
      expect(part.plain[t]).toEqual(full.plain[t]);
      expect(part.lifeCycle[t]).toEqual(full.lifeCycle[t]);
      expect(part.phase[t]).toEqual(full.phase[t]);
    }
    expect(full.plain.filter(Number.isFinite).length).toBeGreaterThan(1000);
  });
  it("adds three signals to the analysis", () => {
    const m = buildModels(bars, { fundamentals: data });
    expect(m.fundamentals?.signalsUsed).toBe(true);
    expect(m.signals.filter((s) => s.family === "Fundamentals & life cycle").map((s) => s.id)).toEqual(["fundplain", "fundlc", "phase"]);
  });
  it("skips valuation when statements are in another currency", () => {
    const d2 = { ...data, currency: "TWD" };
    const s = fundamentalSeries(dates, bars.map((b) => b.close), bars.map((b) => b.adjClose), d2, "USD");
    expect(s.priced).toBe(false);
    expect(Number.isNaN(s.latest!.x[0])).toBe(true);
  });
});

describe("sector-relative scores and the factor check", () => {
  it("ranks within sectors with enough peers", () => {
    const obs = Array.from({ length: 12 }, (_, i) => ({
      symbol: `S${i}`,
      sector: i < 8 ? "A" : "B",
      phase: PHASE_IDS[i % 5],
      x: METRICS.map((m) => (m.id === "ey" ? i : NaN)),
    }));
    const sc = scoreCrossSection(obs);
    const top = sc.find((s) => s.symbol === "S7")!;
    expect(top.group).toBe("sector");
    expect(top.pct[0]).toBe(1);
    const b = sc.find((s) => s.symbol === "S11")!;
    expect(b.group).toBe("universe");
    expect(b.pct[0]).toBe(1);
  });
  it("runs end to end on synthetic screener rows and survives the compact format", () => {
    const rows = Array.from({ length: 24 }, (_, i) => {
      const bars = syntheticBars(3100, 100 + i);
      const f = syntheticFundamentals(bars.map((b) => b.date), 100 + i, `DEMO${i}`);
      return expandRow(compactRow(screenStock(`DEMO${i}`, "x", "Synthetic", bars, "USD", null, f)));
    });
    expect(rows[0].fund).toBeTruthy();
    expect(rows[0].fund!.x).toHaveLength(METRICS.length);
    const rep = factorCheck(rows, 60);
    expect(rep).not.toBeNull();
    expect(rep!.checks.map((c) => c.id)).toContain("lifecycle");
    for (const c of rep!.checks) {
      expect(Math.abs(c.meanRankIc)).toBeLessThan(0.5);
      expect(c.qValue).toBeGreaterThanOrEqual(c.rankIcP - 1e-12);
    }
  }, 120_000);
});

describe("response shapes", () => {
  it("reads filtered responses keyed by path and bare Financials blocks", () => {
    const j = eodhdJson();
    const byPath = { General: j.General, "Financials::Income_Statement": j.Financials.Income_Statement, "Financials::Balance_Sheet": j.Financials.Balance_Sheet, "Financials::Cash_Flow": j.Financials.Cash_Flow };
    expect(parseFundamentals(byPath, "T", "T.US")?.quarterly).toHaveLength(8);
    expect(parseFundamentals(j.Financials, "T", "T.US")?.quarterly).toHaveLength(8);
    expect(parseFundamentals({ error: "x" }, "T", "T.US")).toBeNull();
  });
});

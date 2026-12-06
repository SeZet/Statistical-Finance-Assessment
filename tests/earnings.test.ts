import { describe, expect, it } from "vitest";
import { buildModels, buildReport } from "@/lib/analyze";
import { syntheticBars } from "@/lib/demo";
import {
  currentQuarterTrend,
  earningsSeries,
  eodhdCode,
  nextReport,
  parseEarnings,
  parseTrends,
  revision90,
  type EarningsData,
  type EarningsReport,
} from "@/lib/earnings";
import { ewmaVol, simpleReturns } from "@/lib/indicators";
import { compactRow, expandRow, screenStock } from "@/lib/screen";
import { rng } from "@/lib/stats";

const TRENDS_SAMPLE = {
  type: "Trends",
  trends: [
    [
      {
        code: "AAPL.US",
        date: "2026-09-30",
        period: "+1y",
        growth: "0.0846",
        earningsEstimateAvg: "7.9816",
        earningsEstimateNumberOfAnalysts: "40.0000",
        epsTrendCurrent: "7.9816",
        epsTrend7daysAgo: "7.9628",
        epsTrend30daysAgo: "7.9665",
        epsTrend60daysAgo: "7.8069",
        epsTrend90daysAgo: "7.8143",
        epsRevisionsUpLast7days: "1.0000",
        epsRevisionsUpLast30days: "4.0000",
        epsRevisionsDownLast30days: null,
      },
    ],
  ],
};

describe("EODHD parsing", () => {
  it("maps tickers to EODHD codes", () => {
    expect(eodhdCode("AAPL")).toBe("AAPL.US");
    expect(eodhdCode("BRK-B")).toBe("BRK-B.US");
    expect(eodhdCode("SAP.DE")).toBe("SAP.XETRA");
    expect(eodhdCode("MC.PA")).toBe("MC.PA");
    expect(eodhdCode("^STOXX50E")).toBeNull();
  });
  it("parses stringified trend numbers", () => {
    const t = parseTrends(TRENDS_SAMPLE).get("AAPL.US")!;
    expect(t[0].current).toBeCloseTo(7.9816);
    expect(t[0].d90).toBeCloseTo(7.8143);
    expect(t[0].up30).toBe(4);
    expect(t[0].down30).toBeNull();
    expect(revision90(t[0])!).toBeCloseTo((7.9816 - 7.8143) / 7.8143, 6);
  });
  it("parses the earnings calendar and keeps one record per period", () => {
    const m = parseEarnings({
      earnings: [
        { code: "X.US", report_date: "2024-05-01", date: "2024-03-31", before_after_market: "AfterMarket", actual: 1.1, estimate: 1.0, difference: 0.1, percent: 10 },
        { code: "X.US", report_date: "2024-02-01", date: "2023-12-31", before_after_market: null, actual: 0.9, estimate: 1.0, difference: -0.1, percent: null },
        { code: "X.US", report_date: "2024-08-01", date: "2024-06-30", before_after_market: "BeforeMarket", actual: null, estimate: 1.2 },
        { code: "X.US", report_date: "2024-04-30", date: "2024-03-31", actual: null, estimate: 1.0 },
      ],
    }).get("X.US")!;
    expect(m.map((r) => r.reportDate)).toEqual(["2024-02-01", "2024-05-01", "2024-08-01"]);
    expect(m[0].surprisePct).toBeCloseTo(-10);
    expect(m[1].timing).toBe("AfterMarket");
    expect(nextReport({ symbol: "X", code: "X.US", reports: m, trends: [], source: "" }, "2024-06-01")!.reportDate).toBe("2024-08-01");
  });
});

/** Bars plus quarterly reports whose surprise is followed by a drift (a real PEAD effect). */
function drifting(n: number, seed: number, strength: number) {
  const g = rng(seed);
  const base = syntheticBars(n, seed, { mu: 0.02 });
  const dates = base.map((b) => b.date);
  const reports: EarningsReport[] = [];
  const drift = new Array(n).fill(0);
  for (let i = 30; i < n - 5; i += 63) {
    const est = 1;
    const act = +(est + 0.1 * g.normal()).toFixed(3);
    reports.push({ reportDate: dates[i], periodEnd: dates[i - 25], timing: "AfterMarket", actual: act, estimate: est, surprisePct: (act - est) * 100 });
    for (let t = i + 2; t < Math.min(n, i + 63); t++) drift[t] = strength * (act - est); // known from i+1 on
  }
  let p = 100;
  const bars = base.map((b, t) => {
    if (t > 0) p *= (base[t].adjClose / base[t - 1].adjClose) * (1 + drift[t]);
    return { ...b, open: p, high: p, low: p, close: p, adjClose: p };
  });
  const data: EarningsData = { symbol: "T", code: "T.US", reports, trends: [], source: "test" };
  return { bars, data };
}

describe("earnings signals", () => {
  it("only uses a report from the first close after it is published", () => {
    const { bars, data } = drifting(1500, 3, 0);
    const dates = bars.map((b) => b.date);
    const prices = bars.map((b) => b.adjClose);
    const s = earningsSeries(dates, prices, ewmaVol(simpleReturns(prices)), data);
    for (const r of data.reports) {
      const i = dates.indexOf(r.reportDate);
      // after-market report: nothing on the report day itself, signal from the next bar
      expect(s.lastReport[i] === -1 || s.lastReport[i] < i).toBe(true);
      expect(s.lastReport[i + 1]).toBe(i + 1);
      // the reaction needs the close after the news, so it starts one bar later still
      expect(Number.isNaN(s.reaction[i + 1])).toBe(true);
    }
    // SUE needs 4 earlier surprises
    const firstSue = s.sue.findIndex((v) => !Number.isNaN(v));
    expect(firstSue).toBeGreaterThan(dates.indexOf(data.reports[3].reportDate));
  });

  it("finds a real post-earnings drift and nothing in noise", () => {
    const real = drifting(5000, 11, 0.012);
    const m = buildModels(real.bars, { earnings: real.data });
    const rep = buildReport("T", "T", real.bars, [], m);
    const pead = rep.signals.find((s) => s.signal.id === "pead")!;
    expect(pead.byHorizon[20].backtest.tStat).toBeGreaterThan(2);

    const noise = drifting(5000, 12, 0);
    const m2 = buildModels(noise.bars, { earnings: noise.data });
    const rep2 = buildReport("T", "T", noise.bars, [], m2);
    const pead2 = rep2.signals.find((s) => s.signal.id === "pead")!;
    expect(pead2.byHorizon[20].backtest.verdict).not.toBe("Evidence of edge");
    expect(rep2.nTests).toBe(rep2.signals.length * 5);
  }, 30000);

  it("skips earnings signals without enough history and uses the live consensus today", () => {
    const { bars, data } = drifting(1500, 5, 0);
    const few = { ...data, reports: data.reports.slice(0, 5) };
    expect(buildModels(bars, { earnings: few }).signals.some((s) => s.family === "Earnings & analysts")).toBe(false);
    const last = bars[bars.length - 1].date;
    const live = { ...data, trends: [{ periodEnd: last, period: "0q", epsAvg: 1.1, epsLow: 1, epsHigh: 1.2, analysts: 10, growth: null, revenueAvg: null, current: 1.1, d7: 1.1, d30: 1.05, d60: 1.02, d90: 1.0, up7: 1, up30: 3, down30: 0 }] };
    expect(currentQuarterTrend(live, last)!.current).toBe(1.1);
    const s = earningsSeries(bars.map((b) => b.date), bars.map((b) => b.adjClose), [], live);
    expect(s.revision[bars.length - 1]).toBeCloseTo(0.1, 6);
  });

  it("carries an earnings summary through the screener wire format", () => {
    const { bars, data } = drifting(3200, 7, 0);
    const row = expandRow(JSON.parse(JSON.stringify(compactRow(screenStock("T", "T", "test", bars, "USD", data)))));
    expect(row.earn!.used).toBe(true);
    expect(row.earn!.lastSurprisePct).not.toBeNull();
  });
});

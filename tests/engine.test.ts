import { describe, expect, it } from "vitest";
import { buildModels, buildReport, HORIZONS } from "@/lib/analyze";
import { bucketForecasts, DEFAULT_OPTIONS, type BucketSignal } from "@/lib/backtest";
import { fitGarch } from "@/lib/garch";
import { fitHmm } from "@/lib/hmm";
import { forwardReturn, rsi, trailingReturn } from "@/lib/indicators";
import { auc, fitLogistic, predictLogistic } from "@/lib/logistic";
import { benjaminiHochberg, rng } from "@/lib/stats";
import { syntheticBars } from "./helpers";

describe("indicators", () => {
  it("RSI is 100 for a rising series and 0 for a falling one", () => {
    const up = Array.from({ length: 30 }, (_, i) => 100 + i);
    const down = Array.from({ length: 30 }, (_, i) => 100 - i);
    expect(rsi(up)[29]).toBe(100);
    expect(rsi(down)[29]).toBeCloseTo(0, 6);
    expect(Number.isNaN(rsi(up)[13])).toBe(true);
  });
});

describe("GARCH", () => {
  it("recovers parameters from simulated data", () => {
    const bars = syntheticBars(4000, 7, { omega: 0.02, alpha: 0.08, beta: 0.9 });
    const r = bars.slice(1).map((b, i) => b.adjClose / bars[i].adjClose - 1);
    const p = fitGarch(r);
    expect(p.alpha).toBeGreaterThan(0.04);
    expect(p.alpha).toBeLessThan(0.14);
    expect(p.alpha + p.beta).toBeGreaterThan(0.95);
    expect(p.alpha + p.beta).toBeLessThan(1);
  });
});

describe("HMM", () => {
  it("separates a calm and a turbulent regime", () => {
    const g = rng(3);
    const x: number[] = [];
    for (let block = 0; block < 10; block++) {
      const s = block % 2 === 0 ? 0.007 : 0.025;
      for (let i = 0; i < 200; i++) x.push(s * g.normal());
    }
    const { params } = fitHmm(x);
    expect(params.sigma[0]).toBeGreaterThan(0.005);
    expect(params.sigma[0]).toBeLessThan(0.01);
    expect(params.sigma[1]).toBeGreaterThan(0.02);
    expect(params.A[0][0]).toBeGreaterThan(0.95);
  });
});

describe("logistic regression", () => {
  it("learns a separable relationship", () => {
    const g = rng(11);
    const X: number[][] = [];
    const y: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const a = g.normal();
      const b = g.normal();
      X.push([a, b]);
      y.push(a + 0.2 * g.normal() > 0 ? 1 : 0);
    }
    const m = fitLogistic(X, y, 1);
    expect(predictLogistic(m, [2, 0])).toBeGreaterThan(0.9);
    expect(predictLogistic(m, [-2, 0])).toBeLessThan(0.1);
    expect(auc(X.map((x) => predictLogistic(m, x)), y)).toBeGreaterThan(0.9);
  });
});

describe("Benjamini–Hochberg", () => {
  it("matches a hand-computed example", () => {
    const q = benjaminiHochberg([0.01, 0.04, 0.03, 0.5]);
    expect(q[0]).toBeCloseTo(0.04, 10);
    expect(q[2]).toBeCloseTo(0.053333, 5);
    expect(q[1]).toBeCloseTo(0.053333, 5);
    expect(q[3]).toBeCloseTo(0.5, 10);
  });
});

describe("walk-forward integrity", () => {
  it("bucket forecasts do not change when future prices change", () => {
    const bars = syntheticBars(1500, 5);
    const p = bars.map((b) => b.adjClose);
    const cut = 1100;
    const p2 = p.map((v, i) => (i > cut ? v * (1 + 0.5 * Math.sin(i)) : v));
    const mk = (prices: number[]): BucketSignal => ({
      id: "rev",
      name: "rev",
      family: "",
      guideAnchor: "",
      kind: "bucket",
      values: trailingReturn(prices, 5),
      bucketing: { type: "quantile", bins: 5 },
      formatValue: String,
    });
    const h = 10;
    const f1 = bucketForecasts(mk(p), { [h]: forwardReturn(p, h) }, [h], DEFAULT_OPTIONS)[h].abs;
    const f2 = bucketForecasts(mk(p2), { [h]: forwardReturn(p2, h) }, [h], DEFAULT_OPTIONS)[h].abs;
    for (let t = 0; t <= cut; t++) {
      if (Number.isNaN(f1[t])) expect(Number.isNaN(f2[t])).toBe(true);
      else expect(f2[t]).toBe(f1[t]);
    }
  });

  it("finds no edge in a pure random walk (most tests insignificant)", () => {
    const bars = syntheticBars(3000, 21);
    const models = buildModels(bars);
    const report = buildReport("SYN", "Synthetic", bars, bars, models, { costBps: 5 });
    const tests = report.signals.flatMap((s) => HORIZONS.map((h) => s.byHorizon[h].backtest));
    const strong = tests.filter((t) => t.verdict === "Evidence of edge").length;
    expect(tests.length).toBe(60);
    expect(strong).toBeLessThanOrEqual(2);
  });
});

describe("full report", () => {
  it("builds every section on 20 years of data in reasonable time", () => {
    const bars = syntheticBars(5040, 2);
    const t0 = performance.now();
    const models = buildModels(bars);
    const t1 = performance.now();
    const report = buildReport("SYN", "Synthetic", bars, bars, models, { costBps: 5 });
    const t2 = performance.now();
    console.log(`models ${(t1 - t0).toFixed(0)} ms, backtests ${(t2 - t1).toFixed(0)} ms`);
    expect(report.summaries).toHaveLength(5);
    expect(Number.isFinite(report.perf.cagr)).toBe(true);
    expect(Number.isFinite(report.models.garch.currentVolAnnual)).toBe(true);
    for (const s of report.summaries) expect(s.mlProb).toBeGreaterThan(0);
    const cov = report.models.garch.coverage[0];
    expect(cov.within1Sigma).toBeGreaterThan(0.55);
    expect(cov.within1Sigma).toBeLessThan(0.8);
    for (const sig of report.signals) {
      for (const h of HORIZONS) {
        const b = sig.byHorizon[h].backtest;
        expect(Number.isFinite(b.strategy.cagr)).toBe(true);
        expect(Number.isFinite(b.buyHold.cagr)).toBe(true);
      }
    }
  });
});

describe("short history", () => {
  it("does not crash when long horizons have no test period", () => {
    const bars = syntheticBars(900, 9);
    const models = buildModels(bars);
    const report = buildReport("SYN", "Synthetic", bars, bars, models, {});
    expect(report.summaries).toHaveLength(5);
  });
});

describe("forecast cone", () => {
  it("is ordered, calibrated on a random walk, and barely tilted", () => {
    const bars = syntheticBars(5040, 4);
    const { fan } = buildModels(bars);
    expect(fan.points).toHaveLength(127);
    for (const p of fan.points.slice(1)) {
      expect(p.p05).toBeLessThan(p.p25);
      expect(p.p25).toBeLessThan(p.p50);
      expect(p.p50).toBeLessThan(p.p75);
      expect(p.p75).toBeLessThan(p.p95);
    }
    for (const h of fan.horizons) {
      if (h.horizon <= 30) {
        expect(h.calibration.in90).toBeGreaterThan(0.85);
        expect(h.calibration.in90).toBeLessThan(0.95);
        expect(h.calibration.in50).toBeGreaterThan(0.42);
        expect(h.calibration.in50).toBeLessThan(0.58);
      }
      expect(Math.abs(h.drift - h.baselineDrift)).toBeLessThan(0.5 * h.sd);
    }
    // the cone widens with the horizon
    const w = fan.horizons.map((h) => h.p95 - h.p05);
    for (let i = 1; i < w.length; i++) expect(w[i]).toBeGreaterThan(w[i - 1]);
  });
});

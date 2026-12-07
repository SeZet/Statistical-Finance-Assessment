import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/analyze";
import { buildPortfolio, fxTicker } from "@/lib/portfolio";

const mk = (dates: string[], prices: number[]): Bar[] => dates.map((d, i) => ({ date: d, open: prices[i], high: prices[i], low: prices[i], close: prices[i], adjClose: prices[i], volume: 0 }));
const D = ["2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05"];

describe("portfolio series", () => {
  it("values holdings at the last close and applies today's weights to past returns", () => {
    const p = buildPortfolio([
      { symbol: "A", name: "A", shares: 10, currency: "USD", bars: mk(D, [10, 11, 11, 12]) },
      { symbol: "B", name: "B", shares: 1, currency: "USD", bars: mk(D, [100, 100, 90, 120]) },
    ]);
    expect(p.totalUsd).toBe(240);
    expect(p.lines.map((l) => l.weight)).toEqual([0.5, 0.5]);
    expect(p.bars.at(-1)!.close).toBeCloseTo(240);
    // day 2: A +10%, B 0% -> +5%; day 3: A 0%, B -10% -> -5%; day 4: A +9.09%, B +33.3%
    const r = p.bars.slice(1).map((b, i) => b.close / p.bars[i].close - 1);
    expect(r[0]).toBeCloseTo(0.05, 10);
    expect(r[1]).toBeCloseTo(-0.05, 10);
    expect(r[2]).toBeCloseTo(0.5 * (12 / 11 - 1) + 0.5 * (120 / 90 - 1), 10);
  });

  it("converts foreign currencies to USD, including FX moves", () => {
    const p = buildPortfolio(
      [{ symbol: "SAP.DE", name: "SAP", shares: 2, currency: "EUR", bars: mk(D, [100, 100, 100, 100]) }],
      { EUR: { dates: D, rate: [1, 1.1, 1.1, 1.2], scale: 1 } },
    );
    expect(p.totalUsd).toBeCloseTo(240);
    expect(p.bars[1].close / p.bars[0].close - 1).toBeCloseTo(0.1, 10);
    expect(fxTicker("GBp")).toEqual({ symbol: "GBPUSD=X", scale: 0.01 });
    expect(fxTicker("USD")).toBeNull();
  });

  it("starts when most of the value has history and flags late holdings", () => {
    const p = buildPortfolio([
      { symbol: "OLD", name: "", shares: 9, currency: "USD", bars: mk(D, [10, 10, 10, 10]) },
      { symbol: "NEW", name: "", shares: 1, currency: "USD", bars: mk(D.slice(2), [10, 10]) },
    ]);
    expect(p.start).toBe(D[0]);
    expect(p.late).toEqual(["NEW"]);
    const q = buildPortfolio([
      { symbol: "OLD", name: "", shares: 1, currency: "USD", bars: mk(D, [10, 10, 10, 10]) },
      { symbol: "NEW", name: "", shares: 9, currency: "USD", bars: mk(D.slice(2), [10, 10]) },
    ]);
    expect(q.start).toBe(D[2]);
  });

  it("treats a missing quote (exchange holiday) as no change", () => {
    const p = buildPortfolio([
      { symbol: "US", name: "", shares: 1, currency: "USD", bars: mk(D, [10, 10, 10, 10]) },
      { symbol: "EU", name: "", shares: 1, currency: "USD", bars: mk([D[0], D[1], D[3]], [10, 11, 11]) },
    ]);
    expect(p.bars.map((b) => b.date)).toEqual(D);
    expect(p.bars[2].close).toBeCloseTo(p.bars[1].close, 10);
  });
});

import { describe, expect, it } from "vitest";
import { buildModels } from "@/lib/analyze";
import { syntheticBars } from "@/lib/demo";
import { syntheticFundamentals } from "@/lib/fundamentals";
import { MAX_TILT_SD } from "@/lib/forecast";

describe("forecast cone", () => {
  // Regression: fundamentals that start years after the prices once made the fused forecast explode
  // (half-year 90% range of −86% to +692% for DEMO).
  it("keeps bands sane when a signal starts late in the history", () => {
    const bars = syntheticBars(5040, 42);
    const m = buildModels(bars, { fundamentals: syntheticFundamentals(bars.map((b) => b.date), 42, "DEMO") });
    for (const h of m.fan.horizons) {
      const lo = h.p05 / m.fan.lastPrice - 1;
      const hi = h.p95 / m.fan.lastPrice - 1;
      // 90% band within about ±3 h-day standard deviations
      expect(Math.log(1 + hi) - h.drift).toBeLessThan(3 * h.sd);
      expect(h.drift - Math.log(1 + lo)).toBeLessThan(3 * h.sd);
      expect(Math.abs(h.drift - h.baselineDrift)).toBeLessThanOrEqual(MAX_TILT_SD * h.sd + 1e-12);
    }
  });
});

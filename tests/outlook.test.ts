import { describe, expect, it } from "vitest";
import { buildModels, buildReport } from "@/lib/analyze";
import { syntheticEvents, syntheticInsiders } from "@/lib/corporate";
import { syntheticBars } from "@/lib/demo";
import { syntheticEarnings } from "@/lib/earnings";
import { syntheticFundamentals } from "@/lib/fundamentals";
import { GUIDE } from "@/lib/guide-content";
import { buildOutlook } from "@/lib/outlook";

const guideIds = new Set(GUIDE.flatMap((s) => s.entries.map((e) => e.id)));

describe("outlook summary", () => {
  it("summarises a stock with every data source", () => {
    const bars = syntheticBars(1800, 7);
    const dates = bars.map((b) => b.date);
    const m = buildModels(bars, {
      earnings: syntheticEarnings(dates, 7),
      fundamentals: syntheticFundamentals(dates, 7),
      corporate: { events: syntheticEvents(dates, bars.map((b) => b.close), 7), insiders: syntheticInsiders(dates, 7) },
    });
    const o = buildOutlook(buildReport("DEMO", "Demo", bars, bars, m));
    if (process.env.SHOW_OUTLOOK) console.log(JSON.stringify(o, null, 2));
    expect(o.sections.map((s) => s.id)).toEqual(["state", "returns", "fundamentals", "earnings", "corporate"]);
    expect(o.missing).toEqual([]);
    for (const s of o.sections) {
      expect(s.text.length).toBeGreaterThan(20);
      expect(s.text).not.toMatch(/NaN|undefined|Infinity/);
      expect(guideIds.has(s.anchor)).toBe(true);
    }
    expect(o.verdictText).not.toMatch(/NaN|undefined/);
    expect(["no-edge", "lean-up", "lean-down", "mixed"]).toContain(o.verdict);
  });

  it("explains missing EODHD data instead of failing", () => {
    const bars = syntheticBars(1500, 3);
    const o = buildOutlook(buildReport("DEMO", "Demo", bars, bars, buildModels(bars)), {
      notes: { earnings: "EODHD_API_KEY is not set.", fundamentals: "EODHD_API_KEY is not set." },
    });
    if (process.env.SHOW_OUTLOOK) console.log(JSON.stringify(o, null, 2));
    expect(o.sections.map((s) => s.id)).toEqual(["state", "returns"]);
    expect(o.missing.join(" ")).toMatch(/Fundamentals.*EODHD_API_KEY is not set\)/);
    expect(o.missing.join(" ")).toMatch(/Earnings/);
    expect(o.missing.join(" ")).toMatch(/Insider/);
  });

  it("leaves out hidden sections (crypto, portfolios)", () => {
    const bars = syntheticBars(1500, 4);
    const o = buildOutlook(buildReport("PORTFOLIO", "My portfolio", bars, bars, buildModels(bars)), { hide: ["earnings", "fundamentals", "corporate"] });
    expect(o.missing).toEqual([]);
    expect(o.sections.map((s) => s.id)).toEqual(["state", "returns"]);
    expect(o.sections[0].text).toMatch(/^The portfolio /);
  });
});

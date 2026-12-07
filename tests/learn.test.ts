import { describe, expect, it } from "vitest";
import { GUIDE } from "@/lib/guide-content";
import { COURSE, LESSONS } from "@/lib/learn-content";
import { multipleTests, portfolioVol, priceRange, randomWalks, recoveryGain } from "@/lib/learn-demos";

const guideIds = new Set(GUIDE.flatMap((s) => s.entries.map((e) => e.id)));

describe("learn content", () => {
  it("has unique lesson ids and valid quizzes", () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(COURSE.length).toBeGreaterThan(0);
    for (const l of LESSONS)
      for (const b of l.blocks)
        if (b.t === "quiz") {
          expect(b.answer).toBeGreaterThanOrEqual(0);
          expect(b.answer).toBeLessThan(b.options.length);
        }
  });
  it("links only to existing help-guide entries", () => {
    const missing = LESSONS.flatMap((l) => [
      ...(l.deeper ?? []),
      ...l.blocks.flatMap((b) => ("text" in b && typeof b.text === "string" ? [...b.text.matchAll(/\/guide#([\w-]+)/g)].map((m) => m[1]) : [])),
    ]).filter((id) => !guideIds.has(id));
    expect(missing).toEqual([]);
  });
});

describe("learn demos", () => {
  it("random walks start at 100 and are reproducible", () => {
    const a = randomWalks(1, 3, 50);
    expect(a).toHaveLength(3);
    expect(a[0]).toHaveLength(51);
    expect(a[0][0]).toBe(100);
    expect(randomWalks(1, 3, 50)).toEqual(a);
  });
  it("finds about 5% false positives among useless signals, and BH removes most", () => {
    const r = multipleTests(11, 400);
    expect(r.p).toHaveLength(400);
    expect(r.nRaw).toBeGreaterThan(8);
    expect(r.nRaw).toBeLessThan(35);
    expect(r.nBH).toBeLessThanOrEqual(2);
  });
  it("diversification, ranges and recovery maths", () => {
    expect(portfolioVol(0.3, 0.3, 1)).toBeCloseTo(0.3);
    expect(portfolioVol(0.3, 0, 4)).toBeCloseTo(0.15);
    expect(portfolioVol(0.3, 0.25, 1e9)).toBeCloseTo(0.15, 4);
    const [lo, hi] = priceRange(100, 0.2, 252, 1);
    expect(lo).toBeCloseTo(100 * Math.exp(-0.2));
    expect(hi).toBeCloseTo(100 * Math.exp(0.2));
    expect(recoveryGain(0.5)).toBeCloseTo(1);
    expect(recoveryGain(0.4)).toBeCloseTo(2 / 3);
  });
});

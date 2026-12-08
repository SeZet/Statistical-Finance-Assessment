import { describe, expect, it } from "vitest";
import { buildModels, buildReport } from "@/lib/analyze";
import { CRYPTO_CALENDAR, STOCK_CALENDAR, calendarFor, isCryptoSymbol } from "@/lib/calendar";
import { glance } from "@/lib/crypto";
import { syntheticBars } from "@/lib/demo";
import { futureTradingDates } from "@/lib/forecast";
import { benchmarkFor, isNonUs } from "@/lib/markets";
import { parseYahooSearch, searchLocal } from "@/lib/search";
import { dayOfWeek } from "@/lib/seasonality";
import { perfStats } from "@/lib/performance";

describe("crypto calendar", () => {
  it("recognises crypto pairs", () => {
    expect(isCryptoSymbol("BTC-USD")).toBe(true);
    expect(isCryptoSymbol("sol-usd")).toBe(true);
    expect(isCryptoSymbol("AAPL")).toBe(false);
    expect(isCryptoSymbol("BRK-B")).toBe(false);
    expect(calendarFor("ETH-USD")).toBe(CRYPTO_CALENDAR);
    expect(calendarFor("MSFT")).toBe(STOCK_CALENDAR);
    expect(isNonUs("BTC-USD")).toBe(true);
  });
  it("benchmarks: other coins against Bitcoin, Bitcoin against SPY", () => {
    expect(benchmarkFor("ETH-USD").symbol).toBe("BTC-USD");
    expect(benchmarkFor("BTC-USD").symbol).toBe("SPY");
    expect(benchmarkFor("AAPL").symbol).toBe("SPY");
  });
  it("future dates include weekends only for 7-day markets", () => {
    const fri = "2026-12-04";
    expect(futureTradingDates(fri, 3)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
    expect(futureTradingDates(fri, 3, 7)).toEqual(["2026-12-05", "2026-12-06", "2026-12-07"]);
  });
  it("annualises over 365 days and reports all seven weekdays", () => {
    const bars = syntheticBars(1500, 3, { everyDay: true });
    const dates = bars.map((b) => b.date);
    const p = bars.map((b) => b.adjClose);
    const s = perfStats(dates, p, 365);
    const t = perfStats(dates, p);
    expect(s.years).toBeCloseTo(1499 / 365, 6);
    expect(s.annVol / t.annVol).toBeCloseTo(Math.sqrt(365 / 252), 6);
    const dow = dayOfWeek(dates, p, 7);
    expect(dow.map((r) => r.label)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(dow.every((r) => r.n > 150)).toBe(true);
    expect(dayOfWeek(dates, p).length).toBe(5);
  });
  it("search finds coins by name and parses Yahoo crypto results", () => {
    expect(searchLocal("bitcoin")[0].symbol).toBe("BTC-USD");
    expect(searchLocal("solana")[0].symbol).toBe("SOL-USD");
    const hits = parseYahooSearch({ quotes: [{ symbol: "DOGE-USD", shortname: "Dogecoin USD", quoteType: "CRYPTOCURRENCY" }, { symbol: "DOGE-EUR", quoteType: "CRYPTOCURRENCY" }] });
    expect(hits).toEqual([{ symbol: "DOGE-USD", name: "Dogecoin", tag: "Crypto", type: "CRYPTO" }]);
  });
});

describe("full analysis on a 7-day calendar", () => {
  const bars = syntheticBars(2200, 9, { everyDay: true });
  const m = buildModels(bars, { calendar: CRYPTO_CALENDAR });
  it("uses calendar-day horizons throughout", () => {
    expect(m.calendar.id).toBe("crypto");
    expect(Object.keys(m.fwd).map(Number)).toEqual(CRYPTO_CALENDAR.horizons);
    expect(m.fan.horizons.map((h) => h.horizon)).toEqual(CRYPTO_CALENDAR.horizons);
    expect(m.garch.forecasts.map((f) => f.horizon)).toEqual(CRYPTO_CALENDAR.horizons);
    // the cone runs half a year = 182 calendar days, weekends included
    expect(m.fan.points.length).toBe(183);
    const last = new Date(bars[bars.length - 1].date + "T00:00:00Z");
    last.setUTCDate(last.getUTCDate() + 182);
    expect(m.fan.points[182].date).toBe(last.toISOString().slice(0, 10));
  });
  it("builds a report with backtests for every signal and horizon", () => {
    const r = buildReport("TEST-USD", "Test coin", bars, bars, m);
    expect(r.summaries.map((s) => s.horizon)).toEqual(CRYPTO_CALENDAR.horizons);
    expect(r.nTests).toBe(r.signals.length * 5);
    expect(r.signals.every((s) => CRYPTO_CALENDAR.horizons.every((h) => s.byHorizon[h]))).toBe(true);
    expect(r.seasonality.dayOfWeek.length).toBe(7);
    expect(r.summaries[0].headline).toMatch(/14 days|signal/);
  });
  it("glance figures", () => {
    const g = glance(bars, null);
    expect(g.lastDate).toBe(bars[bars.length - 1].date);
    expect(g.maxDrawdown).toBeLessThanOrEqual(g.fromHigh);
    expect(g.vol1y).toBeGreaterThan(0);
    expect(Number.isNaN(g.corrBtc)).toBe(true);
    const g2 = glance(syntheticBars(800, 4, { everyDay: true }), bars);
    expect(g2.corrBtc).toBeGreaterThan(-0.3);
  });
});

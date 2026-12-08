import { describe, expect, it } from "vitest";
import { buildModels, buildReport } from "@/lib/analyze";
import {
  corporateSignals,
  dividendSeries,
  insiderSeries,
  isMemberOn,
  membershipSeries,
  parseInsiders,
  parseYahooEvents,
  repairSplits,
  syntheticEvents,
  syntheticInsiders,
  type CorporateEvents,
  type InsiderData,
  type InsiderTrade,
} from "@/lib/corporate";
import { syntheticBars } from "@/lib/demo";
import { compactRow, expandRow, screenStock } from "@/lib/screen";
import { rng } from "@/lib/stats";

const ts = (d: string) => Date.parse(d + "T14:30:00Z") / 1000;

describe("dividends and splits", () => {
  it("parses Yahoo chart events", () => {
    const ev = parseYahooEvents(
      {
        dividends: { a: { amount: 0.25, date: ts("2024-02-09") }, b: { amount: 0.24, date: ts("2023-11-10") } },
        splits: { c: { date: ts("2020-08-31"), numerator: 4, denominator: 1, splitRatio: "4:1" } },
      },
      -18000,
      "2010-01-04",
    );
    expect(ev.dividends).toEqual([
      { date: "2023-11-10", amount: 0.24 },
      { date: "2024-02-09", amount: 0.25 },
    ]);
    expect(ev.splits).toEqual([{ date: "2020-08-31", ratio: 4 }]);
  });

  it("repairs a split the feed forgot to adjust for, and leaves adjusted data alone", () => {
    const bars = syntheticBars(600, 3);
    const k = 300;
    const split = { date: bars[k].date, ratio: 4 };
    // unadjusted: the price drops to a quarter on the split date
    const raw = bars.map((b, i) => (i < k ? b : { ...b, close: b.close / 4, adjClose: b.adjClose / 4, open: b.open / 4, high: b.high / 4, low: b.low / 4 }));
    const fixed = repairSplits(raw, [split]);
    expect(fixed.repaired).toEqual([split]);
    expect(fixed.bars[k - 1].adjClose).toBeCloseTo(bars[k - 1].adjClose / 4, 8);
    expect(fixed.bars[k + 5].adjClose).toBeCloseTo(bars[k + 5].adjClose / 4, 8);
    const ok = repairSplits(bars, [split]);
    expect(ok.repaired).toEqual([]);
    expect(ok.bars).toBe(bars);
  });

  it("classifies the dividend trend and computes a trailing yield", () => {
    const bars = syntheticBars(2600, 5);
    const dates = bars.map((b) => b.date);
    const closes = dates.map(() => 50);
    const divs: { date: string; amount: number }[] = [];
    // quarterly 0.5 for 3 years, raised to 0.55, cut to 0.3, suspended, then resumed
    let amt = 0.5;
    for (let i = 20; i < dates.length; i += 63) {
      const year = (i - 20) / 252;
      if (year >= 3 && year < 5) amt = 0.55;
      else if (year >= 5 && year < 6) amt = 0.3;
      else if (year >= 6 && year < 8) continue; // suspended
      else if (year >= 8) amt = 0.3;
      divs.push({ date: dates[i], amount: amt });
    }
    const ev: CorporateEvents = { dividends: divs, splits: [], coverageStart: dates[0], source: "test" };
    const s = dividendSeries(dates, closes, ev);
    const at = (years: number) => s.trend[Math.round(years * 252) + 40];
    expect(at(2)).toBe(2); // held
    expect(at(3.5)).toBe(3); // raised
    expect(at(5.5)).toBe(1); // cut
    expect(at(7.5)).toBe(1); // suspended (paid in the year before)
    expect(at(8.5)).toBe(4); // resumed after a long gap
    expect(s.yieldTtm[Math.round(2 * 252)]).toBeCloseTo((4 * 0.5) / 50, 6);
    expect(Number.isNaN(s.yieldTtm[10])).toBe(true); // no full year of data yet
  });

  it("does not look ahead: removing future events leaves past values unchanged", () => {
    const bars = syntheticBars(2000, 9);
    const dates = bars.map((b) => b.date);
    const closes = bars.map((b) => b.close);
    const ev = syntheticEvents(dates, closes, 4);
    const full = dividendSeries(dates, closes, ev);
    const cut = 1200;
    const past = dividendSeries(dates, closes, { ...ev, dividends: ev.dividends.filter((d) => d.date <= dates[cut]), splits: ev.splits.filter((x) => x.date <= dates[cut]) });
    for (let t = 0; t <= cut; t++) {
      expect(past.trend[t]).toEqual(full.trend[t]);
      expect(past.yieldTtm[t]).toEqual(full.yieldTtm[t]);
      expect(past.split[t]).toEqual(full.split[t]);
    }
  });
});

describe("insider transactions", () => {
  it("parses the legacy list and the Form 4 format, keeping only purchases and sales", () => {
    const legacy = [
      { code: "AAPL", date: "2024-04-03", reportDate: "2024-04-03", ownerName: "Jane Doe", ownerTitle: "Chief Financial Officer", transactionDate: "2024-04-01", transactionCode: "P", transactionAmount: 1000, transactionPrice: 170 },
      { code: "AAPL", date: "2024-04-02", ownerName: "John Roe", ownerTitle: "Director", transactionDate: "2024-03-28", transactionCode: "S", transactionAmount: "500", transactionPrice: "171.5" },
      { code: "AAPL", date: "2024-04-02", ownerName: "Grant", transactionCode: "A", transactionAmount: 10 },
    ];
    const a = parseInsiders(legacy);
    expect(a.map((x) => x.type)).toEqual(["S", "P"]);
    expect(a[1]).toMatchObject({ filed: "2024-04-03", traded: "2024-04-01", owner: "Jane Doe", officer: true, shares: 1000, price: 170, value: 170000 });
    expect(a[0].officer).toBe(false);

    const form4 = {
      data: [
        {
          filed_at: "2026-05-15",
          non_derivative: [
            { reporting_owner_name: "Taneja Vaibhav", is_officer: true, officer_title: "Chief Financial Officer", transaction_date: "2026-05-13T00:00:00+00:00", transaction_code: "S", shares_amount: 3000, price_per_share: 450, total_value: 1350000 },
            { reporting_owner_name: "X", transaction_code: "M", shares_amount: 1 },
          ],
        },
      ],
    };
    const b = parseInsiders(form4);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ filed: "2026-05-15", traded: "2026-05-13", type: "S", value: 1350000, officer: true });
  });

  it("counts a filing only from the next trading day, and matches a brute-force count", () => {
    const dates = syntheticBars(900, 2).map((b) => b.date);
    const r = rng(11);
    const trades: InsiderTrade[] = [];
    for (let i = 0; i < 160; i++) {
      const d = dates[Math.floor(r.uniform() * dates.length)];
      trades.push({ filed: d, traded: d, owner: `O${Math.floor(r.uniform() * 7)}`, title: "", officer: false, type: r.uniform() < 0.4 ? "P" : "S", shares: 1, price: 1, value: 1 });
    }
    trades.sort((a, b) => (a.filed < b.filed ? -1 : 1));
    const data: InsiderData = { symbol: "T", code: "T.US", trades, coverageStart: dates[0], truncated: false, source: "test" };
    const s = insiderSeries(dates, data);
    const add = (d: string, k: number) => new Date(Date.parse(d) + k * 86400000).toISOString().slice(0, 10);
    for (let t = 0; t < dates.length; t += 7) {
      const D = dates[t];
      if (add(D, -182) < dates[0]) {
        expect(Number.isNaN(s.buyers[t])).toBe(true);
        continue;
      }
      const vis = trades.filter((x) => x.filed < D);
      const b90 = new Set(vis.filter((x) => x.type === "P" && x.filed >= add(D, -91)).map((x) => x.owner)).size;
      const b182 = new Set(vis.filter((x) => x.type === "P" && x.filed >= add(D, -182)).map((x) => x.owner)).size;
      const s182 = new Set(vis.filter((x) => x.type === "S" && x.filed >= add(D, -182)).map((x) => x.owner)).size;
      expect(s.buyers[t]).toBe(b90);
      expect(s.net[t]).toBe(b182 - s182);
    }
    // a purchase filed today is not visible today
    const one: InsiderData = { ...data, trades: [{ ...trades[0], filed: dates[700], type: "P", owner: "Z" }] };
    const s1 = insiderSeries(dates, one);
    expect(s1.buyers[700]).toBe(0);
    expect(s1.buyers[701]).toBe(1);
  });
});

describe("index membership", () => {
  it("knows who was a member when", () => {
    const iv = [
      { start: "2010-03-22", end: "2015-06-01" },
      { start: "2019-01-02", end: null },
    ];
    expect(isMemberOn(iv, "2010-03-21")).toBe(false);
    expect(isMemberOn(iv, "2010-03-22")).toBe(true);
    expect(isMemberOn(iv, "2015-06-01")).toBe(false);
    expect(isMemberOn(iv, "2024-01-01")).toBe(true);
    expect(isMemberOn([{ start: null, end: "2008-09-16" }], "2001-01-01")).toBe(true);
    expect(membershipSeries(["2010-01-04", "2010-04-01", "2011-01-03", "2015-07-01", "2016-06-01"], iv)).toEqual([0, 1, 2, 3, 0]);
  });
});

describe("corporate signals in the analysis", () => {
  it("adds insider, dividend and membership signals and runs them through the screen", () => {
    const bars = syntheticBars(3100, 21);
    const dates = bars.map((b) => b.date);
    const corporate = {
      events: syntheticEvents(dates, bars.map((b) => b.close), 21),
      insiders: syntheticInsiders(dates, 21),
      membership: { index: "spx", indexName: "S&P 500", intervals: [{ start: dates[1200], end: null }], everMember: true, source: "test" },
    };
    const { signals } = corporateSignals(dates, bars.map((b) => b.close), corporate);
    const ids = signals.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(["insiderbuy", "insidernet", "divyield", "divtrend", "split", "indexmember"]));
    const m = buildModels(bars, { corporate });
    expect(m.signals.some((s) => s.id === "insiderbuy")).toBe(true);
    expect(m.corporate?.series.insiders?.buyers.length).toBe(m.dates.length);
    const rep = buildReport("DEMO", "Demo", bars, bars, m);
    expect(rep.signals.find((s) => s.signal.id === "divtrend")?.byHorizon[60].backtest).toBeTruthy();
    const row = expandRow(compactRow(screenStock("DEMO21", "Demo", "test", bars, "USD", null, null, corporate)));
    expect(row.horizons.length).toBeGreaterThan(0);
  });

  it("skips signals that never change (no dividends, no insider purchases)", () => {
    const bars = syntheticBars(1500, 4);
    const dates = bars.map((b) => b.date);
    const { signals } = corporateSignals(dates, bars.map((b) => b.close), {
      events: { dividends: [], splits: [], coverageStart: dates[0], source: "t" },
      insiders: { symbol: "X", code: "X.US", trades: [], coverageStart: dates[0], truncated: false, source: "t" },
      membership: { index: "spx", indexName: "S&P 500", intervals: [], everMember: false, source: "t" },
    });
    expect(signals).toEqual([]);
  });
});

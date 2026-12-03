import { describe, expect, it } from "vitest";
import { benchmarkFor, currencyOf, isNonUs } from "@/lib/markets";
import { SECTORS, sectorIdOf } from "@/lib/sectors";
import { screenPerf } from "@/lib/screen";
import { SP500_FALLBACK } from "@/lib/universes/sp500";
import { INDICES, parseConstituentsCsv, parseIsharesEquities, parseIsharesHoldings, splitCsvLine, topBySector, universeInfo } from "@/lib/universe";

describe("constituent lists", () => {
  it("splits quoted CSV fields", () => {
    expect(splitCsvLine('MMM,3M,"Saint Paul, Minnesota",1957')).toEqual(["MMM", "3M", "Saint Paul, Minnesota", "1957"]);
    expect(splitCsvLine('"A ""B""",C')).toEqual(['A "B"', "C"]);
  });
  it("parses the S&P 500 / Nasdaq 100 GitHub CSVs", () => {
    const spx = parseConstituentsCsv('Symbol,Security,GICS Sector\nMMM,3M,Industrials\nBRK.B,Berkshire Hathaway,Financials\nBF.B,"Brown–Forman, Inc.",Staples\nMMM,dup,x\n');
    expect(spx).toEqual([
      { symbol: "MMM", name: "3M", sector: "Industrials" },
      { symbol: "BRK-B", name: "Berkshire Hathaway", sector: "Financials" },
      { symbol: "BF-B", name: "Brown–Forman, Inc.", sector: "Staples" },
    ]);
    const ndx = parseConstituentsCsv("Ticker,Company,GICS_Sector\nADBE,Adobe Inc.,Technology\n");
    expect(ndx).toEqual([{ symbol: "ADBE", name: "Adobe Inc.", sector: "Technology" }]);
  });
  it("takes the top holdings by weight from the iShares file", () => {
    const csv = [
      "iShares Russell 2000 ETF",
      'Fund Holdings as of,"Nov 28, 2025"',
      "Inception Date,May 22, 2000",
      "",
      "Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value",
      '"AAA","ALPHA CORP","Tech","Equity","1,000","0.40","1,000"',
      '"XTSLA","BLK CSH FND TREASURY SL AGENCY","Cash and/or Derivatives","Money Market","9,000","0.90","9,000"',
      '"BBB","BETA INC","Health","Equity","2,000","0.80","2,000"',
      '"CC.A","GAMMA REIT CLASS A","Real Estate","Equity","500","0.20","500"',
      "",
      '"The content contained herein is owned or licensed by BlackRock"',
    ].join("\n");
    expect(parseIsharesHoldings(csv, 2)).toEqual([
      { symbol: "BBB", name: "Beta Inc" },
      { symbol: "AAA", name: "Alpha Corp" },
    ]);
    expect(parseIsharesHoldings(csv, 100).map((m) => m.symbol)).toEqual(["BBB", "AAA", "CC-A"]);
  });
  it("bundles sane fallback lists", () => {
    const size = Object.fromEntries(INDICES.map((x) => [x.id, x.fallback.length]));
    expect(size.spx).toBeGreaterThan(490);
    expect(size.ndx).toBeGreaterThanOrEqual(100);
    expect(size.sx5e).toBe(50);
    expect(size.rut100).toBeGreaterThan(50);
    for (const x of INDICES) expect(new Set(x.fallback.map((m) => m.symbol)).size).toBe(x.fallback.length);
  });
});

describe("markets", () => {
  it("recognises euro-area listings", () => {
    expect(currencyOf("SAP.DE")).toBe("EUR");
    expect(currencyOf("MC.PA")).toBe("EUR");
    expect(currencyOf("BRK-B")).toBe("USD");
    expect(benchmarkFor("ASML.AS").symbol).toBe("^STOXX50E");
    expect(benchmarkFor("AAPL").symbol).toBe("SPY");
    expect(isNonUs("NDA-FI.HE")).toBe(true);
    expect(isNonUs("BF-B")).toBe(false);
  });
});

describe("sectors", () => {
  it("maps iShares and GICS sector labels", () => {
    expect(sectorIdOf("Information Technology")).toBe("tech");
    expect(sectorIdOf("Communication")).toBe("comm");
    expect(sectorIdOf("Communication Services")).toBe("comm");
    expect(sectorIdOf("Consumer Discretionary")).toBe("discr");
    expect(sectorIdOf("Real Estate")).toBe("re");
    expect(sectorIdOf("Cash and/or Derivatives")).toBeNull();
    expect(new Set(SECTORS.map((s) => sectorIdOf(s.name)))).toEqual(new Set(SECTORS.map((s) => s.id)));
  });
  it("picks the largest holdings per sector from the Russell 3000 file", () => {
    const csv = [
      "iShares Russell 3000 ETF",
      "",
      "Ticker,Name,Sector,Asset Class,Market Value,Weight (%)",
      '"SMALL","SMALL TECH","Information Technology","Equity","1","0.01"',
      '"BIG","BIG TECH","Information Technology","Equity","9","6.50"',
      '"BANK","BIG BANK","Financials","Equity","5","1.20"',
      '"MID","MID TECH","Information Technology","Equity","3","0.30"',
    ].join("\n");
    const all = parseIsharesEquities(csv);
    expect(all[0]).toEqual({ symbol: "BIG", name: "Big Tech", sector: "Information Technology" });
    expect(topBySector(all, "tech", 2).map((m) => m.symbol)).toEqual(["BIG", "MID"]);
    expect(topBySector(all, "fin").map((m) => m.symbol)).toEqual(["BANK"]);
  });
  it("has a sector for every bundled S&P 500 member", () => {
    for (const s of SECTORS) expect(topBySector(SP500_FALLBACK, s.id).length).toBeGreaterThan(10);
    expect(SP500_FALLBACK.every((m) => sectorIdOf(m.sector))).toBe(true);
  });
  it("describes sector universes", () => {
    expect(universeInfo("sectors").anchor).toBe("sector-overview");
    expect(universeInfo("sector-energy").name).toBe("Energy");
    expect(universeInfo("spx").name).toBe("S&P 500");
  });
  it("computes trailing performance", () => {
    const bars = Array.from({ length: 800 }, (_, i) => {
      const d = new Date(Date.UTC(2023, 0, 2) + i * 86400000 * 1.4).toISOString().slice(0, 10);
      const p = 100 * Math.exp(0.001 * i);
      return { date: d, open: p, high: p, low: p, close: p, adjClose: p, volume: 0 };
    });
    const perf = screenPerf(bars);
    expect(perf.m1).toBeCloseTo(Math.exp(0.021) - 1, 6);
    expect(perf.y1).toBeCloseTo(Math.exp(0.252) - 1, 6);
    expect(perf.dd52).toBeCloseTo(0, 9);
    expect(perf.y3a).toBeCloseTo(Math.exp(0.252) - 1, 3);
  });
});

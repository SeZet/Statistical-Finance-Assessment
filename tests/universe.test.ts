import { describe, expect, it } from "vitest";
import { benchmarkFor, currencyOf, isNonUs } from "@/lib/markets";
import { INDICES, parseConstituentsCsv, parseIsharesHoldings, splitCsvLine } from "@/lib/universe";

describe("constituent lists", () => {
  it("splits quoted CSV fields", () => {
    expect(splitCsvLine('MMM,3M,"Saint Paul, Minnesota",1957')).toEqual(["MMM", "3M", "Saint Paul, Minnesota", "1957"]);
    expect(splitCsvLine('"A ""B""",C')).toEqual(['A "B"', "C"]);
  });
  it("parses the S&P 500 / Nasdaq 100 GitHub CSVs", () => {
    const spx = parseConstituentsCsv('Symbol,Security,GICS Sector\nMMM,3M,Industrials\nBRK.B,Berkshire Hathaway,Financials\nBF.B,"Brown–Forman, Inc.",Staples\nMMM,dup,x\n');
    expect(spx).toEqual([
      { symbol: "MMM", name: "3M" },
      { symbol: "BRK-B", name: "Berkshire Hathaway" },
      { symbol: "BF-B", name: "Brown–Forman, Inc." },
    ]);
    const ndx = parseConstituentsCsv("Ticker,Company,GICS_Sector\nADBE,Adobe Inc.,Technology\n");
    expect(ndx).toEqual([{ symbol: "ADBE", name: "Adobe Inc." }]);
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

import { describe, expect, it } from "vitest";
import { mergeHits, normalizeName, parseYahooSearch, searchLocal } from "@/lib/search";

describe("stock search", () => {
  it("finds stocks by ticker and by company name", () => {
    expect(searchLocal("AAPL")[0].symbol).toBe("AAPL");
    expect(searchLocal("apple")[0].symbol).toBe("AAPL");
    expect(searchLocal("micro").map((h) => h.symbol)).toContain("MSFT");
    expect(searchLocal("nvid")[0].symbol).toBe("NVDA");
    expect(searchLocal("berkshire")[0].symbol).toBe("BRK-B");
    expect(searchLocal("sap")[0].symbol).toBe("SAP.DE");
    expect(searchLocal("lvmh").map((h) => h.symbol)).toContain("MC.PA");
    expect(searchLocal("alphabet").map((h) => h.symbol)).toEqual(expect.arrayContaining(["GOOGL", "GOOG"]));
    expect(searchLocal("xyzxyzxyz")).toEqual([]);
  });
  it("ignores accents, case and legal suffixes", () => {
    expect(normalizeName("L'Oréal S.A.")).toBe("l oreal");
    expect(normalizeName("Apple Inc.")).toBe("apple");
  });
  it("parses Yahoo search results and merges without duplicates", () => {
    const remote = parseYahooSearch({
      quotes: [
        { symbol: "AAPL", shortname: "Apple Inc.", quoteType: "EQUITY", exchDisp: "NASDAQ" },
        { symbol: "APLE", longname: "Apple Hospitality REIT, Inc.", quoteType: "EQUITY", exchDisp: "NYSE" },
        { symbol: "AAPL250117C00150000", quoteType: "OPTION" },
      ],
    });
    expect(remote.map((h) => h.symbol)).toEqual(["AAPL", "APLE"]);
    const merged = mergeHits("apple", searchLocal("apple"), remote);
    expect(merged[0].symbol).toBe("AAPL");
    expect(merged.filter((h) => h.symbol === "AAPL")).toHaveLength(1);
    expect(merged.map((h) => h.symbol)).toContain("APLE");
  });
});

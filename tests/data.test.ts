import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHistory, medianGapDays, problemWith, type Attempt } from "@/lib/data";
import { syntheticBars } from "@/lib/demo";

const daily = syntheticBars(2000, 3);
const monthly = daily.filter((_, i) => i % 21 === 0);

function yahooJson(bars: typeof daily) {
  return {
    chart: {
      result: [
        {
          meta: { symbol: "AAPL", currency: "USD", longName: "Apple Inc.", gmtoffset: -18000 },
          timestamp: bars.map((b) => Date.parse(b.date + "T14:30:00Z") / 1000),
          indicators: {
            quote: [{ open: bars.map((b) => b.open), high: bars.map((b) => b.high), low: bars.map((b) => b.low), close: bars.map((b) => b.close), volume: bars.map((b) => b.volume) }],
            adjclose: [{ adjclose: bars.map((b) => b.adjClose) }],
          },
        },
      ],
      error: null,
    },
  };
}
const tiingoJson = (bars: typeof daily) =>
  bars.map((b) => ({ date: b.date + "T00:00:00.000Z", open: b.open, high: b.high, low: b.low, close: b.close, adjClose: b.adjClose, volume: b.volume }));

function mockFetch(handler: (url: string) => Response) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => handler(String(url))));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("data quality checks", () => {
  it("detects monthly data", () => {
    expect(medianGapDays(daily)).toBeLessThan(4);
    expect(medianGapDays(monthly)).toBeGreaterThan(20);
    expect(problemWith({ symbol: "X", name: "X", currency: "USD", source: "t", bars: monthly })).toMatch(/not daily/);
    expect(problemWith({ symbol: "X", name: "X", currency: "USD", source: "t", bars: daily })).toBeNull();
  });
});

describe("fetchHistory", () => {
  it("uses Tiingo first when a key is set", async () => {
    vi.stubEnv("TIINGO_API_KEY", "secret");
    mockFetch((url) => {
      if (url.includes("tiingo.com") && url.includes("/prices")) return Response.json(tiingoJson(daily));
      if (url.includes("tiingo.com")) return Response.json({ name: "Apple Inc" });
      throw new Error("should not be called: " + url);
    });
    const h = await fetchHistory("AAPL");
    expect(h.source).toBe("Tiingo");
    expect(h.name).toBe("Apple Inc");
    expect(h.bars.length).toBe(daily.length);
  });

  it("rejects monthly Yahoo data and falls back", async () => {
    vi.stubEnv("TIINGO_API_KEY", "");
    const csv = "Date,Open,High,Low,Close,Volume\n" + daily.map((b) => `${b.date},${b.open},${b.high},${b.low},${b.close},${b.volume}`).join("\n");
    mockFetch((url) => {
      if (url.includes("yahoo.com")) return Response.json(yahooJson(monthly));
      if (url.includes("stooq.com")) return new Response(csv);
      throw new Error("unexpected " + url);
    });
    const log: Attempt[] = [];
    const h = await fetchHistory("AAPL", log);
    expect(h.source).toBe("Stooq");
    expect(log[0]).toMatchObject({ source: "Yahoo", ok: false });
    expect(log[0].error).toMatch(/not daily/);
  });

  it("requests an explicit daily window from Yahoo (not range=max)", async () => {
    vi.stubEnv("TIINGO_API_KEY", "");
    const urls: string[] = [];
    mockFetch((url) => {
      urls.push(url);
      return Response.json(yahooJson(daily));
    });
    const h = await fetchHistory("AAPL");
    expect(h.source).toBe("Yahoo Finance");
    expect(urls[0]).toContain("period1=");
    expect(urls[0]).not.toContain("range=max");
  });

  it("explains a bad Tiingo key", async () => {
    vi.stubEnv("TIINGO_API_KEY", "bad");
    mockFetch((url) => {
      if (url.includes("tiingo.com")) return new Response("no", { status: 401 });
      return new Response("fail", { status: 500 });
    });
    const log: Attempt[] = [];
    await expect(fetchHistory("AAPL", log)).rejects.toThrow(/Tiingo rejected the API key/);
  });
});

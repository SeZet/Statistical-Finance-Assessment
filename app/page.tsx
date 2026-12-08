"use client";

import { useEffect, useMemo, useState } from "react";
import { buildModels, buildReport, type Bar, type Models } from "@/lib/analyze";
import ReportView from "@/components/report";
import SearchBox from "@/components/search";
import { benchmarkFor, currencyOf } from "@/lib/markets";
import { calendarFor, isCryptoSymbol } from "@/lib/calendar";
import type { EarningsData } from "@/lib/earnings";
import type { CorporateEvents, CorporateInput } from "@/lib/corporate";
import type { CorporateResponse } from "@/app/api/corporate/route";
import type { CorporateNotes } from "@/components/corporate";
import type { FundamentalsData } from "@/lib/fundamentals";
import { Info } from "@/components/ui";

interface History {
  symbol: string;
  name: string;
  currency: string;
  source: string;
  bars: Bar[];
  events?: CorporateEvents;
}

async function load(symbol: string): Promise<History> {
  const res = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as History;
}

type EarningsResponse = { available: boolean; reason?: string; data?: EarningsData };

async function loadEarnings(symbol: string): Promise<EarningsResponse> {
  try {
    const res = await fetch(`/api/earnings?symbol=${encodeURIComponent(symbol)}`);
    return (await res.json()) as EarningsResponse;
  } catch (e) {
    return { available: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

async function loadCorporate(symbol: string): Promise<CorporateResponse> {
  try {
    const res = await fetch(`/api/corporate?symbol=${encodeURIComponent(symbol)}`);
    return (await res.json()) as CorporateResponse;
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    return { insiders: { available: false, reason }, membership: { available: false, reason } };
  }
}

type FundamentalsResponse = { available: boolean; reason?: string; data?: FundamentalsData };

async function loadFundamentals(symbol: string): Promise<FundamentalsResponse> {
  try {
    const res = await fetch(`/api/fundamentals?symbol=${encodeURIComponent(symbol)}`);
    return (await res.json()) as FundamentalsResponse;
  } catch (e) {
    return { available: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

const EXAMPLES = ["AAPL", "MSFT", "NVDA", "JPM", "KO", "SAP.DE", "SPY"];

export default function Home() {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "computing" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [stock, setStock] = useState<History | null>(null);
  const [bench, setBench] = useState<History | null>(null);
  const [benchInfo, setBenchInfo] = useState(benchmarkFor("SPY"));
  const [models, setModels] = useState<Models | null>(null);
  const [earningsNote, setEarningsNote] = useState("");
  const [corporateNotes, setCorporateNotes] = useState<CorporateNotes>({ insiders: "", membership: "" });
  const [fundamentalsNote, setFundamentalsNote] = useState("");
  const [costBps, setCostBps] = useState(5);
  const [allowShort, setAllowShort] = useState(false);

  async function analyse(sym: string) {
    const symbol = sym.trim().toUpperCase();
    if (!symbol) return;
    setInput(symbol);
    setStatus("loading");
    setError("");
    setModels(null);
    try {
      // US stocks are compared with SPY, euro-area listings (e.g. SAP.DE) with the EURO STOXX 50
      const bi = benchmarkFor(symbol);
      const [s, b, e, f, c] = await Promise.all([
        load(symbol),
        symbol === "DEMO" ? load("DEMO") : load(bi.symbol).catch(() => null),
        symbol.startsWith("^")
          ? Promise.resolve<EarningsResponse>({ available: false, reason: "Indices have no earnings." })
          : isCryptoSymbol(symbol)
            ? Promise.resolve<EarningsResponse>({ available: false, reason: "Cryptocurrencies have no earnings." })
            : loadEarnings(symbol),
        symbol.startsWith("^")
          ? Promise.resolve<FundamentalsResponse>({ available: false, reason: "Indices have no financial statements." })
          : isCryptoSymbol(symbol)
            ? Promise.resolve<FundamentalsResponse>({ available: false, reason: "Cryptocurrencies have no financial statements." })
            : loadFundamentals(symbol),
        symbol.startsWith("^") || isCryptoSymbol(symbol)
          ? Promise.resolve<CorporateResponse>({ insiders: { available: false, reason: "Only company shares have insiders." }, membership: { available: false, reason: "Not a stock." } })
          : loadCorporate(symbol),
      ]);
      if (s.bars.length < 800)
        throw new Error(
          `Only ${s.bars.length} days of history for ${symbol} from ${s.source} (${s.bars[0]?.date ?? "?"} to ${s.bars.at(-1)?.date ?? "?"}). At least ~3 years of daily data are needed for honest backtests. Details: /api/history?symbol=${symbol}&debug=1`,
        );
      setStock(s);
      setBench(b);
      setBenchInfo(bi);
      setStatus("computing");
      // let the browser paint the "computing" state before the heavy work
      await new Promise((r) => setTimeout(r, 30));
      setEarningsNote(e.available ? "" : e.reason ?? "");
      setCorporateNotes({ insiders: c.insiders.available ? "" : c.insiders.reason ?? "", membership: c.membership.available ? "" : c.membership.reason ?? "" });
      const corporate: CorporateInput = {
        events: c.events ?? s.events ?? null,
        insiders: c.insiders.available ? c.insiders.data ?? null : null,
        membership: c.membership.available ? c.membership.data ?? null : null,
      };
      setFundamentalsNote(f.available ? "" : f.reason ?? "");
      setModels(
        buildModels(s.bars, {
          calendar: calendarFor(symbol),
          earnings: e.available ? e.data ?? null : null,
          fundamentals: f.available ? f.data ?? null : null,
          corporate,
          currency: s.currency || currencyOf(symbol),
        }),
      );
      setStatus("done");
      const url = new URL(window.location.href);
      url.searchParams.set("t", symbol);
      window.history.replaceState(null, "", url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    if (t) analyse(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = useMemo(() => {
    if (!models || !stock) return null;
    return buildReport(stock.symbol, stock.name, stock.bars, bench?.bars ?? [], models, { costBps, allowShort }, {
      currency: stock.currency || currencyOf(stock.symbol),
      benchmarkLabel: benchInfo.label,
      benchmarkName: benchInfo.name,
    });
  }, [models, stock, bench, benchInfo, costBps, allowShort]);

  return (
    <main className="container">
      <section className="hero">
        <h1>Statistical stock assessment</h1>
        <p className="lead">
          Enter a ticker or company name to see how the stock has behaved and what a dozen statistical approaches say about the next 2, 4, 6 and 12 weeks and
          half a year, each tested honestly on data it had not seen.
        </p>
        <SearchBox
          value={input}
          onChange={setInput}
          onPick={analyse}
          busy={status === "loading" || status === "computing"}
          buttonLabel={status === "loading" ? "Loading data…" : status === "computing" ? "Running models…" : "Analyse"}
        />
        <div className="options">
          <label>
            Trading cost per trade <Info anchor="costs" />
            <select value={costBps} onChange={(e) => setCostBps(Number(e.target.value))}>
              {[0, 2, 5, 10, 20, 50].map((c) => (
                <option key={c} value={c}>
                  {c} bps ({(c / 100).toFixed(2)}%)
                </option>
              ))}
            </select>
          </label>
          <label className="chk">
            <input type="checkbox" checked={allowShort} onChange={(e) => setAllowShort(e.target.checked)} /> Allow short selling in backtests{" "}
            <Info anchor="shorting" />
          </label>
          <span className="examples">
            Try:{" "}
            {EXAMPLES.map((x) => (
              <button key={x} className="link" onClick={() => analyse(x)}>
                {x}
              </button>
            ))}
            <button className="link" onClick={() => analyse("DEMO")} title="Synthetic random-walk data">
              DEMO
            </button>
          </span>
        </div>
      </section>

      {status === "error" && <div className="error">{error}</div>}
      {(status === "loading" || status === "computing") && (
        <div className="loading">
          <div className="spinner" />
          {status === "loading" ? "Downloading price history…" : "Fitting GARCH, HMM, AR and ML models walk-forward. This takes a few seconds…"}
        </div>
      )}
      {status === "done" && report && stock && (
        <ReportView
          report={report}
          source={stock.source}
          earningsNote={earningsNote}
          fundamentalsNote={fundamentalsNote}
          corporateNotes={corporateNotes}
          hideTabs={report.models.calendar.id === "crypto" ? ["earnings", "fundamentals", "corporate"] : []}
        />
      )}
      {status === "idle" && (
        <section className="card intro">
          <h3>What you get</h3>
          <ul>
            <li><b>Past performance:</b> returns, volatility, drawdowns, risk ratios, comparison with the S&amp;P 500, and tests of whether the stock trends or mean-reverts.</li>
            <li><b>Momentum and mean reversion:</b> RSI, moving-average z-score, Bollinger %B, short-term reversal, 6-month momentum and the 200-day trend.</li>
            <li><b>Time-series models:</b> an AR (ARIMA) return forecast and a GARCH volatility model with expected price ranges.</li>
            <li><b>Regime detection:</b> a Hidden Markov Model that classifies the market as calm or turbulent.</li>
            <li><b>Seasonality and events:</b> day-of-week, month-of-year, turn-of-month, and how the stock behaved after big shocks.</li>
            <li><b>Fundamentals and life cycle:</b> value, quality, financial health and growth from the financial statements, and which of five life cycle phases the company is in (start up, hyper growth, operating leverage, capital return, decline).</li>
            <li><b>Machine learning:</b> a logistic regression that turns all features into a probability of a rise.</li>
            <li><b>Honest testing:</b> every directional signal is backtested walk-forward with costs, compared with buy-and-hold, and corrected for multiple testing.</li>
          </ul>
          <p>
            New to these ideas? Start with the <a href="/guide">help guide</a>.
          </p>
        </section>
      )}
    </main>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReportView from "@/components/report";
import { Badge, Card, Info } from "@/components/ui";
import { buildModels, buildReport, HORIZON_LABELS, type Bar, type Models } from "@/lib/analyze";
import { CRYPTO_CALENDAR } from "@/lib/calendar";
import { COINS, coinBySymbol, glance, type Coin, type Glance } from "@/lib/crypto";
import { fmtNum, fmtPct, fmtPrice } from "@/lib/format";
import { benchmarkFor } from "@/lib/markets";

interface History {
  symbol: string;
  name: string;
  currency: string;
  source: string;
  bars: Bar[];
}

async function load(symbol: string): Promise<History> {
  const res = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as History;
}

type Loaded = { history: History } | { error: string };

/** The cone horizon shown in the comparison table: 4 weeks (28 days). */
const GLANCE_H = CRYPTO_CALENDAR.horizons[1];

const tone = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "pos" : "neg") : undefined);

export default function CryptoApp() {
  const [coin, setCoin] = useState<Coin>(COINS[0]);
  const [data, setData] = useState<Record<string, Loaded>>({});
  const [spy, setSpy] = useState<History | null>(null);
  const [models, setModels] = useState<Record<string, Models>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [costBps, setCostBps] = useState(10);
  const [allowShort, setAllowShort] = useState(false);
  const started = useRef(false);

  // load all three coins (and SPY as Bitcoin's benchmark) once
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = coinBySymbol(new URLSearchParams(window.location.search).get("coin"));
    if (q) setCoin(q);
    for (const c of COINS)
      load(c.symbol)
        .then((h) => setData((d) => ({ ...d, [c.symbol]: { history: h } })))
        .catch((e) => setData((d) => ({ ...d, [c.symbol]: { error: e instanceof Error ? e.message : String(e) } })));
    load("SPY").then(setSpy).catch(() => setSpy(null));
  }, []);

  function select(c: Coin) {
    setCoin(c);
    const url = new URL(window.location.href);
    url.searchParams.set("coin", c.short);
    window.history.replaceState(null, "", url);
  }

  const histOf = (s: string) => {
    const x = data[s];
    return x && "history" in x ? x.history : null;
  };

  // run the full analysis for the selected coin when its data is in (once per coin)
  const current = data[coin.symbol];
  const running = useRef(new Set<string>());
  const [modelErr, setModelErr] = useState<Record<string, string>>({});
  useEffect(() => {
    const sym = coin.symbol;
    const h = current && "history" in current ? current.history : null;
    if (!h || models[sym] || running.current.has(sym)) return;
    running.current.add(sym);
    setBusy(sym);
    // let the browser paint the "running models" state first
    setTimeout(() => {
      try {
        const m = buildModels(h.bars, { calendar: CRYPTO_CALENDAR });
        setModels((ms) => ({ ...ms, [sym]: m }));
      } catch (e) {
        setModelErr((x) => ({ ...x, [sym]: e instanceof Error ? e.message : String(e) }));
      } finally {
        setBusy((b) => (b === sym ? null : b));
      }
    }, 30);
  }, [coin.symbol, current, models]);

  const btc = histOf("BTC-USD");
  const glances = useMemo(() => {
    const out: Record<string, Glance> = {};
    for (const c of COINS) {
      const h = histOf(c.symbol);
      if (h) out[c.symbol] = glance(h.bars, c.symbol === "BTC-USD" ? null : btc?.bars ?? null);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const report = useMemo(() => {
    const h = histOf(coin.symbol);
    const m = models[coin.symbol];
    if (!h || !m) return null;
    const bi = benchmarkFor(coin.symbol);
    const bench = bi.symbol === "SPY" ? spy : histOf(bi.symbol);
    return buildReport(coin.symbol, `${coin.name}`, h.bars, bench?.bars ?? [], m, { costBps, allowShort }, {
      currency: "USD",
      benchmarkLabel: bi.label,
      benchmarkName: bi.name,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coin, models, data, spy, costBps, allowShort]);

  const err = current && "error" in current ? current.error : modelErr[coin.symbol] ?? null;
  const tooShort = histOf(coin.symbol) && histOf(coin.symbol)!.bars.length < 800;

  return (
    <main className="container">
      <section className="hero">
        <h1>Crypto</h1>
        <p className="lead">
          Bitcoin, Ethereum and Solana, run through the same statistical toolkit as stocks: forecast cone, signals with walk-forward backtests, volatility, regimes,
          seasonality and machine learning. Crypto trades every day, so horizons count calendar days (2 weeks = 14 days, half a year = 182) and returns are
          annualised over 365 days. <Info anchor="crypto" label="How crypto is analysed" />
        </p>
      </section>

      <Card title="At a glance" anchor="crypto" sub={`Prices in US dollars · 4-week columns need the full analysis, which runs when you open a coin`}>
        <div className="scroll">
          <table className="crypto-glance">
            <thead>
              <tr>
                <th>Coin</th>
                <th className="r">Price</th>
                <th className="r">1 day</th>
                <th className="r">30 days</th>
                <th className="r">1 year</th>
                <th className="r">Volatility (1y) <Info anchor="volatility" /></th>
                <th className="r">From all-time high</th>
                <th className="r">Worst fall ever <Info anchor="max-drawdown" /></th>
                <th className="r">Correlation with BTC (1y) <Info anchor="correlation" /></th>
                <th className="r">Chance of a rise ({HORIZON_LABELS[GLANCE_H]}) <Info anchor="fan-chart" /></th>
                <th>Signal skill <Info anchor="fan-skill" /></th>
              </tr>
            </thead>
            <tbody>
              {COINS.map((c) => {
                const g = glances[c.symbol];
                const d = data[c.symbol];
                const fh = models[c.symbol]?.fan.horizons.find((x) => x.horizon === GLANCE_H);
                const skill = fh ? fh.skill.ic > 0 && fh.skill.icPValue < 0.05 : null;
                return (
                  <tr key={c.symbol} className={c.symbol === coin.symbol ? "current" : ""}>
                    <td>
                      <button className="link tk" onClick={() => select(c)}>
                        {c.name}
                      </button>{" "}
                      <span className="muted small">{c.short}</span>
                      {g && <div className="muted small">data since {g.firstDate.slice(0, 4)}</div>}
                    </td>
                    {!d ? (
                      <td colSpan={10} className="muted">
                        Loading prices…
                      </td>
                    ) : "error" in d ? (
                      <td colSpan={10} className="neg">
                        {d.error}
                      </td>
                    ) : (
                      <>
                        <td className="r">${fmtPrice(g.price)}</td>
                        <td className={`r ${tone(g.d1) ?? ""}`}>{fmtPct(g.d1, 1, true)}</td>
                        <td className={`r ${tone(g.d30) ?? ""}`}>{fmtPct(g.d30, 1, true)}</td>
                        <td className={`r ${tone(g.y1) ?? ""}`}>{fmtPct(g.y1, 0, true)}</td>
                        <td className="r">{fmtPct(g.vol1y, 0)}</td>
                        <td className="r">{fmtPct(g.fromHigh, 0)}</td>
                        <td className="r">{fmtPct(g.maxDrawdown, 0)}</td>
                        <td className="r">{c.symbol === "BTC-USD" ? "–" : fmtNum(g.corrBtc, 2)}</td>
                        <td className="r">
                          {fh ? (
                            <>
                              {fmtPct(fh.pUp, 0)}
                              <div className="muted small">usual {fmtPct(fh.pUpBaseline, 0)}</div>
                            </>
                          ) : busy === c.symbol ? (
                            <span className="muted small">running…</span>
                          ) : (
                            <button className="link small" onClick={() => select(c)}>
                              open to analyse
                            </button>
                          )}
                        </td>
                        <td>{skill === null ? "" : skill ? <Badge kind="good">Some skill</Badge> : <Badge kind="neutral">No skill</Badge>}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <nav className="tabs" aria-label="Coin">
        {COINS.map((c) => (
          <button key={c.symbol} className={c.symbol === coin.symbol ? "on" : ""} onClick={() => select(c)}>
            {c.name} ({c.short})
          </button>
        ))}
      </nav>
      <p className="muted small">{coin.blurb}</p>

      <div className="options">
        <label>
          Trading cost per trade <Info anchor="costs" />
          <select value={costBps} onChange={(e) => setCostBps(Number(e.target.value))}>
            {[0, 5, 10, 20, 50, 100].map((c) => (
              <option key={c} value={c}>
                {c} bps ({(c / 100).toFixed(2)}%)
              </option>
            ))}
          </select>
        </label>
        <label className="chk">
          <input type="checkbox" checked={allowShort} onChange={(e) => setAllowShort(e.target.checked)} /> Allow short selling in backtests <Info anchor="shorting" />
        </label>
      </div>

      {err && <div className="error">Could not load {coin.name}: {err}</div>}
      {tooShort && (
        <div className="callout">
          Only {histOf(coin.symbol)!.bars.length} days of history are available for {coin.name}, so the walk-forward tests have very little data to work with. Treat every
          result as extra uncertain.
        </div>
      )}
      {!err && !report && (
        <div className="loading">
          <div className="spinner" />
          {!current ? "Downloading price history…" : "Fitting GARCH, HMM, AR and ML models walk-forward. This takes a few seconds…"}
        </div>
      )}
      {report && <ReportView key={coin.symbol} report={report} source={histOf(coin.symbol)!.source} hideTabs={["earnings"]} />}
    </main>
  );
}

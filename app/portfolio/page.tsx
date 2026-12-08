"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CRYPTO_CALENDAR, STOCK_CALENDAR, isCryptoSymbol } from "@/lib/calendar";
import { HORIZON_LABELS, buildModels, buildReport, type Bar, type Models } from "@/lib/analyze";
import { fmtDate, fmtNum, fmtPct, fmtPrice } from "@/lib/format";
import { currencySign } from "@/lib/markets";
import { MAX_HOLDINGS, buildPortfolio, fxTicker, loadHoldings, saveHoldings, type FxSeries, type Holding, type PortfolioSeries } from "@/lib/portfolio";
import { SCREEN_HORIZONS, expandRow, type CompactRow, type ScreenRow } from "@/lib/screen";
import { PHASES, PHASE_IDS } from "@/lib/fundamentals";
import { PhaseBadge } from "@/components/fundamentals";
import { isNum } from "@/lib/stats";
import ReportView from "@/components/report";
import SearchBox from "@/components/search";
import { hasSkill, tint } from "@/components/screen-util";
import { Badge, Card, Info, Seg } from "@/components/ui";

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

/** Run `fn` over `items` with at most `k` in flight. */
async function pool<T, R>(items: T[], k: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(k, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const EXAMPLE: Holding[] = [
  { symbol: "AAPL", shares: 40 },
  { symbol: "MSFT", shares: 20 },
  { symbol: "NVDA", shares: 50 },
  { symbol: "JPM", shares: 25 },
  { symbol: "KO", shares: 60 },
  { symbol: "SAP.DE", shares: 15 },
];
const DEMO_EXAMPLE: Holding[] = [
  { symbol: "DEMO1", shares: 30 },
  { symbol: "DEMO2", shares: 50 },
  { symbol: "DEMO3", shares: 20 },
  { symbol: "DEMO4", shares: 80 },
];

const usd = (x: number) => (isNum(x) ? `$${x.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : "–");

export default function PortfolioPage() {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [shares, setShares] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "computing" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [port, setPort] = useState<PortfolioSeries | null>(null);
  const [models, setModels] = useState<Models | null>(null);
  const [bench, setBench] = useState<Bar[]>([]);
  const [rows, setRows] = useState<Record<string, ScreenRow>>({});
  const [h, setH] = useState(20);
  const [costBps, setCostBps] = useState(5);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setHoldings(loadHoldings());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) saveHoldings(holdings);
  }, [holdings, loaded]);

  function update(next: Holding[]) {
    setHoldings(next);
    setDirty(true);
  }

  function add(symbol: string) {
    const s = symbol.trim().toUpperCase();
    if (!s) return;
    const n = Number(shares.replace(",", "."));
    const qty = Number.isFinite(n) && n > 0 ? n : 1;
    const i = holdings.findIndex((x) => x.symbol === s);
    if (i >= 0) update(holdings.map((x, k) => (k === i ? { ...x, shares: x.shares + qty } : x)));
    else if (holdings.length >= MAX_HOLDINGS) setError(`At most ${MAX_HOLDINGS} holdings.`);
    else update([...holdings, { symbol: s, shares: qty }]);
    setQuery("");
    setShares("");
  }

  async function analyse(list = holdings) {
    const active = list.filter((x) => x.shares > 0);
    if (!active.length) return;
    setStatus("loading");
    setError("");
    setWarnings([]);
    setModels(null);
    setDirty(false);
    try {
      const warn: string[] = [];
      const hist = await pool(active, 4, async (x) => {
        try {
          return await load(x.symbol);
        } catch (e) {
          warn.push(`${x.symbol}: ${e instanceof Error ? e.message : e}`);
          return null;
        }
      });
      const ok = active.map((x, i) => ({ x, h: hist[i] })).filter((y): y is { x: Holding; h: History } => !!y.h && y.h.bars.length > 1);
      if (!ok.length) throw new Error(`No price data for any holding. ${warn.join("; ")}`);

      // FX series for non-USD holdings, plus the SPY benchmark
      const currencies = [...new Set(ok.map((y) => y.h.currency || "USD"))].filter((c) => fxTicker(c));
      const isDemo = ok.every((y) => y.x.symbol.startsWith("DEMO"));
      const [fxList, spy] = await Promise.all([
        pool(currencies, 3, async (c) => {
          const t = fxTicker(c)!;
          try {
            const f = await load(t.symbol);
            return [c, { dates: f.bars.map((b) => b.date), rate: f.bars.map((b) => b.close), scale: t.scale } as FxSeries] as const;
          } catch {
            warn.push(`No ${c}→USD exchange rate (${t.symbol}); ${c} holdings are valued without conversion.`);
            return [c, undefined] as const;
          }
        }),
        isDemo ? load("DEMO") : load("SPY").catch(() => null),
      ]);
      const fx = Object.fromEntries(fxList) as Record<string, FxSeries | undefined>;
      const p = buildPortfolio(
        ok.map(({ x, h }) => ({ symbol: x.symbol, name: h.name, shares: x.shares, currency: h.currency || "USD", bars: h.bars })),
        fx,
      );
      if (p.bars.length < 800)
        warn.push(`Only ${p.bars.length} trading days of combined history (since ${fmtDate(p.start)}). Backtests need about 3 years, so results are thin.`);
      if (p.late.length) warn.push(`${p.late.join(", ")} started trading after ${fmtDate(p.start)}; before that the other holdings are re-weighted.`);
      setPort(p);
      setBench(spy?.bars ?? []);
      setWarnings(warn);
      setStatus("computing");
      await new Promise((r) => setTimeout(r, 30));
      if (p.bars.length < 300) throw new Error(`Only ${p.bars.length} trading days of combined history, too few to analyse.`);
      // an all-crypto portfolio trades every day; anything with stocks uses the stock calendar
      setModels(buildModels(p.bars, { calendar: ok.every((y) => isCryptoSymbol(y.x.symbol)) ? CRYPTO_CALENDAR : STOCK_CALENDAR }));
      setStatus("done");

      // per-holding outlook from the screener endpoint (cached server-side), in the background
      setRows({});
      const syms = [...new Set(ok.map((y) => y.x.symbol))].sort();
      const batches: string[][] = [];
      for (let i = 0; i < syms.length; i += 5) batches.push(syms.slice(i, i + 5));
      pool(batches, 4, async (b) => {
        try {
          const res = await fetch(`/api/screen?symbols=${b.map(encodeURIComponent).join(",")}`);
          const json = (await res.json()) as { results?: { symbol: string; row?: CompactRow }[] };
          const got = (json.results ?? []).filter((x) => x.row);
          setRows((r) => ({ ...r, ...Object.fromEntries(got.map((x) => [x.symbol, expandRow(x.row!)])) }));
        } catch {
          /* table shows dashes */
        }
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }

  const report = useMemo(() => {
    if (!models || !port) return null;
    return buildReport("PORTFOLIO", "My portfolio", port.bars, bench, models, { costBps, allowShort: false }, { currency: "USD", benchmarkLabel: "SPY", benchmarkName: "S&P 500 (SPY)" });
  }, [models, port, bench, costBps]);

  const busy = status === "loading" || status === "computing";
  const lines = port?.lines ?? [];
  const contrib = (sym: string, weight: number) => {
    const hz = rows[sym]?.horizons.find((x) => x.horizon === h);
    return hz ? weight * hz.expectedRet : NaN;
  };
  const sumContrib = lines.reduce((s, l) => s + (isNum(contrib(l.symbol, l.weight)) ? contrib(l.symbol, l.weight) : 0), 0);

  return (
    <main className="container">
      <section className="hero">
        <h1>My portfolio</h1>
        <p className="lead">
          Enter the stocks you own and how many shares. The app combines them into one portfolio and runs the full analysis on it: every
          signal, its backtest, and the forecast cone for 2 weeks to half a year. <Info anchor="portfolio" label="How the portfolio is analysed" />
        </p>
      </section>

      <Card title="Holdings" anchor="portfolio" sub="Saved in this browser only">
        <div className="pf-add">
          <SearchBox value={query} onChange={setQuery} onPick={add} busy={false} buttonLabel="Add" />
          <label className="pf-shares">
            Shares
            <input inputMode="decimal" placeholder="1" value={shares} onChange={(e) => setShares(e.target.value)} />
          </label>
        </div>
        {holdings.length ? (
          <table className="pf-table">
            <thead>
              <tr>
                <th>Stock</th>
                <th className="r">Shares</th>
                <th className="r">Last price</th>
                <th className="r">Value (USD)</th>
                <th className="r">Weight</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {holdings.map((x, i) => {
                const l = lines.find((y) => y.symbol === x.symbol);
                return (
                  <tr key={x.symbol}>
                    <td>
                      <Link href={`/?t=${encodeURIComponent(x.symbol)}`} className="tk">
                        {x.symbol}
                      </Link>
                      {l && <div className="muted small ellip">{l.name}</div>}
                    </td>
                    <td className="r">
                      <input
                        className="pf-qty"
                        type="number"
                        min={0}
                        step="any"
                        value={x.shares}
                        aria-label={`Shares of ${x.symbol}`}
                        onChange={(e) => update(holdings.map((y, k) => (k === i ? { ...y, shares: Math.max(0, Number(e.target.value) || 0) } : y)))}
                      />
                    </td>
                    <td className="r">{l ? `${currencySign(l.currency)}${fmtPrice(l.price)}` : "–"}</td>
                    <td className="r">{l && l.shares === x.shares ? usd(l.valueUsd) : "–"}</td>
                    <td className="r">{l && l.shares === x.shares ? fmtPct(l.weight, 1) : "–"}</td>
                    <td className="r">
                      <button className="link" onClick={() => update(holdings.filter((_, k) => k !== i))} aria-label={`Remove ${x.symbol}`}>
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {port && (
              <tfoot>
                <tr>
                  <td colSpan={3}>
                    <b>Total</b>
                  </td>
                  <td className="r">
                    <b>{usd(port.totalUsd)}</b>
                  </td>
                  <td className="r">100%</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        ) : (
          <p className="muted">
            No holdings yet. Search for a stock above, enter the number of shares and click Add. Or{" "}
            <button className="link" onClick={() => update(EXAMPLE)}>
              load an example portfolio
            </button>{" "}
            (
            <button className="link" onClick={() => update(DEMO_EXAMPLE)}>
              synthetic demo
            </button>
            ).
          </p>
        )}
        <div className="pf-actions">
          <button className="btn" disabled={busy || !holdings.some((x) => x.shares > 0)} onClick={() => analyse()}>
            {status === "loading" ? "Loading prices…" : status === "computing" ? "Running models…" : dirty && models ? "Update analysis" : "Analyse portfolio"}
          </button>
          <label className="small">
            Trading cost per trade <Info anchor="costs" />{" "}
            <select value={costBps} onChange={(e) => setCostBps(Number(e.target.value))}>
              {[0, 2, 5, 10, 20].map((c) => (
                <option key={c} value={c}>
                  {c} bps
                </option>
              ))}
            </select>
          </label>
          {holdings.length > 0 && (
            <button className="link small" onClick={() => update([])}>
              Clear all
            </button>
          )}
          {dirty && models && <span className="muted small">Holdings changed since the last analysis.</span>}
        </div>
      </Card>

      {status === "error" && <div className="error">{error}</div>}
      {warnings.length > 0 && (
        <div className="callout small">
          {warnings.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
      )}
      {busy && (
        <div className="loading">
          <div className="spinner" />
          {status === "loading" ? "Downloading price history for each holding…" : "Fitting GARCH, HMM, AR and ML models on the portfolio. This takes a few seconds…"}
        </div>
      )}

      {status === "done" && port && (
        <Card
          title={`Outlook per holding · next ${HORIZON_LABELS[h]}`}
          anchor="portfolio-holdings"
          sub="Each stock's own forecast (same models as the screeners)"
        >
          <div className="toolbar">
            <Seg label="Horizon" options={SCREEN_HORIZONS.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
          </div>
          <div className="scroll">
            <table className="screen">
              <thead>
                <tr>
                  <th>Stock</th>
                  <th className="r">Weight</th>
                  <th className="r">1 mo</th>
                  <th className="r">YTD</th>
                  <th className="r">Chance of a rise <Info anchor="fan-chart" /></th>
                  <th className="r">Expected</th>
                  <th className="r">90% range <Info anchor="fan-bands" /></th>
                  <th className="r">Signal tilt <Info anchor="signal-fusion" /></th>
                  <th>Skill <Info anchor="fan-skill" /></th>
                  <th>Life cycle <Info anchor="life-cycle" /></th>
                  <th className="r">Volatility</th>
                  <th className="r">Contribution <Info anchor="portfolio-holdings" /></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const r = rows[l.symbol];
                  const hz = r?.horizons.find((x) => x.horizon === h);
                  const c = contrib(l.symbol, l.weight);
                  return (
                    <tr key={l.symbol}>
                      <td>
                        <Link href={`/?t=${encodeURIComponent(l.symbol)}`} className="tk">
                          {l.symbol}
                        </Link>
                        <div className="muted small ellip">{l.name}</div>
                      </td>
                      <td className="r">{fmtPct(l.weight, 1)}</td>
                      <td className="r">{r ? fmtPct(r.perf.m1, 1, true) : "…"}</td>
                      <td className="r">{r ? fmtPct(r.perf.ytd, 1, true) : "…"}</td>
                      <td className="r" style={tint(hz?.pUp ?? NaN, 0.55, 0.15)}>
                        {hz ? <b>{fmtPct(hz.pUp, 0)}</b> : "…"}
                        {hz && <div className="muted small">usual {fmtPct(hz.pUpBaseline, 0)}</div>}
                      </td>
                      <td className="r" style={tint(hz?.expectedRet ?? NaN, 0, 0.1)}>{hz ? fmtPct(hz.expectedRet, 1, true) : "…"}</td>
                      <td className="r">{hz ? `${fmtPct(hz.downside, 0, true)} / ${fmtPct(hz.upside, 0, true)}` : "…"}</td>
                      <td className="r" style={tint(hz?.tiltZ ?? NaN, 0, 0.15)}>{hz ? `${hz.tiltZ >= 0 ? "+" : ""}${fmtNum(hz.tiltZ, 2)}` : "…"}</td>
                      <td>{hz ? hasSkill(hz) ? <Badge kind="good">Skill</Badge> : <Badge kind="neutral">None</Badge> : "…"}</td>
                      <td>{r ? <PhaseBadge phase={r.fund?.phase !== null && r.fund?.phase !== undefined ? PHASE_IDS[r.fund.phase] : null} small /> : "…"}</td>
                      <td className="r">{r ? fmtPct(r.volAnnual, 0) : "…"}</td>
                      <td className="r">{isNum(c) ? fmtPct(c, 2, true) : "…"}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>
                    <b>Sum of holdings</b>
                  </td>
                  <td className="r">100%</td>
                  <td colSpan={9} className="muted small">
                    Weighted sum of each stock&apos;s expected return. The portfolio analysis below models the combined series directly, which
                    also accounts for how the holdings move together.
                  </td>
                  <td className="r">
                    <b>{fmtPct(sumContrib, 2, true)}</b>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <PhaseMix lines={lines} rows={rows} />
        </Card>
      )}

      {status === "done" && report && port && (
        <>
          <h2 className="pf-h">Portfolio analysis</h2>
          <p className="muted small">
            Today&apos;s holdings applied to their price history since {fmtDate(port.start)} (constant weights, dividends included, values in
            USD). All signals, backtests and the forecast cone below treat the portfolio like a single stock.
          </p>
          <ReportView report={report} source="Combined from the holdings' daily prices" hideTabs={["earnings", "fundamentals"]} />
        </>
      )}
    </main>
  );
}

/** Share of the portfolio's value in each life cycle phase. */
function PhaseMix({ lines, rows }: { lines: { symbol: string; weight: number }[]; rows: Record<string, ScreenRow> }) {
  const w = PHASES.map(() => 0);
  let known = 0;
  for (const l of lines) {
    const ph = rows[l.symbol]?.fund?.phase;
    if (ph === null || ph === undefined) continue;
    w[ph] += l.weight;
    known += l.weight;
  }
  if (known <= 0) return null;
  return (
    <p className="small">
      <b>Life cycle mix:</b>{" "}
      {PHASES.map((p, i) => (w[i] > 0 ? `${p.name} ${fmtPct(w[i], 0)}` : null))
        .filter(Boolean)
        .join(" · ")}
      {known < 0.995 ? ` · not classified ${fmtPct(1 - known, 0)}` : ""}. A portfolio concentrated in one phase shares that phase&apos;s risks, for
      example cash burn for start ups or value traps in decline. <Info anchor="life-cycle" />
    </p>
  );
}

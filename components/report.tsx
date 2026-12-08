"use client";

import { Fragment, useMemo, useState } from "react";
import { HORIZON_LABELS, type Report, type SignalReport } from "@/lib/analyze";
import type { BacktestResult } from "@/lib/backtest";
import { fmtDate, fmtNum, fmtP, fmtPct, fmtPrice } from "@/lib/format";
import { currencySign } from "@/lib/markets";
import { isNum } from "@/lib/stats";
import { drawdown } from "@/lib/indicators";
import { C, PriceChart, SeriesChart, SignedBars, pctFmt } from "./charts";
import { Badge, Card, Info, Seg, Stat } from "./ui";
import { FanCard } from "./fan";
import EarningsTab from "./earnings";
import CorporateTab, { type CorporateNotes } from "./corporate";
import FundamentalsTab from "./fundamentals";
import OutlookCard from "./outlook";

type Tab = "overview" | "performance" | "signals" | "earnings" | "fundamentals" | "corporate" | "volatility" | "regimes" | "seasonality" | "ml";

const TABS: { v: Tab; l: string }[] = [
  { v: "overview", l: "Overview" },
  { v: "performance", l: "Past performance" },
  { v: "signals", l: "Signals & backtests" },
  { v: "earnings", l: "Earnings & analysts" },
  { v: "fundamentals", l: "Fundamentals & life cycle" },
  { v: "corporate", l: "Insiders & dividends" },
  { v: "volatility", l: "Volatility (GARCH)" },
  { v: "regimes", l: "Regimes (HMM)" },
  { v: "seasonality", l: "Seasonality" },
  { v: "ml", l: "Machine learning" },
];

const tone = (x: number) => (isNum(x) ? (x >= 0 ? "pos" : "neg") : undefined);

export default function ReportView({
  report,
  source,
  earningsNote = "",
  fundamentalsNote = "",
  corporateNotes,
  hideTabs = [],
}: {
  report: Report;
  source: string;
  earningsNote?: string;
  fundamentalsNote?: string;
  corporateNotes?: CorporateNotes;
  hideTabs?: string[];
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [h, setH] = useState(report.models.calendar.horizons[0]);
  return (
    <div>
      <div className="report-head">
        <div>
          <h2>
            {report.name} <span className="muted">({report.symbol})</span>
          </h2>
          <div className="muted small">
            Last close {currencySign(report.currency)}{fmtPrice(report.lastPrice)} on {fmtDate(report.lastDate)} · {report.nBars.toLocaleString()} {report.models.calendar.dayWord} analysed (
            {fmtDate(report.perf.start)} – {fmtDate(report.perf.end)}) · Data: {source}
          </div>
        </div>
      </div>
      <nav className="tabs" aria-label="Report sections">
        {TABS.filter((t) => !hideTabs.includes(t.v)).map((t) => (
          <button key={t.v} className={tab === t.v ? "on" : ""} onClick={() => setTab(t.v)}>
            {t.l}
          </button>
        ))}
      </nav>
      {tab === "overview" && <Overview report={report} hideTabs={hideTabs} notes={{ earnings: earningsNote, fundamentals: fundamentalsNote, insiders: corporateNotes?.insiders }} onOpenSignals={(hh) => { setH(hh); setTab("signals"); }} />}
      {tab === "performance" && <Performance report={report} />}
      {tab === "signals" && <Signals report={report} h={h} setH={setH} />}
      {tab === "earnings" && <EarningsTab report={report} note={earningsNote} onOpenSignals={() => { setH(report.models.calendar.horizons[1]); setTab("signals"); }} />}
      {tab === "fundamentals" && <FundamentalsTab report={report} note={fundamentalsNote} onOpenSignals={() => { setH(report.models.calendar.horizons.at(-1)!); setTab("signals"); }} />}
      {tab === "corporate" && <CorporateTab report={report} notes={corporateNotes} onOpenSignals={() => { setH(report.models.calendar.horizons[3] ?? report.models.calendar.horizons.at(-1)!); setTab("signals"); }} />}
      {tab === "volatility" && <Volatility report={report} />}
      {tab === "regimes" && <Regimes report={report} />}
      {tab === "seasonality" && <Seasonality report={report} />}
      {tab === "ml" && <Ml report={report} />}
    </div>
  );
}

/* ------------------------------------------------------------------ Overview */

function Overview({
  report,
  hideTabs,
  notes,
  onOpenSignals,
}: {
  report: Report;
  hideTabs: string[];
  notes: { earnings?: string; fundamentals?: string; insiders?: string };
  onOpenSignals: (h: number) => void;
}) {
  const { perf, models } = report;
  return (
    <>
      <div className="callout">
        <b>How to read this.</b> Short-term price moves are mostly noise. Each number below is an estimate from the past with wide
        uncertainty. A signal only counts as &ldquo;supported&rdquo; if its walk-forward backtest beat chance after costs and after
        correcting for the {report.nTests} tests run at once. Nothing here is investment advice. <Info anchor="honesty" label="Why this matters" />
      </div>
      <OutlookCard report={report} hideTabs={hideTabs} notes={notes} />
      <FanCard fan={models.fan} dates={models.dates} prices={models.closes} />
      <div className="horizon-grid">
        {report.summaries.map((s) => {
          const ml = models.ml.byHorizon.find((m) => m.horizon === s.horizon)!;
          const mlUseful = ml.auc > 0.53 && ml.brier < ml.brierBaseline;
          return (
            <section className="card horizon" key={s.horizon}>
              <div className="card-h">
                <h3>
                  Next {HORIZON_LABELS[s.horizon]} <Info anchor="horizon-summary" />
                  <div className="muted small">{s.horizon} {models.calendar.dayWord}</div>
                </h3>
              </div>
              <div className="kv">
                <span>
                  Historical chance of a rise <Info anchor="base-rate" />
                </span>
                <b>{fmtPct(s.baseUpRate, 0)}</b>
                <span>
                  ML model chance of a rise <Info anchor="ml" />
                </span>
                <b>
                  {fmtPct(s.mlProb, 0)} {!mlUseful && <span className="muted small block">no proven skill</span>}
                </b>
                <span>
                  Typical range (68%) <Info anchor="expected-range" />
                </span>
                <b>
                  {fmtPrice(s.rangeLow68)} – {fmtPrice(s.rangeHigh68)} <span className="muted small">(±{fmtPct(s.moveSd, 1)})</span>
                </b>
                <span>
                  Signals tilting up / down <Info anchor="lean" />
                </span>
                <b>
                  {s.bullish.length} / {s.bearish.length}
                </b>
                <span>
                  …of which backed by a backtest <Info anchor="verdict" />
                </span>
                <b>
                  {s.significantBullish.length} / {s.significantBearish.length}
                </b>
              </div>
              <p className="headline">{s.headline}</p>
              <button className="link" onClick={() => onOpenSignals(s.horizon)}>
                See all signals for {HORIZON_LABELS[s.horizon]} →
              </button>
            </section>
          );
        })}
      </div>
      <div className="stats-row">
        <Stat label="Annual return (CAGR)" value={fmtPct(perf.cagr)} anchor="cagr" tone={tone(perf.cagr)} />
        <Stat label="Annual volatility" value={fmtPct(perf.annVol)} anchor="volatility" />
        <Stat label="Sharpe ratio" value={fmtNum(perf.sharpe)} anchor="sharpe" />
        <Stat label="Max drawdown" value={fmtPct(perf.maxDrawdown)} anchor="max-drawdown" tone="neg" />
        <Stat label="Beta vs S&P 500" value={fmtNum(report.beta?.beta ?? NaN)} anchor="beta" />
        <Stat label="Current vol (GARCH)" value={fmtPct(models.garch.currentVolAnnual)} anchor="garch" hint={`long-run ${fmtPct(models.garch.longRunVolAnnual)}`} />
        <Stat label="Regime" value={report.models.hmm.currentTurbulent > 0.5 ? "Turbulent" : "Calm"} anchor="hmm" hint={`P(turbulent) ${fmtPct(models.hmm.currentTurbulent, 0)}`} />
      </div>
      <Card title="Price with moving averages" anchor="moving-averages">
        <PriceChart
          dates={models.dates}
          prices={models.prices}
          sma50={models.overlays.sma50}
          sma200={models.overlays.sma200}
          bbUpper={models.overlays.bbUpper}
          bbLower={models.overlays.bbLower}
        />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ Performance */

function Performance({ report }: { report: Report }) {
  const { perf, models } = report;
  const dd = useMemo(() => drawdown(models.prices), [models.prices]);
  return (
    <>
      <div className="stats-row">
        <Stat label="Total return" value={fmtPct(perf.totalReturn, 0)} anchor="total-return" tone={tone(perf.totalReturn)} hint={`over ${perf.years.toFixed(1)} years`} />
        <Stat label="CAGR" value={fmtPct(perf.cagr)} anchor="cagr" tone={tone(perf.cagr)} />
        <Stat label="Volatility (annual)" value={fmtPct(perf.annVol)} anchor="volatility" />
        <Stat label="Sharpe" value={fmtNum(perf.sharpe)} anchor="sharpe" />
        <Stat label="Sortino" value={fmtNum(perf.sortino)} anchor="sortino" />
        <Stat label="Max drawdown" value={fmtPct(perf.maxDrawdown)} anchor="max-drawdown" tone="neg" hint={`${fmtDate(perf.maxDrawdownPeak)} → ${fmtDate(perf.maxDrawdownTrough)}`} />
        <Stat label="Calmar" value={fmtNum(perf.calmar)} anchor="calmar" />
      </div>
      <div className="grid2">
        <Card title={`Trailing returns vs ${report.benchmarkName}`} anchor="trailing">
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th className="r">{report.symbol}</th>
                <th className="r">{report.benchmarkLabel}</th>
                <th className="r">Difference</th>
              </tr>
            </thead>
            <tbody>
              {report.trailing.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className={`r ${tone(r.stock)}`}>{fmtPct(r.stock)}</td>
                  <td className="r">{fmtPct(r.benchmark)}</td>
                  <td className={`r ${tone(r.stock - r.benchmark)}`}>{fmtPct(r.stock - r.benchmark, 1, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Risk and distribution" anchor="distribution">
          <div className="kv">
            <span>Best day <Info anchor="best-worst" /></span>
            <b>{fmtPct(perf.bestDay.ret)} <span className="muted small">{fmtDate(perf.bestDay.date)}</span></b>
            <span>Worst day</span>
            <b>{fmtPct(perf.worstDay.ret)} <span className="muted small">{fmtDate(perf.worstDay.date)}</span></b>
            <span>Share of up days <Info anchor="up-days" /></span>
            <b>{fmtPct(perf.pctUpDays)}</b>
            <span>Skewness <Info anchor="skew" /></span>
            <b>{fmtNum(perf.skew)}</b>
            <span>Excess kurtosis <Info anchor="kurtosis" /></span>
            <b>{fmtNum(perf.kurtosis)}</b>
            <span>Daily VaR 95% <Info anchor="var" /></span>
            <b>{fmtPct(perf.var95, 2)}</b>
            <span>Daily CVaR 95% <Info anchor="cvar" /></span>
            <b>{fmtPct(perf.cvar95, 2)}</b>
            {report.beta && (
              <>
                <span>Beta <Info anchor="beta" /></span>
                <b>{fmtNum(report.beta.beta)} <span className="muted small">({report.beta.window})</span></b>
                <span>Correlation with {report.benchmarkLabel} <Info anchor="correlation" /></span>
                <b>{fmtNum(report.beta.correlation)}</b>
                <span>R² <Info anchor="r-squared" /></span>
                <b>{fmtNum(report.beta.rSquared)}</b>
                <span>Alpha (annual) <Info anchor="alpha" /></span>
                <b className={tone(report.beta.alphaAnnual)}>{fmtPct(report.beta.alphaAnnual)}</b>
              </>
            )}
          </div>
        </Card>
      </div>
      <Card title="Drawdown from previous peak" anchor="max-drawdown">
        <SeriesChart dates={models.dates} series={[{ key: "dd", name: "Drawdown", values: dd, color: C.neg, area: true }]} format={pctFmt(0)} height={220} domain={["auto", 0]} />
      </Card>
      <div className="grid2">
        <Card title="Do returns follow on from each other?" anchor="autocorrelation" sub="Autocorrelation of daily returns">
          <table>
            <thead>
              <tr>
                <th>Lag (days)</th>
                <th className="r">Autocorrelation</th>
                <th className="r">p-value</th>
                <th>Reading</th>
              </tr>
            </thead>
            <tbody>
              {report.autocorr.map((a) => (
                <tr key={a.lag}>
                  <td>{a.lag}</td>
                  <td className="r">{fmtNum(a.rho, 3)}</td>
                  <td className="r">{fmtP(a.pValue)}</td>
                  <td>{a.pValue < 0.05 ? (a.rho > 0 ? "continuation" : "reversal") : <span className="muted">noise</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Trending or mean-reverting?" anchor="variance-ratio" sub="Lo–MacKinlay variance ratio test">
          <table>
            <thead>
              <tr>
                <th>Horizon q</th>
                <th className="r">VR(q)</th>
                <th className="r">z</th>
                <th className="r">p-value</th>
                <th>Reading</th>
              </tr>
            </thead>
            <tbody>
              {report.varianceRatios.map((v) => (
                <tr key={v.q}>
                  <td>{v.q} days</td>
                  <td className="r">{fmtNum(v.vr, 3)}</td>
                  <td className="r">{fmtNum(v.z)}</td>
                  <td className="r">{fmtP(v.pValue)}</td>
                  <td>{v.pValue < 0.05 ? (v.vr > 1 ? "trending" : "mean-reverting") : <span className="muted">random walk</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <Card title="Calendar-year returns" anchor="calendar-years">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th className="r">{report.symbol}</th>
                <th className="r">{report.benchmarkLabel}</th>
                <th className="r">Difference</th>
              </tr>
            </thead>
            <tbody>
              {report.years.map((y) => (
                <tr key={y.year}>
                  <td>{y.year}{y.year === Number(report.lastDate.slice(0, 4)) ? " (YTD)" : ""}</td>
                  <td className={`r ${tone(y.stock)}`}>{fmtPct(y.stock)}</td>
                  <td className="r">{fmtPct(y.benchmark)}</td>
                  <td className={`r ${tone(y.stock - y.benchmark)}`}>{fmtPct(y.stock - y.benchmark, 1, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ Signals */

function verdictBadge(v: BacktestResult["verdict"]) {
  if (v === "Evidence of edge") return <Badge kind="good">Evidence of edge</Badge>;
  if (v === "Weak evidence") return <Badge kind="warn">Weak evidence</Badge>;
  return <Badge kind="neutral">No evidence</Badge>;
}

function leanBadge(l: string) {
  if (l === "Bullish tilt") return <Badge kind="bull">Bullish tilt</Badge>;
  if (l === "Bearish tilt") return <Badge kind="bear">Bearish tilt</Badge>;
  return <Badge kind="neutral">Neutral</Badge>;
}

function Signals({ report, h, setH }: { report: Report; h: number; setH: (h: number) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const families = Array.from(new Set(report.signals.map((s) => s.signal.family)));
  const first = report.signals[0].byHorizon[h].backtest;
  return (
    <>
      <div className="toolbar">
        <Seg label="Horizon" options={report.models.calendar.horizons.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
        <span className="muted small">
          Walk-forward test period {fmtDate(first.startDate)} – {fmtDate(first.endDate)} · costs {report.options.costBps} bps per trade ·{" "}
          {report.options.allowShort ? "long/short" : "long or cash"} <Info anchor="walk-forward" label="How the backtest works" />
        </span>
      </div>
      <div className="callout subtle">
        <b>Columns, left to right:</b> what the indicator reads today; what happened next in similar past situations (average {h}-day
        return with 95% confidence interval, and how often the stock rose versus its usual rate); and how a simple strategy that follows the
        signal would have done out of sample compared with just holding the stock. Click a row for details.
      </div>
      <div className="scroll">
        <table className="signals">
          <thead>
            <tr>
              <th>Signal</th>
              <th>Today <Info anchor="similar-situations" /></th>
              <th className="r">Avg {h}d return after similar readings <Info anchor="confidence-interval" /></th>
              <th className="r">Rose afterwards <Info anchor="base-rate" /></th>
              <th>Lean <Info anchor="lean" /></th>
              <th className="r">Hit rate vs base <Info anchor="hit-rate" /></th>
              <th className="r">Strategy vs buy &amp; hold (CAGR) <Info anchor="strategy-cagr" /></th>
              <th className="r">Sharpe vs B&amp;H <Info anchor="sharpe" /></th>
              <th className="r">p / q <Info anchor="q-value" /></th>
              <th>Verdict <Info anchor="verdict" /></th>
            </tr>
          </thead>
          <tbody>
            {families.map((fam) => (
              <Fragment key={fam}>
                <tr className="fam">
                  <td colSpan={10}>{fam}</td>
                </tr>
                {report.signals
                  .filter((s) => s.signal.family === fam)
                  .map((s) => {
                    const { reading: rd, backtest: bt } = s.byHorizon[h];
                    const isOpen = open === s.signal.id;
                    return (
                      <Fragment key={s.signal.id}>
                        <tr className={`clickable ${isOpen ? "open" : ""}`} onClick={() => setOpen(isOpen ? null : s.signal.id)}>
                          <td>
                            <span className="caret">{isOpen ? "▾" : "▸"}</span> {s.signal.name} <Info anchor={s.signal.guideAnchor} />
                          </td>
                          <td>
                            <div>{rd.modelText ?? rd.valueText}</div>
                            <div className="muted small">{rd.bucketLabel}</div>
                          </td>
                          <td className="r">
                            <div className={tone(rd.meanFwd)}>{fmtPct(rd.meanFwd, 2, true)}</div>
                            <div className="muted small">
                              [{fmtPct(rd.ciLow, 1)}, {fmtPct(rd.ciHigh, 1)}] · usual {fmtPct(rd.uncondMean, 2)}
                            </div>
                          </td>
                          <td className="r">
                            <div>{fmtPct(rd.upRate, 0)}</div>
                            <div className="muted small">usual {fmtPct(rd.uncondUpRate, 0)} · n={rd.n}</div>
                          </td>
                          <td>{leanBadge(rd.lean)}</td>
                          <td className="r">
                            <div>{fmtPct(bt.hitRate, 1)}</div>
                            <div className="muted small">base {fmtPct(bt.baseUpRate, 1)}</div>
                          </td>
                          <td className="r">
                            <div className={tone(bt.strategy.cagr - bt.buyHold.cagr)}>{fmtPct(bt.strategy.cagr, 1)}</div>
                            <div className="muted small">B&amp;H {fmtPct(bt.buyHold.cagr, 1)}</div>
                          </td>
                          <td className="r">
                            <div>{fmtNum(bt.strategy.sharpe)}</div>
                            <div className="muted small">B&amp;H {fmtNum(bt.buyHold.sharpe)}</div>
                          </td>
                          <td className="r">
                            <div>{fmtP(bt.pValue)}</div>
                            <div className="muted small">q {fmtP(bt.qValue)}</div>
                          </td>
                          <td>{verdictBadge(bt.verdict)}</td>
                        </tr>
                        {isOpen && (
                          <tr className="detail">
                            <td colSpan={10}>
                              <SignalDetail s={s} h={h} dates={report.models.dates} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        {report.nTests} signal × horizon combinations are tested at once, so a few will look &ldquo;significant&rdquo; by luck. The q-value
        corrects for this (Benjamini–Hochberg). <Info anchor="multiple-testing" />
      </p>
    </>
  );
}

function SignalDetail({ s, h, dates }: { s: SignalReport; h: number; dates: string[] }) {
  const { backtest: bt, buckets, reading } = s.byHorizon[h];
  const eqDates = bt.equity.map((e) => dates[e.i]);
  const strat = bt.equity.map((e) => e.strat);
  const bh = bt.equity.map((e) => e.bh);
  return (
    <div className="detail-grid">
      <div>
        <h4>
          Average {h}-day return after each reading (full history) <Info anchor="buckets" />
        </h4>
        <SignedBars
          rows={buckets.filter((b) => b.n > 0).map((b) => ({ label: b.label, value: b.meanFwd, highlight: b.isCurrent }))}
          format={pctFmt(1)}
        />
        <table className="compact">
          <thead>
            <tr>
              <th>Reading</th>
              <th className="r">n</th>
              <th className="r">Avg return</th>
              <th className="r">Rose</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.label} className={b.isCurrent ? "current" : ""}>
                <td>{b.label}{b.isCurrent ? " ← today" : ""}</td>
                <td className="r">{b.n}</td>
                <td className={`r ${tone(b.meanFwd)}`}>{fmtPct(b.meanFwd, 2)}</td>
                <td className="r">{fmtPct(b.upRate, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">
          Unconditional: average {fmtPct(reading.uncondMean, 2)}, rose {fmtPct(reading.uncondUpRate, 0)} of the time. This table uses all
          history (in-sample) and is descriptive; the backtest on the right is the honest out-of-sample test.
        </p>
      </div>
      <div>
        <h4>
          Out-of-sample growth of $1: strategy vs buy &amp; hold <Info anchor="staggered" />
        </h4>
        <SeriesChart
          dates={eqDates}
          series={[
            { key: "s", name: "Signal strategy (after costs)", values: strat, color: C.s1 },
            { key: "b", name: "Buy & hold", values: bh, color: C.s2 },
          ]}
          format={(v) => `$${v.toFixed(v < 10 ? 2 : 0)}`}
          height={260}
          log
          showRange={false}
        />
        <div className="kv">
          <span>Days long / short / in cash</span>
          <b>
            {fmtPct(bt.longShare, 0)} / {fmtPct(bt.shortShare, 0)} / {fmtPct(1 - bt.longShare - bt.shortShare, 0)}
          </b>
          <span>Avg {h}d return when long vs otherwise <Info anchor="t-stat" /></span>
          <b>
            {fmtPct(bt.avgFwdLong, 2)} vs {fmtPct(bt.avgFwdNotLong, 2)} <span className="muted small">(t = {fmtNum(bt.tStat)})</span>
          </b>
          <span>Max drawdown strategy / B&amp;H</span>
          <b>
            {fmtPct(bt.strategy.maxDrawdown, 0)} / {fmtPct(bt.buyHold.maxDrawdown, 0)}
          </b>
          <span>Volatility strategy / B&amp;H</span>
          <b>
            {fmtPct(bt.strategy.vol, 0)} / {fmtPct(bt.buyHold.vol, 0)}
          </b>
          <span>Turnover per year <Info anchor="costs" /></span>
          <b>{fmtNum(bt.turnoverAnnual, 1)}×</b>
          <span>Cost drag per year</span>
          <b>{fmtPct(bt.costDragAnnual, 2)}</b>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Volatility */

function Volatility({ report }: { report: Report }) {
  const g = report.models.garch;
  return (
    <>
      <div className="stats-row">
        <Stat label="Volatility now (annualised)" value={fmtPct(g.currentVolAnnual)} anchor="garch" />
        <Stat label="Long-run volatility" value={fmtPct(g.longRunVolAnnual)} anchor="long-run-vol" />
        <Stat label="Percentile vs own history" value={fmtPct(g.volPercentile, 0)} anchor="vol-percentile" />
        <Stat label="Persistence (α + β)" value={fmtNum(g.persistence, 3)} anchor="garch-params" />
        <Stat label="Half-life of shocks" value={`${fmtNum(g.halfLifeDays, 0)} days`} anchor="garch-params" />
      </div>
      <div className="grid2">
        <Card title="Expected price ranges" anchor="expected-range">
          <table>
            <thead>
              <tr>
                <th>Horizon</th>
                <th className="r">±1σ move</th>
                <th className="r">68% range</th>
                <th className="r">95% range</th>
              </tr>
            </thead>
            <tbody>
              {g.forecasts.map((f) => (
                <tr key={f.horizon}>
                  <td>{HORIZON_LABELS[f.horizon]} ({f.horizon}d)</td>
                  <td className="r">{fmtPct(f.volPct, 1)}</td>
                  <td className="r">
                    {fmtPrice(f.low68)} – {fmtPrice(f.high68)}
                  </td>
                  <td className="r">
                    {fmtPrice(f.low95)} – {fmtPrice(f.high95)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Ranges assume normally distributed returns. Real returns have fat tails, so moves outside the 95% range happen more often than 1 in 20.</p>
        </Card>
        <Card title="Did the forecasts hold up? (out of sample)" anchor="coverage">
          <table>
            <thead>
              <tr>
                <th>Horizon</th>
                <th className="r">Inside ±1σ (target 68%)</th>
                <th className="r">Inside ±1.96σ (target 95%)</th>
                <th className="r">Naive 60-day vol: ±1σ / ±1.96σ</th>
                <th className="r">Corr(forecast, actual size)</th>
              </tr>
            </thead>
            <tbody>
              {g.coverage.map((c) => (
                <tr key={c.horizon}>
                  <td>{HORIZON_LABELS[c.horizon]} (n={c.n})</td>
                  <td className="r">{fmtPct(c.within1Sigma, 0)}</td>
                  <td className="r">{fmtPct(c.within2Sigma, 0)}</td>
                  <td className="r">
                    {fmtPct(c.naiveWithin1Sigma, 0)} / {fmtPct(c.naiveWithin2Sigma, 0)}
                  </td>
                  <td className="r">{fmtNum(c.corrForecastRealised)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <Card title="Conditional volatility (annualised)" anchor="garch">
        <SeriesChart dates={report.models.dates} series={[{ key: "v", name: "GARCH volatility", values: g.condVolAnnual, color: C.s1 }]} format={pctFmt(0)} height={260} defaultRange={10} />
      </Card>
      <Card title="Model parameters" anchor="garch-params">
        <div className="kv">
          <span>ω (omega, baseline variance)</span>
          <b>{g.params.omega.toExponential(3)}</b>
          <span>α (alpha, reaction to yesterday&apos;s shock)</span>
          <b>{fmtNum(g.params.alpha, 3)}</b>
          <span>β (beta, memory of past variance)</span>
          <b>{fmtNum(g.params.beta, 3)}</b>
          <span>μ (average daily return)</span>
          <b>{fmtPct(g.params.mu / 100, 3)}</b>
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ Regimes */

function Regimes({ report }: { report: Report }) {
  const m = report.models.hmm;
  return (
    <>
      <div className="stats-row">
        <Stat label="P(turbulent) today" value={fmtPct(m.currentTurbulent, 0)} anchor="hmm" />
        {report.models.calendar.horizons.map((h) => (
          <Stat key={h} label={`P(turbulent) in ${HORIZON_LABELS[h]}`} value={fmtPct(m.forecastTurbulent[h], 0)} anchor="transition-matrix" />
        ))}
        <Stat label="Typical calm spell" value={`${fmtNum(m.expectedDuration[0], 0)} days`} anchor="regime-duration" />
        <Stat label="Typical turbulent spell" value={`${fmtNum(m.expectedDuration[1], 0)} days`} anchor="regime-duration" />
      </div>
      <div className="grid2">
        <Card title="What each regime looked like" anchor="hmm">
          <table>
            <thead>
              <tr>
                <th>Regime</th>
                <th className="r">Annual return</th>
                <th className="r">Annual volatility</th>
                <th className="r">Share of time</th>
              </tr>
            </thead>
            <tbody>
              {m.stateStats.map((s) => (
                <tr key={s.label}>
                  <td>{s.label}</td>
                  <td className={`r ${tone(s.annReturn)}`}>{fmtPct(s.annReturn)}</td>
                  <td className="r">{fmtPct(s.annVol)}</td>
                  <td className="r">{fmtPct(s.share, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Transition probabilities (per day)" anchor="transition-matrix">
          <table>
            <thead>
              <tr>
                <th>From \ To</th>
                <th className="r">Calm</th>
                <th className="r">Turbulent</th>
              </tr>
            </thead>
            <tbody>
              {["Calm", "Turbulent"].map((l, i) => (
                <tr key={l}>
                  <td>{l}</td>
                  <td className="r">{fmtPct(m.params.A[i][0], 1)}</td>
                  <td className="r">{fmtPct(m.params.A[i][1], 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <Card title="Price" anchor="hmm">
        <SeriesChart dates={report.models.dates} series={[{ key: "p", name: "Price", values: report.models.prices, color: C.ink }]} format={(v) => fmtPrice(v)} height={220} defaultRange={10} log />
      </Card>
      <Card title="Probability of the turbulent regime" anchor="smoothed-vs-filtered" sub="Smoothed uses the whole history (hindsight); walk-forward uses only past data and is what the backtest sees.">
        <SeriesChart
          dates={report.models.dates}
          series={[
            { key: "s", name: "Smoothed (hindsight)", values: m.smoothedTurbulent, color: C.s2, area: true },
            { key: "w", name: "Walk-forward (real time)", values: m.walkForwardTurbulent, color: C.s1 },
          ]}
          format={pctFmt(0)}
          height={220}
          domain={[0, 1]}
          defaultRange={10}
        />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ Seasonality */

function SeasonTable({ rows }: { rows: Report["seasonality"]["dayOfWeek"] }) {
  return (
    <table className="compact">
      <thead>
        <tr>
          <th></th>
          <th className="r">n</th>
          <th className="r">Avg return</th>
          <th className="r">Rose</th>
          <th className="r">t vs rest</th>
          <th className="r">p-value</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <td>{r.label}</td>
            <td className="r">{r.n}</td>
            <td className={`r ${tone(r.meanRet)}`}>{fmtPct(r.meanRet, 2)}</td>
            <td className="r">{fmtPct(r.upRate, 0)}</td>
            <td className="r">{fmtNum(r.tStat)}</td>
            <td className="r">{fmtP(r.pValue)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Seasonality({ report }: { report: Report }) {
  const s = report.seasonality;
  return (
    <>
      <div className="callout subtle">
        Calendar effects are easy to find by accident: with 12 months, one will usually look &ldquo;significant&rdquo; at p &lt; 0.05 by luck.
        Only take an effect seriously if it is large, has a low p-value, and makes economic sense. <Info anchor="multiple-testing" />
      </div>
      <div className="grid2">
        <Card title="Average daily return by weekday" anchor="day-of-week">
          <SignedBars rows={s.dayOfWeek.map((r) => ({ label: r.label, value: r.meanRet }))} format={pctFmt(2)} />
          <SeasonTable rows={s.dayOfWeek} />
        </Card>
        <Card title="Average monthly return by calendar month" anchor="month-of-year">
          <SignedBars rows={s.monthOfYear.map((r) => ({ label: r.label, value: r.meanRet }))} format={pctFmt(1)} />
          <SeasonTable rows={s.monthOfYear} />
        </Card>
      </div>
      <Card title="Turn-of-the-month effect" anchor="turn-of-month" sub={`Last ${report.models.calendar.id === "crypto" ? "day" : "trading day"} of a month plus the first three of the next`}>
        <SeasonTable rows={s.turnOfMonth} />
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ ML */

function Ml({ report }: { report: Report }) {
  const ml = report.models.ml;
  const [h, setH] = useState(report.models.calendar.horizons[0]);
  const row = ml.byHorizon.find((b) => b.horizon === h)!;
  return (
    <>
      <div className="callout subtle">
        A logistic regression combines {ml.features.length} features into a probability that the stock is higher after the horizon. It is
        retrained every quarter using only past data, and every number below is measured on predictions it made before seeing the outcome. <Info anchor="ml" />
      </div>
      <Card title="Out-of-sample skill" anchor="accuracy">
        <table>
          <thead>
            <tr>
              <th>Horizon</th>
              <th className="r">P(up) today</th>
              <th className="r">Accuracy <Info anchor="accuracy" /></th>
              <th className="r">Always-up accuracy</th>
              <th className="r">AUC <Info anchor="auc" /></th>
              <th className="r">Brier score <Info anchor="brier" /></th>
              <th className="r">Brier (base rate)</th>
              <th>Skill?</th>
            </tr>
          </thead>
          <tbody>
            {ml.byHorizon.map((b) => {
              const skill = b.auc > 0.53 && b.brier < b.brierBaseline;
              return (
                <tr key={b.horizon}>
                  <td>{HORIZON_LABELS[b.horizon]} ({b.horizon}d)</td>
                  <td className="r">{fmtPct(b.currentProb, 0)}</td>
                  <td className="r">{fmtPct(b.accuracy, 1)}</td>
                  <td className="r">{fmtPct(b.baseRate, 1)}</td>
                  <td className="r">{fmtNum(b.auc, 3)}</td>
                  <td className="r">{fmtNum(b.brier, 4)}</td>
                  <td className="r">{fmtNum(b.brierBaseline, 4)}</td>
                  <td>{skill ? <Badge kind="good">Some skill</Badge> : <Badge kind="neutral">No skill</Badge>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <div className="toolbar">
        <Seg label="Horizon" options={report.models.calendar.horizons.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
      </div>
      <div className="grid2">
        <Card title="Feature weights (standardised)" anchor="coefficients">
          <SignedBars rows={ml.features.map((f, i) => ({ label: f, value: row.coefficients[i] ?? NaN }))} format={(v) => v.toFixed(2)} />
          <p className="muted small">Positive weight: higher values of the feature went with a higher chance of a rise, holding the others fixed. Weights are fitted on all history.</p>
        </Card>
        <Card title="Calibration: predicted vs actual" anchor="calibration">
          <table>
            <thead>
              <tr>
                <th>Predicted P(up)</th>
                <th className="r">n</th>
                <th className="r">Avg prediction</th>
                <th className="r">Actually rose</th>
              </tr>
            </thead>
            <tbody>
              {row.calibration.map((c) => (
                <tr key={c.bin}>
                  <td>{c.bin}</td>
                  <td className="r">{c.n}</td>
                  <td className="r">{fmtPct(c.avgPred, 1)}</td>
                  <td className="r">{fmtPct(c.realised, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">A well-calibrated model has &ldquo;Actually rose&rdquo; close to &ldquo;Avg prediction&rdquo;, and the column should increase from top to bottom.</p>
        </Card>
      </div>
    </>
  );
}

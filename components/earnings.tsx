"use client";

import { useMemo } from "react";
import { HORIZON_LABELS, type Report } from "@/lib/analyze";
import { currentQuarterTrend, nextReport, revision90, revisionBreadth, type EstimateTrend } from "@/lib/earnings";
import { fmtDate, fmtNum, fmtPct } from "@/lib/format";
import { isNum } from "@/lib/stats";
import { SignedBars } from "./charts";
import { Badge, Card, Info, Stat } from "./ui";

const PERIOD_LABEL: Record<string, string> = { "0q": "Current quarter", "+1q": "Next quarter", "0y": "Current fiscal year", "+1y": "Next fiscal year" };
const eps = (x: number | null | undefined) => (x === null || x === undefined || !isNum(x) ? "–" : x.toFixed(2));
const chg = (a: number | null, b: number | null) => (a === null || b === null || Math.abs(b) < 1e-9 ? NaN : (a - b) / Math.max(Math.abs(b), 0.1));

export default function EarningsTab({ report, note, onOpenSignals }: { report: Report; note: string; onOpenSignals: () => void }) {
  const e = report.models.earnings;
  const { dates, prices } = report.models;

  const rows = useMemo(() => {
    if (!e) return [];
    const { series } = e;
    // one row per reported quarter with the signal values the backtest saw and the drift that followed
    const out: { r: (typeof e.data.reports)[number]; a: number; sue: number; react: number; rev: number; after20: number; after60: number }[] = [];
    const seen = new Set<number>();
    for (let t = 0; t < dates.length; t++) {
      const a = series.lastReport[t];
      if (a < 0 || seen.has(a)) continue;
      seen.add(a);
      // match the report activated on bar a
      const r = e.data.reports.filter((x) => x.actual !== null && x.reportDate <= dates[a]).at(-1);
      if (!r) continue;
      const tEnd = Math.min(dates.length - 1, a + 61);
      out.push({
        r,
        a,
        sue: series.sue[a],
        react: series.reaction[Math.min(dates.length - 1, a + 1)],
        rev: series.revision[a],
        after20: a + 21 < dates.length ? prices[a + 21] / prices[a + 1] - 1 : NaN,
        after60: a + 61 < dates.length ? prices[tEnd] / prices[a + 1] - 1 : NaN,
      });
    }
    return out.reverse();
  }, [e, dates, prices]);

  if (!e) {
    return (
      <Card title="Earnings & analyst estimates" anchor="earnings-data">
        <p>
          No earnings data for this ticker, so the earnings signals are not part of the analysis.
          {note ? <> Reason: {note}</> : null}
        </p>
        <p className="muted small">
          The site owner can enable this with an EODHD API key (Fundamentals or Calendar plan) in the Vercel setting <code>EODHD_API_KEY</code>. ETFs
          and indices never have earnings. At least {8} reported quarters are needed.
        </p>
      </Card>
    );
  }

  const asOf = dates[dates.length - 1];
  const next = nextReport(e.data, asOf);
  const live = currentQuarterTrend(e.data, asOf);
  const reportedPeriods = new Set(e.data.reports.filter((r) => r.actual !== null).map((r) => r.periodEnd));
  const upcoming: EstimateTrend[] = [];
  for (const p of ["0q", "+1q", "0y", "+1y"]) {
    const cands = e.data.trends.filter((t) => t.period === p && !reportedPeriods.has(t.periodEnd) && t.current !== null);
    const pick = cands.sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))[0];
    if (pick && !upcoming.includes(pick)) upcoming.push(pick);
  }
  const sigs = report.signals.filter((s) => s.signal.family === "Earnings & analysts");
  const last = rows[0];
  const surprises = rows
    .slice(0, 16)
    .filter((x) => x.r.surprisePct !== null)
    .reverse()
    .map((x) => ({ label: `${fmtDate(x.r.reportDate)}`, value: Math.max(-50, Math.min(50, x.r.surprisePct!)) / 100 }));
  const beats = rows.slice(0, 12).filter((x) => x.r.surprisePct !== null);

  return (
    <>
      <div className="grid4">
        <Stat
          label="Next report"
          anchor="earnings-data"
          value={next ? fmtDate(next.reportDate) : "Not announced"}
          hint={next ? `${next.timing === "BeforeMarket" ? "before the open" : next.timing === "AfterMarket" ? "after the close" : "time unknown"} · consensus EPS ${eps(next.estimate)}` : ""}
        />
        <Stat
          label="Last surprise"
          anchor="pead"
          value={last && last.r.surprisePct !== null ? fmtPct(last.r.surprisePct / 100, 1, true) : "–"}
          tone={last && last.r.surprisePct !== null ? (last.r.surprisePct >= 0 ? "pos" : "neg") : undefined}
          hint={last ? `${fmtDate(last.r.reportDate)} · EPS ${eps(last.r.actual)} vs ${eps(last.r.estimate)}${isNum(last.sue) ? ` · SUE ${fmtNum(last.sue, 2)}` : ""}` : ""}
        />
        <Stat
          label="Beat the estimate"
          anchor="pead"
          value={beats.length ? `${beats.filter((x) => x.r.surprisePct! > 0).length} of ${beats.length}` : "–"}
          hint="last 12 reported quarters"
        />
        <Stat
          label="Consensus change, 90 days"
          anchor="estimate-revisions"
          value={live && revision90(live) !== null ? fmtPct(revision90(live)!, 1, true) : "–"}
          tone={live && revision90(live) !== null ? (revision90(live)! >= 0 ? "pos" : "neg") : undefined}
          hint={live ? `quarter ending ${fmtDate(live.periodEnd)} · ${live.up30 ?? 0} up / ${live.down30 ?? 0} down revisions in 30 days` : "no current estimate"}
        />
      </div>

      <Card title="Analyst consensus (EPS) and how it moved" anchor="estimate-revisions" sub={`Source: ${e.data.source} (${e.data.code})`}>
        {upcoming.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Period</th>
                  <th className="r">Consensus</th>
                  <th className="r">Low – high</th>
                  <th className="r">Analysts</th>
                  <th className="r">7 days ago</th>
                  <th className="r">30 days ago</th>
                  <th className="r">60 days ago</th>
                  <th className="r">90 days ago</th>
                  <th className="r">Change 90d</th>
                  <th className="r">Revisions 30d</th>
                  <th className="r">Growth</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((t) => {
                  const c90 = chg(t.current, t.d90);
                  const br = revisionBreadth(t);
                  return (
                    <tr key={t.period + t.periodEnd}>
                      <td>
                        {PERIOD_LABEL[t.period] ?? t.period}
                        <div className="muted small">ends {fmtDate(t.periodEnd)}</div>
                      </td>
                      <td className="r">
                        <b>{eps(t.current)}</b>
                      </td>
                      <td className="r">
                        {eps(t.epsLow)} – {eps(t.epsHigh)}
                      </td>
                      <td className="r">{t.analysts ?? "–"}</td>
                      <td className="r">{eps(t.d7)}</td>
                      <td className="r">{eps(t.d30)}</td>
                      <td className="r">{eps(t.d60)}</td>
                      <td className="r">{eps(t.d90)}</td>
                      <td className={`r ${isNum(c90) ? (c90 >= 0 ? "pos" : "neg") : ""}`}>{isNum(c90) ? fmtPct(c90, 1, true) : "–"}</td>
                      <td className="r">
                        {t.up30 ?? 0} ▲ / {t.down30 ?? 0} ▼{br !== null && <div className="muted small">net {fmtPct(br, 0, true)} of analysts</div>}
                      </td>
                      <td className="r">{t.growth !== null ? fmtPct(t.growth, 1, true) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No current estimates available.</p>
        )}
        <p className="muted small">
          Rising estimates before a report have historically been followed by better returns on average (analysts revise slowly, so revisions
          tend to continue). The backtest below checks whether that held for this stock. EODHD has no record of individual upgrades or downgrades.
        </p>
      </Card>

      <Card title="Earnings signals: today's reading and walk-forward backtest" anchor="earnings-signals">
        {sigs.length ? (
          <table>
            <thead>
              <tr>
                <th>Signal</th>
                <th>Today</th>
                <th>Lean</th>
                {[20, 60].map((hh) => (
                  <th key={hh} className="r">
                    Avg. {HORIZON_LABELS[hh]} after this reading
                  </th>
                ))}
                <th>Verdict (4 weeks)</th>
              </tr>
            </thead>
            <tbody>
              {sigs.map((s) => {
                const r20 = s.byHorizon[20];
                return (
                  <tr key={s.signal.id}>
                    <td>
                      {s.signal.name} <Info anchor={s.signal.guideAnchor} />
                    </td>
                    <td>
                      {r20.reading.valueText || "No recent report"}
                      <div className="muted small">{r20.reading.bucketLabel}</div>
                    </td>
                    <td>{r20.reading.lean === "Bullish tilt" ? <Badge kind="bull">Up</Badge> : r20.reading.lean === "Bearish tilt" ? <Badge kind="bear">Down</Badge> : <Badge kind="neutral">Neutral</Badge>}</td>
                    {[20, 60].map((hh) => {
                      const rd = s.byHorizon[hh]?.reading;
                      return (
                        <td key={hh} className="r">
                          {rd && isNum(rd.meanFwd) ? fmtPct(rd.meanFwd, 1, true) : "–"}
                          {rd && <div className="muted small">usual {fmtPct(rd.uncondMean, 1, true)}</div>}
                        </td>
                      );
                    })}
                    <td>
                      {r20.backtest.verdict}
                      <div className="muted small">q {isNum(r20.backtest.qValue) ? r20.backtest.qValue.toFixed(2) : "–"}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="muted">Not enough reported quarters inside the analysed window to backtest the earnings signals.</p>
        )}
        <p className="muted small">
          These signals are also fed into the combined forecast on the Overview tab. Full bucket tables and equity curves are on the{" "}
          <button className="link" onClick={onOpenSignals}>
            Signals &amp; backtests
          </button>{" "}
          tab.
        </p>
      </Card>

      <div className="grid2">
        <Card title="Earnings surprises" anchor="pead" sub="Actual EPS vs consensus, last 16 quarters (capped at ±50%)">
          {surprises.length ? <SignedBars rows={surprises} format={(v) => fmtPct(v, 1, true)} height={Math.max(200, surprises.length * 24 + 30)} /> : <p className="muted">No surprises recorded.</p>}
        </Card>
        <Card title="Report history and what followed" anchor="earnings-reaction">
          <div className="scroll" style={{ maxHeight: 420 }}>
            <table>
              <thead>
                <tr>
                  <th>Reported</th>
                  <th className="r">EPS / est.</th>
                  <th className="r">Surprise</th>
                  <th className="r">SUE</th>
                  <th className="r">Reaction</th>
                  <th className="r">Next 4 weeks</th>
                  <th className="r">Next 12 weeks</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 40).map((x) => (
                  <tr key={x.r.reportDate}>
                    <td>
                      {fmtDate(x.r.reportDate)}
                      <div className="muted small">{x.r.timing === "BeforeMarket" ? "before open" : x.r.timing === "AfterMarket" ? "after close" : ""}</div>
                    </td>
                    <td className="r">
                      {eps(x.r.actual)} / {eps(x.r.estimate)}
                    </td>
                    <td className={`r ${x.r.surprisePct !== null ? (x.r.surprisePct >= 0 ? "pos" : "neg") : ""}`}>{x.r.surprisePct !== null ? fmtPct(x.r.surprisePct / 100, 1, true) : "–"}</td>
                    <td className="r">{isNum(x.sue) ? fmtNum(x.sue, 2) : "–"}</td>
                    <td className="r">{isNum(x.react) ? `${x.react >= 0 ? "+" : ""}${x.react.toFixed(1)}σ` : "–"}</td>
                    <td className={`r ${isNum(x.after20) ? (x.after20 >= 0 ? "pos" : "neg") : ""}`}>{isNum(x.after20) ? fmtPct(x.after20, 1, true) : "–"}</td>
                    <td className={`r ${isNum(x.after60) ? (x.after60 >= 0 ? "pos" : "neg") : ""}`}>{isNum(x.after60) ? fmtPct(x.after60, 1, true) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            Returns are measured from the close after the reaction day, so they show the drift that followed, not the jump itself.
          </p>
        </Card>
      </div>
    </>
  );
}

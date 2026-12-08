"use client";

import Link from "next/link";
import { useMemo } from "react";
import { HORIZON_LABELS, type Report } from "@/lib/analyze";
import {
  METRICS,
  PHASES,
  PHASE_WEIGHTS,
  PILLARS,
  PLAIN_WEIGHTS,
  phaseTimeline,
  pillarScore,
  type MetricDef,
  type PhaseId,
} from "@/lib/fundamentals";
import { fmtDate, fmtNum, fmtPct } from "@/lib/format";
import { sectorIdOf } from "@/lib/sectors";
import { isNum } from "@/lib/stats";
import { Badge, Card, Info, Stat } from "./ui";

export const phaseDef = (id: PhaseId | null | undefined) => PHASES.find((p) => p.id === id) ?? null;

export function PhaseBadge({ phase, small = false }: { phase: PhaseId | null | undefined; small?: boolean }) {
  const p = phaseDef(phase);
  if (!p) return <span className="muted">–</span>;
  return (
    <span className="phase" style={{ background: p.color, fontSize: small ? "0.75rem" : undefined }} title={p.short}>
      {p.name}
    </span>
  );
}

export function fmtMetric(m: MetricDef, v: number): string {
  if (!isNum(v)) return "–";
  switch (m.fmt) {
    case "pct":
      return fmtPct(v, 1);
    case "pp":
      return `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)} pp`;
    case "yrs":
      return v >= 10 ? "≥ 10 yrs" : `${v.toFixed(1)} yrs`;
    default:
      return `${fmtNum(v, 2)}×`;
  }
}

const pctl = (v: number) => (isNum(v) ? `${Math.round(v * 100)}` : "–");
const sign = (v: number | null) => (v === null ? "?" : v >= 0 ? "+" : "−");

export default function FundamentalsTab({ report, note, onOpenSignals }: { report: Report; note: string; onOpenSignals: () => void }) {
  const f = report.models.fundamentals;
  const timeline = useMemo(() => (f ? phaseTimeline(f.data) : []), [f]);

  if (!f || !f.series.latest) {
    return (
      <Card title="Fundamentals & life cycle" anchor="fundamentals-data">
        <p>
          No financial statements for this ticker, so the fundamental signals and the life cycle phase are not part of the analysis.
          {note ? <> Reason: {note}</> : null}
        </p>
        <p className="muted small">
          ETFs, indices and crypto have no statements. The site owner enables this with an EODHD Fundamentals key in the Vercel setting{" "}
          <code>EODHD_API_KEY</code>.
        </p>
      </Card>
    );
  }

  const { series, data, signalsUsed } = f;
  const latest = series.latest!;
  const phase = phaseDef(latest.phase);
  const yearAgo = series.history.length > 12 ? series.history[series.history.length - 13].snap : null;
  const pillar = Object.fromEntries(PILLARS.map((p) => [p.id, pillarScore(series.latestPct, p.id)]));
  const n = series.plain.length;
  const sigs = report.signals.filter((s) => s.signal.family === "Fundamentals & life cycle");
  const secId = sectorIdOf(data.sector ?? undefined);
  const weights = latest.phase ? PHASE_WEIGHTS[latest.phase] : null;
  const wSum = weights ? Object.values(weights).reduce<number>((a, b) => a + (b ?? 0), 0) : 0;
  const recent = timeline.slice(-48);

  return (
    <>
      <div className="grid4">
        <Stat label="Life cycle phase" anchor="life-cycle" value={<PhaseBadge phase={latest.phase} />} hint={phase ? phase.short : "Not enough data to classify"} />
        <Stat
          label="Composite score (plain)"
          anchor="fund-score-plain"
          value={isNum(series.plain[n - 1]) ? pctl(series.plain[n - 1]) : "–"}
          hint="0–100, vs this stock's own history; 50 = typical"
        />
        <Stat
          label="Composite score (life cycle)"
          anchor="fund-score-lifecycle"
          value={isNum(series.lifeCycle[n - 1]) ? pctl(series.lifeCycle[n - 1]) : "–"}
          hint={phase ? `weighted for the ${phase.name} phase` : "falls back to the plain weights"}
        />
        <Stat
          label="Sector"
          anchor="sector-relative"
          value={data.sector ?? "Unknown"}
          hint={
            secId ? (
              <Link href={`/screener?index=sector-${secId}&view=fund`}>Compare with sector peers in the screener</Link>
            ) : (
              data.industry ?? ""
            )
          }
        />
      </div>

      <Card title="Life cycle over time" anchor="life-cycle" sub={`Each block is one reported period, classified with the numbers known when it was published · ${data.source} (${data.code})`}>
        <div className="phase-strip" role="img" aria-label="Life cycle phase per reported period">
          {recent.map((x) => {
            const p = phaseDef(x.phase);
            return <span key={x.end} style={{ background: p?.color ?? "#e5e7eb", flex: 1 }} title={`${fmtDate(x.end)}: ${p?.name ?? "not classified"}`} />;
          })}
        </div>
        <div className="phase-axis muted small">
          <span>{recent[0] ? fmtDate(recent[0].end) : ""}</span>
          <span>{recent.at(-1) ? fmtDate(recent.at(-1)!.end) : ""}</span>
        </div>
        <div className="chips small" style={{ marginTop: 8 }}>
          {PHASES.map((p) => (
            <span key={p.id} className="legend-item">
              <span className="dot" style={{ background: p.color }} /> {p.name}
            </span>
          ))}
        </div>
        {phase && (
          <p className="small">
            <b>Why {phase.name}?</b> {phase.rule} Here: sales {latest.info.revg !== null ? fmtPct(latest.info.revg, 1, true) : "–"} over 12 months, operating margin{" "}
            {latest.info.opm !== null ? fmtPct(latest.info.opm, 1) : "–"} ({latest.info.dopm !== null ? `${latest.info.dopm >= 0 ? "+" : ""}${(latest.info.dopm * 100).toFixed(1)} pp` : "–"} vs a year ago),
            cash flows operating / investing / financing {sign(latest.info.ocf)} / {sign(latest.info.cfi)} / {sign(latest.info.cff)}, payouts{" "}
            {latest.info.payout !== null ? fmtPct(latest.info.payout, 0) : "–"} of operating cash flow.
          </p>
        )}
        <div className="scroll" style={{ maxHeight: 320 }}>
          <table className="compact">
            <thead>
              <tr>
                <th>Period end</th>
                <th>Published</th>
                <th className="r">Sales growth (12m)</th>
                <th className="r">Operating margin</th>
                <th className="r">Cash flow signs (op / inv / fin) <Info anchor="cash-flow-patterns" /></th>
                <th className="r">Payout</th>
                <th>Phase</th>
              </tr>
            </thead>
            <tbody>
              {[...timeline].reverse().slice(0, 24).map((x) => (
                <tr key={x.end}>
                  <td>{fmtDate(x.end)}</td>
                  <td className="muted">{fmtDate(x.known)}</td>
                  <td className="r">{x.revg !== null ? fmtPct(x.revg, 1, true) : "–"}</td>
                  <td className="r">{x.opm !== null ? fmtPct(x.opm, 1) : "–"}</td>
                  <td className="r">
                    {sign(x.ocf)} / {sign(x.cfi)} / {sign(x.cff)}
                  </td>
                  <td className="r">{x.payout !== null ? fmtPct(x.payout, 0) : "–"}</td>
                  <td>
                    <PhaseBadge phase={x.phase} small />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Metrics, scores and phase weights"
        anchor="fundamental-metrics"
        sub={`Statements up to ${fmtDate(latest.periodEnd)} · percentiles compare today with this stock's own month-end history`}
      >
        <div className="grid4">
          {PILLARS.map((p) => (
            <Stat key={p.id} label={p.name} anchor={`pillar-${p.id}`} value={pctl(pillar[p.id])} hint="percentile vs own history" />
          ))}
        </div>
        {!series.priced && (
          <div className="callout small">
            The statements are in {data.currency} while the price is in {report.currency}, so valuation ratios are left out (typical for ADRs).
          </div>
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Pillar</th>
                <th className="r">Now</th>
                <th className="r">A year ago</th>
                <th className="r">Own-history percentile</th>
                <th className="r">Weight, plain</th>
                <th className="r">Weight, {phase ? phase.name : "phase"}</th>
              </tr>
            </thead>
            <tbody>
              {METRICS.map((m, k) => {
                const w = weights?.[m.id] ?? 0;
                return (
                  <tr key={m.id}>
                    <td>
                      {m.name} <span className="muted small">{m.dir === -1 ? "(lower is better)" : ""}</span>
                      <div className="muted small">{m.help}</div>
                    </td>
                    <td>{PILLARS.find((p) => p.id === m.pillar)!.name}</td>
                    <td className="r">
                      <b>{fmtMetric(m, latest.x[k])}</b>
                    </td>
                    <td className="r muted">{yearAgo ? fmtMetric(m, yearAgo.x[k]) : "–"}</td>
                    <td className="r">{pctl(series.latestPct[k])}</td>
                    <td className="r">{fmtPct(PLAIN_WEIGHTS[m.id] / 4, 0)}</td>
                    <td className="r">{weights ? (w ? fmtPct(w / wSum, 0) : "–") : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          The plain score weights the four pillars equally. The life-cycle score uses the weights of the current phase, so a start up is judged on
          growth, gross profitability and cash runway, and a capital-return company on cash-flow yield, payouts and quality. Ranks against sector
          peers are in the screeners, because they need the whole sector&apos;s data.
        </p>
      </Card>

      <Card title="Fundamental signals: today's reading and walk-forward backtest" anchor="fundamental-signals">
        {signalsUsed && sigs.length ? (
          <table>
            <thead>
              <tr>
                <th>Signal</th>
                <th>Today</th>
                <th>Lean</th>
                {[60, 126].map((hh) => (
                  <th key={hh} className="r">
                    Avg. {HORIZON_LABELS[hh]} after this reading
                  </th>
                ))}
                <th>Verdict ({HORIZON_LABELS[126]})</th>
              </tr>
            </thead>
            <tbody>
              {sigs.map((s) => {
                const r = s.byHorizon[126];
                return (
                  <tr key={s.signal.id}>
                    <td>
                      {s.signal.name} <Info anchor={s.signal.guideAnchor} />
                    </td>
                    <td>
                      {r.reading.valueText || "–"}
                      <div className="muted small">{r.reading.bucketLabel}</div>
                    </td>
                    <td>
                      {r.reading.lean === "Bullish tilt" ? <Badge kind="bull">Up</Badge> : r.reading.lean === "Bearish tilt" ? <Badge kind="bear">Down</Badge> : <Badge kind="neutral">Neutral</Badge>}
                    </td>
                    {[60, 126].map((hh) => {
                      const rd = s.byHorizon[hh]?.reading;
                      return (
                        <td key={hh} className="r">
                          {rd && isNum(rd.meanFwd) ? fmtPct(rd.meanFwd, 1, true) : "–"}
                          {rd && <div className="muted small">usual {fmtPct(rd.uncondMean, 1, true)}</div>}
                        </td>
                      );
                    })}
                    <td>
                      {r.backtest.verdict}
                      <div className="muted small">q {isNum(r.backtest.qValue) ? r.backtest.qValue.toFixed(2) : "–"}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="muted">
            The statements do not reach back far enough inside the analysed window (they must start within its first year), so the fundamental
            signals are shown but not backtested for this stock.
          </p>
        )}
        <p className="muted small">
          For a single stock these signals ask &ldquo;is the business cheaper, stronger or growing faster than usual for this company?&rdquo;.
          Fundamentals move slowly, so the half-year horizon is the most relevant. The sector-relative version, where value and quality are
          best documented, is tested across many stocks in the screeners. Full tables and equity curves are on the{" "}
          <button className="link" onClick={onOpenSignals}>
            Signals &amp; backtests
          </button>{" "}
          tab.
        </p>
      </Card>
    </>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HORIZON_LABELS } from "@/lib/analyze";
import { SCORE_IDS, SCORE_NAMES, currentScores, factorCheck, type ScoreId } from "@/lib/factors";
import { METRICS, PHASES, PHASE_IDS, type PhaseId } from "@/lib/fundamentals";
import { fmtNum, fmtP, fmtPct } from "@/lib/format";
import type { ScreenRow } from "@/lib/screen";
import { SCREEN_HORIZONS } from "@/lib/screen";
import { isNum } from "@/lib/stats";
import { Badge, Card, Info, Seg } from "./ui";
import { PhaseBadge, fmtMetric } from "./fundamentals";
import { tint } from "./screen-util";

const shortName = (id: ScoreId) => (id === "plain" ? "Plain" : id === "lifecycle" ? "Life cycle" : id === "health" ? "Health" : SCORE_NAMES[id]);
const k = (id: string) => METRICS.findIndex((m) => m.id === id);

export default function FundamentalsScreen({
  rows,
  running,
  h,
  setH,
  query,
  sectorScreen,
}: {
  rows: ScreenRow[];
  running: boolean;
  h: number;
  setH: (h: number) => void;
  query: string;
  /** true on a single-sector screen (every stock is its own sector's peer) */
  sectorScreen: boolean;
}) {
  const [sort, setSort] = useState<ScoreId>("lifecycle");
  const [phaseFilter, setPhaseFilter] = useState<PhaseId | "all">("all");
  const withFund = useMemo(() => rows.filter((r) => r.fund), [rows]);
  const scores = useMemo(() => currentScores(withFund), [withFund]);
  const report = useMemo(() => (running || withFund.length < 20 ? null : factorCheck(withFund, h)), [withFund, h, running]);

  const table = useMemo(() => {
    const q = query.toUpperCase();
    return withFund
      .map((r) => ({ r, s: scores.get(r.symbol) }))
      .filter((x) => x.s)
      .filter((x) => phaseFilter === "all" || x.s!.phase === phaseFilter)
      .filter((x) => !q || x.r.symbol.includes(q) || x.r.name.toUpperCase().includes(q))
      .sort((a, b) => (isNum(b.s!.scores[sort]) ? b.s!.scores[sort] : -1) - (isNum(a.s!.scores[sort]) ? a.s!.scores[sort] : -1));
  }, [withFund, scores, phaseFilter, query, sort]);

  const phaseCounts = PHASE_IDS.map((p) => [...scores.values()].filter((s) => s.phase === p).length);

  if (!rows.length) return <p className="muted">Waiting for the first results…</p>;
  if (!withFund.length)
    return (
      <Card title="Fundamentals & life cycle" anchor="fundamentals-data">
        <p>
          {running ? "No financial statements have arrived yet." : "No financial statements are available for these stocks."} Fundamental scores need
          an EODHD Fundamentals key in the Vercel setting <code>EODHD_API_KEY</code>.
        </p>
      </Card>
    );

  const verdict = (ic: number, q: number) =>
    q < 0.05 && ic > 0 ? <Badge kind="good">Evidence</Badge> : q < 0.05 && ic < 0 ? <Badge kind="bad">Worked in reverse</Badge> : <Badge kind="neutral">No clear evidence</Badge>;

  return (
    <>
      <div className="callout">
        <b>Fundamental scores rank each stock against its {sectorScreen ? "sector" : "sector peers within this index"}</b> on value, quality,
        financial health and growth, using only statements that had been published at each date. The <b>life-cycle</b> composite weights the metrics
        for the company&apos;s phase; the <b>plain</b> composite weights the four pillars equally. The check below shows which one separated future
        winners from losers. <Info anchor="sector-relative" />
      </div>

      <div className="toolbar">
        <Seg label="Horizon" options={SCREEN_HORIZONS.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
        <Seg label="Rank by" options={SCORE_IDS.map((v) => ({ v, l: shortName(v) }))} value={sort} onChange={setSort} />
      </div>
      <div className="chips" role="group" aria-label="Life cycle phase">
        <button className={phaseFilter === "all" ? "on" : ""} onClick={() => setPhaseFilter("all")}>
          All phases ({scores.size})
        </button>
        {PHASES.map((p, i) => (
          <button key={p.id} className={phaseFilter === p.id ? "on" : ""} onClick={() => setPhaseFilter(p.id)}>
            <span className="dot" style={{ background: p.color, display: "inline-block", width: 9, height: 9, borderRadius: "50%", marginRight: 5 }} />
            {p.name} ({phaseCounts[i]})
          </button>
        ))}
      </div>

      <Card
        title={`Did the fundamental scores work? (${HORIZON_LABELS[h]})`}
        anchor="fundamental-check"
        sub={report ? `${report.startMonth} – ${report.endMonth} · month-end rankings, walk-forward` : undefined}
      >
        {report ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Score</th>
                    <th className="r">Mean rank IC</th>
                    <th className="r">p</th>
                    <th className="r">q (corrected)</th>
                    <th className="r">Top − bottom fifth</th>
                    <th className="r">Top beat bottom</th>
                    <th className="r">Stocks / months</th>
                    <th>Verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {report.checks.map((c) => (
                    <tr key={c.id} className={c.id === "lifecycle" || c.id === "plain" ? "hl" : ""}>
                      <td>
                        {SCORE_NAMES[c.id]} <Info anchor={c.id === "lifecycle" ? "fund-score-lifecycle" : c.id === "plain" ? "fund-score-plain" : `pillar-${c.id}`} />
                      </td>
                      <td className="r" style={tint(c.meanRankIc, 0, 0.06)}>
                        {fmtNum(c.meanRankIc, 3)}
                      </td>
                      <td className="r">{fmtP(c.rankIcP)}</td>
                      <td className="r">{fmtP(c.qValue)}</td>
                      <td className="r">{fmtPct(c.topMinusBottom, 2, true)}</td>
                      <td className="r">{fmtPct(c.topBeatsBottomShare, 0)}</td>
                      <td className="r muted">
                        {Math.round(c.avgStocks)} / {c.months}
                      </td>
                      <td>{verdict(c.meanRankIc, c.qValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.diff && (
              <p>
                <b>Life cycle vs plain:</b> the life-cycle composite&apos;s rank IC was {report.diff.mean >= 0 ? "higher" : "lower"} by{" "}
                {fmtNum(Math.abs(report.diff.mean), 3)} on average (p {fmtP(report.diff.p)}, {report.diff.months} months).{" "}
                {report.diff.p < 0.05
                  ? report.diff.mean > 0
                    ? "That difference is unlikely to be luck: weighting by phase helped in this universe."
                    : "That difference is unlikely to be luck: the plain weights worked better in this universe."
                  : "The difference is within what luck produces, so neither version is clearly better here."}{" "}
                <Info anchor="lifecycle-vs-plain" />
              </p>
            )}
            {report.phases.length > 0 && (
              <>
                <h4>By life cycle phase</h4>
                <div className="scroll">
                  <table className="compact">
                    <thead>
                      <tr>
                        <th>Phase</th>
                        <th className="r">Avg. stocks</th>
                        <th className="r">Return vs universe, {HORIZON_LABELS[h]}</th>
                        <th className="r">p</th>
                        <th className="r">Rank IC of life-cycle score within the phase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.phases.map((p) => (
                        <tr key={p.phase}>
                          <td>
                            <PhaseBadge phase={p.phase} small />
                          </td>
                          <td className="r">{fmtNum(p.avgStocks, 0)}</td>
                          <td className="r" style={tint(p.excess, 0, 0.03)}>
                            {fmtPct(p.excess, 2, true)}
                          </td>
                          <td className="r">{fmtP(p.p)}</td>
                          <td className="r">{fmtNum(p.ic, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="muted small">
              Each month end every stock is scored against its sector peers ({sectorScreen ? "the whole list here" : `sectors with fewer than 6 members fall back to the whole index`}) using only
              statements published by then, and the scores are compared with the next {HORIZON_LABELS[h]} return. Rank IC values of 0.02–0.05 are
              typical of useful factors. Fundamental factors work slowly, so the half-year horizon is the most meaningful. Survivorship bias
              (today&apos;s members only) flatters the results.
            </p>
          </>
        ) : (
          <p className="muted">{running ? "Available when screening finishes." : "Not enough stocks or history with statements (needs 20 stocks and 12 months)."}</p>
        )}
      </Card>

      <Card title="Fundamental ranking" anchor="sector-relative" sub={`${table.length} stocks · scores are percentiles 0–100 against sector peers`}>
        <div className="scroll">
          <table className="screen">
            <thead>
              <tr>
                <th className="r">#</th>
                <th>Stock</th>
                <th>Phase <Info anchor="life-cycle" /></th>
                {(["value", "quality", "health", "growth", "plain", "lifecycle"] as ScoreId[]).map((id) => (
                  <th key={id} className="r sortable" onClick={() => setSort(id)}>
                    {shortName(id)} {sort === id ? "▼" : ""}
                  </th>
                ))}
                <th className="r">Earnings yield</th>
                <th className="r">FCF yield</th>
                <th className="r">Sales growth</th>
                <th className="r">Op. margin</th>
              </tr>
            </thead>
            <tbody>
              {table.map(({ r, s }, i) => (
                <tr key={r.symbol}>
                  <td className="r muted">{i + 1}</td>
                  <td>
                    <Link href={`/?t=${encodeURIComponent(r.symbol)}`} className="tk">
                      {r.symbol}
                    </Link>
                    <div className="muted small ellip">
                      {r.name}
                      {!sectorScreen && r.fund?.sector ? ` · ${r.fund.sector}` : ""}
                    </div>
                  </td>
                  <td>
                    <PhaseBadge phase={s!.phase} small />
                  </td>
                  {(["value", "quality", "health", "growth", "plain", "lifecycle"] as ScoreId[]).map((id) => (
                    <td key={id} className="r" style={tint(s!.scores[id], 0.5, 0.4)}>
                      {isNum(s!.scores[id]) ? Math.round(s!.scores[id] * 100) : "–"}
                    </td>
                  ))}
                  <td className="r">{fmtMetric(METRICS[k("ey")], r.fund!.now[k("ey")])}</td>
                  <td className="r">{fmtMetric(METRICS[k("fcfy")], r.fund!.now[k("fcfy")])}</td>
                  <td className="r">{fmtMetric(METRICS[k("revg")], r.fund!.now[k("revg")])}</td>
                  <td className="r">{fmtMetric(METRICS[k("opm")], r.fund!.now[k("opm")])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          {rows.length - withFund.length > 0 ? `${rows.length - withFund.length} stock(s) without statements are left out. ` : ""}
          Banks and insurers lack several of these metrics (gross profit, current ratio), so their scores rest on fewer numbers. Not investment
          advice.
        </p>
      </Card>
    </>
  );
}

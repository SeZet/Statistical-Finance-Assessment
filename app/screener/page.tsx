"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { HORIZON_LABELS } from "@/lib/analyze";
import { crossSectionCheck } from "@/lib/crossSection";
import { fmtNum, fmtP, fmtPct, fmtPrice } from "@/lib/format";
import { SCREEN_HORIZONS, type ScreenHorizon, type ScreenRow } from "@/lib/screen";
import { isNum } from "@/lib/stats";
import { NASDAQ_100, NASDAQ_100_AS_OF } from "@/lib/universe";
import { Badge, Card, Info, Seg } from "@/components/ui";

type SortKey = "pUp" | "riskAdj" | "tiltZ" | "expectedRet" | "downside" | "symbol";

const SORTS: { v: SortKey; l: string }[] = [
  { v: "pUp", l: "Chance of a rise" },
  { v: "riskAdj", l: "Risk-adjusted outlook" },
  { v: "tiltZ", l: "Signal tilt" },
  { v: "expectedRet", l: "Expected return" },
];

const BATCH = 5;
const CONCURRENCY = 5;

const hasSkill = (h: ScreenHorizon) => h.ic > 0 && h.icP < 0.05;
/** A "favourable setup": the combined signal tilts up, has shown skill for this stock, and the chance of a rise is at least 55%. */
const favourable = (h: ScreenHorizon) => h.tiltZ > 0 && hasSkill(h) && h.pUp >= 0.55;

/** Diverging tint: blue above the midpoint, red below, grey near it. */
function tint(x: number, mid: number, span: number): React.CSSProperties {
  if (!isNum(x)) return {};
  const t = Math.max(-1, Math.min(1, (x - mid) / span));
  if (Math.abs(t) < 0.08) return {};
  const a = 0.08 + 0.32 * Math.abs(t);
  return { background: t > 0 ? `rgba(37,125,224,${a})` : `rgba(236,70,71,${a})` };
}

export default function Screener() {
  const [rows, setRows] = useState<Record<string, ScreenRow>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(0);
  const [running, setRunning] = useState(false);
  const [h, setH] = useState(20);
  const [sort, setSort] = useState<SortKey>("pUp");
  const [desc, setDesc] = useState(true);
  const [onlySkill, setOnlySkill] = useState(false);
  const [query, setQuery] = useState("");
  const started = useRef(false);
  const [total, setTotal] = useState(NASDAQ_100.length);

  async function run() {
    setRunning(true);
    setRows({});
    setErrors({});
    setDone(0);
    // ?demo=1 screens 30 synthetic random-walk stocks (useful for testing without market data)
    const universe = new URLSearchParams(window.location.search).get("demo") ? Array.from({ length: 30 }, (_, i) => `DEMO${i + 1}`) : NASDAQ_100;
    setTotal(universe.length);
    const batches: string[][] = [];
    for (let i = 0; i < universe.length; i += BATCH) batches.push(universe.slice(i, i + BATCH));
    let next = 0;
    const worker = async () => {
      while (next < batches.length) {
        const b = batches[next++];
        try {
          const res = await fetch(`/api/screen?symbols=${b.join(",")}`);
          const json = (await res.json()) as { results?: { symbol: string; row?: ScreenRow; error?: string }[]; error?: string };
          if (!res.ok || !json.results) throw new Error(json.error || `HTTP ${res.status}`);
          setRows((r) => ({ ...r, ...Object.fromEntries(json.results!.filter((x) => x.row).map((x) => [x.symbol, x.row!])) }));
          setErrors((e) => ({ ...e, ...Object.fromEntries(json.results!.filter((x) => x.error).map((x) => [x.symbol, x.error!])) }));
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setErrors((er) => ({ ...er, ...Object.fromEntries(b.map((s) => [s, msg])) }));
        }
        setDone((d) => d + b.length);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setRunning(false);
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo(() => Object.values(rows), [rows]);

  const table = useMemo(() => {
    const list = all
      .map((r) => ({ r, hz: r.horizons.find((x) => x.horizon === h)! }))
      .filter((x) => x.hz && (!onlySkill || hasSkill(x.hz)))
      .filter((x) => !query || x.r.symbol.includes(query.toUpperCase()) || x.r.name.toUpperCase().includes(query.toUpperCase()));
    const key = (x: (typeof list)[number]) => (sort === "symbol" ? x.r.symbol : (x.hz[sort] as number));
    list.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      const c = typeof ka === "string" ? ka.localeCompare(kb as string) : (ka as number) - (kb as number);
      return desc ? -c : c;
    });
    return list;
  }, [all, h, sort, desc, onlySkill, query]);

  const check = useMemo(
    () => (running || all.length < 20 ? null : crossSectionCheck(all, h, sort === "tiltZ" ? "tilt" : "score")),
    [all, h, sort, running],
  );
  const nFav = table.filter((x) => favourable(x.hz)).length;
  const nSkill = all.filter((r) => {
    const hz = r.horizons.find((x) => x.horizon === h);
    return hz && hasSkill(hz);
  }).length;

  const header = (k: SortKey, label: React.ReactNode, cls = "r") => (
    <th
      className={`${cls} sortable`}
      onClick={() => {
        if (sort === k) setDesc(!desc);
        else {
          setSort(k);
          setDesc(k !== "symbol" && k !== "downside" ? true : k === "downside");
        }
      }}
    >
      {label} {sort === k ? (desc ? "▼" : "▲") : ""}
    </th>
  );

  return (
    <main className="container">
      <section className="hero">
        <h1>Nasdaq 100 screener</h1>
        <p className="lead">
          Every Nasdaq 100 stock run through the same combined forecast as the detail page, ranked by its outlook for the next 4 weeks, 6 weeks,
          12 weeks or half a year. Click a ticker for the full analysis. <Info anchor="screener" label="How the screener works" />
        </p>
      </section>

      <div className="callout">
        <b>Read rankings with care.</b> A stock ranks high on &ldquo;chance of a rise&rdquo; mostly because it has risen a lot in the past,
        not because of a current signal. &ldquo;Signal tilt&rdquo; isolates what today&apos;s signals add. The check below shows whether
        ranking by the selected column actually separated future winners from losers in the past. <Info anchor="cross-sectional-check" />
      </div>

      <div className="toolbar">
        <Seg label="Horizon" options={SCREEN_HORIZONS.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
        <Seg
          label="Rank by"
          options={SORTS}
          value={SORTS.some((s) => s.v === sort) ? sort : "pUp"}
          onChange={(v) => {
            setSort(v);
            setDesc(true);
          }}
        />
        <label className="chk">
          <input type="checkbox" checked={onlySkill} onChange={(e) => setOnlySkill(e.target.checked)} /> Only stocks where the combined signal showed skill{" "}
          <Info anchor="fan-skill" />
        </label>
        <input className="filter" placeholder="Filter ticker or name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {(running || done < total) && (
        <div className="progress">
          <div className="bar" style={{ width: `${(100 * done) / total}%` }} />
          <span>
            Screening {done} / {total} stocks… The first run of the day takes up to a minute; results are then cached for 6 hours.
          </span>
        </div>
      )}

      <div className="grid3">
        <div className="stat">
          <div className="stat-l">Favourable setups ({HORIZON_LABELS[h]}) <Info anchor="favourable-setup" /></div>
          <div className="stat-v">{nFav}</div>
          <div className="stat-h">signal tilts up, signal has shown skill, chance of a rise ≥ 55%</div>
        </div>
        <div className="stat">
          <div className="stat-l">Stocks where the combined signal showed skill <Info anchor="fan-skill" /></div>
          <div className="stat-v">
            {nSkill} / {all.length}
          </div>
          <div className="stat-h">about {Math.round(all.length * 0.025)} would pass by luck alone</div>
        </div>
        <div className="stat">
          <div className="stat-l">Did this ranking work in the past? <Info anchor="cross-sectional-check" /></div>
          {check ? (
            <>
              <div className="stat-v">
                {check.rankIcP < 0.05 && check.meanRankIc > 0 ? <Badge kind="good">Yes, some evidence</Badge> : <Badge kind="neutral">No clear evidence</Badge>}
              </div>
              <div className="stat-h">
                Top fifth beat bottom fifth by {fmtPct(check.topMinusBottom, 2, true)} per {HORIZON_LABELS[h]} on average ({fmtPct(check.topBeatsBottomShare, 0)} of
                months) · rank IC {fmtNum(check.meanRankIc, 3)}, p {fmtP(check.rankIcP)} · {check.months} months, ≈{Math.round(check.nEff)} independent
              </div>
            </>
          ) : (
            <div className="stat-h">{running ? "Available when screening finishes." : "Not enough history."}</div>
          )}
        </div>
      </div>

      <Card title={`Ranking for the next ${HORIZON_LABELS[h]}`} anchor="screener-columns" sub={`${table.length} stocks · constituents as of ${NASDAQ_100_AS_OF}`}>
        <div className="scroll">
          <table className="screen">
            <thead>
              <tr>
                <th className="r">#</th>
                {header("symbol", "Stock", "")}
                <th className="r">Price</th>
                {header("pUp", <>Chance of a rise <Info anchor="fan-chart" /></>)}
                {header("expectedRet", <>Expected / median <Info anchor="screener-columns" /></>)}
                {header("downside", <>90% range <Info anchor="fan-bands" /></>)}
                {header("riskAdj", <>Risk-adj. outlook <Info anchor="screener-columns" /></>)}
                {header("tiltZ", <>Signal tilt <Info anchor="signal-fusion" /></>)}
                <th>Signal skill <Info anchor="fan-skill" /></th>
                <th className="r">Bands held <Info anchor="fan-calibration" /></th>
                <th className="r">Volatility</th>
                <th>Setup</th>
              </tr>
            </thead>
            <tbody>
              {table.map(({ r, hz }, i) => (
                <tr key={r.symbol}>
                  <td className="r muted">{i + 1}</td>
                  <td>
                    <Link href={`/?t=${r.symbol}`} className="tk">
                      {r.symbol}
                    </Link>
                    <div className="muted small ellip">{r.name}</div>
                  </td>
                  <td className="r">{fmtPrice(r.lastPrice)}</td>
                  <td className="r" style={tint(hz.pUp, 0.55, 0.15)}>
                    <b>{fmtPct(hz.pUp, 0)}</b>
                    <div className="muted small">usual {fmtPct(hz.pUpBaseline, 0)}</div>
                  </td>
                  <td className="r" style={tint(hz.expectedRet, 0, 0.1)}>
                    {fmtPct(hz.expectedRet, 1, true)}
                    <div className="muted small">median {fmtPct(hz.medianRet, 1, true)}</div>
                  </td>
                  <td className="r">
                    {fmtPct(hz.downside, 0, true)} / {fmtPct(hz.upside, 0, true)}
                  </td>
                  <td className="r" style={tint(hz.riskAdj, 0, 0.5)}>
                    {fmtNum(hz.riskAdj, 2)}
                  </td>
                  <td className="r" style={tint(hz.tiltZ, 0, 0.15)}>
                    {hz.tiltZ >= 0 ? "+" : ""}
                    {fmtNum(hz.tiltZ, 2)}
                  </td>
                  <td>
                    {hasSkill(hz) ? <Badge kind="good">Skill</Badge> : <Badge kind="neutral">None</Badge>}
                    <div className="muted small">IC {fmtNum(hz.ic, 2)}</div>
                  </td>
                  <td className="r">{fmtPct(hz.in90, 0)}</td>
                  <td className="r">{fmtPct(r.volAnnual, 0)}</td>
                  <td>{favourable(hz) ? <Badge kind="bull">Favourable</Badge> : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {Object.keys(errors).length > 0 && (
          <details className="weights">
            <summary>
              {Object.keys(errors).length} stock(s) could not be screened
            </summary>
            <ul className="small">
              {Object.entries(errors).map(([s, e]) => (
                <li key={s}>
                  <b>{s}</b>: {e}
                </li>
              ))}
            </ul>
            {!running && (
              <button className="link" onClick={run}>
                Run the screen again
              </button>
            )}
          </details>
        )}
        <p className="muted small">
          The screener uses the last 12 years of data per stock (the detail page uses up to 20), so numbers can differ slightly. Not investment
          advice.
        </p>
      </Card>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HORIZON_LABELS } from "@/lib/analyze";
import { crossSectionCheck } from "@/lib/crossSection";
import { fmtNum, fmtP, fmtPct } from "@/lib/format";
import { SCREEN_HORIZONS, type ScreenHorizon, type ScreenRow } from "@/lib/screen";
import { SECTORS, sectorIdOf, type SectorDef } from "@/lib/sectors";
import { isNum } from "@/lib/stats";
import { Badge, Card, Info, Seg } from "@/components/ui";
import { favourable, hasSkill, tint, type IndexState } from "@/components/screen-util";

interface Breadth {
  n: number;
  total: number;
  running: boolean;
  medPUp: number;
  shareUpTilt: number;
  shareAbove50: number;
  nFav: number;
  medM3: number;
  shareNearHigh: number;
}

interface Line {
  sector: SectorDef | null;
  name: string;
  row: ScreenRow | undefined;
  hz: ScreenHorizon | undefined;
  breadth: Breadth | null;
}

type Key = "m1" | "m3" | "m6" | "ytd" | "y1" | "y3a" | "vol" | "dd52" | "pUp" | "expectedRet" | "tiltZ" | "medPUp" | "shareUpTilt" | "nFav";

const median = (xs: number[]) => {
  const s = xs.filter(isNum).sort((a, b) => a - b);
  if (!s.length) return NaN;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function breadthOf(st: IndexState | undefined, h: number): Breadth | null {
  if (!st || (!st.running && !st.total)) return null;
  const rows = Object.values(st.rows);
  const hz = rows.map((r) => r.horizons.find((x) => x.horizon === h)).filter((x): x is ScreenHorizon => !!x);
  const share = (f: (x: ScreenHorizon) => boolean) => (hz.length ? hz.filter(f).length / hz.length : NaN);
  return {
    n: rows.length,
    total: st.total,
    running: st.running,
    medPUp: median(hz.map((x) => x.pUp)),
    shareUpTilt: share((x) => x.tiltZ > 0),
    shareAbove50: share((x) => x.pUp > 0.5),
    nFav: hz.filter(favourable).length,
    medM3: median(rows.map((r) => r.perf?.m3)),
    shareNearHigh: rows.length ? rows.filter((r) => r.perf && r.perf.dd52 > -0.05).length / rows.length : NaN,
  };
}

export default function SectorOverview({
  state,
  states,
  h,
  setH,
  onOpen,
  onScreen,
  onScreenAll,
}: {
  state: IndexState;
  states: Record<string, IndexState>;
  h: number;
  setH: (h: number) => void;
  onOpen: (sectorId: string) => void;
  onScreen: (sectorId: string) => void;
  onScreenAll: () => void;
}) {
  const [sort, setSort] = useState<Key>("pUp");
  const [desc, setDesc] = useState(true);

  const { lines, market } = useMemo(() => {
    const bySector = new Map<string, ScreenRow | undefined>();
    let marketRow: ScreenRow | undefined;
    for (const m of state.members) {
      const sid = sectorIdOf(m.sector);
      if (sid) bySector.set(sid, state.rows[m.symbol]);
      else marketRow = state.rows[m.symbol];
    }
    const mk = (sector: SectorDef | null, row: ScreenRow | undefined): Line => ({
      sector,
      name: sector?.name ?? "S&P 500 (whole market)",
      row,
      hz: row?.horizons.find((x) => x.horizon === h),
      breadth: sector ? breadthOf(states[`sector-${sector.id}`], h) : null,
    });
    return { lines: SECTORS.map((s) => mk(s, bySector.get(s.id))), market: mk(null, marketRow) };
  }, [state, states, h]);

  const value = (l: Line, k: Key): number => {
    switch (k) {
      case "vol":
        return l.row?.volAnnual ?? NaN;
      case "pUp":
      case "expectedRet":
      case "tiltZ":
        return l.hz?.[k] ?? NaN;
      case "medPUp":
      case "shareUpTilt":
      case "nFav":
        return l.breadth && l.breadth.n ? l.breadth[k] : NaN;
      default:
        return l.row?.perf?.[k] ?? NaN;
    }
  };

  const sorted = useMemo(() => {
    const v = (l: Line) => {
      const x = value(l, sort);
      return isNum(x) ? x : desc ? -Infinity : Infinity;
    };
    return [...lines].sort((a, b) => (desc ? v(b) - v(a) : v(a) - v(b)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, sort, desc]);

  const etfRows = lines.map((l) => l.row).filter((r): r is ScreenRow => !!r);
  const check = useMemo(
    () => (state.running || etfRows.length < 8 ? null : crossSectionCheck(etfRows, h, sort === "tiltZ" ? "tilt" : "score", 8)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.running, etfRows.length, h, sort],
  );
  const screened = SECTORS.filter((s) => states[`sector-${s.id}`]?.total).length;
  const anyRunning = SECTORS.some((s) => states[`sector-${s.id}`]?.running);
  const best = [...lines].filter((l) => l.hz).sort((a, b) => b.hz!.pUp - a.hz!.pUp)[0];

  const th = (k: Key, label: React.ReactNode) => (
    <th
      className="r sortable"
      onClick={() => {
        if (sort === k) setDesc(!desc);
        else {
          setSort(k);
          setDesc(true);
        }
      }}
    >
      {label} {sort === k ? (desc ? "▼" : "▲") : ""}
    </th>
  );

  const pct = (x: number | undefined, d = 1) => <>{isNum(x) ? fmtPct(x!, d, true) : "–"}</>;

  const lineRow = (l: Line, i: number | null) => {
    const p = l.row?.perf;
    const b = l.breadth;
    const sym = l.sector?.etf ?? "SPY";
    return (
      <tr key={l.name} className={l.sector ? "" : "ref"}>
        <td className="r muted">{i === null ? "" : i + 1}</td>
        <td>
          {l.sector ? (
            <button className="link tk" onClick={() => onOpen(l.sector!.id)}>
              {l.name}
            </button>
          ) : (
            <b>{l.name}</b>
          )}
          <div className="muted small">
            <Link href={`/?t=${sym}`}>{sym}</Link>
            {l.row ? "" : state.errors[sym] ? " · failed" : " · loading…"}
          </div>
        </td>
        <td className="r" style={tint(p?.m1 ?? NaN, 0, 0.1)}>{pct(p?.m1)}</td>
        <td className="r" style={tint(p?.m3 ?? NaN, 0, 0.15)}>{pct(p?.m3)}</td>
        <td className="r" style={tint(p?.ytd ?? NaN, 0, 0.25)}>{pct(p?.ytd)}</td>
        <td className="r" style={tint(p?.y1 ?? NaN, 0, 0.3)}>{pct(p?.y1)}</td>
        <td className="r">{pct(p?.y3a)}</td>
        <td className="r">{l.row ? fmtPct(l.row.volAnnual, 0) : "–"}</td>
        <td className="r">{pct(p?.dd52, 0)}</td>
        <td className="r sep" style={tint(l.hz?.pUp ?? NaN, 0.55, 0.15)}>
          <b>{l.hz ? fmtPct(l.hz.pUp, 0) : "–"}</b>
          {l.hz && <div className="muted small">usual {fmtPct(l.hz.pUpBaseline, 0)}</div>}
        </td>
        <td className="r" style={tint(l.hz?.expectedRet ?? NaN, 0, 0.1)}>{pct(l.hz?.expectedRet)}</td>
        <td className="r" style={tint(l.hz?.tiltZ ?? NaN, 0, 0.15)}>
          {l.hz ? `${l.hz.tiltZ >= 0 ? "+" : ""}${fmtNum(l.hz.tiltZ, 2)}` : "–"}
        </td>
        <td>
          {l.hz && (hasSkill(l.hz) ? <Badge kind="good">Skill</Badge> : <Badge kind="neutral">None</Badge>)}
          {l.hz && <div className="muted small">IC {fmtNum(l.hz.ic, 2)}</div>}
        </td>
        {l.sector ? (
          b && b.n ? (
            <>
              <td className="r sep" style={tint(b.medPUp, 0.55, 0.15)}>
                {fmtPct(b.medPUp, 0)}
                <div className="muted small">
                  {b.n}
                  {b.running ? ` / ${b.total}` : ""} stocks
                </div>
              </td>
              <td className="r" style={tint(b.shareUpTilt, 0.5, 0.3)}>
                {fmtPct(b.shareUpTilt, 0)}
              </td>
              <td className="r">{b.nFav}</td>
              <td className="r">
                {pct(b.medM3)}
                <div className="muted small">{fmtPct(b.shareNearHigh, 0)} near high</div>
              </td>
            </>
          ) : (
            <td className="sep" colSpan={4}>
              {b ? (
                <span className="muted small">Loading…</span>
              ) : (
                <button className="link" onClick={() => onScreen(l.sector!.id)}>
                  Screen its stocks
                </button>
              )}
            </td>
          )
        ) : (
          <td className="sep" colSpan={4} />
        )}
      </tr>
    );
  };

  return (
    <>
      <div className="callout">
        <b>How to read this.</b> Each sector appears twice. On the left is its sector ETF, analysed like a single stock: past returns and the
        combined forecast for the selected horizon. On the right is its <i>breadth</i>, a summary of the forecasts for the sector&apos;s 100
        largest stocks, which you load per sector or all at once. A sector looks strong when both agree. <Info anchor="sector-overview" />
      </div>

      <div className="toolbar">
        <Seg label="Horizon" options={SCREEN_HORIZONS.map((x) => ({ v: x, l: HORIZON_LABELS[x] }))} value={h} onChange={setH} />
        <button className="btn" onClick={onScreenAll} disabled={anyRunning || screened === SECTORS.length}>
          {screened === SECTORS.length ? "All sectors' stocks screened" : anyRunning ? "Screening sector stocks…" : "Screen the stocks of all 11 sectors"}
        </button>
        <span className="muted small">
          {screened} / {SECTORS.length} sectors&apos; stocks loaded · about 1,100 stocks in total; the first run of the day takes several minutes.
        </span>
      </div>

      {state.running && (
        <div className="progress">
          <div className="bar" style={{ width: `${state.total ? (100 * state.done) / state.total : 0}%` }} />
          <span>
            {state.total ? `Analysing ${state.done} / ${state.total} sector ETFs…` : "Loading…"} Results are cached for 6 hours.
          </span>
        </div>
      )}

      <div className="grid3">
        <div className="stat">
          <div className="stat-l">Highest chance of a rise ({HORIZON_LABELS[h]}) <Info anchor="fan-chart" /></div>
          <div className="stat-v">{best ? best.name : "–"}</div>
          <div className="stat-h">
            {best?.hz ? `${fmtPct(best.hz.pUp, 0)} (usual ${fmtPct(best.hz.pUpBaseline, 0)}), signal tilt ${fmtNum(best.hz.tiltZ, 2)}` : "Loading…"}
          </div>
        </div>
        <div className="stat">
          <div className="stat-l">Sectors with an upward signal tilt <Info anchor="signal-fusion" /></div>
          <div className="stat-v">
            {lines.filter((l) => l.hz && l.hz.tiltZ > 0).length} / {lines.filter((l) => l.hz).length}
          </div>
          <div className="stat-h">today&apos;s signals push the outlook above the sector&apos;s usual drift</div>
        </div>
        <div className="stat">
          <div className="stat-l">Did ranking sectors work in the past? <Info anchor="sector-rotation-check" /></div>
          {check ? (
            <>
              <div className="stat-v">
                {check.rankIcP < 0.05 && check.meanRankIc > 0 ? <Badge kind="good">Yes, some evidence</Badge> : <Badge kind="neutral">No clear evidence</Badge>}
              </div>
              <div className="stat-h">
                Top two sectors beat bottom two by {fmtPct(check.topMinusBottom, 2, true)} per {HORIZON_LABELS[h]} on average · rank IC{" "}
                {fmtNum(check.meanRankIc, 3)}, p {fmtP(check.rankIcP)} · {check.months} months
              </div>
            </>
          ) : (
            <div className="stat-h">{state.running ? "Available when the sector ETFs are loaded." : "Not enough history."}</div>
          )}
        </div>
      </div>

      <Card title={`Sectors at a glance · outlook for the next ${HORIZON_LABELS[h]}`} anchor="sector-overview" sub="Click a sector to rank its 100 largest stocks">
        <div className="scroll">
          <table className="screen">
            <thead>
              <tr className="group">
                <th colSpan={2} />
                <th colSpan={7}>Past performance of the sector ETF</th>
                <th colSpan={4} className="sep">Outlook of the sector ETF</th>
                <th colSpan={4} className="sep">Breadth: 100 largest stocks <Info anchor="sector-breadth" /></th>
              </tr>
              <tr>
                <th className="r">#</th>
                <th>Sector</th>
                {th("m1", "1 mo")}
                {th("m3", "3 mo")}
                {th("ytd", "YTD")}
                {th("y1", "1 yr")}
                {th("y3a", "3 yr p.a.")}
                {th("vol", "Volatility")}
                {th("dd52", <>From high <Info anchor="sector-overview" /></>)}
                {th("pUp", <>Chance of a rise <Info anchor="fan-chart" /></>)}
                {th("expectedRet", "Expected")}
                {th("tiltZ", <>Signal tilt <Info anchor="signal-fusion" /></>)}
                <th>Skill <Info anchor="fan-skill" /></th>
                {th("medPUp", "Median chance")}
                {th("shareUpTilt", "Tilting up")}
                {th("nFav", <>Favourable <Info anchor="favourable-setup" /></>)}
                <th className="r">Median 3 mo</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((l, i) => lineRow(l, i))}
              {lineRow(market, null)}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Sector ETFs: the Select Sector SPDR funds, which hold the S&amp;P 500 members of each sector. Returns include dividends. XLC (2018) and
          XLRE (2015) have shorter histories, so their walk-forward tests rest on fewer years. Not investment advice.
        </p>
      </Card>
    </>
  );
}

// Compact per-stock summary for the index screeners. Runs the same models as the detail page
// (signals, GARCH, HMM, ML, forecast cone) on a shorter window so a whole index fits in a few requests.
import { STOCK_CALENDAR, calendarFor, scaleDays, type MarketCalendar } from "./calendar";
import { buildModels, type Bar } from "./analyze";
import { currentQuarterTrend, nextReport, revision90, type EarningsData } from "./earnings";
import type { FanSnapshot } from "./forecast";
import type { CorporateInput } from "./corporate";
import { PHASE_IDS, type FundamentalsData } from "./fundamentals";

export const SCREEN_HORIZONS = [20, 30, 60, 126];
export const SCREEN_BARS = 252 * 12; // 12 years: enough warm-up for half-year walk-forward tests

export interface ScreenHorizon {
  horizon: number;
  pUp: number;
  pUpBaseline: number;
  medianRet: number; // median price change
  expectedRet: number; // mean price change
  downside: number; // 5th percentile price change
  upside: number; // 95th percentile price change
  riskAdj: number; // expected log return / sd
  tiltZ: number; // signal tilt / sd
  ic: number;
  icP: number;
  in90: number;
  history: FanSnapshot[];
}

export interface ScreenRow {
  symbol: string;
  name: string;
  source: string;
  currency: string;
  lastDate: string;
  lastPrice: number;
  bars: number;
  volAnnual: number;
  regimeTurbulent: number;
  /** Past performance from adjusted closes: total returns over 1, 3, 6, 12 months, year to date,
   *  annualised 3 years, and the current distance from the 52-week high. NaN if too short. */
  perf: ScreenPerf;
  /** Earnings snapshot (EODHD), null when unavailable. */
  earn?: ScreenEarnings | null;
  /** Fundamental metrics and life cycle phase (EODHD), today and at every month end; null when unavailable. */
  fund?: ScreenFund | null;
  horizons: ScreenHorizon[];
}

export interface ScreenFund {
  sector: string | null;
  industry: string | null;
  /** index into PHASE_IDS, null if unclassified */
  phase: number | null;
  /** today's metric values in METRICS order (NaN when missing) */
  now: number[];
  /** month keys (YYYY-MM) of the month-end snapshots */
  m: string[];
  /** per metric: value at each month end */
  x: (number | null)[][];
  /** phase at each month end */
  ph: (number | null)[];
  /** realised log return over the next h trading days from each month end, per screener horizon */
  fwd: Record<number, (number | null)[]>;
  /** false when statements and price are in different currencies (valuation skipped) */
  priced: boolean;
}

export interface ScreenEarnings {
  next: string | null;
  lastDate: string | null;
  lastSurprisePct: number | null;
  rev90: number | null;
  /** whether the earnings signals entered the forecast */
  used: boolean;
}

export interface ScreenPerf {
  m1: number;
  m3: number;
  m6: number;
  y1: number;
  ytd: number;
  y3a: number;
  dd52: number;
}

export function screenPerf(bars: Bar[], cal: MarketCalendar = STOCK_CALENDAR): ScreenPerf {
  const p = bars.map((b) => b.adjClose);
  const n = p.length;
  const last = p[n - 1];
  const back = (k: number) => (n > k ? last / p[n - 1 - k] - 1 : NaN);
  const year = bars[n - 1].date.slice(0, 4);
  let y0 = n - 1;
  while (y0 > 0 && bars[y0 - 1].date.slice(0, 4) === year) y0--;
  const ytd = y0 > 0 ? last / p[y0 - 1] - 1 : NaN;
  const yr = cal.year;
  const hi52 = Math.max(...p.slice(Math.max(0, n - yr)));
  return {
    m1: back(scaleDays(cal, 21)),
    m3: back(scaleDays(cal, 63)),
    m6: back(scaleDays(cal, 126)),
    y1: back(yr),
    ytd,
    y3a: n > 3 * yr ? (last / p[n - 1 - 3 * yr]) ** (1 / 3) - 1 : NaN,
    dd52: last / hi52 - 1,
  };
}

export function screenStock(
  symbol: string,
  name: string,
  source: string,
  bars: Bar[],
  currency = "USD",
  earnings: EarningsData | null = null,
  fundamentals: FundamentalsData | null = null,
  corporate: CorporateInput | null = null,
): ScreenRow {
  // crypto runs on calendar days; its horizons are reported under the matching stock horizon keys
  // (28 days → the "4 weeks" column keyed 20, and so on) so tables line up by calendar time
  const cal = calendarFor(symbol);
  const m = buildModels(bars, { calendar: cal, maxBars: (SCREEN_BARS / STOCK_CALENDAR.year) * cal.year, earnings, fundamentals, corporate, currency });
  const key = (h: number) => STOCK_CALENDAR.horizons[cal.horizons.indexOf(h)];
  const asOf = bars[bars.length - 1].date;
  const lastRep = earnings?.reports.filter((r) => r.actual !== null).at(-1) ?? null;
  const live = earnings ? currentQuarterTrend(earnings, asOf) : null;
  const earn: ScreenEarnings | null = earnings
    ? {
        next: nextReport(earnings, asOf)?.reportDate ?? null,
        lastDate: lastRep?.reportDate ?? null,
        lastSurprisePct: lastRep?.surprisePct ?? null,
        rev90: live ? revision90(live) : null,
        used: m.signals.some((x) => x.family === "Earnings & analysts"),
      }
    : null;
  const last = m.fan.lastPrice;
  return {
    symbol,
    name,
    source,
    currency,
    lastDate: m.fan.lastDate,
    lastPrice: last,
    bars: m.prices.length,
    volAnnual: m.garch.currentVolAnnual,
    regimeTurbulent: m.hmm.currentTurbulent,
    perf: screenPerf(bars, cal),
    earn,
    fund: screenFund(m),
    horizons: m.fan.horizons
      .filter((h) => SCREEN_HORIZONS.includes(key(h.horizon)))
      .map((h) => ({
        horizon: key(h.horizon),
        pUp: h.pUp,
        pUpBaseline: h.pUpBaseline,
        medianRet: h.p50 / last - 1,
        expectedRet: h.expected / last - 1,
        downside: h.p05 / last - 1,
        upside: h.p95 / last - 1,
        riskAdj: h.drift / h.sd,
        tiltZ: (h.drift - h.baselineDrift) / h.sd,
        ic: h.skill.ic,
        icP: h.skill.icPValue,
        in90: h.calibration.in90,
        history: h.history.map((x) => ({ d: x.d, score: r4(x.score), tilt: r4(x.tilt), real: x.real === null ? null : r4(x.real) })),
      })),
  };
}

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

function screenFund(m: ReturnType<typeof buildModels>): ScreenFund | null {
  const f = m.fundamentals;
  if (!f || !f.series.latest) return null;
  const { history, latest, priced } = f.series;
  const pos = new Map(m.dates.map((d, i) => [d, i]));
  const n = m.prices.length;
  const fwd: Record<number, (number | null)[]> = {};
  for (const h of SCREEN_HORIZONS)
    fwd[h] = history.map(({ d }) => {
      const t = pos.get(d)!;
      return t + h < n ? Math.log(m.prices[t + h] / m.prices[t]) : null;
    });
  const nm = latest.x.length;
  return {
    sector: f.data.sector,
    industry: f.data.industry,
    phase: latest.phase ? PHASE_IDS.indexOf(latest.phase) : null,
    now: latest.x,
    m: history.map((x) => x.d.slice(0, 7)),
    x: Array.from({ length: nm }, (_, k) => history.map((x) => (Number.isFinite(x.snap.x[k]) ? x.snap.x[k] : null))),
    ph: history.map((x) => (x.snap.phase ? PHASE_IDS.indexOf(x.snap.phase) : null)),
    fwd,
    priced,
  };
}

const kn = (x: number | null) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 1000));
const un = (x: number | null) => (x === null ? null : x / 1000);

function compactFund(f: ScreenFund | null | undefined): ScreenFund | null {
  if (!f) return null;
  return {
    ...f,
    now: f.now.map((v) => kn(v) as number),
    x: f.x.map((col) => col.map(kn)),
    fwd: Object.fromEntries(Object.entries(f.fwd).map(([h, col]) => [h, col.map(kn)])),
  };
}

function expandFund(f: ScreenFund | null | undefined): ScreenFund | null {
  if (!f) return null;
  return {
    ...f,
    now: f.now.map((v) => (v === null || v === undefined ? NaN : v / 1000)),
    x: f.x.map((col) => col.map(un)),
    fwd: Object.fromEntries(Object.entries(f.fwd).map(([h, col]) => [h, col.map(un)])),
  };
}

// ---- Compact wire format ----
// The month-end history makes up most of a row (≈150 months × 4 horizons). For a 500-stock index the
// plain JSON would be ~15 MB, so the API sends shared dates plus integer arrays (value × 1000).

export interface CompactHorizon extends Omit<ScreenHorizon, "history"> {
  /** index into CompactRow.d of the first snapshot */
  o: number;
  s: (number | null)[];
  t: (number | null)[];
  r: (number | null)[];
}

export interface CompactRow extends Omit<ScreenRow, "horizons"> {
  d: string[];
  horizons: CompactHorizon[];
}

const k = (x: number) => (Number.isFinite(x) ? Math.round(x * 1000) : 0);
const r3 = (x: number) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);

export function compactRow(row: ScreenRow): CompactRow {
  const dates = [...new Set(row.horizons.flatMap((h) => h.history.map((x) => x.d)))].sort();
  const pos = new Map(dates.map((d, i) => [d, i]));
  return {
    ...row,
    d: dates,
    horizons: row.horizons.map(({ history, ...h }) => {
      const o = history.length ? pos.get(history[0].d)! : 0;
      // history is contiguous month-ends; fill any gap with nulls so indices stay aligned
      const n = history.length ? pos.get(history[history.length - 1].d)! - o + 1 : 0;
      const s: (number | null)[] = new Array(n).fill(null);
      const t: (number | null)[] = new Array(n).fill(null);
      const r: (number | null)[] = new Array(n).fill(null);
      for (const x of history) {
        const i = pos.get(x.d)! - o;
        s[i] = k(x.score);
        t[i] = k(x.tilt);
        r[i] = x.real === null ? null : k(x.real);
      }
      const out = { ...h, o, s, t, r };
      for (const key of ["pUp", "pUpBaseline", "medianRet", "expectedRet", "downside", "upside", "riskAdj", "tiltZ", "ic", "icP", "in90"] as const) {
        out[key] = key === "icP" ? Number(h.icP.toPrecision(3)) : r4(h[key]);
      }
      return out;
    }),
    lastPrice: r3(row.lastPrice),
    volAnnual: r4(row.volAnnual),
    regimeTurbulent: r3(row.regimeTurbulent),
    perf: Object.fromEntries(Object.entries(row.perf).map(([key, v]) => [key, Number.isFinite(v) ? r4(v) : null])) as unknown as ScreenPerf,
    fund: compactFund(row.fund),
  };
}

export function expandRow(c: CompactRow): ScreenRow {
  const { d, horizons, ...rest } = c;
  return {
    ...rest,
    currency: rest.currency || "USD",
    fund: expandFund(rest.fund),
    perf: Object.fromEntries(Object.entries(rest.perf ?? {}).map(([key, v]) => [key, v === null ? NaN : v])) as unknown as ScreenPerf,
    horizons: horizons.map(({ o, s, t, r, ...h }) => ({
      ...h,
      history: s.flatMap((si, i) =>
        si === null || t[i] === null ? [] : [{ d: d[o + i], score: si / 1000, tilt: t[i]! / 1000, real: r[i] === null ? null : r[i]! / 1000 }],
      ),
    })),
  };
}

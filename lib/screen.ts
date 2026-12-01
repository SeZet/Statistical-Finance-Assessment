// Compact per-stock summary for the Nasdaq-100 screener. Runs the same models as the detail page
// (signals, GARCH, HMM, ML, forecast cone) on a shorter window so a whole index fits in a few requests.
import { buildModels, type Bar } from "./analyze";
import type { FanSnapshot } from "./forecast";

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
  lastDate: string;
  lastPrice: number;
  bars: number;
  volAnnual: number;
  regimeTurbulent: number;
  horizons: ScreenHorizon[];
}

export function screenStock(symbol: string, name: string, source: string, bars: Bar[]): ScreenRow {
  const m = buildModels(bars, { maxBars: SCREEN_BARS });
  const last = m.fan.lastPrice;
  return {
    symbol,
    name,
    source,
    lastDate: m.fan.lastDate,
    lastPrice: last,
    bars: m.prices.length,
    volAnnual: m.garch.currentVolAnnual,
    regimeTurbulent: m.hmm.currentTurbulent,
    horizons: m.fan.horizons
      .filter((h) => SCREEN_HORIZONS.includes(h.horizon))
      .map((h) => ({
        horizon: h.horizon,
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

// Small, pure calculations behind the interactive examples on the Learn page.

import { TRADING_DAYS, benjaminiHochberg, rng, twoSidedP } from "@/lib/stats";

/** k zero-drift random walks of n trading days, each starting at 100. */
export function randomWalks(seed: number, k = 6, n = TRADING_DAYS, annualVol = 0.3): number[][] {
  const r = rng(seed);
  const d = annualVol / Math.sqrt(TRADING_DAYS);
  return Array.from({ length: k }, () => {
    const p = [100];
    // log returns with mean −σ²/2 so the expected price stays at 100
    for (let i = 1; i <= n; i++) p.push(p[i - 1] * Math.exp(d * r.normal() - (d * d) / 2));
    return p;
  });
}

export interface MultipleTestResult {
  /** two-sided p-value of each fake signal, in test order */
  p: number[];
  /** BH q-value of each fake signal */
  q: number[];
  /** count with p < 0.05 */
  nRaw: number;
  /** count with q < 0.05 */
  nBH: number;
}

/**
 * Tests m signals that are pure coin flips against one stock's random daily returns: does the stock do better on
 * "signal on" days than on "signal off" days? None of them can work, yet about 5% pass p < 0.05.
 */
export function multipleTests(seed: number, m: number, n = 500): MultipleTestResult {
  const r = rng(seed);
  const ret = Array.from({ length: n }, () => r.normal());
  const p: number[] = [];
  for (let j = 0; j < m; j++) {
    let s1 = 0, s0 = 0, n1 = 0, n0 = 0;
    for (let i = 0; i < n; i++) {
      if (r.uniform() < 0.5) { s1 += ret[i]; n1++; } else { s0 += ret[i]; n0++; }
    }
    if (n1 < 2 || n0 < 2) { p.push(1); continue; }
    // returns have unit variance by construction
    const z = (s1 / n1 - s0 / n0) / Math.sqrt(1 / n1 + 1 / n0);
    p.push(twoSidedP(z));
  }
  const q = benjaminiHochberg(p);
  return { p, q, nRaw: p.filter((x) => x < 0.05).length, nBH: q.filter((x) => x < 0.05).length };
}

/** Volatility of an equal-weight portfolio of n stocks that each have volatility sigma and pairwise correlation rho. */
export const portfolioVol = (sigma: number, rho: number, n: number) => sigma * Math.sqrt(rho + (1 - rho) / Math.max(1, n));

/** Price range after `days` trading days for a given annual volatility, ±z standard deviations (no drift). */
export function priceRange(price: number, annualVol: number, days: number, z: number): [number, number] {
  const s = annualVol * Math.sqrt(days / TRADING_DAYS);
  return [price * Math.exp(-z * s), price * Math.exp(z * s)];
}

/** Gain needed to get back to the start after a loss: −50% needs +100%. */
export const recoveryGain = (loss: number) => (loss >= 1 ? Infinity : loss / (1 - loss));

export interface SurvivorshipDemo {
  /** average path (start = 100) of every stock, and of the stocks still "in the index" at the end */
  allPath: number[];
  survivorPath: number[];
  /** annualised average return of all stocks and of the survivors */
  allCagr: number;
  survivorCagr: number;
  survivors: number;
  total: number;
}

/**
 * n stocks with the same zero expected return and 35% volatility, followed for `years` years. A stock is
 * dropped from the "index" as soon as it falls below `dropBelow` of its start (like a company that shrinks
 * out of the S&P 500). A backtest on today's members only sees the survivors.
 */
export function survivorshipDemo(seed: number, years = 10, dropBelow = 0.5, n = 200, annualVol = 0.35): SurvivorshipDemo {
  const r = rng(seed);
  const steps = years * 12;
  const d = annualVol / Math.sqrt(12);
  const paths: number[][] = [];
  const alive: boolean[] = [];
  for (let k = 0; k < n; k++) {
    const p = [100];
    let ok = true;
    for (let i = 1; i <= steps; i++) {
      p.push(p[i - 1] * Math.exp(d * r.normal() - (d * d) / 2));
      if (p[i] < 100 * dropBelow) ok = false;
    }
    paths.push(p);
    alive.push(ok);
  }
  const avg = (ps: number[][]) => Array.from({ length: steps + 1 }, (_, i) => ps.reduce((s, p) => s + p[i], 0) / Math.max(1, ps.length));
  const allPath = avg(paths);
  const surv = paths.filter((_, k) => alive[k]);
  const survivorPath = avg(surv);
  const cagr = (p: number[]) => (p[p.length - 1] / 100) ** (1 / years) - 1;
  return { allPath, survivorPath, allCagr: cagr(allPath), survivorCagr: cagr(survivorPath), survivors: surv.length, total: n };
}

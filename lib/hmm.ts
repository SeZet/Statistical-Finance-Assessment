// Two-state Gaussian Hidden Markov Model on daily log returns, fitted by Baum–Welch (EM).
// State 0 = "Calm" (lower volatility), state 1 = "Turbulent" (higher volatility).
import { TRADING_DAYS, isNum, mean, std } from "./stats";

export interface HmmParams {
  pi: [number, number];
  A: [[number, number], [number, number]]; // A[i][j] = P(next = j | now = i)
  mu: [number, number];
  sigma: [number, number];
}

const SQ2PI = Math.sqrt(2 * Math.PI);
const dens = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * SQ2PI);

export function initHmm(x: number[]): HmmParams {
  const m = mean(x);
  const s = std(x);
  return {
    pi: [0.5, 0.5],
    A: [
      [0.98, 0.02],
      [0.04, 0.96],
    ],
    mu: [m * 1.2, m * 0.5],
    sigma: [s * 0.7, s * 1.6],
  };
}

function forwardBackward(x: number[], P: HmmParams) {
  const n = x.length;
  const alpha: [number, number][] = new Array(n);
  const c = new Array(n);
  let a0 = P.pi[0] * dens(x[0], P.mu[0], P.sigma[0]);
  let a1 = P.pi[1] * dens(x[0], P.mu[1], P.sigma[1]);
  c[0] = a0 + a1 || 1e-300;
  alpha[0] = [a0 / c[0], a1 / c[0]];
  for (let t = 1; t < n; t++) {
    const [p0, p1] = alpha[t - 1];
    a0 = (p0 * P.A[0][0] + p1 * P.A[1][0]) * dens(x[t], P.mu[0], P.sigma[0]);
    a1 = (p0 * P.A[0][1] + p1 * P.A[1][1]) * dens(x[t], P.mu[1], P.sigma[1]);
    c[t] = a0 + a1 || 1e-300;
    alpha[t] = [a0 / c[t], a1 / c[t]];
  }
  const beta: [number, number][] = new Array(n);
  beta[n - 1] = [1, 1];
  for (let t = n - 2; t >= 0; t--) {
    const b0n = dens(x[t + 1], P.mu[0], P.sigma[0]) * beta[t + 1][0];
    const b1n = dens(x[t + 1], P.mu[1], P.sigma[1]) * beta[t + 1][1];
    beta[t] = [(P.A[0][0] * b0n + P.A[0][1] * b1n) / c[t + 1], (P.A[1][0] * b0n + P.A[1][1] * b1n) / c[t + 1]];
  }
  const logLik = c.reduce((s, v) => s + Math.log(v), 0);
  return { alpha, beta, c, logLik };
}

export function fitHmm(xRaw: number[], init?: HmmParams, iters = 60): { params: HmmParams; logLik: number } {
  const x = xRaw.filter(isNum);
  let P = init ? structuredClone(init) : initHmm(x);
  let prevLL = -Infinity;
  let ll = -Infinity;
  const n = x.length;
  for (let it = 0; it < iters; it++) {
    const { alpha, beta, c, logLik } = forwardBackward(x, P);
    ll = logLik;
    const gamma = alpha.map((a, t) => {
      const g0 = a[0] * beta[t][0];
      const g1 = a[1] * beta[t][1];
      const s = g0 + g1;
      return [g0 / s, g1 / s];
    });
    const xi = [
      [0, 0],
      [0, 0],
    ];
    for (let t = 0; t < n - 1; t++) {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++)
          xi[i][j] +=
            (alpha[t][i] * P.A[i][j] * dens(x[t + 1], P.mu[j], P.sigma[j]) * beta[t + 1][j]) / c[t + 1];
    }
    const next: HmmParams = structuredClone(P);
    next.pi = [gamma[0][0], gamma[0][1]];
    for (let i = 0; i < 2; i++) {
      const row = xi[i][0] + xi[i][1];
      next.A[i] = [xi[i][0] / row, xi[i][1] / row] as [number, number];
      let g = 0;
      let gx = 0;
      for (let t = 0; t < n; t++) {
        g += gamma[t][i];
        gx += gamma[t][i] * x[t];
      }
      const m = gx / g;
      let gv = 0;
      for (let t = 0; t < n; t++) gv += gamma[t][i] * (x[t] - m) ** 2;
      next.mu[i] = m;
      next.sigma[i] = Math.max(Math.sqrt(gv / g), 1e-4);
    }
    P = next;
    if (Math.abs(ll - prevLL) < 1e-6 * Math.abs(ll)) break;
    prevLL = ll;
  }
  // order states so that state 0 has the lower volatility
  if (P.sigma[0] > P.sigma[1]) {
    P = {
      pi: [P.pi[1], P.pi[0]],
      A: [
        [P.A[1][1], P.A[1][0]],
        [P.A[0][1], P.A[0][0]],
      ],
      mu: [P.mu[1], P.mu[0]],
      sigma: [P.sigma[1], P.sigma[0]],
    };
  }
  return { params: P, logLik: ll };
}

/** One filtering step: P(state_t | data up to t) from P(state_{t-1} | data up to t-1). */
export function filterStep(prev: [number, number], x: number, P: HmmParams): [number, number] {
  const a0 = (prev[0] * P.A[0][0] + prev[1] * P.A[1][0]) * dens(x, P.mu[0], P.sigma[0]);
  const a1 = (prev[0] * P.A[0][1] + prev[1] * P.A[1][1]) * dens(x, P.mu[1], P.sigma[1]);
  const s = a0 + a1;
  return s > 0 ? [a0 / s, a1 / s] : prev;
}

export interface HmmResult {
  params: HmmParams;
  smoothedTurbulent: number[]; // full-sample (uses future data; for description only), aligned to prices
  filteredTurbulent: number[]; // full-sample params, filtered (no future data in the state inference)
  walkForwardTurbulent: number[]; // fully out-of-sample: params re-estimated with past data only
  currentTurbulent: number;
  expectedDuration: [number, number];
  stateStats: { label: string; annReturn: number; annVol: number; share: number }[];
  forecastTurbulent: Record<number, number>; // P(turbulent) h days ahead
}

export function analyzeHmm(p: number[], horizons: number[], { refit = 126, minTrain = 750, window = 2500, year = TRADING_DAYS } = {}): HmmResult {
  const r = p.map((v, i) => (i === 0 ? NaN : Math.log(v / p[i - 1])));
  const x = r.slice(1);
  const { params } = fitHmm(x.slice(-window));
  const { alpha, beta } = forwardBackward(x, params);
  const smoothed = [NaN, ...alpha.map((a, t) => (a[1] * beta[t][1]) / (a[0] * beta[t][0] + a[1] * beta[t][1]))];
  const filtered = [NaN, ...alpha.map((a) => a[1])];

  const wf = new Array(p.length).fill(NaN);
  let pars: HmmParams | null = null;
  let state: [number, number] = [0.5, 0.5];
  for (let t = 1; t < p.length; t++) {
    if (t >= minTrain && (pars === null || (t - minTrain) % refit === 0)) {
      pars = fitHmm(r.slice(Math.max(1, t - window + 1), t + 1), pars ?? undefined, pars ? 25 : 60).params;
    }
    if (pars) {
      state = filterStep(state, r[t], pars);
      wf[t] = state[1];
    }
  }

  const cur = filtered[filtered.length - 1];
  const forecastTurbulent: Record<number, number> = {};
  for (const h of horizons) {
    let s: [number, number] = [1 - cur, cur];
    for (let k = 0; k < h; k++)
      s = [s[0] * params.A[0][0] + s[1] * params.A[1][0], s[0] * params.A[0][1] + s[1] * params.A[1][1]];
    forecastTurbulent[h] = s[1];
  }

  const stateStats = [0, 1].map((k) => {
    const xs = x.filter((_, t) => (k === 1 ? smoothed[t + 1] > 0.5 : smoothed[t + 1] <= 0.5));
    return {
      label: k === 0 ? "Calm" : "Turbulent",
      annReturn: mean(xs) * year,
      annVol: std(xs) * Math.sqrt(year),
      share: xs.length / x.length,
    };
  });

  return {
    params,
    smoothedTurbulent: smoothed,
    filteredTurbulent: filtered,
    walkForwardTurbulent: wf,
    currentTurbulent: cur,
    expectedDuration: [1 / (1 - params.A[0][0]), 1 / (1 - params.A[1][1])],
    stateStats,
    forecastTurbulent,
  };
}

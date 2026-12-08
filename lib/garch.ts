// GARCH(1,1) volatility model fitted by Gaussian maximum likelihood.
//   r_t = mu + e_t,   e_t = sigma_t * z_t
//   sigma_t^2 = omega + alpha * e_{t-1}^2 + beta * sigma_{t-1}^2
import { TRADING_DAYS, isNum, mean, nelderMead, variance } from "./stats";

export interface GarchParams {
  mu: number; // daily mean return (in %)
  omega: number;
  alpha: number;
  beta: number;
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));

function unpack(theta: number[], mu: number): GarchParams {
  const persistence = 0.9995 * sigmoid(theta[1]);
  const share = sigmoid(theta[2]);
  return { mu, omega: Math.exp(theta[0]), alpha: persistence * share, beta: persistence * (1 - share) };
}

/** Negative log-likelihood. Returns are in percent (×100) for numerical stability. */
function negLogLik(r: number[], p: GarchParams, v0: number): number {
  let s2 = v0;
  let ll = 0;
  for (let i = 0; i < r.length; i++) {
    const e = r[i] - p.mu;
    if (i > 0) {
      const ePrev = r[i - 1] - p.mu;
      s2 = p.omega + p.alpha * ePrev * ePrev + p.beta * s2;
    }
    if (!(s2 > 0)) return 1e12;
    ll += Math.log(s2) + (e * e) / s2;
  }
  return 0.5 * ll;
}

/** Fit GARCH(1,1) to daily simple returns (decimals). Optionally warm-start from previous params. */
export function fitGarch(returnsDec: number[], warm?: GarchParams): GarchParams {
  const r = returnsDec.filter(isNum).map((x) => x * 100);
  const mu = mean(r);
  const v = variance(r);
  const start = warm
    ? [Math.log(warm.omega), logit(Math.min(0.9994, (warm.alpha + warm.beta) / 0.9995)), logit(warm.alpha / (warm.alpha + warm.beta))]
    : [Math.log(v * 0.05), logit(0.95 / 0.9995), logit(0.08 / 0.95)];
  const { x } = nelderMead((th) => negLogLik(r, unpack(th, mu), v), start, {
    maxIter: warm ? 150 : 400,
    step: warm ? 0.2 : 0.6,
  });
  return unpack(x, mu);
}

/** Conditional variance path (percent² units) for returns given params; element t = variance for day t. */
export function conditionalVariance(returnsDec: number[], p: GarchParams): number[] {
  const r = returnsDec.map((x) => (isNum(x) ? x * 100 : p.mu));
  const v0 = variance(r.slice(0, Math.min(r.length, 250)));
  const out = new Array(r.length).fill(NaN);
  let s2 = v0;
  for (let i = 0; i < r.length; i++) {
    if (i > 0) s2 = p.omega + p.alpha * (r[i - 1] - p.mu) ** 2 + p.beta * s2;
    out[i] = s2;
  }
  return out;
}

export const longRunVariance = (p: GarchParams) => p.omega / Math.max(1e-9, 1 - p.alpha - p.beta);

/** Sum of the next h daily variances given tomorrow's variance (percent²). */
export function horizonVariance(nextVar: number, p: GarchParams, h: number): number {
  const vl = longRunVariance(p);
  const phi = p.alpha + p.beta;
  let s = 0;
  for (let k = 0; k < h; k++) s += vl + Math.pow(phi, k) * (nextVar - vl);
  return s;
}

export const halfLife = (p: GarchParams) => Math.log(0.5) / Math.log(p.alpha + p.beta);

export interface GarchCoverage {
  horizon: number;
  n: number;
  within1Sigma: number;
  within2Sigma: number;
  naiveWithin1Sigma: number;
  naiveWithin2Sigma: number;
  corrForecastRealised: number;
}

export interface GarchResult {
  params: GarchParams;
  persistence: number;
  halfLifeDays: number;
  longRunVolAnnual: number;
  currentVolAnnual: number;
  volPercentile: number; // where today's conditional vol sits vs its own history (0..1)
  forecasts: { horizon: number; volPct: number; low68: number; high68: number; low95: number; high95: number }[];
  condVolAnnual: number[]; // aligned to prices
  walkForwardVolDaily: number[]; // out-of-sample one-step daily vol (decimal), aligned to prices
  coverage: GarchCoverage[];
  /** Out-of-sample h-day log-return sd forecast made at each date (decimal), per horizon. */
  walkForwardHorizonSd: Record<number, number[]>;
  /** Today's forecast sd of the cumulative log return k days ahead, k = 0..max horizon. */
  currentSdByDay: number[];
}

/**
 * Full GARCH analysis on prices. `r[t]` is the return from t-1 to t.
 * Walk-forward: parameters are re-estimated every `refit` days using only past data.
 */
export function analyzeGarch(
  p: number[],
  horizons: number[],
  { refit = 63, window = 1500, minTrain = 500, year = TRADING_DAYS }: { refit?: number; window?: number; minTrain?: number; year?: number } = {},
): GarchResult {
  const r = p.map((v, i) => (i === 0 ? NaN : v / p[i - 1] - 1));
  const fitR = r.slice(Math.max(1, r.length - window));
  const params = fitGarch(fitR);
  const cv = conditionalVariance(r.map((x, i) => (i === 0 ? 0 : x)), params);
  const last = r.length - 1;
  const nextVar = params.omega + params.alpha * (r[last] * 100 - params.mu) ** 2 + params.beta * cv[last];
  const condVolAnnual = cv.map((v) => (Math.sqrt(v) / 100) * Math.sqrt(year));
  const sortedVols = [...condVolAnnual.slice(1)].sort((a, b) => a - b);
  const cur = Math.sqrt(nextVar) / 100 * Math.sqrt(year);
  const pct = sortedVols.findIndex((v) => v >= cur);
  const lastPrice = p[last];

  const forecasts = horizons.map((h) => {
    const sd = Math.sqrt(horizonVariance(nextVar, params, h)) / 100;
    const drift = (params.mu / 100) * h;
    return {
      horizon: h,
      volPct: sd,
      low68: lastPrice * Math.exp(drift - sd),
      high68: lastPrice * Math.exp(drift + sd),
      low95: lastPrice * Math.exp(drift - 1.96 * sd),
      high95: lastPrice * Math.exp(drift + 1.96 * sd),
    };
  });

  // ---- walk-forward out-of-sample variance forecasts ----
  const wfNext = new Array(p.length).fill(NaN); // forecast of variance for day t+1 made at close t (percent²)
  const wfParams: (GarchParams | null)[] = new Array(p.length).fill(null);
  let cur2 = NaN;
  let pars: GarchParams | null = null;
  for (let t = 1; t < p.length; t++) {
    if (t >= minTrain && (pars === null || (t - minTrain) % refit === 0)) {
      pars = fitGarch(r.slice(Math.max(1, t - window + 1), t + 1), pars ?? undefined);
      if (!isNum(cur2)) cur2 = variance(r.slice(Math.max(1, t - 250), t + 1).map((x) => x * 100));
    }
    if (pars && isNum(cur2)) {
      cur2 = pars.omega + pars.alpha * (r[t] * 100 - pars.mu) ** 2 + pars.beta * cur2;
      wfNext[t] = cur2;
      wfParams[t] = pars;
    }
  }
  const walkForwardVolDaily = wfNext.map((v) => (isNum(v) ? Math.sqrt(v) / 100 : NaN));

  const coverage = horizons.map((h) => {
    let n = 0;
    let w1 = 0;
    let w2 = 0;
    let nw1 = 0;
    let nw2 = 0;
    const f: number[] = [];
    const real: number[] = [];
    for (let t = minTrain + 60; t + h < p.length; t += h) {
      const pr = wfParams[t];
      if (!pr || !isNum(wfNext[t])) continue;
      const sd = Math.sqrt(horizonVariance(wfNext[t], pr, h)) / 100;
      const move = Math.log(p[t + h] / p[t]);
      const naiveSd =
        Math.sqrt(variance(r.slice(t - 59, t + 1).map((x) => Math.log(1 + x))) * h);
      n++;
      if (Math.abs(move) <= sd) w1++;
      if (Math.abs(move) <= 1.96 * sd) w2++;
      if (Math.abs(move) <= naiveSd) nw1++;
      if (Math.abs(move) <= 1.96 * naiveSd) nw2++;
      f.push(sd);
      real.push(Math.abs(move));
    }
    return {
      horizon: h,
      n,
      within1Sigma: w1 / n,
      within2Sigma: w2 / n,
      naiveWithin1Sigma: nw1 / n,
      naiveWithin2Sigma: nw2 / n,
      corrForecastRealised: pearson(f, real),
    };
  });

  const walkForwardHorizonSd: Record<number, number[]> = {};
  for (const h of horizons) {
    walkForwardHorizonSd[h] = wfNext.map((v, t) => {
      const pr = wfParams[t];
      return pr && isNum(v) ? Math.sqrt(horizonVariance(v, pr, h)) / 100 : NaN;
    });
  }
  const maxH = Math.max(...horizons);
  const currentSdByDay = Array.from({ length: maxH + 1 }, (_, k) => Math.sqrt(horizonVariance(nextVar, params, k)) / 100);

  return {
    walkForwardHorizonSd,
    currentSdByDay,
    params,
    persistence: params.alpha + params.beta,
    halfLifeDays: halfLife(params),
    longRunVolAnnual: (Math.sqrt(longRunVariance(params)) / 100) * Math.sqrt(year),
    currentVolAnnual: cur,
    volPercentile: pct < 0 ? 1 : pct / sortedVols.length,
    forecasts,
    condVolAnnual,
    walkForwardVolDaily,
    coverage,
  };
}

function pearson(a: number[], b: number[]): number {
  const ma = mean(a);
  const mb = mean(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}

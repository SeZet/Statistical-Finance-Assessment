// Forecast cone ("fan chart"): fuses every signal into one expected return per horizon and wraps it
// in fat-tailed uncertainty bands.
//
// 1. Fusion (stacking): a heavily shrunk ridge regression learns how to combine the signals' walk-forward
//    forecasts into an expected excess log return over the stock's usual return. Refitted quarterly on past
//    data only. With no useful signals it collapses to the stock's usual drift.
// 2. Spread (filtered historical simulation): GARCH gives the h-day volatility; the shape of the bands
//    comes from the empirical distribution of past standardised forecast errors, so fat tails and
//    up/down asymmetry are preserved.
// 3. Calibration: the same procedure run walk-forward tells how often the 50% / 90% bands really
//    contained the outcome.
import { expandingKnownMean } from "./backtest";
import type { Models } from "./analyze";
import { isNum, mean, quantileSorted, solve, std, twoSidedP } from "./stats";

export const FAN_QUANTILES = [0.05, 0.25, 0.5, 0.75, 0.95] as const;

export interface FanPoint {
  k: number; // trading days ahead (0 = today)
  date: string;
  p05: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  baseline50: number; // median without any signal tilt
}

export interface FanCalibration {
  n: number;
  nEff: number;
  in50: number; // share inside the 50% band (target 0.50)
  in90: number; // share inside the 90% band (target 0.90)
  below: number; // share below the 90% band (target 0.05)
  above: number; // share above the 90% band (target 0.05)
}

export interface FanSkill {
  n: number;
  ic: number; // correlation of predicted vs realised excess return
  icPValue: number;
  hitRate: number; // sign(predicted excess) == sign(realised excess)
}

export interface FanHorizon {
  horizon: number;
  date: string;
  drift: number; // expected log return incl. signal tilt
  baselineDrift: number; // usual log return over h days
  sd: number; // GARCH h-day log-return sd
  p05: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  expected: number; // mean price
  pUp: number;
  pUpBaseline: number;
  calibration: FanCalibration;
  skill: FanSkill;
  weights: { signal: string; weight: number }[];
  /** Month-end walk-forward snapshots, used for the screener's cross-sectional check. */
  history: FanSnapshot[];
}

export interface FanSnapshot {
  d: string; // month-end date
  score: number; // walk-forward expected log return / sd (risk-adjusted outlook)
  tilt: number; // walk-forward signal tilt / sd
  real: number | null; // realised h-day log return (null if not yet known)
}

export interface FanResult {
  lastDate: string;
  lastPrice: number;
  points: FanPoint[];
  horizons: FanHorizon[];
}

const REFIT = 63;
const Q_REFIT = 21;
const MIN_TRAIN = 252;
const MIN_Z = 150;
const BLEND_K = 40;
/** A signal joins the fusion only after this many training rows with a real (non-missing) value. */
export const MIN_FEATURE_OBS = 252;
/** The fused tilt may move the forecast by at most this many h-day standard deviations. */
export const MAX_TILT_SD = 1;

/** Next n weekday dates after `from` (exchange holidays are ignored), or every calendar day for 7-day markets. */
export function futureTradingDates(from: string, n: number, weekdays: 5 | 7 = 5): string[] {
  const d = new Date(from + "T00:00:00Z");
  const out: string[] = [];
  while (out.length < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (weekdays === 7 || (wd !== 0 && wd !== 6)) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

interface Ridge {
  beta: number[];
  mu: number[];
  sd: number[];
}

/**
 * Running sums for a ridge regression without intercept on standardised features
 * (y is already centred by the baseline). Rows are added as their outcomes become known.
 */
class RidgeAccumulator {
  n = 0;
  sy = 0;
  /** rows with a real value, per feature */
  known: number[];
  s: number[];
  sxy: number[];
  q: number[][];
  constructor(private k: number) {
    this.known = new Array(k).fill(0);
    this.s = new Array(k).fill(0);
    this.sxy = new Array(k).fill(0);
    this.q = Array.from({ length: k }, () => new Array(k).fill(0));
  }
  add(x: number[], y: number, known?: boolean[]) {
    this.n++;
    this.sy += y;
    for (let i = 0; i < this.k; i++) {
      if (!known || known[i]) this.known[i]++;
      this.s[i] += x[i];
      this.sxy[i] += x[i] * y;
      for (let j = i; j < this.k; j++) this.q[i][j] += x[i] * x[j];
    }
  }
  fit(lambdaPerObs: number): Ridge | null {
    const { n, k } = this;
    if (n < MIN_TRAIN) return null;
    const mu = this.s.map((v) => v / n);
    const sd = mu.map((m, i) => Math.sqrt(Math.max(0, (this.q[i][i] - n * m * m) / (n - 1))) || 1);
    const A = Array.from({ length: k }, (_, i) =>
      Array.from({ length: k }, (_, j) => {
        const [a, b] = i <= j ? [i, j] : [j, i];
        return (this.q[a][b] - n * mu[i] * mu[j]) / (sd[i] * sd[j]) + (i === j ? lambdaPerObs * n : 0);
      }),
    );
    const rhs = mu.map((m, i) => (this.sxy[i] - m * this.sy) / sd[i]);
    // A signal that only started recently (e.g. fundamentals or earnings beginning years after the prices)
    // is a constant 0 for most rows with a tiny standard deviation; its standardised values then explode
    // and so would the forecast. Leave such signals out until they have enough history of their own.
    const use = this.known.map((c) => c >= MIN_FEATURE_OBS);
    const idx = use.flatMap((u, i) => (u ? [i] : []));
    const beta = new Array(k).fill(0);
    if (idx.length) {
      const b = solve(
        idx.map((i) => idx.map((j) => A[i][j])),
        idx.map((i) => rhs[i]),
      );
      if (!b) return null;
      idx.forEach((i, m) => (beta[i] = b[m]));
    }
    return { beta, mu, sd };
  }
}

const predict = (m: Ridge, x: number[]) => x.reduce((s, v, j) => s + m.beta[j] * ((v - m.mu[j]) / m.sd[j]), 0);

/**
 * Band quantiles from past standardised errors. With few independent observations, empirical tail
 * quantiles are biased inward (bands too narrow), so they are blended with normal quantiles scaled by
 * a robust spread estimate; the empirical shape takes over as independent data accumulates.
 */
function quantilesOf(sorted: number[], h: number) {
  const nEff = sorted.length / h;
  const w = nEff / (nEff + BLEND_K);
  const iqr = quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25);
  const sdRobust = Math.max(iqr / 1.349, std(sorted));
  const med = quantileSorted(sorted, 0.5);
  return FAN_QUANTILES.map((q) => w * quantileSorted(sorted, q) + (1 - w) * (med + normInv(q) * sdRobust));
}

/**
 * @param shrink ridge penalty per observation on standardised features. 1 halves an isolated signal's
 *   coefficient; overlapping returns make the data less informative than n suggests, so we shrink hard.
 */
export function buildFan(models: Models, horizons: number[], shrink = 2): FanResult {
  const { prices, dates, signals, forecasts, garch } = models;
  const n = prices.length;
  const last = n - 1;
  const lastPrice = models.closes[last]; // actual close, so the cone starts where the broker quote is
  const results: FanHorizon[] = [];
  const quantByH: Record<number, number[]> = {};
  const driftByH: Record<number, number> = {};
  const baseByH: Record<number, number> = {};

  for (const h of horizons) {
    const logFwd = models.fwd[h].map((v) => (isNum(v) ? Math.log(1 + v) : NaN));
    const base = expandingKnownMean(logFwd, h);
    const sdH = garch.walkForwardHorizonSd[h];
    const feat = (t: number) => signals.map((s) => {
      const v = forecasts[s.id][h].rel[t];
      return isNum(v) ? v : 0;
    });
    const anyFeat = (t: number) => signals.some((s) => isNum(forecasts[s.id][h].rel[t]));
    const first = prices.findIndex((_, t) => anyFeat(t));

    // ---- walk-forward fused drift ----
    const feats = prices.map((_, t) => (anyFeat(t) ? feat(t) : null));
    const knownAt = (t: number) => signals.map((s) => isNum(forecasts[s.id][h].rel[t]));
    const usable = (u: number) => feats[u] !== null && isNum(logFwd[u]) && isNum(base[u]);
    // tilt cap: a fused tilt beyond MAX_TILT_SD h-day standard deviations is implausible for daily signals
    const cap = (e: number, sd: number) => (sd > 0 ? Math.max(-MAX_TILT_SD * sd, Math.min(MAX_TILT_SD * sd, e)) : e);
    const excess = new Array(n).fill(NaN);
    const acc = new RidgeAccumulator(signals.length);
    let model: Ridge | null = null;
    let added = 0; // rows u < added have been offered to the accumulator
    for (let t = Math.max(0, first) + MIN_TRAIN + h; t < n; t++) {
      for (; added + h <= t; added++) if (usable(added)) acc.add(feats[added]!, logFwd[added] - base[added], knownAt(added));
      if (model === null || (t - first) % REFIT === 0) model = acc.fit(shrink) ?? model;
      if (model && feats[t]) excess[t] = cap(predict(model, feats[t]!), sdH[t]);
    }
    const drift = excess.map((e, t) => (isNum(e) && isNum(base[t]) ? base[t] + e : NaN));

    // ---- standardised errors and walk-forward calibration ----
    const z = logFwd.map((v, t) => (isNum(v) && isNum(drift[t]) && sdH[t] > 0 ? (v - drift[t]) / sdH[t] : NaN));
    const cal = { n: 0, in50: 0, in90: 0, below: 0, above: 0 };
    const icPred: number[] = [];
    const icReal: number[] = [];
    let hits = 0;
    let q: number[] | null = null;
    const known: number[] = []; // sorted standardised errors whose outcome is known
    let zAdded = 0;
    for (let t = 0; t < n; t++) {
      for (; zAdded + h <= t; zAdded++) if (isNum(z[zAdded])) insertSorted(known, z[zAdded]);
      if (t % Q_REFIT === 0) q = known.length >= MIN_Z ? quantilesOf(known, h) : null;
      if (!q || !isNum(drift[t]) || !(sdH[t] > 0) || !isNum(logFwd[t])) continue;
      const lo90 = drift[t] + q[0] * sdH[t];
      const lo50 = drift[t] + q[1] * sdH[t];
      const hi50 = drift[t] + q[3] * sdH[t];
      const hi90 = drift[t] + q[4] * sdH[t];
      const v = logFwd[t];
      cal.n++;
      if (v >= lo50 && v <= hi50) cal.in50++;
      if (v >= lo90 && v <= hi90) cal.in90++;
      if (v < lo90) cal.below++;
      if (v > hi90) cal.above++;
      const realEx = v - base[t];
      icPred.push(excess[t]);
      icReal.push(realEx);
      if (Math.sign(excess[t]) === Math.sign(realEx)) hits++;
    }
    const ic = corr(icPred, icReal);
    const history: FanSnapshot[] = [];
    for (let t = 0; t < n - 1; t++) {
      const monthEnd = dates[t + 1].slice(0, 7) !== dates[t].slice(0, 7);
      if (!monthEnd || !isNum(drift[t]) || !(sdH[t] > 0)) continue;
      history.push({ d: dates[t], score: drift[t] / sdH[t], tilt: excess[t] / sdH[t], real: isNum(logFwd[t]) ? logFwd[t] : null });
    }
    const nEff = cal.n / h;

    // ---- today's forecast ----
    for (; added + h <= last; added++) if (usable(added)) acc.add(feats[added]!, logFwd[added] - base[added], knownAt(added));
    const finalModel = acc.fit(shrink);
    const baseNow = mean(logFwd.filter(isNum));
    const exNow = finalModel ? cap(predict(finalModel, feat(last)), garch.currentSdByDay[h]) : 0;
    const driftNow = baseNow + exNow;
    const zAll = z.filter(isNum).sort((a, b) => a - b);
    const qNow = zAll.length >= MIN_Z ? quantilesOf(zAll, h) : FAN_QUANTILES.map((p) => normInv(p));
    const sdNow = garch.currentSdByDay[h];
    const pUp = zAll.length ? zAll.filter((v) => v > -driftNow / sdNow).length / zAll.length : NaN;
    const pUpBase = zAll.length ? zAll.filter((v) => v > -baseNow / sdNow).length / zAll.length : NaN;
    const px = (qq: number) => lastPrice * Math.exp(driftNow + qq * sdNow);
    quantByH[h] = qNow;
    driftByH[h] = driftNow;
    baseByH[h] = baseNow;
    results.push({
      horizon: h,
      date: futureTradingDates(dates[last], h, models.calendar.weekdays)[h - 1],
      drift: driftNow,
      baselineDrift: baseNow,
      sd: sdNow,
      p05: px(qNow[0]),
      p25: px(qNow[1]),
      p50: px(qNow[2]),
      p75: px(qNow[3]),
      p95: px(qNow[4]),
      expected: lastPrice * mean(zAll.length ? zAll.map((v) => Math.exp(driftNow + v * sdNow)) : [Math.exp(driftNow)]),
      pUp,
      pUpBaseline: pUpBase,
      calibration: {
        n: cal.n,
        nEff,
        in50: cal.in50 / cal.n,
        in90: cal.in90 / cal.n,
        below: cal.below / cal.n,
        above: cal.above / cal.n,
      },
      skill: { n: icPred.length, ic, icPValue: twoSidedP(ic * Math.sqrt(nEff)), hitRate: hits / icPred.length },
      history,
      weights: finalModel ? signals.map((s, j) => ({ signal: s.name, weight: finalModel.beta[j] })) : [],
    });
  }

  // ---- daily cone, interpolating drift and band shape between horizons ----
  const maxH = Math.max(...horizons);
  const future = futureTradingDates(dates[last], maxH, models.calendar.weekdays);
  const anchors = [0, ...horizons];
  const interp = (k: number, f: (h: number) => number, atZero: number) => {
    let i = 0;
    while (i < anchors.length - 2 && anchors[i + 1] < k) i++;
    const h0 = anchors[i];
    const h1 = anchors[i + 1];
    const v0 = h0 === 0 ? atZero : f(h0);
    const v1 = f(h1);
    return v0 + ((v1 - v0) * (k - h0)) / (h1 - h0);
  };
  const points: FanPoint[] = [{ k: 0, date: dates[last], p05: lastPrice, p25: lastPrice, p50: lastPrice, p75: lastPrice, p95: lastPrice, baseline50: lastPrice }];
  for (let k = 1; k <= maxH; k++) {
    const d = interp(k, (h) => driftByH[h], 0);
    const b = interp(k, (h) => baseByH[h], 0);
    const sd = garch.currentSdByDay[k];
    const qk = FAN_QUANTILES.map((_, j) => (k <= horizons[0] ? quantByH[horizons[0]][j] : interp(k, (h) => quantByH[h][j], quantByH[horizons[0]][j])));
    const px = (qq: number, dr = d) => lastPrice * Math.exp(dr + qq * sd);
    points.push({ k, date: future[k - 1], p05: px(qk[0]), p25: px(qk[1]), p50: px(qk[2]), p75: px(qk[3]), p95: px(qk[4]), baseline50: px(qk[2], b) });
  }
  return { lastDate: dates[last], lastPrice, points, horizons: results };
}

function insertSorted(arr: number[], v: number) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  arr.splice(lo, 0, v);
}

function corr(a: number[], b: number[]) {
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
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}

/** Inverse standard normal CDF (Acklam's approximation), used only as a fallback. */
function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// Autoregressive model on daily log returns, i.e. ARIMA(p,1,0) on log prices.
// Order p (1..maxP) is chosen by AIC. Forecasts are the predicted cumulative log return over h days.
import { isNum, ols } from "./stats";

export interface ArModel {
  p: number;
  coef: number[]; // [intercept, phi_1..phi_p]
  sigma: number;
  aic: number;
}

export function fitAr(r: number[], maxP = 5): ArModel | null {
  const x = r.filter(isNum);
  let best: ArModel | null = null;
  for (let p = 1; p <= maxP; p++) {
    const X: number[][] = [];
    const y: number[] = [];
    // use a common sample start (maxP) so AICs are comparable
    for (let t = maxP; t < x.length; t++) {
      const row = [1];
      for (let k = 1; k <= p; k++) row.push(x[t - k]);
      X.push(row);
      y.push(x[t]);
    }
    const fit = ols(X, y);
    if (!fit) continue;
    const n = y.length;
    const aic = n * Math.log(fit.sse / n) + 2 * (p + 1);
    if (!best || aic < best.aic) best = { p, coef: fit.beta, sigma: Math.sqrt(fit.sse / (n - p - 1)), aic };
  }
  return best;
}

/** Predicted cumulative log return over the next h days given the recent history (last element = today). */
export function forecastAr(model: ArModel, history: number[], h: number): number {
  const buf = history.slice(-model.p);
  let total = 0;
  for (let k = 0; k < h; k++) {
    let f = model.coef[0];
    for (let j = 1; j <= model.p; j++) f += model.coef[j] * buf[buf.length - j];
    buf.push(f);
    total += f;
  }
  return total;
}

/**
 * Walk-forward AR forecasts: refit every `refit` days on a rolling window of past returns,
 * forecast at each day t using returns up to t only.
 */
export function walkForwardAr(
  p: number[],
  horizons: number[],
  { refit = 21, window = 1000, minTrain = 504 } = {},
): { forecasts: Record<number, number[]>; current: Record<number, number>; model: ArModel | null } {
  const r = p.map((v, i) => (i === 0 ? NaN : Math.log(v / p[i - 1])));
  const forecasts: Record<number, number[]> = {};
  horizons.forEach((h) => (forecasts[h] = new Array(p.length).fill(NaN)));
  let model: ArModel | null = null;
  for (let t = minTrain; t < p.length; t++) {
    if ((t - minTrain) % refit === 0) model = fitAr(r.slice(Math.max(1, t - window + 1), t + 1));
    if (!model) continue;
    const hist = r.slice(t - 10, t + 1);
    for (const h of horizons) forecasts[h][t] = forecastAr(model, hist, h);
  }
  const finalModel = fitAr(r.slice(Math.max(1, r.length - window)));
  const current: Record<number, number> = {};
  for (const h of horizons) current[h] = finalModel ? forecastAr(finalModel, r.slice(-10), h) : NaN;
  return { forecasts, current, model: finalModel };
}

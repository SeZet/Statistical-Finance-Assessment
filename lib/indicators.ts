// Technical indicators. Every output is aligned with the input array and uses
// only data up to and including index t (no look-ahead). Undefined values are NaN.

export function sma(x: number[], n: number): number[] {
  const out = new Array(x.length).fill(NaN);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    if (i >= n) s -= x[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

export function rollingStd(x: number[], n: number): number[] {
  const out = new Array(x.length).fill(NaN);
  let s = 0;
  let s2 = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    s2 += x[i] * x[i];
    if (i >= n) {
      s -= x[i - n];
      s2 -= x[i - n] * x[i - n];
    }
    if (i >= n - 1) {
      const m = s / n;
      out[i] = Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1)));
    }
  }
  return out;
}

export function ema(x: number[], n: number): number[] {
  const out = new Array(x.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i])) continue;
    prev = Number.isFinite(prev) ? prev + k * (x[i] - prev) : x[i];
    if (i >= n - 1) out[i] = prev;
  }
  return out;
}

/** Wilder's RSI. */
export function rsi(close: number[], n = 14): number[] {
  const out = new Array(close.length).fill(NaN);
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i < close.length; i++) {
    const ch = close[i] - close[i - 1];
    const gain = Math.max(ch, 0);
    const loss = Math.max(-ch, 0);
    if (i <= n) {
      avgGain += gain / n;
      avgLoss += loss / n;
      if (i < n) continue;
    } else {
      avgGain = (avgGain * (n - 1) + gain) / n;
      avgLoss = (avgLoss * (n - 1) + loss) / n;
    }
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

/** Simple returns r_t = p_t / p_{t-1} - 1 (r_0 = NaN). */
export function simpleReturns(p: number[]): number[] {
  return p.map((v, i) => (i === 0 ? NaN : v / p[i - 1] - 1));
}

export function logReturns(p: number[]): number[] {
  return p.map((v, i) => (i === 0 ? NaN : Math.log(v / p[i - 1])));
}

/** k-day trailing return p_{t-skip} / p_{t-k} - 1. */
export function trailingReturn(p: number[], k: number, skip = 0): number[] {
  return p.map((_, i) => (i - k >= 0 ? p[i - skip] / p[i - k] - 1 : NaN));
}

/** Forward h-day return p_{t+h} / p_t - 1 (the quantity we try to predict). */
export function forwardReturn(p: number[], h: number): number[] {
  return p.map((v, i) => (i + h < p.length ? p[i + h] / v - 1 : NaN));
}

/** Z-score of price vs its n-day moving average, in units of the n-day price std. */
export function maZScore(p: number[], n = 20): number[] {
  const m = sma(p, n);
  const s = rollingStd(p, n);
  return p.map((v, i) => (s[i] > 0 ? (v - m[i]) / s[i] : NaN));
}

/** Bollinger %B: 0 = lower band, 1 = upper band. */
export function bollingerPctB(p: number[], n = 20, k = 2): number[] {
  const m = sma(p, n);
  const s = rollingStd(p, n);
  return p.map((v, i) => (s[i] > 0 ? (v - (m[i] - k * s[i])) / (2 * k * s[i]) : NaN));
}

export function bollingerBands(p: number[], n = 20, k = 2) {
  const m = sma(p, n);
  const s = rollingStd(p, n);
  return { mid: m, upper: m.map((v, i) => v + k * s[i]), lower: m.map((v, i) => v - k * s[i]) };
}

/** Exponentially weighted volatility of daily returns (RiskMetrics λ = 0.94). Uses returns up to t. */
export function ewmaVol(r: number[], lambda = 0.94): number[] {
  const out = new Array(r.length).fill(NaN);
  let v = NaN;
  let warm = 0;
  for (let i = 0; i < r.length; i++) {
    if (!Number.isFinite(r[i])) continue;
    v = Number.isFinite(v) ? lambda * v + (1 - lambda) * r[i] * r[i] : r[i] * r[i];
    warm++;
    if (warm > 20) out[i] = Math.sqrt(v);
  }
  return out;
}

/** Realised volatility over n days (std of daily returns). */
export function realisedVol(r: number[], n: number): number[] {
  const clean = r.map((v) => (Number.isFinite(v) ? v : 0));
  const s = rollingStd(clean, n);
  return s.map((v, i) => (i >= n ? v : NaN));
}

/** Drawdown series: p_t / running max - 1. */
export function drawdown(p: number[]): number[] {
  let peak = -Infinity;
  return p.map((v) => {
    peak = Math.max(peak, v);
    return v / peak - 1;
  });
}

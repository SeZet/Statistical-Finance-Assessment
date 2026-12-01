// Small, dependency-free statistics toolkit used by every model in the app.

export const TRADING_DAYS = 252;

export const isNum = (x: number | null | undefined): x is number =>
  typeof x === "number" && Number.isFinite(x);

export function mean(xs: number[]): number {
  let s = 0;
  let n = 0;
  for (const x of xs) {
    if (isNum(x)) {
      s += x;
      n++;
    }
  }
  return n ? s / n : NaN;
}

export function variance(xs: number[], ddof = 1): number {
  const m = mean(xs);
  let s = 0;
  let n = 0;
  for (const x of xs) {
    if (isNum(x)) {
      s += (x - m) ** 2;
      n++;
    }
  }
  return n - ddof > 0 ? s / (n - ddof) : NaN;
}

export const std = (xs: number[], ddof = 1) => Math.sqrt(variance(xs, ddof));

export function skewness(xs: number[]): number {
  const v = xs.filter(isNum);
  const n = v.length;
  if (n < 3) return NaN;
  const m = mean(v);
  const s = std(v, 0);
  let acc = 0;
  for (const x of v) acc += ((x - m) / s) ** 3;
  return acc / n;
}

/** Excess kurtosis (normal distribution = 0). */
export function excessKurtosis(xs: number[]): number {
  const v = xs.filter(isNum);
  const n = v.length;
  if (n < 4) return NaN;
  const m = mean(v);
  const s = std(v, 0);
  let acc = 0;
  for (const x of v) acc += ((x - m) / s) ** 4;
  return acc / n - 3;
}

export function quantileSorted(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function quantile(xs: number[], q: number): number {
  return quantileSorted(xs.filter(isNum).sort((a, b) => a - b), q);
}

export function correlation(a: number[], b: number[]): number {
  const pairs: [number, number][] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (isNum(a[i]) && isNum(b[i])) pairs.push([a[i], b[i]]);
  }
  if (pairs.length < 3) return NaN;
  const ma = mean(pairs.map((p) => p[0]));
  const mb = mean(pairs.map((p) => p[1]));
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (const [x, y] of pairs) {
    sab += (x - ma) * (y - mb);
    saa += (x - ma) ** 2;
    sbb += (y - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26, |error| < 1.5e-7). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(z * z) / 2));
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Two-sided p-value for a z (or large-sample t) statistic. */
export const twoSidedP = (z: number) => (isNum(z) ? 2 * (1 - normCdf(Math.abs(z))) : NaN);

/** Benjamini–Hochberg false-discovery-rate adjusted p-values (q-values). */
export function benjaminiHochberg(ps: number[]): number[] {
  const idx = ps.map((p, i) => ({ p, i })).filter((o) => isNum(o.p));
  const m = idx.length;
  idx.sort((a, b) => a.p - b.p);
  const q = new Array(ps.length).fill(NaN);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const val = Math.min(prev, (idx[k].p * m) / (k + 1));
    prev = val;
    q[idx[k].i] = val;
  }
  return q;
}

/** Solve A x = b by Gaussian elimination with partial pivoting. A is n×n. */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

/** Ordinary least squares with intercept handled by caller (include a column of 1s). */
export function ols(X: number[][], y: number[]): { beta: number[]; resid: number[]; sse: number } | null {
  const k = X[0]?.length ?? 0;
  if (!k || X.length <= k) return null;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    const row = X[i];
    for (let a = 0; a < k; a++) {
      Xty[a] += row[a] * y[i];
      for (let b = a; b < k; b++) XtX[a][b] += row[a] * row[b];
    }
  }
  for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) XtX[a][b] = XtX[b][a];
  const beta = solve(XtX, Xty);
  if (!beta) return null;
  const resid = y.map((yi, i) => yi - X[i].reduce((s, xv, j) => s + xv * beta[j], 0));
  const sse = resid.reduce((s, r) => s + r * r, 0);
  return { beta, resid, sse };
}

/** Nelder–Mead simplex minimiser. */
export function nelderMead(
  f: (x: number[]) => number,
  x0: number[],
  { maxIter = 400, tol = 1e-8, step = 0.5 } = {},
): { x: number[]; fx: number } {
  const n = x0.length;
  let simplex = [x0.slice()];
  for (let i = 0; i < n; i++) {
    const p = x0.slice();
    p[i] += step;
    simplex.push(p);
  }
  let values = simplex.map(f);
  for (let it = 0; it < maxIter; it++) {
    const order = values.map((v, i) => i).sort((a, b) => values[a] - values[b]);
    simplex = order.map((i) => simplex[i]);
    values = order.map((i) => values[i]);
    if (Math.abs(values[n] - values[0]) < tol * (Math.abs(values[0]) + tol)) break;
    const centroid = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) centroid[j] += simplex[i][j] / n;
    const move = (coef: number) => centroid.map((c, j) => c + coef * (simplex[n][j] - c));
    const xr = move(-1);
    const fr = f(xr);
    if (fr < values[0]) {
      const xe = move(-2);
      const fe = f(xe);
      if (fe < fr) {
        simplex[n] = xe;
        values[n] = fe;
      } else {
        simplex[n] = xr;
        values[n] = fr;
      }
    } else if (fr < values[n - 1]) {
      simplex[n] = xr;
      values[n] = fr;
    } else {
      const xc = fr < values[n] ? move(-0.5) : move(0.5);
      const fc = f(xc);
      if (fc < Math.min(fr, values[n])) {
        simplex[n] = xc;
        values[n] = fc;
      } else {
        for (let i = 1; i <= n; i++) {
          simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
          values[i] = f(simplex[i]);
        }
      }
    }
  }
  let best = 0;
  for (let i = 1; i <= n; i++) if (values[i] < values[best]) best = i;
  return { x: simplex[best], fx: values[best] };
}

/** Deterministic PRNG (mulberry32) for reproducible tests and synthetic data. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = uniform();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uniform());
  };
  return { uniform, normal };
}

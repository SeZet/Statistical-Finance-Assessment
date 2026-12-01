// L2-regularised logistic regression fitted by Newton–Raphson (IRLS).
import { solve } from "./stats";

export interface LogisticModel {
  weights: number[]; // [bias, w_1..w_k] on standardised features
  featMean: number[];
  featStd: number[];
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

export function fitLogistic(X: number[][], y: number[], lambda = 1, iters = 25): LogisticModel {
  const k = X[0].length;
  const n = X.length;
  const featMean = new Array(k).fill(0);
  const featStd = new Array(k).fill(0);
  for (const row of X) row.forEach((v, j) => (featMean[j] += v / n));
  for (const row of X) row.forEach((v, j) => (featStd[j] += (v - featMean[j]) ** 2 / n));
  for (let j = 0; j < k; j++) featStd[j] = Math.sqrt(featStd[j]) || 1;
  const Z = X.map((row) => [1, ...row.map((v, j) => (v - featMean[j]) / featStd[j])]);
  let w = new Array(k + 1).fill(0);
  for (let it = 0; it < iters; it++) {
    const grad = new Array(k + 1).fill(0);
    const H = Array.from({ length: k + 1 }, () => new Array(k + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const z = Z[i];
      let s = 0;
      for (let j = 0; j <= k; j++) s += w[j] * z[j];
      const pr = sigmoid(s);
      const g = pr - y[i];
      const wt = pr * (1 - pr);
      for (let a = 0; a <= k; a++) {
        grad[a] += g * z[a];
        for (let b = a; b <= k; b++) H[a][b] += wt * z[a] * z[b];
      }
    }
    for (let a = 0; a <= k; a++) {
      for (let b = 0; b < a; b++) H[a][b] = H[b][a];
      if (a > 0) {
        grad[a] += lambda * w[a];
        H[a][a] += lambda;
      }
      H[a][a] += 1e-9;
    }
    const step = solve(H, grad);
    if (!step) break;
    let maxStep = 0;
    w = w.map((v, j) => {
      maxStep = Math.max(maxStep, Math.abs(step[j]));
      return v - step[j];
    });
    if (maxStep < 1e-7) break;
  }
  return { weights: w, featMean, featStd };
}

export function predictLogistic(m: LogisticModel, x: number[]): number {
  let s = m.weights[0];
  for (let j = 0; j < x.length; j++) s += m.weights[j + 1] * ((x[j] - m.featMean[j]) / m.featStd[j]);
  return sigmoid(s);
}

/** Area under the ROC curve (probability a random positive is ranked above a random negative). */
export function auc(scores: number[], labels: number[]): number {
  const idx = scores.map((s, i) => i).sort((a, b) => scores[a] - scores[b]);
  let rankSum = 0;
  let nPos = 0;
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[i]]) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) if (labels[idx[k]] === 1) {
      rankSum += avgRank;
      nPos++;
    }
    i = j + 1;
  }
  const nNeg = idx.length - nPos;
  return nPos && nNeg ? (rankSum - (nPos * (nPos + 1)) / 2) / (nPos * nNeg) : NaN;
}

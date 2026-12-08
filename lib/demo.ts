import type { Bar } from "./analyze";
import { rng } from "./stats";

/** Synthetic price series with GARCH(1,1) volatility and a small drift. */
export function syntheticBars(n: number, seed = 1, opts: { omega?: number; alpha?: number; beta?: number; mu?: number; everyDay?: boolean } = {}): Bar[] {
  const { omega = 0.02, alpha = 0.08, beta = 0.9, mu = 0.04, everyDay = false } = opts; // percent units
  const g = rng(seed);
  let s2 = omega / (1 - alpha - beta);
  let e = 0;
  let price = 100;
  const bars: Bar[] = [];
  const d = new Date(Date.UTC(2000, 0, 3));
  for (let i = 0; i < n; i++) {
    while (!everyDay && (d.getUTCDay() === 0 || d.getUTCDay() === 6)) d.setUTCDate(d.getUTCDate() + 1);
    if (i > 0) {
      s2 = omega + alpha * e * e + beta * s2;
      e = Math.sqrt(s2) * g.normal();
      price *= 1 + (mu + e) / 100;
    }
    bars.push({
      date: d.toISOString().slice(0, 10),
      open: price,
      high: price * 1.01,
      low: price * 0.99,
      close: price,
      adjClose: price,
      volume: 1e6,
    });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return bars;
}

import { isNum } from "./stats";

export const fmtPct = (x: number, d = 1, sign = false) =>
  isNum(x) ? `${sign && x > 0 ? "+" : ""}${(x * 100).toFixed(d)}%` : "–";
export const fmtNum = (x: number, d = 2) => (isNum(x) ? x.toFixed(d) : "–");
export const fmtPrice = (x: number) =>
  isNum(x) ? x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–";
export const fmtP = (p: number) => (!isNum(p) ? "–" : p < 0.001 ? "< 0.001" : p.toFixed(3));
export const fmtDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

/** Keep at most ~maxPoints evenly spaced points (always keeps the last point). */
export function downsample<T>(xs: T[], maxPoints = 900): T[] {
  if (xs.length <= maxPoints) return xs;
  const step = xs.length / maxPoints;
  const out: T[] = [];
  for (let i = 0; i < maxPoints; i++) out.push(xs[Math.floor(i * step)]);
  out.push(xs[xs.length - 1]);
  return out;
}

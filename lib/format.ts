import { isNum } from "./stats";

export const fmtPct = (x: number, d = 1, sign = false) =>
  isNum(x) ? `${sign && x > 0 ? "+" : ""}${(x * 100).toFixed(d)}%` : "–";
export const fmtNum = (x: number, d = 2) => (isNum(x) ? x.toFixed(d) : "–");
export const fmtPrice = (x: number) => {
  if (!isNum(x)) return "–";
  const d = Math.abs(x) >= 10000 ? 0 : 2; // portfolio values: no cents
  return x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
};
/** Short axis labels: 1,234.5 / 12.3k / 1.2M */
export const fmtAxisPrice = (x: number) => {
  if (!isNum(x)) return "";
  const a = Math.abs(x);
  if (a >= 1e6) return `${(x / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${(x / 1e3).toFixed(a >= 1e5 ? 0 : 1)}k`;
  return x.toLocaleString("en-US", { maximumFractionDigits: a >= 100 ? 0 : 2 });
};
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

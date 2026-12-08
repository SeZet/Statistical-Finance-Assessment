// Calendar effects: day of week, month of year, turn of the month.
import { isNum, mean, std, twoSidedP } from "./stats";

export interface SeasonRow {
  label: string;
  n: number;
  meanRet: number;
  upRate: number;
  tStat: number; // this group vs all other observations (Welch)
  pValue: number;
}

function welch(a: number[], b: number[]): number {
  if (a.length < 3 || b.length < 3) return NaN;
  return (mean(a) - mean(b)) / Math.sqrt(std(a) ** 2 / a.length + std(b) ** 2 / b.length);
}

function groupRows(labels: string[], keys: number[], rets: number[]): SeasonRow[] {
  return labels.map((label, k) => {
    const inG = rets.filter((r, i) => keys[i] === k && isNum(r));
    const outG = rets.filter((r, i) => keys[i] !== k && isNum(r));
    const t = welch(inG, outG);
    return {
      label,
      n: inG.length,
      meanRet: mean(inG),
      upRate: inG.filter((r) => r > 0).length / (inG.length || NaN),
      tStat: t,
      pValue: twoSidedP(t),
    };
  });
}

const dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay(); // 0 = Sunday

export function dayOfWeek(dates: string[], p: number[], weekdays: 5 | 7 = 5): SeasonRow[] {
  const rets: number[] = [];
  const keys: number[] = [];
  for (let i = 1; i < p.length; i++) {
    rets.push(p[i] / p[i - 1] - 1);
    keys.push((dow(dates[i]) + 6) % 7); // Monday = 0 … Sunday = 6
  }
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return groupRows(days.slice(0, weekdays), keys, rets);
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthOfYear(dates: string[], p: number[]): SeasonRow[] {
  const rets: number[] = [];
  const keys: number[] = [];
  let prevEnd = NaN;
  for (let i = 0; i < dates.length; i++) {
    const isMonthEnd = i === dates.length - 1 ? false : dates[i + 1].slice(0, 7) !== dates[i].slice(0, 7);
    if (isMonthEnd) {
      if (isNum(prevEnd)) {
        rets.push(p[i] / prevEnd - 1);
        keys.push(Number(dates[i].slice(5, 7)) - 1);
      }
      prevEnd = p[i];
    }
  }
  return groupRows(MONTHS, keys, rets);
}

/** Turn of month = last trading day of a month plus the first three trading days of the next. */
export function turnOfMonthFlags(dates: string[]): boolean[] {
  const flags = new Array(dates.length).fill(false);
  for (let i = 0; i < dates.length; i++) {
    const m = dates[i].slice(0, 7);
    const lastOfMonth = i + 1 < dates.length && dates[i + 1].slice(0, 7) !== m;
    let dayInMonth = 0;
    for (let j = i; j >= 0 && dates[j].slice(0, 7) === m; j--) dayInMonth++;
    if (lastOfMonth || (dayInMonth <= 3 && i >= dayInMonth)) flags[i] = true;
  }
  return flags;
}

export function turnOfMonth(dates: string[], p: number[]): SeasonRow[] {
  const flags = turnOfMonthFlags(dates);
  const rets: number[] = [];
  const keys: number[] = [];
  for (let i = 1; i < p.length; i++) {
    rets.push(p[i] / p[i - 1] - 1);
    keys.push(flags[i] ? 0 : 1);
  }
  return groupRows(["Turn-of-month days", "All other days"], keys, rets);
}

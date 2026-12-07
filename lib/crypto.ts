// The coins on the Crypto page and the quick comparison figures shown for all of them at once.
import type { Bar } from "./analyze";
import { CRYPTO_CALENDAR } from "./calendar";
import { drawdownSeries } from "./performance";
import { correlation, isNum, std } from "./stats";

export interface Coin {
  symbol: string;
  short: string;
  name: string;
  blurb: string;
}

export const COINS: Coin[] = [
  { symbol: "BTC-USD", short: "BTC", name: "Bitcoin", blurb: "The first and largest cryptocurrency. Compared with the S&P 500 (SPY)." },
  { symbol: "ETH-USD", short: "ETH", name: "Ethereum", blurb: "The second-largest coin and the main smart-contract platform. Compared with Bitcoin." },
  { symbol: "SOL-USD", short: "SOL", name: "Solana", blurb: "A younger, faster smart-contract platform with price history only since 2020. Compared with Bitcoin." },
];

export const coinBySymbol = (s: string | null | undefined) => COINS.find((c) => c.symbol === s?.toUpperCase() || c.short === s?.toUpperCase());

export interface Glance {
  price: number;
  lastDate: string;
  firstDate: string;
  /** simple returns over the last 1, 30 and 365 days */
  d1: number;
  d30: number;
  y1: number;
  /** annualised volatility of daily returns over the last year (365-day basis) */
  vol1y: number;
  /** worst fall from a peak over the full history */
  maxDrawdown: number;
  /** drawdown from the all-time high today */
  fromHigh: number;
  /** correlation of daily returns with Bitcoin over the last year (NaN for Bitcoin itself) */
  corrBtc: number;
}

function back(p: number[], days: number) {
  const n = p.length;
  return n > days ? p[n - 1] / p[n - 1 - days] - 1 : NaN;
}

/** Cheap summary figures from the price history alone (no models). */
export function glance(bars: Bar[], btc: Bar[] | null): Glance {
  const p = bars.map((b) => b.adjClose);
  const n = p.length;
  const yr = CRYPTO_CALENDAR.year;
  const r = p.slice(Math.max(1, n - yr)).map((v, i, a) => (i === 0 ? NaN : v / a[i - 1] - 1)).filter(isNum);
  const dd = drawdownSeries(p);
  let corrBtc = NaN;
  if (btc && bars[0] && btc !== bars) {
    const m = new Map(btc.map((b) => [b.date, b.adjClose]));
    const a: number[] = [];
    const b: number[] = [];
    for (let i = Math.max(1, n - yr); i < n; i++) {
      const b1 = m.get(bars[i].date);
      const b0 = m.get(bars[i - 1].date);
      if (b1 && b0) {
        a.push(p[i] / p[i - 1] - 1);
        b.push(b1 / b0 - 1);
      }
    }
    if (a.length > 60) corrBtc = correlation(a, b);
  }
  return {
    price: bars[n - 1]?.close ?? NaN,
    lastDate: bars[n - 1]?.date ?? "",
    firstDate: bars[0]?.date ?? "",
    d1: back(p, 1),
    d30: back(p, 30),
    y1: back(p, 365),
    vol1y: r.length > 20 ? std(r) * Math.sqrt(yr) : NaN,
    maxDrawdown: Math.min(...dd),
    fromHigh: dd[n - 1],
    corrBtc,
  };
}

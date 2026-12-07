// Market calendars: stocks trade about 252 days a year (Monday to Friday), crypto trades every day (365).
// Horizons, annualisation, look-back windows and future dates of the forecast cone all depend on it.
import { TRADING_DAYS } from "./stats";

export interface MarketCalendar {
  id: "stock" | "crypto";
  /** bars per year, used to annualise returns and volatility */
  year: number;
  /** forecast horizons in bars: 2, 4, 6, 12 weeks and half a year */
  horizons: number[];
  /** what one bar is called in text */
  dayWord: string;
  /** trading days per week: 5 skips weekends in future dates, 7 keeps them */
  weekdays: 5 | 7;
}

export const STOCK_CALENDAR: MarketCalendar = { id: "stock", year: TRADING_DAYS, horizons: [10, 20, 30, 60, 126], dayWord: "trading days", weekdays: 5 };
export const CRYPTO_CALENDAR: MarketCalendar = { id: "crypto", year: 365, horizons: [14, 28, 42, 84, 182], dayWord: "days", weekdays: 7 };

/** Plain-language names for each horizon (stock horizons in trading days, crypto horizons in calendar days). */
export const HORIZON_LABELS: Record<number, string> = {
  10: "2 weeks",
  20: "4 weeks",
  30: "6 weeks",
  60: "12 weeks",
  126: "half a year",
  14: "2 weeks",
  28: "4 weeks",
  42: "6 weeks",
  84: "12 weeks",
  182: "half a year",
};

/** Short chart labels for the horizons. */
export const HORIZON_SHORT: Record<number, string> = { 10: "2w", 20: "4w", 30: "6w", 60: "12w", 126: "6m", 14: "2w", 28: "4w", 42: "6w", 84: "12w", 182: "6m" };

/** Yahoo-style crypto pairs such as BTC-USD. */
export const isCryptoSymbol = (symbol: string) => /^[A-Z0-9]{2,10}-USD$/i.test(symbol.trim());

export const calendarFor = (symbol: string): MarketCalendar => (isCryptoSymbol(symbol) ? CRYPTO_CALENDAR : STOCK_CALENDAR);

/** Convert a look-back defined in stock trading days (e.g. 126 = six months) to bars of this calendar. */
export const scaleDays = (cal: MarketCalendar, tradingDays: number) => Math.round((tradingDays * cal.year) / TRADING_DAYS);

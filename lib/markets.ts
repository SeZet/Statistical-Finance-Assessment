// Small helpers for non-US listings (kept separate from lib/universe.ts so the client bundle of the
// analyser page does not pull in the constituent lists).

/** Yahoo exchange suffixes of euro-area listings. */
const EURO_SUFFIX = /\.(DE|F|PA|AS|MI|MC|BR|HE|LS|VI|IR|DU|MU|SG|BE|HM)$/i;

export const isEuropean = (symbol: string) => EURO_SUFFIX.test(symbol) || symbol.toUpperCase() === "^STOXX50E";

/** Any Yahoo-style exchange suffix or index symbol: not a US stock, so Tiingo (US only) is skipped. */
export const isNonUs = (symbol: string) => /\.[A-Z]{1,3}$/i.test(symbol) || symbol.startsWith("^") || isCrypto(symbol);

export const currencyOf = (symbol: string): "USD" | "EUR" => (isEuropean(symbol) ? "EUR" : "USD");

const isCrypto = (symbol: string) => /^[A-Z0-9]{2,10}-USD$/i.test(symbol);

export function benchmarkFor(symbol: string): { symbol: string; label: string; name: string } {
  // other coins are compared with Bitcoin, Bitcoin itself with the S&P 500
  if (isCrypto(symbol) && symbol.toUpperCase() !== "BTC-USD") return { symbol: "BTC-USD", label: "BTC", name: "Bitcoin (BTC)" };
  return isEuropean(symbol)
    ? { symbol: "^STOXX50E", label: "SX5E", name: "EURO STOXX 50" }
    : { symbol: "SPY", label: "SPY", name: "S&P 500 (SPY)" };
}

export const currencySign = (c: string | undefined) => (c === "EUR" ? "€" : c === "USD" || !c ? "$" : `${c} `);

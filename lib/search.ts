// Ticker / company-name search for the analyser's search bar. Matches the built-in index lists
// (instant, offline) and is merged with Yahoo Finance's search on the server for everything else.
import { SECTORS } from "./sectors";
import { NDX_FALLBACK } from "./universes/ndx";
import { RUT_FALLBACK } from "./universes/rut";
import { SP500_FALLBACK } from "./universes/sp500";
import { SX5E_MEMBERS } from "./universes/sx5e";

export interface SearchHit {
  symbol: string;
  name: string;
  /** e.g. "S&P 500", "NASDAQ", "ETF", "Xetra" */
  tag: string;
  type: "EQUITY" | "ETF" | "INDEX" | "CRYPTO";
}

const EXTRA: SearchHit[] = [
  { symbol: "SPY", name: "SPDR S&P 500 ETF", tag: "ETF", type: "ETF" },
  { symbol: "QQQ", name: "Invesco QQQ (Nasdaq 100) ETF", tag: "ETF", type: "ETF" },
  { symbol: "IWM", name: "iShares Russell 2000 ETF", tag: "ETF", type: "ETF" },
  { symbol: "DIA", name: "SPDR Dow Jones Industrial Average ETF", tag: "ETF", type: "ETF" },
  { symbol: "^STOXX50E", name: "EURO STOXX 50 index", tag: "Index", type: "INDEX" },
  { symbol: "BTC-USD", name: "Bitcoin", tag: "Crypto", type: "CRYPTO" },
  { symbol: "ETH-USD", name: "Ethereum", tag: "Crypto", type: "CRYPTO" },
  { symbol: "SOL-USD", name: "Solana", tag: "Crypto", type: "CRYPTO" },
  ...SECTORS.map((s) => ({ symbol: s.etf, name: s.etfName, tag: "ETF", type: "ETF" as const })),
];

const SX5E_TAG: Record<string, string> = { DE: "Xetra", PA: "Paris", AS: "Amsterdam", MI: "Milan", MC: "Madrid", BR: "Brussels", HE: "Helsinki" };

let INDEX: (SearchHit & { key: string; words: string[] })[] | null = null;

/** Lower-case, strip accents and punctuation, drop legal suffixes. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(inc|corp|corporation|co|ltd|plc|sa|se|nv|ag|the|holdings?|group|company|class [a-z])\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function index() {
  if (INDEX) return INDEX;
  const map = new Map<string, SearchHit>();
  const add = (h: SearchHit) => {
    if (!map.has(h.symbol)) map.set(h.symbol, h);
  };
  NDX_FALLBACK.forEach((m) => add({ symbol: m.symbol, name: m.name, tag: "Nasdaq 100", type: "EQUITY" }));
  SP500_FALLBACK.forEach((m) => add({ symbol: m.symbol, name: m.name, tag: "S&P 500", type: "EQUITY" }));
  SX5E_MEMBERS.forEach((m) => add({ symbol: m.symbol, name: m.name, tag: SX5E_TAG[m.symbol.split(".")[1]] ?? "Europe", type: "EQUITY" }));
  RUT_FALLBACK.forEach((m) => add({ symbol: m.symbol, name: m.name, tag: "Russell 2000", type: "EQUITY" }));
  EXTRA.forEach(add);
  INDEX = [...map.values()].map((h) => {
    const key = normalizeName(h.name);
    return { ...h, key, words: key.split(" ") };
  });
  return INDEX;
}

/** Score a hit for a query; higher is better, 0 = no match. */
export function score(q: string, symbol: string, name: string): number {
  const qu = q.trim().toUpperCase();
  const qn = normalizeName(q);
  if (!qu) return 0;
  const sym = symbol.toUpperCase();
  const base = sym.split(".")[0];
  const key = normalizeName(name);
  if (sym === qu || base === qu) return 100;
  if (key === qn && qn) return 90;
  if (sym.startsWith(qu)) return 80 - Math.min(10, sym.length - qu.length);
  if (qn && key.startsWith(qn)) return 70;
  if (qn) {
    const words = key.split(" ");
    const qw = qn.split(" ");
    // every query word starts some name word ("alpha" -> Alphabet, "brk" handled by ticker)
    if (qw.every((w) => words.some((x) => x.startsWith(w)))) return 60 - Math.min(10, words.indexOf(words.find((x) => x.startsWith(qw[0]))!) * 2);
    if (key.includes(qn)) return 40;
  }
  return 0;
}

export function searchLocal(q: string, limit = 8): SearchHit[] {
  if (!q.trim()) return [];
  return index()
    .map((h) => ({ h, s: score(q, h.symbol, h.name) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.h.key.length - b.h.key.length || a.h.symbol.localeCompare(b.h.symbol))
    .slice(0, limit)
    .map(({ h }) => ({ symbol: h.symbol, name: h.name, tag: h.tag, type: h.type }));
}

/** Merge local hits with remote ones, ranking all by the same score and removing duplicates. */
export function mergeHits(q: string, local: SearchHit[], remote: SearchHit[], limit = 8): SearchHit[] {
  const seen = new Set<string>();
  const all = [...local, ...remote].filter((h) => (seen.has(h.symbol) ? false : (seen.add(h.symbol), true)));
  return all
    .map((h, i) => ({ h, s: score(q, h.symbol, h.name) || (i >= local.length ? 30 : 0), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.h);
}

interface YahooSearch {
  quotes?: { symbol?: string; shortname?: string; longname?: string; quoteType?: string; exchDisp?: string; exchange?: string }[];
}

/** Parse Yahoo Finance's /v1/finance/search response into hits (stocks, ETFs and indices only). */
export function parseYahooSearch(json: unknown): SearchHit[] {
  const quotes = (json as YahooSearch)?.quotes ?? [];
  const out: SearchHit[] = [];
  for (const q of quotes) {
    if (q.quoteType === "CRYPTOCURRENCY" && q.symbol && /-USD$/i.test(q.symbol)) {
      out.push({ symbol: q.symbol.toUpperCase(), name: (q.shortname || q.longname || q.symbol).replace(/ USD$/, ""), tag: "Crypto", type: "CRYPTO" });
      continue;
    }
    const type = q.quoteType === "EQUITY" || q.quoteType === "ETF" || q.quoteType === "INDEX" ? q.quoteType : null;
    if (!type || !q.symbol) continue;
    out.push({ symbol: q.symbol.toUpperCase(), name: q.longname || q.shortname || q.symbol, tag: type === "EQUITY" ? q.exchDisp || q.exchange || "" : type === "ETF" ? "ETF" : "Index", type });
  }
  return out;
}

// Index universes for the screeners. Each index has a bundled constituent list (used offline and as a
// fallback) and, where a free machine-readable source exists, a live list loaded by /api/universe.
import { NDX_FALLBACK } from "./universes/ndx";
import { RUT_FALLBACK } from "./universes/rut";
import { SP500_FALLBACK } from "./universes/sp500";
import { SX5E_MEMBERS } from "./universes/sx5e";
import { sectorById, sectorIdOf } from "./sectors";

export interface Member {
  symbol: string;
  name: string;
  sector?: string;
}

export type IndexId = "ndx" | "spx" | "sx5e" | "rut100";

export interface IndexDef {
  id: IndexId;
  name: string;
  short: string;
  currency: "USD" | "EUR";
  /** Ticker used as the market benchmark on the detail page. */
  benchmark: string;
  benchmarkName: string;
  /** Short description of the list shown above the table. */
  blurb: string;
  fallback: Member[];
  fallbackAsOf: string;
  /** Live list URL (CSV); null = bundled list only. */
  liveUrl: string | null;
  /** Keep only the first N members after sorting by weight (Russell 2000 top 100). */
  top?: number;
}

export const INDICES: IndexDef[] = [
  {
    id: "ndx",
    name: "Nasdaq 100",
    short: "Nasdaq 100",
    currency: "USD",
    benchmark: "SPY",
    benchmarkName: "S&P 500 (SPY)",
    blurb: "The 100 largest non-financial companies listed on the Nasdaq.",
    fallback: NDX_FALLBACK,
    fallbackAsOf: "2025",
    liveUrl: "https://raw.githubusercontent.com/Gary-Strauss/NASDAQ100_Constituents/master/data/nasdaq100_constituents.csv",
  },
  {
    id: "spx",
    name: "S&P 500",
    short: "S&P 500",
    currency: "USD",
    benchmark: "SPY",
    benchmarkName: "S&P 500 (SPY)",
    blurb: "All S&P 500 constituents (about 503 share lines). The first full run takes a few minutes.",
    fallback: SP500_FALLBACK,
    fallbackAsOf: "2025",
    liveUrl: "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv",
  },
  {
    id: "sx5e",
    name: "EURO STOXX 50",
    short: "EURO STOXX 50",
    currency: "EUR",
    benchmark: "^STOXX50E",
    benchmarkName: "EURO STOXX 50 index",
    blurb: "The 50 largest euro-area blue chips, priced in euros on their home exchanges.",
    fallback: SX5E_MEMBERS,
    fallbackAsOf: "2025",
    liveUrl: null,
  },
  {
    id: "rut100",
    name: "Russell 2000 · top 100",
    short: "Russell 2000 top 100",
    currency: "USD",
    benchmark: "IWM",
    benchmarkName: "Russell 2000 (IWM)",
    blurb: "The 100 largest Russell 2000 small caps by weight in the iShares Russell 2000 ETF (IWM).",
    fallback: RUT_FALLBACK,
    fallbackAsOf: "2025, approximate",
    liveUrl: "https://www.ishares.com/us/products/239710/ishares-russell-2000-etf/1467271812596.ajax?fileType=csv&fileName=IWM_holdings&dataType=fund",
    top: 100,
  },
];

export const indexById = (id: string | null | undefined): IndexDef => INDICES.find((x) => x.id === id) ?? INDICES[0];

// ---- CSV parsing for the live lists ----

/** Minimal RFC 4180 CSV line splitter (handles quoted fields with commas and doubled quotes). */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const normSymbol = (s: string) => s.trim().toUpperCase().replace(/[./ ]/g, "-");
const SYMBOL_OK = /^[A-Z0-9-]{1,10}$/;

/** Parse a constituents CSV with a header containing a symbol/ticker column and a name/security column. */
export function parseConstituentsCsv(text: string): Member[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const si = head.findIndex((h) => h === "symbol" || h === "ticker");
  const ni = head.findIndex((h) => h === "security" || h === "name" || h === "company" || h === "company name");
  const gi = head.findIndex((h) => h === "gics sector" || h === "gics_sector" || h === "sector");
  if (si < 0) return [];
  const seen = new Set<string>();
  const out: Member[] = [];
  for (const l of lines.slice(1)) {
    const f = splitCsvLine(l);
    const symbol = normSymbol(f[si] ?? "");
    if (!SYMBOL_OK.test(symbol) || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push({ symbol, name: ni >= 0 ? f[ni] ?? symbol : symbol, ...(gi >= 0 && f[gi] ? { sector: f[gi] } : {}) });
  }
  return out;
}

/** Parse the iShares holdings CSV (metadata lines, then a Ticker,Name,Sector,Asset Class,Market Value,Weight (%) table)
 *  into equity holdings sorted by weight, largest first. */
export function parseIsharesEquities(text: string): Member[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const hi = lines.findIndex((l) => /^"?Ticker"?\s*,/.test(l));
  if (hi < 0) return [];
  const head = splitCsvLine(lines[hi]).map((h) => h.toLowerCase());
  const ti = head.indexOf("ticker");
  const ni = head.indexOf("name");
  const si = head.indexOf("sector");
  const ai = head.indexOf("asset class");
  const wi = head.findIndex((h) => h.startsWith("weight"));
  const rows: (Member & { w: number })[] = [];
  const seen = new Set<string>();
  for (const l of lines.slice(hi + 1)) {
    if (!l.trim() || !l.includes(",")) break;
    const f = splitCsvLine(l);
    if (ai >= 0 && f[ai] !== "Equity") continue;
    const symbol = normSymbol(f[ti] ?? "");
    const w = Number((f[wi] ?? "").replace(/,/g, ""));
    if (!SYMBOL_OK.test(symbol) || !Number.isFinite(w) || seen.has(symbol)) continue;
    seen.add(symbol);
    rows.push({ symbol, name: titleCase(f[ni] ?? symbol), ...(si >= 0 && f[si] ? { sector: f[si] } : {}), w });
  }
  rows.sort((a, b) => b.w - a.w);
  return rows.map(({ w: _w, ...m }) => m);
}

/** The `top` largest equity holdings of an iShares fund. */
export function parseIsharesHoldings(text: string, top = 100): Member[] {
  return parseIsharesEquities(text)
    .slice(0, top)
    .map(({ symbol, name }) => ({ symbol, name }));
}

function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Inc|Corp|Ltd|Plc|Co|Llc|Lp|Sa|Nv|Ag)\b/g, (m) => m)
    .replace(/\b(Reit|Etf|Usd|Ii|Iii)\b/g, (m) => m.toUpperCase());
}

// ---- Sectors ----

/** iShares Russell 3000 ETF (IWV) holdings: the broad US market with GICS sector and weight. */
export const IWV_HOLDINGS_URL =
  "https://www.ishares.com/us/products/239714/ishares-russell-3000-etf/1467271812596.ajax?fileType=csv&fileName=IWV_holdings&dataType=fund";

export const SECTOR_TOP = 100;

/** Universe ids: an index id, "sectors" (the sector overview) or "sector-<id>" (one sector's stocks). */
export interface UniverseInfo {
  id: string;
  name: string;
  currency: "USD" | "EUR";
  blurb: string;
  anchor: string;
}

export function universeInfo(id: string): UniverseInfo {
  if (id === "sectors")
    return {
      id,
      name: "Sector overview",
      currency: "USD",
      blurb: "The 11 GICS sectors, each represented by its Select Sector SPDR ETF, next to the S&P 500 (SPY).",
      anchor: "sector-overview",
    };
  if (id.startsWith("sector-")) {
    const sec = sectorById(id.slice(7));
    return {
      id,
      name: sec?.name ?? id,
      currency: "USD",
      blurb: `The ${SECTOR_TOP} largest US-listed ${sec?.name ?? ""} stocks by weight in the iShares Russell 3000 ETF (IWV), i.e. by free-float market value.`,
      anchor: "sector-stocks",
    };
  }
  const d = indexById(id);
  return { id: d.id, name: d.name, currency: d.currency, blurb: d.blurb, anchor: `index-${d.id}` };
}

/** Group a member list by sector and keep the first `top` of each sector (lists are sorted by size when available). */
export function topBySector(members: Member[], sectorId: string, top = SECTOR_TOP): Member[] {
  return members.filter((m) => sectorIdOf(m.sector) === sectorId).slice(0, top);
}

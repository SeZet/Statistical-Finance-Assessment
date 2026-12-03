// GICS sectors for the sector screener: the 100 largest US stocks per sector, plus the matching
// Select Sector SPDR ETF as a sector-level proxy for the overview.

export interface SectorDef {
  id: string;
  name: string;
  etf: string;
  etfName: string;
}

export const SECTORS: SectorDef[] = [
  { id: "tech", name: "Information Technology", etf: "XLK", etfName: "Technology Select Sector SPDR" },
  { id: "comm", name: "Communication Services", etf: "XLC", etfName: "Communication Services Select Sector SPDR" },
  { id: "discr", name: "Consumer Discretionary", etf: "XLY", etfName: "Consumer Discretionary Select Sector SPDR" },
  { id: "staples", name: "Consumer Staples", etf: "XLP", etfName: "Consumer Staples Select Sector SPDR" },
  { id: "health", name: "Health Care", etf: "XLV", etfName: "Health Care Select Sector SPDR" },
  { id: "fin", name: "Financials", etf: "XLF", etfName: "Financial Select Sector SPDR" },
  { id: "ind", name: "Industrials", etf: "XLI", etfName: "Industrial Select Sector SPDR" },
  { id: "energy", name: "Energy", etf: "XLE", etfName: "Energy Select Sector SPDR" },
  { id: "mat", name: "Materials", etf: "XLB", etfName: "Materials Select Sector SPDR" },
  { id: "re", name: "Real Estate", etf: "XLRE", etfName: "Real Estate Select Sector SPDR" },
  { id: "util", name: "Utilities", etf: "XLU", etfName: "Utilities Select Sector SPDR" },
];

export const SECTOR_MARKET = { symbol: "SPY", name: "S&P 500 (whole market)" };

export const sectorById = (id: string) => SECTORS.find((s) => s.id === id);

/** Map the sector labels used by iShares ("Information Technology", "Communication", ...) and by GICS
 *  lists ("Communication Services", ...) to a sector id. */
export function sectorIdOf(label: string | undefined): string | null {
  const s = (label ?? "").toLowerCase().trim();
  if (!s) return null;
  if (s.startsWith("information tech") || s === "technology") return "tech";
  if (s.startsWith("communication") || s.startsWith("telecom")) return "comm";
  if (s.startsWith("consumer disc") || s === "consumer cyclical") return "discr";
  if (s.startsWith("consumer staples") || s === "consumer defensive") return "staples";
  if (s.startsWith("health")) return "health";
  if (s.startsWith("financ")) return "fin";
  if (s.startsWith("industrial")) return "ind";
  if (s.startsWith("energy")) return "energy";
  if (s.startsWith("material") || s === "basic materials") return "mat";
  if (s.startsWith("real estate")) return "re";
  if (s.startsWith("utilit")) return "util";
  return null;
}

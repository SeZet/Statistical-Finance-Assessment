// Fundamental data (EODHD financial statements), point-in-time snapshots, life cycle phases and
// the metric weights used by the fundamental scores.
//
// Point-in-time care:
//  * A statement is only "known" from its filing date (10-Q / 10-K). Without a filing date we assume
//    45 days after a quarter and 90 days after a fiscal year, which is the usual SEC deadline.
//  * The signals switch on at the first close AFTER that date.
//  * Statements are the latest version EODHD holds, so restatements are not undone. This is a small,
//    documented look-ahead that no budget data source avoids.
//  * Market value uses the share count known at the time and a split-adjusted price, so stock splits do
//    not create fake jumps in valuation.
import { isNum } from "./stats";

// ---------------------------------------------------------------- types

export interface FundPeriod {
  /** fiscal period end */
  end: string;
  /** first day the numbers are public (filing date or the deadline estimate) */
  known: string;
  /** months covered: 3 (quarter), 6 (half year) or 12 (fiscal year) */
  months: number;
  // flows over the period
  revenue: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
  netIncome: number | null;
  ebitda: number | null;
  interest: number | null; // interest expense, positive
  ocf: number | null; // operating cash flow
  capex: number | null; // capital expenditure, positive
  cfi: number | null; // investing cash flow (signed)
  cff: number | null; // financing cash flow (signed)
  dividends: number | null; // dividends paid, positive
  buybacks: number | null; // net share repurchases, positive = buying back, negative = issuing
  // balances at period end
  totalAssets: number | null;
  equity: number | null;
  cash: number | null;
  debt: number | null;
  currentAssets: number | null;
  currentLiab: number | null;
  shares: number | null;
}

export interface FundamentalsData {
  symbol: string;
  code: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  /** currency of the financial statements (ISO code), null if unknown */
  currency: string | null;
  quarterly: FundPeriod[];
  yearly: FundPeriod[];
  source: string;
}

const FLOW_KEYS = ["revenue", "grossProfit", "operatingIncome", "netIncome", "ebitda", "interest", "ocf", "capex", "cfi", "cff", "dividends", "buybacks"] as const;
const BAL_KEYS = ["totalAssets", "equity", "cash", "debt", "currentAssets", "currentLiab", "shares"] as const;
type FlowKey = (typeof FLOW_KEYS)[number];
type BalKey = (typeof BAL_KEYS)[number];
type Flows = Record<FlowKey, number | null>;
type Balances = Record<BalKey, number | null>;

// ---------------------------------------------------------------- life cycle phases

export const PHASES = [
  {
    id: "startup",
    name: "Start up",
    color: "#a855f7",
    short: "Losing money or burning cash while building the business.",
    rule: "Operating profit or operating cash flow over the last 12 months is negative (and sales are not shrinking).",
  },
  {
    id: "hypergrowth",
    name: "Hyper growth",
    color: "#2563eb",
    short: "Profitable or cash-generative, with sales growing 20% a year or more.",
    rule: "Operating profit and operating cash flow are positive and sales grew at least 20% over the last 12 months.",
  },
  {
    id: "opleverage",
    name: "Operating leverage",
    color: "#0d9488",
    short: "Growth is slowing but profits scale faster than sales; most cash is reinvested.",
    rule: "Profitable, sales growth between 5% and 20%, and less than half of operating cash flow paid out as dividends and buybacks.",
  },
  {
    id: "capreturn",
    name: "Capital return",
    color: "#ca8a04",
    short: "Mature: slow growth, and a large share of cash is returned to shareholders.",
    rule: "Profitable, and either half or more of operating cash flow goes to dividends and buybacks, or sales growth is below 5%.",
  },
  {
    id: "decline",
    name: "Decline",
    color: "#dc2626",
    short: "Sales shrinking, with margins or cash flow deteriorating.",
    rule: "Sales fell more than 10%, or sales fell and the operating margin shrank or operating cash flow turned negative.",
  },
] as const;

export type PhaseId = (typeof PHASES)[number]["id"];
export const PHASE_IDS: PhaseId[] = PHASES.map((p) => p.id);

export const PHASE_THRESHOLDS = { hyperGrowth: 0.2, slowGrowth: 0.05, payout: 0.5, sharpDecline: -0.1 };

// ---------------------------------------------------------------- metrics

export type Pillar = "value" | "quality" | "health" | "growth";
export const PILLARS: { id: Pillar; name: string }[] = [
  { id: "value", name: "Value" },
  { id: "quality", name: "Quality" },
  { id: "health", name: "Financial health" },
  { id: "growth", name: "Growth" },
];

export interface MetricDef {
  id: string;
  name: string;
  pillar: Pillar;
  /** +1 when higher is better, -1 when lower is better */
  dir: 1 | -1;
  fmt: "pct" | "x" | "pp" | "yrs";
  help: string;
}

export const METRICS: MetricDef[] = [
  { id: "ey", name: "Earnings yield", pillar: "value", dir: 1, fmt: "pct", help: "Net income (12 months) / market value. The inverse of the P/E ratio." },
  { id: "bm", name: "Book to market", pillar: "value", dir: 1, fmt: "x", help: "Shareholders' equity / market value. The inverse of price-to-book." },
  { id: "fcfy", name: "Free-cash-flow yield", pillar: "value", dir: 1, fmt: "pct", help: "(Operating cash flow − capex, 12 months) / market value." },
  { id: "sev", name: "Sales to EV", pillar: "value", dir: 1, fmt: "x", help: "Revenue (12 months) / enterprise value. Works for companies without profits." },
  { id: "shy", name: "Shareholder yield", pillar: "value", dir: 1, fmt: "pct", help: "(Dividends + net buybacks, 12 months) / market value." },
  { id: "roe", name: "Return on equity", pillar: "quality", dir: 1, fmt: "pct", help: "Net income (12 months) / average equity. Missing when equity is negative." },
  { id: "gpa", name: "Gross profit / assets", pillar: "quality", dir: 1, fmt: "pct", help: "Gross profitability (Novy-Marx): gross profit (12 months) / total assets." },
  { id: "opm", name: "Operating margin", pillar: "quality", dir: 1, fmt: "pct", help: "Operating income / revenue, 12 months." },
  { id: "dopm", name: "Margin change (1 year)", pillar: "quality", dir: 1, fmt: "pp", help: "Operating margin now minus a year ago, in percentage points. The footprint of operating leverage." },
  { id: "accr", name: "Accruals", pillar: "quality", dir: -1, fmt: "pct", help: "(Net income − operating cash flow) / total assets. Profits not backed by cash; lower is better." },
  { id: "lev", name: "Debt / assets", pillar: "health", dir: -1, fmt: "pct", help: "Total debt / total assets; lower is better." },
  { id: "icov", name: "Interest cover", pillar: "health", dir: 1, fmt: "x", help: "Operating income / interest expense, capped at 100×." },
  { id: "cr", name: "Current ratio", pillar: "health", dir: 1, fmt: "x", help: "Current assets / current liabilities." },
  { id: "runway", name: "Cash runway", pillar: "health", dir: 1, fmt: "yrs", help: "Cash / yearly cash burn (negative free cash flow), capped at 10 years; 10 when free cash flow is positive." },
  { id: "revg", name: "Revenue growth (1 year)", pillar: "growth", dir: 1, fmt: "pct", help: "Revenue over the last 12 months vs the 12 months before." },
  { id: "nig", name: "Earnings growth (1 year)", pillar: "growth", dir: 1, fmt: "pct", help: "Change in 12-month net income relative to the absolute level a year ago, capped at ±300%." },
];
export const METRIC_IDS = METRICS.map((m) => m.id);
export const metricById = (id: string) => METRICS.find((m) => m.id === id)!;

/**
 * Metric weights of the life-cycle-aware score. Each phase stresses what investors and research say
 * matters at that stage. Missing metrics are skipped and the remaining weights rescaled.
 */
export const PHASE_WEIGHTS: Record<PhaseId, Partial<Record<string, number>>> = {
  // survival and traction: sales growth, unit economics (gross profitability), cash runway, balance sheet; P/E is meaningless
  startup: { revg: 3, gpa: 2, dopm: 1, runway: 3, cr: 1, lev: 1, sev: 1 },
  // growth at a sensible price: growth and its quality, valued on sales
  hypergrowth: { revg: 3, gpa: 2, dopm: 1, nig: 0.5, sev: 1.5, runway: 1, lev: 1 },
  // margins expanding: margin change and profit growth lead, valuation starts to matter
  opleverage: { dopm: 2.5, nig: 2, opm: 1, roe: 1, revg: 1, fcfy: 1, ey: 1, accr: 0.5, lev: 0.5, icov: 0.5 },
  // cash machines: valuation on cash, payouts, and the quality to sustain them
  capreturn: { fcfy: 2, ey: 1.5, shy: 1.5, bm: 0.5, roe: 1.5, accr: 1, lev: 1, icov: 1, revg: 0.5 },
  // avoid value traps: balance sheet first, then cheapness and signs of stabilising margins
  decline: { lev: 2, icov: 1.5, cr: 1, fcfy: 1.5, bm: 1, accr: 1, dopm: 1, roe: 0.5, revg: 0.5 },
};

/** Weights of the plain score: the four pillars count equally, metrics equally within a pillar. */
export const PLAIN_WEIGHTS: Record<string, number> = Object.fromEntries(
  METRICS.map((m) => [m.id, 1 / METRICS.filter((x) => x.pillar === m.pillar).length]),
);

export interface Snapshot {
  /** metric values in METRICS order (NaN when unavailable) */
  x: number[];
  phase: PhaseId | null;
  /** inputs behind the phase, for display */
  info: { revenue: number | null; revg: number | null; opm: number | null; dopm: number | null; ocf: number | null; cfi: number | null; cff: number | null; payout: number | null; mcap: number | null };
  periodEnd: string;
}

// ---------------------------------------------------------------- EODHD parsing

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "" || v === "None") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
};
const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const abs = (v: number | null) => (v === null ? null : Math.abs(v));
const first = (...xs: (number | null)[]) => xs.find((x) => x !== null) ?? null;
const addDays = (d: string, k: number) => new Date(Date.parse(d) + k * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

type Rec = Record<string, unknown>;

function statementMap(fin: Rec | undefined, name: string, freq: "quarterly" | "yearly"): Map<string, Rec> {
  const out = new Map<string, Rec>();
  const block = (fin?.[name] as Rec | undefined)?.[freq] as Rec | undefined;
  if (!block || typeof block !== "object") return out;
  for (const [k, v] of Object.entries(block)) {
    if (!v || typeof v !== "object") continue;
    const d = day((v as Rec).date) ?? day(k);
    if (d) out.set(d, v as Rec);
  }
  return out;
}

function parsePeriods(fin: Rec | undefined, freq: "quarterly" | "yearly", sharesByDate: Map<string, number>): FundPeriod[] {
  const inc = statementMap(fin, "Income_Statement", freq);
  const bal = statementMap(fin, "Balance_Sheet", freq);
  const cf = statementMap(fin, "Cash_Flow", freq);
  const ends = [...new Set([...inc.keys(), ...cf.keys()])].sort();
  const out: FundPeriod[] = [];
  for (const end of ends) {
    const i = inc.get(end) ?? {};
    const b = bal.get(end) ?? {};
    const c = cf.get(end) ?? {};
    const revenue = num(i.totalRevenue);
    if (revenue === null && num(c.totalCashFromOperatingActivities) === null) continue;
    const cogs = num(i.costOfRevenue);
    const sale = num(c.salePurchaseOfStock);
    const ltd = num(b.longTermDebt);
    const std_ = first(num(b.shortLongTermDebt), num(b.shortTermDebt));
    const debtTotal = first(num(b.shortLongTermDebtTotal), ltd !== null || std_ !== null ? (ltd ?? 0) + (std_ ?? 0) : null);
    const filing = first(...[i.filing_date, b.filing_date, c.filing_date].map((x) => {
      const d = day(x);
      return d && daysBetween(end, d) >= 0 && daysBetween(end, d) <= 200 ? Date.parse(d) : null;
    }));
    const known = filing !== null ? new Date(filing).toISOString().slice(0, 10) : addDays(end, freq === "yearly" ? 90 : 45);
    out.push({
      end,
      known,
      months: freq === "yearly" ? 12 : 3,
      revenue,
      grossProfit: first(num(i.grossProfit), revenue !== null && cogs !== null ? revenue - cogs : null),
      operatingIncome: first(num(i.operatingIncome), num(i.ebit)),
      netIncome: first(num(i.netIncome), num(i.netIncomeApplicableToCommonShares), num(c.netIncome)),
      ebitda: num(i.ebitda),
      interest: abs(num(i.interestExpense)),
      ocf: num(c.totalCashFromOperatingActivities),
      capex: abs(num(c.capitalExpenditures)),
      cfi: num(c.totalCashflowsFromInvestingActivities),
      cff: num(c.totalCashFromFinancingActivities),
      dividends: abs(num(c.dividendsPaid)),
      buybacks: sale === null ? null : -sale,
      totalAssets: num(b.totalAssets),
      equity: num(b.totalStockholderEquity),
      cash: first(num(b.cashAndShortTermInvestments), num(b.cash), num(b.cashAndEquivalents)),
      debt: debtTotal,
      currentAssets: num(b.totalCurrentAssets),
      currentLiab: num(b.totalCurrentLiabilities),
      shares: first(num(b.commonStockSharesOutstanding), nearestShares(sharesByDate, end)),
    });
  }
  // infer the length of quarterly records (some European companies report half-years)
  if (freq === "quarterly") {
    for (let k = 0; k < out.length; k++) {
      const gap = k > 0 ? daysBetween(out[k - 1].end, out[k].end) : k + 1 < out.length ? daysBetween(out[k].end, out[k + 1].end) : 91;
      out[k].months = gap > 135 && gap < 230 ? 6 : 3;
    }
  }
  return normaliseSplits(out);
}

function nearestShares(m: Map<string, number>, end: string): number | null {
  if (m.has(end)) return m.get(end)!;
  let best: number | null = null;
  let bestGap = 40;
  for (const [d, v] of m) {
    const g = Math.abs(daysBetween(d, end));
    if (g < bestGap) {
      bestGap = g;
      best = v;
    }
  }
  return best;
}

const SPLIT_RATIOS = [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 40, 50];

/** Bring share counts before a stock split onto today's basis (a 4-for-1 split multiplies earlier counts by 4). */
export function normaliseSplits(periods: FundPeriod[]): FundPeriod[] {
  const idx = periods.map((p, i) => (isNum(p.shares) && p.shares! > 0 ? i : -1)).filter((i) => i >= 0);
  const raw = idx.map((i) => periods[i].shares!);
  let factor = 1; // multiplier that brings a raw count onto today's basis
  for (let k = idx.length - 2; k >= 0; k--) {
    const r = raw[k + 1] / raw[k];
    const ratio = r >= 1 ? r : 1 / r;
    const hit = SPLIT_RATIOS.find((s) => Math.abs(ratio / s - 1) < 0.03);
    if (hit && ratio > 1.4) factor *= r >= 1 ? hit : 1 / hit;
    periods[idx[k]].shares = raw[k] * factor;
  }
  return periods;
}

/** Parse the EODHD /fundamentals response. Returns null for ETFs, funds and tickers without statements. */
export function parseFundamentals(json: unknown, symbol: string, code: string): FundamentalsData | null {
  const j = json as Rec | null;
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  const g = (j.General ?? {}) as Rec;
  const fin = findFinancials(j);
  if (!fin) return null;
  const sharesByDate = new Map<string, number>();
  const os = (j.outstandingShares as Rec | undefined)?.quarterly as Rec | undefined;
  if (os && typeof os === "object")
    for (const v of Object.values(os) as Rec[]) {
      const d = day(v?.dateFormatted);
      const s = num(v?.shares);
      if (d && s) sharesByDate.set(d, s);
    }
  const quarterly = parsePeriods(fin, "quarterly", sharesByDate);
  const yearly = parsePeriods(fin, "yearly", sharesByDate);
  if (quarterly.length < 4 && yearly.length < 2) return null;
  const cur =
    ((fin.Income_Statement as Rec | undefined)?.currency_symbol as string | undefined) ??
    ((fin.Balance_Sheet as Rec | undefined)?.currency_symbol as string | undefined) ??
    (g.CurrencyCode as string | undefined) ??
    null;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    symbol,
    code,
    name: str(g.Name),
    sector: str(g.GicSector) ?? str(g.Sector),
    industry: str(g.GicIndustry) ?? str(g.Industry),
    currency: cur ? cur.toUpperCase() : null,
    quarterly,
    yearly,
    source: "EODHD",
  };
}

/** The Financials block, whether the response is the full object, a filtered one, or the block itself. */
function findFinancials(j: Rec): Rec | undefined {
  const isFin = (x: unknown) => !!x && typeof x === "object" && ["Income_Statement", "Balance_Sheet", "Cash_Flow"].some((k) => k in (x as Rec));
  if (isFin(j.Financials)) return j.Financials as Rec;
  if (isFin(j)) return j;
  // filtered responses can key sections by their path, e.g. "Financials::Income_Statement"
  const out: Rec = {};
  for (const [k, v] of Object.entries(j)) {
    const m = k.match(/^Financials::(Income_Statement|Balance_Sheet|Cash_Flow)$/);
    if (m) out[m[1]] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Short description of a response's shape, for troubleshooting (no values). */
export function describeShape(json: unknown): Record<string, unknown> {
  if (!json || typeof json !== "object") return { type: typeof json, value: typeof json === "string" ? String(json).slice(0, 200) : null };
  if (Array.isArray(json)) return { type: "array", length: json.length };
  const j = json as Rec;
  const fin = findFinancials(j);
  const count = (name: string, f: string) => {
    const b = (fin?.[name] as Rec | undefined)?.[f];
    return b && typeof b === "object" ? Object.keys(b).length : null;
  };
  return {
    topKeys: Object.keys(j).slice(0, 30),
    financialsFound: !!fin,
    financialsKeys: fin ? Object.keys(fin) : null,
    incomeQuarterly: count("Income_Statement", "quarterly"),
    incomeYearly: count("Income_Statement", "yearly"),
    balanceQuarterly: count("Balance_Sheet", "quarterly"),
    cashFlowQuarterly: count("Cash_Flow", "quarterly"),
  };
}

/** EODHD /fundamentals code for a Yahoo-style symbol, or null for indices, crypto, FX and demo tickers. */
export function isFundamentalsSymbol(symbol: string): boolean {
  const s = symbol.toUpperCase();
  return !(s.startsWith("^") || s.startsWith("DEMO") || /-(USD|EUR|USDT|BTC)$/.test(s) || s.includes("="));
}

// ---------------------------------------------------------------- point-in-time aggregation

function sumFlows(ps: FundPeriod[]): Flows {
  const out = {} as Flows;
  for (const k of FLOW_KEYS) {
    let s = 0;
    let ok = true;
    for (const p of ps) {
      const v = p[k];
      if (v === null) {
        ok = false;
        break;
      }
      s += v;
    }
    out[k] = ok ? s : null;
  }
  return out;
}

/** Trailing 12 months of flows ending with periods[endIdx], or null if the periods do not cover 12 consecutive months. */
function ttmEnding(periods: FundPeriod[], endIdx: number): Flows | null {
  if (endIdx < 0) return null;
  const used: FundPeriod[] = [];
  let months = 0;
  for (let k = endIdx; k >= 0 && months < 12; k--) {
    const p = periods[k];
    if (used.length) {
      const gap = daysBetween(p.end, used[used.length - 1].end);
      if (Math.abs(gap - used[used.length - 1].months * 30.4) > 25) return null; // a missing period
    }
    used.push(p);
    months += p.months;
  }
  return months === 12 ? sumFlows(used) : null;
}

const balancesOf = (p: FundPeriod): Balances => Object.fromEntries(BAL_KEYS.map((k) => [k, p[k]])) as Balances;

interface FundState {
  end: string;
  ttm: Flows;
  ttmPrev: Flows | null;
  bal: Balances;
  balPrev: Balances | null;
}

/** Latest fundamentals known on `asOf`: 12-month flows, the same a year earlier, and balances. */
export function fundStateAt(data: FundamentalsData, asOf: string): FundState | null {
  const q = data.quarterly;
  let i = -1;
  for (let k = 0; k < q.length; k++) if (q[k].known < asOf) i = k;
  if (i >= 0) {
    const ttm = ttmEnding(q, i);
    if (ttm) {
      const target = addDays(q[i].end, -365);
      let j = -1;
      for (let k = 0; k < i; k++) if (Math.abs(daysBetween(q[k].end, target)) <= 20) j = k;
      return { end: q[i].end, ttm, ttmPrev: j >= 0 ? ttmEnding(q, j) : null, bal: balancesOf(q[i]), balPrev: j >= 0 ? balancesOf(q[j]) : null };
    }
  }
  // fall back to annual reports
  const y = data.yearly;
  let a = -1;
  for (let k = 0; k < y.length; k++) if (y[k].known < asOf) a = k;
  if (a < 0) return null;
  // a newer quarterly balance sheet is still the best balance information
  const bal = i >= 0 && q[i].end > y[a].end ? balancesOf(q[i]) : balancesOf(y[a]);
  const prevOk = a > 0 && Math.abs(daysBetween(y[a - 1].end, y[a].end) - 365) < 40;
  return { end: y[a].end, ttm: sumFlows([y[a]]), ttmPrev: prevOk ? sumFlows([y[a - 1]]) : null, bal, balPrev: prevOk ? balancesOf(y[a - 1]) : null };
}

const div = (a: number | null, b: number | null) => (a === null || b === null || b === 0 ? NaN : a / b);
const clip = (x: number, lo: number, hi: number) => (isNum(x) ? Math.max(lo, Math.min(hi, x)) : NaN);

/** Classify the life cycle phase from 12-month flows (see PHASES for the rules). */
export function classifyPhase(i: { revg: number | null; opInc: number | null; ocf: number | null; dopm: number | null; payout: number | null }): PhaseId | null {
  if (i.ocf === null && i.opInc === null) return null;
  const T = PHASE_THRESHOLDS;
  const g = i.revg;
  const losing = (i.opInc !== null && i.opInc < 0) || (i.ocf !== null && i.ocf < 0);
  if (g !== null && (g < T.sharpDecline || (g < 0 && ((i.dopm !== null && i.dopm < 0) || (i.ocf !== null && i.ocf < 0))))) return "decline";
  if (losing) return "startup";
  if (g !== null && g >= T.hyperGrowth) return "hypergrowth";
  if ((i.payout !== null && i.payout >= T.payout) || (g !== null && g < T.slowGrowth)) return "capreturn";
  return "opleverage";
}

/**
 * Metrics and phase at one date.
 * @param price split-adjusted close on that date (not dividend-adjusted)
 * @param priced false when the statements are in another currency than the price (e.g. ADRs): valuation is skipped
 */
export function snapshot(st: FundState, price: number, priced = true): Snapshot {
  const { ttm, ttmPrev, bal, balPrev } = st;
  const mcap = priced && bal.shares && bal.shares > 0 && price > 0 ? bal.shares * price : null;
  const ev = mcap !== null ? mcap + (bal.debt ?? 0) - (bal.cash ?? 0) : null;
  const fcf = ttm.ocf !== null ? ttm.ocf - (ttm.capex ?? 0) : null;
  const opm = div(ttm.operatingIncome, ttm.revenue);
  const opmPrev = ttmPrev ? div(ttmPrev.operatingIncome, ttmPrev.revenue) : NaN;
  const dopm = isNum(opm) && isNum(opmPrev) && ttm.revenue! > 0 && ttmPrev!.revenue! > 0 ? opm - opmPrev : NaN;
  const revg = ttmPrev && ttmPrev.revenue !== null && ttmPrev.revenue > 0 && ttm.revenue !== null ? ttm.revenue / ttmPrev.revenue - 1 : NaN;
  const nig = ttmPrev && ttmPrev.netIncome !== null && ttm.netIncome !== null ? (ttm.netIncome - ttmPrev.netIncome) / Math.max(Math.abs(ttmPrev.netIncome), 1e-9) : NaN;
  const avgEq = balPrev && balPrev.equity !== null && bal.equity !== null ? (bal.equity + balPrev.equity) / 2 : bal.equity;
  const payoutCash = (ttm.dividends ?? 0) + Math.max(0, ttm.buybacks ?? 0);
  const payout = ttm.ocf !== null && ttm.ocf > 0 && (ttm.dividends !== null || ttm.buybacks !== null) ? payoutCash / ttm.ocf : null;
  const icov =
    ttm.operatingIncome === null ? NaN : ttm.interest === null || ttm.interest <= 0 ? (ttm.operatingIncome > 0 ? 100 : NaN) : clip(ttm.operatingIncome / ttm.interest, -100, 100);
  const runway = fcf === null ? NaN : fcf >= 0 ? 10 : bal.cash !== null ? clip(bal.cash / -fcf, 0, 10) : NaN;

  const vals: Record<string, number> = {
    ey: mcap ? div(ttm.netIncome, mcap) : NaN,
    bm: mcap ? div(bal.equity, mcap) : NaN,
    fcfy: mcap ? div(fcf, mcap) : NaN,
    sev: ev && ev > 0 ? div(ttm.revenue, ev) : NaN,
    shy: mcap && (ttm.dividends !== null || ttm.buybacks !== null) ? ((ttm.dividends ?? 0) + (ttm.buybacks ?? 0)) / mcap : NaN,
    roe: avgEq !== null && avgEq > 0 ? clip(div(ttm.netIncome, avgEq), -2, 2) : NaN,
    gpa: div(ttm.grossProfit, bal.totalAssets),
    opm: clip(opm, -2, 1),
    dopm: clip(dopm, -1, 1),
    accr: ttm.netIncome !== null && ttm.ocf !== null ? div(ttm.netIncome - ttm.ocf, bal.totalAssets) : NaN,
    lev: bal.debt !== null ? div(bal.debt, bal.totalAssets) : NaN,
    icov,
    cr: clip(div(bal.currentAssets, bal.currentLiab), 0, 10),
    runway,
    revg: clip(revg, -1, 5),
    nig: clip(nig, -3, 3),
  };
  const phase = classifyPhase({
    revg: isNum(revg) ? revg : null,
    opInc: ttm.operatingIncome,
    ocf: ttm.ocf,
    dopm: isNum(dopm) ? dopm : null,
    payout,
  });
  return {
    x: METRICS.map((m) => (isNum(vals[m.id]) ? vals[m.id] : NaN)),
    phase,
    info: { revenue: ttm.revenue, revg: isNum(revg) ? revg : null, opm: isNum(opm) ? opm : null, dopm: isNum(dopm) ? dopm : null, ocf: ttm.ocf, cfi: ttm.cfi, cff: ttm.cff, payout, mcap },
    periodEnd: st.end,
  };
}

/**
 * Split-adjusted closes. Some sources return raw closes (a 4-for-1 split shows as a 75% drop); the
 * ratio close / adjusted close then jumps on the split day, which is undone here. Already
 * split-adjusted series pass through unchanged.
 */
export function splitAdjustedCloses(close: number[], adjClose: number[]): number[] {
  const n = close.length;
  const out = close.slice();
  let factor = 1;
  for (let t = n - 1; t > 0; t--) {
    const r1 = close[t] / adjClose[t];
    const r0 = close[t - 1] / adjClose[t - 1];
    out[t] = close[t] * factor;
    if (isNum(r0) && isNum(r1) && r1 > 0) {
      const j = r0 / r1;
      const ratio = j >= 1 ? j : 1 / j;
      const hit = SPLIT_RATIOS.find((s) => Math.abs(ratio / s - 1) < 0.03);
      if (hit && ratio > 1.4) factor *= j >= 1 ? 1 / hit : hit;
    }
  }
  if (n) out[0] = close[0] * factor;
  return out;
}

/** Whether statement currency and price currency match, so that valuation ratios make sense. */
export function pricedIn(data: FundamentalsData, priceCurrency: string): boolean {
  return !data.currency || data.currency === priceCurrency.toUpperCase();
}

// ---------------------------------------------------------------- scores

/** Weighted average of metric percentiles (0..1, already oriented so higher = better). NaN if too little data. */
export function weightedScore(pct: number[], weights: Partial<Record<string, number>>, minWeightShare = 0.4): number {
  let s = 0;
  let w = 0;
  let wAll = 0;
  METRICS.forEach((m, k) => {
    const wk = weights[m.id] ?? 0;
    if (!wk) return;
    wAll += wk;
    if (!isNum(pct[k])) return;
    s += wk * pct[k];
    w += wk;
  });
  return w > 0 && w >= minWeightShare * wAll ? s / w : NaN;
}

export function pillarScore(pct: number[], pillar: Pillar): number {
  const w: Record<string, number> = {};
  for (const m of METRICS) if (m.pillar === pillar) w[m.id] = 1;
  return weightedScore(pct, w, 0.3);
}

export const plainScore = (pct: number[]) => {
  // equal pillar weights over the pillars that have data
  const ps = PILLARS.map((p) => pillarScore(pct, p.id)).filter(isNum);
  return ps.length >= 2 ? ps.reduce((a, b) => a + b, 0) / ps.length : NaN;
};

export const lifeCycleScore = (pct: number[], phase: PhaseId | null) => (phase ? weightedScore(pct, PHASE_WEIGHTS[phase]) : plainScore(pct));

// ---------------------------------------------------------------- series for the single-stock analysis

export interface FundamentalSeries {
  /** phase index (PHASE_IDS) per bar, NaN before data */
  phase: number[];
  /** composite scores vs the stock's own history, 0..1 */
  plain: number[];
  lifeCycle: number[];
  /** latest snapshot and the month-end history behind the own-history percentiles */
  latest: Snapshot | null;
  latestPct: number[];
  history: { d: string; snap: Snapshot }[];
  /** whether valuation ratios were computed */
  priced: boolean;
  firstKnown: string | null;
}

const MIN_OWN_HISTORY = 12; // months of own history before a percentile is meaningful

/** Percentile of x among the values (0..1, ties count half), oriented by dir. */
export function percentileOf(values: number[], x: number, dir: 1 | -1): number {
  if (!isNum(x)) return NaN;
  let below = 0;
  let eq = 0;
  let n = 0;
  for (const v of values) {
    if (!isNum(v)) continue;
    n++;
    if (v < x) below++;
    else if (v === x) eq++;
  }
  if (!n) return NaN;
  const p = (below + 0.5 * eq) / n;
  return dir === 1 ? p : 1 - p;
}

/**
 * Walk-forward fundamental series aligned to `dates`: each bar uses only statements published before
 * it, and its percentiles compare today's metrics with the stock's own earlier month-end values.
 */
export function fundamentalSeries(dates: string[], closes: number[], adjCloses: number[], data: FundamentalsData, priceCurrency: string): FundamentalSeries {
  const n = dates.length;
  const priced = pricedIn(data, priceCurrency);
  const px = splitAdjustedCloses(closes, adjCloses);
  const phase = new Array(n).fill(NaN);
  const plain = new Array(n).fill(NaN);
  const lc = new Array(n).fill(NaN);
  const pool: number[][] = METRICS.map(() => []);
  const history: { d: string; snap: Snapshot }[] = [];
  let state: FundState | null = null;
  let stateKey = "";
  let latest: Snapshot | null = null;
  let latestPct: number[] = METRICS.map(() => NaN);
  let firstKnown: string | null = null;
  for (let t = 0; t < n; t++) {
    // the state changes only when a new statement becomes known; recompute cheaply by key
    const st = fundStateAt(data, dates[t]);
    const key = st ? st.end : "";
    if (key !== stateKey) {
      state = st;
      stateKey = key;
    }
    if (!state) continue;
    if (!firstKnown) firstKnown = dates[t];
    const snap = snapshot(state, px[t], priced);
    const pct = METRICS.map((m, k) => (pool[k].length >= MIN_OWN_HISTORY ? percentileOf(pool[k], snap.x[k], m.dir) : NaN));
    if (snap.phase) phase[t] = PHASE_IDS.indexOf(snap.phase);
    plain[t] = plainScore(pct);
    lc[t] = lifeCycleScore(pct, snap.phase);
    latest = snap;
    latestPct = pct;
    const monthEnd = t + 1 < n ? dates[t + 1].slice(0, 7) !== dates[t].slice(0, 7) : false;
    if (monthEnd) {
      METRICS.forEach((_, k) => pool[k].push(snap.x[k]));
      history.push({ d: dates[t], snap });
    }
  }
  return { phase, plain, lifeCycle: lc, latest, latestPct, history, priced, firstKnown };
}

/** Phase of each reported period (for the timeline), using the statements as of their own publication. */
export function phaseTimeline(data: FundamentalsData): { end: string; known: string; phase: PhaseId | null; revg: number | null; opm: number | null; ocf: number | null; cfi: number | null; cff: number | null; payout: number | null }[] {
  const out = [];
  const periods = data.quarterly.length >= 8 ? data.quarterly : data.yearly;
  for (const p of periods) {
    const st = fundStateAt(data, addDays(p.known, 1));
    if (!st || st.end !== p.end) continue;
    const s = snapshot(st, NaN, false);
    out.push({ end: p.end, known: p.known, phase: s.phase, revg: s.info.revg, opm: s.info.opm, ocf: s.info.ocf, cfi: s.info.cfi, cff: s.info.cff, payout: s.info.payout });
  }
  return out;
}

// ---------------------------------------------------------------- synthetic data for demos and tests

/** Quarterly statements for a synthetic company that moves through all five phases. */
export function syntheticFundamentals(dates: string[], seed = 1, symbol = "DEMO"): FundamentalsData {
  let s = seed * 7919 + 104729;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const sectors = ["Information Technology", "Health Care", "Industrials", "Consumer Discretionary", "Financials"];
  const quarterly: FundPeriod[] = [];
  if (!dates.length) return { symbol, code: symbol, name: null, sector: sectors[seed % sectors.length], industry: null, currency: null, quarterly, yearly: [], source: "Synthetic demo data" };
  const start = Date.parse(dates[0]) - 400 * 86400000;
  const endAll = Date.parse(dates[dates.length - 1]);
  const nQ = Math.floor((endAll - start) / (91.3 * 86400000));
  let rev = 50 + 30 * rnd();
  let shares = 100;
  const endLife = 0.3 + 0.7 * rnd(); // where in its life cycle the company is today
  for (let k = 0; k < nQ; k++) {
    const life = (endLife * (k + 1)) / nQ; // 0..1 through the life cycle
    const growth = life < 0.15 ? 0.09 : life < 0.35 ? 0.06 : life < 0.6 ? 0.03 : life < 0.85 ? 0.008 : -0.04;
    rev *= 1 + growth + 0.02 * (rnd() - 0.5);
    const margin = life < 0.15 ? -0.25 + life : life < 0.35 ? 0.05 + 0.3 * (life - 0.15) : life < 0.6 ? 0.11 + 0.3 * (life - 0.35) : life < 0.85 ? 0.18 : 0.18 - 0.6 * (life - 0.85);
    const opInc = rev * (margin + 0.02 * (rnd() - 0.5));
    const ocf = opInc + rev * 0.04;
    const capex = rev * (life < 0.35 ? 0.15 : 0.05);
    const payoutShare = life < 0.6 ? 0 : 0.7;
    const dividends = Math.max(0, ocf) * payoutShare * 0.5;
    const buybacks = Math.max(0, ocf) * payoutShare * 0.5;
    if (life < 0.3) shares *= 1.01;
    const end = new Date(start + (k + 1) * 91.3 * 86400000).toISOString().slice(0, 10);
    quarterly.push({
      end,
      known: addDays(end, 35),
      months: 3,
      revenue: rev,
      grossProfit: rev * 0.5,
      operatingIncome: opInc,
      netIncome: opInc * 0.8,
      ebitda: opInc + rev * 0.05,
      interest: rev * 0.01,
      ocf,
      capex,
      cfi: -capex,
      cff: life < 0.3 ? capex * 0.8 : -(dividends + buybacks),
      dividends,
      buybacks,
      totalAssets: rev * 6,
      equity: rev * 3,
      cash: rev * 1.2,
      debt: rev * (life > 0.85 ? 2.5 : 1),
      currentAssets: rev * 2,
      currentLiab: rev * 1.2,
      shares,
    });
  }
  return { symbol, code: symbol, name: null, sector: sectors[seed % sectors.length], industry: null, currency: null, quarterly, yearly: [], source: "Synthetic demo data" };
}

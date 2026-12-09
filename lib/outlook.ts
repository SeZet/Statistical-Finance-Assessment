// Plain-text outlook for the Overview tab: a rule-based synthesis of everything the analyser computed
// (trend, volatility, regime, forecast cone, tested signals, earnings, fundamentals, insiders and dividends)
// into "where the stock stands", "what return range to expect" and "is there a tested reason to trade it".
// No language model is involved: every sentence comes from a fixed rule on numbers already in the report,
// so the text is reproducible and costs nothing. Missing data (no EODHD key, ETFs, crypto) simply drops
// the sentences that need it.
import { HORIZON_LABELS, type Report } from "./analyze";
import { DIV_TREND_LABELS } from "./corporate";
import { currentQuarterTrend, nextReport, revision90 } from "./earnings";
import { PHASES, PILLARS, pillarScore } from "./fundamentals";
import { fmtDate } from "./format";
import { isNum } from "./stats";

export type OutlookVerdict = "no-edge" | "lean-up" | "lean-down" | "mixed";

export interface OutlookSection {
  id: "state" | "returns" | "fundamentals" | "earnings" | "corporate";
  title: string;
  text: string;
  /** help-guide entry for the section */
  anchor: string;
}

export interface Outlook {
  verdict: OutlookVerdict;
  /** short label for the verdict badge */
  label: string;
  tone: "neutral" | "bull" | "bear" | "warn";
  /** one or two sentences: does trading it look sensible? */
  verdictText: string;
  /** risk warnings that apply regardless of direction */
  cautions: string[];
  sections: OutlookSection[];
  /** sections skipped because their data was unavailable, with the reason */
  missing: string[];
}

export interface OutlookOptions {
  /** sections to leave out entirely (e.g. crypto and portfolios have no earnings or statements) */
  hide?: ("earnings" | "fundamentals" | "corporate")[];
  /** why the data behind a section is missing, shown in the summary */
  notes?: { earnings?: string; fundamentals?: string; insiders?: string };
}

/** Thresholds behind the rules, exported so the help guide and tests can refer to them. */
export const OUTLOOK_RULES = {
  /** fused-signal skill counts when the walk-forward IC is positive with p below this */
  skillP: 0.05,
  /** a skilled horizon only votes when its tilt is at least this many h-day standard deviations */
  minTiltSd: 0.05,
  /** RSI(14) levels for overbought / oversold */
  rsiHigh: 70,
  rsiLow: 30,
  /** GARCH volatility percentile (vs its own history) above which risk is called elevated */
  volHigh: 0.8,
  volLow: 0.2,
  /** results within this many trading days trigger an earnings caution */
  earningsDays: 10,
  /** own-history percentile above / below which a fundamentals pillar is called strong / weak */
  pillarHigh: 0.7,
  pillarLow: 0.3,
};

const pc = (x: number, d = 1) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(d)}%`;
const pcu = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const last = (xs: number[] | undefined | null) => {
  if (!xs) return NaN;
  for (let i = xs.length - 1; i >= 0; i--) if (isNum(xs[i])) return xs[i];
  return NaN;
};
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const weekdaysBetween = (a: string, b: string) => {
  let n = 0;
  const d = new Date(a + "T00:00:00Z");
  const end = Date.parse(b + "T00:00:00Z");
  while (d.getTime() < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
};

export function buildOutlook(report: Report, opt: OutlookOptions = {}): Outlook {
  const { models, perf } = report;
  const cal = models.calendar;
  const hide = new Set(opt.hide ?? []);
  const notes = opt.notes ?? {};
  const noun = report.symbol === "PORTFOLIO" ? "the portfolio" : cal.id === "crypto" ? "the coin" : "the stock";
  const Noun = noun[0].toUpperCase() + noun.slice(1);
  const sections: OutlookSection[] = [];
  const cautions: string[] = [];
  const missing: string[] = [];

  /* ------------------------------------------------------------ current state */
  const state: string[] = [];
  const price = models.prices.at(-1)!;
  const sma200 = last(models.overlays.sma200);
  const trendGap = isNum(sma200) ? price / sma200 - 1 : NaN;
  const peak = Math.max(...models.prices.slice(-cal.year));
  const offHigh = price / peak - 1;
  if (isNum(trendGap)) {
    const dir = trendGap >= 0 ? "above" : "below";
    const trend = Math.abs(trendGap) < 0.02 ? "so it has no clear long-term trend" : trendGap > 0 ? "so the long-term trend is up" : "so the long-term trend is down";
    state.push(`${Noun} trades ${pcu(Math.abs(trendGap), 1)} ${dir} its 200-day average, ${trend}.`);
  }
  const six = report.trailing.find((t) => t.label === "6 months");
  if (six && isNum(six.stock)) {
    state.push(`Over the last 6 months it returned ${pc(six.stock)}${isNum(six.benchmark) ? ` vs ${pc(six.benchmark)} for the ${report.benchmarkName}` : ""}.`);
  }
  if (isNum(offHigh)) {
    state.push(offHigh > -0.02 ? "It is at or near its 1-year high." : `It is ${pcu(-offHigh, 0)} below its 1-year high.`);
  }
  const rsi = last(models.overlays.rsi14);
  if (isNum(rsi)) {
    if (rsi >= OUTLOOK_RULES.rsiHigh) state.push(`RSI(14) is ${rsi.toFixed(0)}, which is overbought territory after a strong run.`);
    else if (rsi <= OUTLOOK_RULES.rsiLow) state.push(`RSI(14) is ${rsi.toFixed(0)}, which is oversold territory after a sharp fall.`);
  }
  const g = models.garch;
  if (isNum(g.currentVolAnnual)) {
    const level =
      g.volPercentile >= OUTLOOK_RULES.volHigh ? "elevated" : g.volPercentile <= OUTLOOK_RULES.volLow ? "unusually low" : "normal for it";
    state.push(
      `Volatility is ${level}: the GARCH model puts it at ${pcu(g.currentVolAnnual)} a year vs a long-run ${pcu(g.longRunVolAnnual)} (higher than ${pcu(g.volPercentile)} of its own history).`,
    );
    if (g.volPercentile >= OUTLOOK_RULES.volHigh) cautions.push("Volatility is elevated, so price ranges are wider than usual. Smaller positions keep the risk the same.");
  }
  const turb = models.hmm.currentTurbulent;
  if (isNum(turb)) {
    state.push(turb > 0.5 ? `The regime model sees a turbulent phase (probability ${pcu(turb)}).` : `The regime model sees a calm phase (probability of turbulence ${pcu(turb)}).`);
    if (turb > 0.5) cautions.push("The market for it is in a turbulent regime: larger daily swings and more frequent sharp drops are typical until it settles.");
  }
  if (isNum(perf.cagr)) {
    state.push(
      `Over the ${perf.years.toFixed(0)} years analysed it compounded at ${pc(perf.cagr)} a year with a Sharpe ratio of ${isNum(perf.sharpe) ? perf.sharpe.toFixed(2) : "–"} and a worst fall of ${pcu(-perf.maxDrawdown, 0)}.`,
    );
  }
  sections.push({ id: "state", title: "Current state", text: state.join(" "), anchor: "outlook-state" });

  /* ------------------------------------------------------------ return outlook */
  const fan = models.fan;
  const skillOk = (h: (typeof fan.horizons)[number]) => isNum(h.skill.ic) && h.skill.ic > 0 && h.skill.icPValue < OUTLOOK_RULES.skillP;
  const pick = [fan.horizons.find((h) => h.horizon === cal.horizons[1]), fan.horizons.at(-1)].filter(
    (h, i, a): h is (typeof fan.horizons)[number] => !!h && a.indexOf(h) === i,
  );
  const ret: string[] = [];
  for (const h of pick) {
    const lbl = HORIZON_LABELS[h.horizon] ?? `${h.horizon} ${cal.dayWord}`;
    ret.push(
      `Over the next ${lbl} the forecast cone's middle outcome is ${pc(h.p50 / fan.lastPrice - 1)} (90% range ${pc(h.p05 / fan.lastPrice - 1, 0)} to ${pc(h.p95 / fan.lastPrice - 1, 0)}), with a ${pcu(h.pUp)} chance of a rise vs ${pcu(h.pUpBaseline)} normally.`,
    );
  }
  const skilled = fan.horizons.filter(skillOk);
  if (!skilled.length) {
    ret.push(
      "The combined signals have shown no out-of-sample skill at any horizon for this ticker, so these numbers describe its usual drift and risk rather than a real forecast.",
    );
  } else {
    ret.push(
      `The combined signals have shown some out-of-sample skill at ${list(skilled.map((h) => HORIZON_LABELS[h.horizon] ?? `${h.horizon} ${cal.dayWord}`))}, so the tilt there deserves a little weight.`,
    );
  }
  // tested single signals: "Evidence of edge" (BH q < 5%, positive, beats buy-and-hold) that lean one way today
  const edgeBull = new Set<string>();
  const edgeBear = new Set<string>();
  for (const s of report.signals)
    for (const h of cal.horizons) {
      const b = s.byHorizon[h];
      if (!b || b.backtest.verdict !== "Evidence of edge") continue;
      if (b.reading.lean === "Bullish tilt") edgeBull.add(s.signal.name);
      else if (b.reading.lean === "Bearish tilt") edgeBear.add(s.signal.name);
    }
  if (edgeBull.size || edgeBear.size) {
    const parts: string[] = [];
    if (edgeBull.size) parts.push(`${list([...edgeBull])} ${edgeBull.size === 1 ? "leans" : "lean"} up`);
    if (edgeBear.size) parts.push(`${list([...edgeBear])} ${edgeBear.size === 1 ? "leans" : "lean"} down`);
    ret.push(`Signals with a statistically supported backtest that are active today: ${parts.join("; ")}.`);
  } else {
    ret.push("No single signal with a statistically supported backtest is active today.");
  }
  sections.push({ id: "returns", title: "Return outlook", text: ret.join(" "), anchor: "outlook-returns" });

  /* ------------------------------------------------------------ fundamentals */
  let declinePhase = false;
  if (!hide.has("fundamentals")) {
    const f = models.fundamentals;
    if (f?.series.latest) {
      const latest = f.series.latest;
      const phase = PHASES.find((p) => p.id === latest.phase);
      const txt: string[] = [];
      if (phase) {
        txt.push(`The company is in the ${phase.name} phase of its life cycle: ${phase.short.charAt(0).toLowerCase()}${phase.short.slice(1)}`);
        declinePhase = phase.id === "decline";
      }
      const strong: string[] = [];
      const weak: string[] = [];
      for (const p of PILLARS) {
        const s = pillarScore(f.series.latestPct, p.id);
        if (!isNum(s)) continue;
        const name = p.id === "value" ? (s >= OUTLOOK_RULES.pillarHigh ? "valuation (cheap)" : "valuation (expensive)") : p.name.toLowerCase();
        if (s >= OUTLOOK_RULES.pillarHigh) strong.push(name);
        else if (s <= OUTLOOK_RULES.pillarLow) weak.push(name);
      }
      if (strong.length || weak.length) {
        const bits: string[] = [];
        if (strong.length) bits.push(`strong on ${list(strong)}`);
        if (weak.length) bits.push(`weak on ${list(weak)}`);
        txt.push(`Compared with its own history it scores ${bits.join(" and ")}.`);
      } else {
        txt.push("Compared with its own history, its valuation, quality, financial health and growth are all in a middle range.");
      }
      if (!f.signalsUsed) txt.push("The statement history is too short for the fundamental signals to be backtested, so this is description only.");
      sections.push({ id: "fundamentals", title: "Fundamentals", text: txt.join(" "), anchor: "outlook-fundamentals" });
      if (declinePhase) cautions.push("The company is in the decline phase: shrinking sales with weakening margins or cash flow. Cheap valuations are common here and can stay cheap.");
    } else {
      missing.push(`Fundamentals: no financial statements were available${notes.fundamentals ? ` (${notes.fundamentals.replace(/\.$/, "")})` : ""}.`);
    }
  }

  /* ------------------------------------------------------------ earnings and analysts */
  if (!hide.has("earnings")) {
    const e = models.earnings;
    if (e) {
      const txt: string[] = [];
      const asOf = report.lastDate;
      const lastRep = e.data.reports.filter((r) => r.actual !== null && r.reportDate <= asOf).at(-1);
      if (lastRep && lastRep.surprisePct !== null && isNum(lastRep.surprisePct)) {
        const s = lastRep.surprisePct / 100;
        txt.push(
          `The last report (${fmtDate(lastRep.reportDate)}) ${Math.abs(s) < 0.02 ? "was in line with" : s > 0 ? `beat` : "missed"} the analyst estimate${Math.abs(s) < 0.02 ? "" : ` by ${pcu(Math.abs(s), 0)}`}.`,
        );
      }
      const trend = currentQuarterTrend(e.data, asOf);
      const rev = trend ? revision90(trend) : null;
      if (rev !== null && isNum(rev)) {
        txt.push(
          Math.abs(rev) < 0.01
            ? "Analysts have left their estimate for the current quarter roughly unchanged over 90 days."
            : `Analysts have ${rev > 0 ? "raised" : "cut"} their estimate for the current quarter by ${pcu(Math.abs(rev), 0)} over 90 days.`,
        );
      }
      const next = nextReport(e.data, asOf);
      if (next) {
        const days = weekdaysBetween(asOf, next.reportDate);
        txt.push(`Next results are expected on ${fmtDate(next.reportDate)}, about ${days} trading days away.`);
        if (days <= OUTLOOK_RULES.earningsDays) cautions.push(`Results are due in about ${days} trading days. Prices often jump on the day, well outside the normal range.`);
      }
      if (!txt.length) txt.push("Earnings data is loaded but holds no recent report or estimate to summarise.");
      sections.push({ id: "earnings", title: "Earnings & analysts", text: txt.join(" "), anchor: "outlook-earnings" });
    } else {
      missing.push(`Earnings & analysts: no earnings data was available${notes.earnings ? ` (${notes.earnings.replace(/\.$/, "")})` : ""}.`);
    }
  }

  /* ------------------------------------------------------------ insiders and dividends */
  if (!hide.has("corporate")) {
    const c = models.corporate?.series;
    const txt: string[] = [];
    if (c?.insiders) {
      const buyers = last(c.insiders.buyers);
      const net = last(c.insiders.net);
      if (isNum(buyers) && buyers > 0) txt.push(`${buyers} insider${buyers === 1 ? " has" : "s have"} bought shares on the open market in the last 3 months.`);
      else txt.push("No insider has bought shares on the open market in the last 3 months.");
      if (isNum(net) && net < 0) txt.push(`Over 6 months, sellers outnumber buyers by ${-net} (insider sales are common and usually say little).`);
    } else {
      missing.push(`Insider trades: not available${notes.insiders ? ` (${notes.insiders.replace(/\.$/, "")})` : ""}.`);
    }
    if (c?.dividends) {
      const y = last(c.dividends.yieldTtm);
      const t = last(c.dividends.trend);
      if (isNum(y) && y > 0) {
        const trendLbl = isNum(t) ? DIV_TREND_LABELS[t] : null;
        const trendTxt = trendLbl === "Raised" ? ", and the latest dividend was raised" : trendLbl === "Cut or suspended" ? ", but the latest dividend was cut" : trendLbl === "Initiated or resumed" ? "; the dividend was recently started or resumed" : "";
        txt.push(`The dividend yield over the last 12 months is ${pcu(y, 1)}${trendTxt}.`);
        if (trendLbl === "Cut or suspended") cautions.push("The dividend was recently cut, which often signals financial strain.");
      } else txt.push("It pays no dividend.");
    }
    if (txt.length) sections.push({ id: "corporate", title: "Insiders & dividends", text: txt.join(" "), anchor: "outlook-corporate" });
  }

  /* ------------------------------------------------------------ verdict */
  let up = edgeBull.size;
  let down = edgeBear.size;
  const tilts: number[] = [];
  for (const h of skilled) {
    const z = (h.drift - h.baselineDrift) / h.sd;
    if (isNum(z) && Math.abs(z) >= OUTLOOK_RULES.minTiltSd) {
      if (z > 0) up++;
      else down++;
      tilts.push(h.drift - h.baselineDrift);
    }
  }
  const votes = up - down;
  const avgTilt = tilts.length ? Math.expm1(tilts.reduce((a, b) => a + b, 0) / tilts.length) : NaN;
  const hasEvidence = up + down > 0;
  let verdict: OutlookVerdict;
  let label: string;
  let tone: Outlook["tone"];
  let verdictText: string;
  const hold =
    isNum(perf.cagr) && isNum(perf.maxDrawdown)
      ? ` If you hold it, the realistic expectation is its long-run behaviour: about ${pc(perf.cagr, 1)} a year on average, with falls of ${pcu(-perf.maxDrawdown, 0)} possible along the way.`
      : "";
  if (!hasEvidence) {
    verdict = "no-edge";
    label = "No tested edge";
    tone = "neutral";
    verdictText = `${skilled.length ? "The combined signals have some track record, but they are neutral today, so n" : "N"}othing in the data gives a tested reason to expect ${noun} to do better or worse than usual right now. Short-term trading would mostly be betting on noise while paying costs.${hold}`;
  } else if (votes > 0) {
    verdict = "lean-up";
    label = "Mild upward tilt";
    tone = "bull";
    verdictText = `Tested evidence leans slightly positive${avgTilt > 0 ? ` (about ${pc(avgTilt, 1)} above the usual return at the horizons with skill)` : ""}. Edges like this are small and often fade, so a trade only makes sense with a modest position sized to the 90% range and an exit plan.`;
  } else if (votes < 0) {
    verdict = "lean-down";
    label = "Mild downward tilt";
    tone = "bear";
    verdictText = `Tested evidence leans slightly negative${avgTilt < 0 ? ` (about ${pc(avgTilt, 1)} vs the usual return at the horizons with skill)` : ""}. That argues against opening a new position now; it is rarely a strong enough reason on its own to sell a long-term holding or to short.`;
  } else {
    verdict = "mixed";
    label = "Mixed evidence";
    tone = "warn";
    verdictText = `The tested signals point in different directions, so there is no clear case for trading ${noun} now.${hold}`;
  }

  return { verdict, label, tone, verdictText, cautions, sections, missing };
}

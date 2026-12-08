"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HORIZON_LABELS } from "@/lib/analyze";
import { addDays } from "@/lib/corporate";
import type { RankMetric } from "@/lib/crossSection";
import { fmtNum, fmtP, fmtPct } from "@/lib/format";
import { expandRow, type CompactRow, type ScreenRow } from "@/lib/screen";
import { compareSurvivorship, formerMembers, intervalsBySymbol, sameCompany, type IndexHistory, type IndexMemberRow } from "@/lib/survivorship";
import { isNum } from "@/lib/stats";
import { Badge, Card, Info } from "./ui";

const BATCH = 5;
const CONCURRENCY = 8;
const SCREEN_YEARS = 12;

export interface SurvivorshipState {
  status: "off" | "loading" | "screening" | "done" | "unavailable";
  reason?: string;
  history?: IndexHistory;
  former: IndexMemberRow[];
  rows: Record<string, ScreenRow>;
  errors: Record<string, string>;
  done: number;
}

const EMPTY: SurvivorshipState = { status: "off", former: [], rows: {}, errors: {}, done: 0 };

/** Loads the index's membership history and screens the former members (once per index and page visit). */
export function useSurvivorship(index: string, current: ScreenRow[], ready: boolean, enabled: boolean): SurvivorshipState {
  const [states, setStates] = useState<Record<string, SurvivorshipState>>({});
  const started = useRef<Set<string>>(new Set());
  const patch = (f: (s: SurvivorshipState) => Partial<SurvivorshipState>) => setStates((all) => ({ ...all, [index]: { ...(all[index] ?? EMPTY), ...f(all[index] ?? EMPTY) } }));

  useEffect(() => {
    if (!enabled || !ready || !current.length || started.current.has(index) || index.startsWith("sector")) return;
    started.current.add(index);
    const demo = !!new URLSearchParams(window.location.search).get("demo");
    (async () => {
      patch(() => ({ status: "loading" }));
      let history: IndexHistory | undefined;
      try {
        const qs = demo ? `&demo=1&symbols=${current.map((r) => r.symbol).join(",")}` : "";
        const res = await fetch(`/api/universe/history?index=${index}${qs}`);
        const json = (await res.json()) as { available: boolean; reason?: string; history?: IndexHistory };
        if (!json.available || !json.history) return patch(() => ({ status: "unavailable", reason: json.reason ?? "No membership history." }));
        history = json.history;
      } catch (e) {
        return patch(() => ({ status: "unavailable", reason: e instanceof Error ? e.message : String(e) }));
      }
      const since = demo ? "2000-01-01" : addDays(new Date().toISOString().slice(0, 10), -SCREEN_YEARS * 365);
      const former = formerMembers(history.rows, new Set(current.map((r) => r.symbol)), since);
      patch(() => ({ status: "screening", history, former }));
      const symbols = [...new Set(former.map((f) => f.symbol).filter((s): s is string => !!s))].sort();
      const batches: string[][] = [];
      for (let i = 0; i < symbols.length; i += BATCH) batches.push(symbols.slice(i, i + BATCH));
      let next = 0;
      const worker = async () => {
        while (next < batches.length) {
          const b = batches[next++];
          try {
            const res = await fetch(`/api/screen?symbols=${b.map(encodeURIComponent).join(",")}`);
            const json = (await res.json()) as { results?: { symbol: string; row?: CompactRow; error?: string }[]; error?: string };
            if (!res.ok || !json.results) throw new Error(json.error || `HTTP ${res.status}`);
            patch((s) => ({
              rows: { ...s.rows, ...Object.fromEntries(json.results!.filter((x) => x.row).map((x) => [x.symbol, expandRow(x.row!)])) },
              errors: { ...s.errors, ...Object.fromEntries(json.results!.filter((x) => x.error).map((x) => [x.symbol, x.error!])) },
            }));
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            patch((s) => ({ errors: { ...s.errors, ...Object.fromEntries(b.map((x) => [x, msg])) } }));
          }
          patch((s) => ({ done: s.done + b.length }));
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      patch(() => ({ status: "done" }));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, enabled, ready, current.length]);

  return states[index] ?? EMPTY;
}

/** Former-member rows usable for the check, and why the others are missing. */
export function usableFormer(st: SurvivorshipState) {
  const byCode = new Map(st.former.map((f) => [f.symbol, f]));
  const ok: ScreenRow[] = [];
  const reused: string[] = [];
  for (const [sym, row] of Object.entries(st.rows)) {
    const f = byCode.get(sym);
    if (f && !sameCompany(f.name, row.name)) reused.push(sym);
    else ok.push(row);
  }
  const unmappable = st.former.filter((f) => !f.symbol);
  const noData = st.former.filter((f) => f.symbol && st.errors[f.symbol]);
  return { ok, reused, unmappable, noData, delistedMissing: [...unmappable, ...noData].filter((f) => f.delisted).length };
}

export function SurvivorshipCard({
  state,
  current,
  h,
  metric,
  indexName,
}: {
  state: SurvivorshipState;
  current: ScreenRow[];
  h: number;
  metric: RankMetric;
  indexName: string;
}) {
  const use = useMemo(() => usableFormer(state), [state]);
  const intervals = useMemo(() => (state.history ? intervalsBySymbol(state.history.rows) : new Map()), [state.history]);
  const cmp = useMemo(
    () => (state.status === "done" && current.length >= 20 ? compareSurvivorship(current, use.ok, intervals, h, metric) : null),
    [state.status, current, use.ok, intervals, h, metric],
  );
  const missingHistory = current.filter((r) => !intervals.has(r.symbol)).length;

  if (state.status === "off") return null;
  if (state.status === "unavailable")
    return (
      <Card title="Survivorship bias check" anchor="survivorship-check">
        <p className="muted small">
          A bias-free check needs the list of past {indexName} members, which is not available here: {state.reason} The check above therefore uses today&apos;s
          members only and is likely too optimistic.
        </p>
      </Card>
    );
  if (state.status !== "done" || !cmp)
    return (
      <Card title="Survivorship bias check" anchor="survivorship-check">
        <p className="muted small">
          {state.status === "loading"
            ? "Loading the list of past index members…"
            : `Screening ${state.done} / ${state.former.filter((f) => f.symbol).length} former members (stocks that left the ${indexName} in the last ${SCREEN_YEARS} years)…`}
        </p>
      </Card>
    );

  const a = cmp.todays;
  const b = cmp.pointInTime;
  const premium = a.universe && b.universe ? a.universe.avgReturn - b.universe.avgReturn : NaN;
  const verdict = (c: typeof a.check) =>
    c ? c.rankIcP < 0.05 && c.meanRankIc > 0 ? <Badge kind="good">Some evidence</Badge> : <Badge kind="neutral">No clear evidence</Badge> : "–";
  const rows: { l: string; anchor?: string; f: (x: typeof a) => ReactNode }[] = [
    { l: "Stocks counted per month (average)", f: (x) => (x.universe ? fmtNum(x.universe.avgStocks, 0) : "–") },
    { l: `Average return per ${HORIZON_LABELS[h]} (equal weight)`, f: (x) => (x.universe ? fmtPct(x.universe.avgReturn, 2, true) : "–") },
    { l: "Ranking: top fifth minus bottom fifth", anchor: "cross-sectional-check", f: (x) => (x.check ? fmtPct(x.check.topMinusBottom, 2, true) : "–") },
    { l: "Rank IC (p-value)", f: (x) => (x.check ? `${fmtNum(x.check.meanRankIc, 3)} (p ${fmtP(x.check.rankIcP)})` : "–") },
    { l: "Did the ranking work?", f: (x) => verdict(x.check) },
  ];
  return (
    <Card title="Survivorship bias check: today's members vs the members at the time" anchor="survivorship-check" sub={state.history?.source}>
      <table>
        <thead>
          <tr>
            <th />
            <th className="r">Today&apos;s members only (biased)</th>
            <th className="r">Point-in-time members (bias-free)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.l}>
              <td>
                {r.l} {r.anchor && <Info anchor={r.anchor} />}
              </td>
              <td className="r">{r.f(a)}</td>
              <td className="r">{r.f(b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">
        {isNum(premium) ? (
          <>
            <b>Survivor premium:</b> {fmtPct(premium, 2, true)} per {HORIZON_LABELS[h]} (about {fmtPct(premium * (252 / h), 1, true)} a year). That is how much
            higher the average stock&apos;s return looks when only today&apos;s members are tested than with the stocks that were really in the index at each
            date.{" "}
          </>
        ) : null}
        The bias-free column counts a stock at a past month-end only if it was in the {indexName} that day, including {use.ok.length} former members, and drops
        today&apos;s members before they joined.
      </p>
      <p className="muted small">
        Coverage: {state.former.length} stocks left the index in the last {SCREEN_YEARS} years. {use.ok.length} could be priced
        {use.noData.length ? `, ${use.noData.length} have no usable price history (mostly taken over or bankrupt, ${use.delistedMissing} marked delisted)` : ""}
        {use.reused.length ? `, ${use.reused.length} tickers now belong to a different company and were left out (${use.reused.slice(0, 6).join(", ")}${use.reused.length > 6 ? "…" : ""})` : ""}
        {use.unmappable.length ? `, ${use.unmappable.length} codes could not be matched to a price ticker` : ""}.{" "}
        {missingHistory ? `${missingHistory} of today's members are missing from the history and count as members throughout. ` : ""}
        Stocks without prices are still missing, and those are often the worst performers, so even the bias-free numbers lean slightly optimistic.
      </p>
    </Card>
  );
}

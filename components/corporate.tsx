"use client";

import { useMemo } from "react";
import { HORIZON_LABELS, type Report } from "@/lib/analyze";
import { CORPORATE_FAMILIES, DIV_TREND_LABELS, INSIDER_BUY_WINDOW, MEMBERSHIP_LABELS, addDays, isMemberOn } from "@/lib/corporate";
import { fmtDate, fmtNum, fmtPct, fmtPrice } from "@/lib/format";
import { currencySign } from "@/lib/markets";
import { isNum } from "@/lib/stats";
import { Badge, Card, Info, Stat } from "./ui";

/** Why each corporate data set is missing (shown on the tab). */
export interface CorporateNotes {
  insiders: string;
  membership: string;
}

const FAMILIES = new Set(Object.values(CORPORATE_FAMILIES));
const ratioText = (r: number) => (r >= 1 ? `${fmtNum(r, r % 1 ? 2 : 0)}-for-1` : `1-for-${fmtNum(1 / r, 1 / r >= 10 || (1 / r) % 1 === 0 ? 0 : 1)} (reverse)`);
const money = (x: number | null) => (x === null || !isNum(x) ? "–" : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `$${(x / 1e3).toFixed(0)}k` : `$${x.toFixed(0)}`);

export default function CorporateTab({ report, notes, onOpenSignals }: { report: Report; notes?: CorporateNotes; onOpenSignals: () => void }) {
  const corp = report.models.corporate;
  const { dates } = report.models;
  const n = dates.length;
  const last = dates[n - 1];
  const cur = currencySign(report.currency);
  const ins = corp?.input.insiders ?? null;
  const ev = corp?.input.events ?? null;
  const mem = corp?.input.membership ?? null;
  const sigs = report.signals.filter((s) => FAMILIES.has(s.signal.family));

  const insiderStats = useMemo(() => {
    if (!ins) return null;
    const yearAgo = addDays(last, -365);
    const lastYear = ins.trades.filter((t) => t.filed >= yearAgo && t.filed <= last);
    const buyers = new Set(ins.trades.filter((t) => t.type === "P" && t.filed >= addDays(last, -INSIDER_BUY_WINDOW)).map((t) => t.owner));
    return {
      buys: lastYear.filter((t) => t.type === "P").length,
      sells: lastYear.filter((t) => t.type === "S").length,
      buyValue: lastYear.filter((t) => t.type === "P").reduce((s, t) => s + (t.value ?? 0), 0),
      sellValue: lastYear.filter((t) => t.type === "S").reduce((s, t) => s + (t.value ?? 0), 0),
      officerBuys: lastYear.filter((t) => t.type === "P" && t.officer).length,
      buyers90: buyers.size,
      recent: [...ins.trades].reverse().slice(0, 25),
      lastBuy: [...ins.trades].reverse().find((t) => t.type === "P") ?? null,
    };
  }, [ins, last]);

  const divStats = useMemo(() => {
    if (!ev) return null;
    const byYear = new Map<number, { total: number; count: number }>();
    for (const d of ev.dividends) {
      const y = Number(d.date.slice(0, 4));
      const e = byYear.get(y) ?? { total: 0, count: 0 };
      e.total += d.amount;
      e.count++;
      byYear.set(y, e);
    }
    const years = [...byYear.entries()].sort((a, b) => b[0] - a[0]).slice(0, 15);
    const ser = corp?.series.dividends;
    return {
      years: years.map(([y, e], i) => {
        const prev = byYear.get(y - 1);
        return { y, ...e, change: prev && prev.total > 0 && !(i === 0 && String(y) === last.slice(0, 4)) ? e.total / prev.total - 1 : NaN };
      }),
      lastDiv: ev.dividends.at(-1) ?? null,
      yieldNow: ser ? ser.yieldTtm[n - 1] : NaN,
      trendNow: ser && isNum(ser.trend[n - 1]) ? DIV_TREND_LABELS[ser.trend[n - 1]] : "–",
    };
  }, [ev, corp, n, last]);

  const memberNow = mem ? isMemberOn(mem.intervals, last) : false;

  if (!corp || (!ins && !ev && !mem)) {
    return (
      <Card title="Insiders, dividends & index membership" anchor="insider-data">
        <p>No insider, dividend or index data for this ticker, so these signals are not part of the analysis.</p>
        {notes?.insiders && <p className="muted small">Insiders: {notes.insiders}</p>}
        {notes?.membership && <p className="muted small">Index membership: {notes.membership}</p>}
      </Card>
    );
  }

  return (
    <>
      <div className="grid4">
        <Stat
          label="Insiders buying (3 months)"
          anchor="insider-buying"
          value={insiderStats ? `${insiderStats.buyers90}` : "–"}
          tone={insiderStats && insiderStats.buyers90 >= 3 ? "pos" : undefined}
          hint={insiderStats ? (insiderStats.buyers90 >= 3 ? "a cluster: 3+ different insiders bought" : "distinct insiders with open-market purchases") : notes?.insiders || "no insider data"}
        />
        <Stat
          label="Insider trades, last 12 months"
          anchor="insider-net"
          value={insiderStats ? `${insiderStats.buys} buys · ${insiderStats.sells} sales` : "–"}
          hint={insiderStats ? `${money(insiderStats.buyValue)} bought, ${money(insiderStats.sellValue)} sold · ${insiderStats.officerBuys} purchase(s) by senior officers` : ""}
        />
        <Stat
          label="Dividend yield (12 months)"
          anchor="dividend-yield"
          value={divStats && isNum(divStats.yieldNow) ? fmtPct(divStats.yieldNow, 2) : "–"}
          hint={divStats?.lastDiv ? `last ${cur}${fmtNum(divStats.lastDiv.amount, 4)} ex ${fmtDate(divStats.lastDiv.date)} · ${divStats.trendNow.toLowerCase()}` : ev ? "no dividends in the data" : "no dividend data from this price source"}
        />
        <Stat
          label={mem ? `${mem.indexName} member` : "Index member"}
          anchor="point-in-time-members"
          value={mem ? (memberNow ? "Yes" : mem.everMember ? "Formerly" : "No") : "–"}
          hint={
            mem
              ? mem.intervals.length
                ? mem.intervals.map((iv) => `${iv.start ? `joined ${fmtDate(iv.start)}` : "member since before 2000"}${iv.end ? `, left ${fmtDate(iv.end)}` : ""}`).join("; ")
                : "never in the index"
              : notes?.membership || "no membership history"
          }
        />
      </div>

      <Card title="Signals from insiders, dividends and index membership" anchor="corporate-signals">
        {sigs.length ? (
          <>
            <table>
              <thead>
                <tr>
                  <th>Signal</th>
                  <th>Today</th>
                  <th>Lean</th>
                  {[20, 60, 126].map((hh) => (
                    <th key={hh} className="r">
                      Avg. {HORIZON_LABELS[hh]} after this reading
                    </th>
                  ))}
                  <th>Verdict (12 weeks)</th>
                </tr>
              </thead>
              <tbody>
                {sigs.map((s) => {
                  const r = s.byHorizon[60];
                  return (
                    <tr key={s.signal.id}>
                      <td>
                        {s.signal.name} <Info anchor={s.signal.guideAnchor} />
                        <div className="muted small">{s.signal.family}</div>
                      </td>
                      <td>
                        {r.reading.valueText || "–"}
                        <div className="muted small">{r.reading.bucketLabel}</div>
                      </td>
                      <td>{r.reading.lean === "Bullish tilt" ? <Badge kind="bull">Up</Badge> : r.reading.lean === "Bearish tilt" ? <Badge kind="bear">Down</Badge> : <Badge kind="neutral">Neutral</Badge>}</td>
                      {[20, 60, 126].map((hh) => {
                        const rd = s.byHorizon[hh]?.reading;
                        return (
                          <td key={hh} className="r">
                            {rd && isNum(rd.meanFwd) ? fmtPct(rd.meanFwd, 1, true) : "–"}
                            {rd && <div className="muted small">usual {fmtPct(rd.uncondMean, 1, true)} · n {rd.n}</div>}
                          </td>
                        );
                      })}
                      <td>
                        {r.backtest.verdict}
                        <div className="muted small">q {isNum(r.backtest.qValue) ? r.backtest.qValue.toFixed(2) : "–"}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="muted small">
              These signals are rare events for a single stock (a cluster of insider purchases, a dividend cut, an index change), so each test rests on few
              independent cases. They are tested and combined like every other signal.{" "}
              <button className="link" onClick={onOpenSignals}>
                See the full backtests
              </button>
            </p>
          </>
        ) : (
          <p className="muted">
            None of these signals had enough variation to test for this stock (for example, no insider purchases, never a dividend change, no split and no
            index change in the analysed period).
          </p>
        )}
      </Card>

      <Card
        title="Insider transactions (SEC Form 4)"
        anchor="insider-data"
        sub={ins ? `Source: ${ins.source} (${ins.code}) · open-market purchases and sales only` : undefined}
      >
        {ins && insiderStats ? (
          insiderStats.recent.length ? (
            <>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Filed</th>
                      <th>Traded</th>
                      <th>Insider</th>
                      <th>Type</th>
                      <th className="r">Shares</th>
                      <th className="r">Price</th>
                      <th className="r">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {insiderStats.recent.map((t, i) => (
                      <tr key={i}>
                        <td>{fmtDate(t.filed)}</td>
                        <td className="muted">{fmtDate(t.traded)}</td>
                        <td>
                          {t.owner}
                          <div className="muted small">{t.title || "–"}</div>
                        </td>
                        <td>{t.type === "P" ? <Badge kind="bull">Purchase</Badge> : <Badge kind="neutral">Sale</Badge>}</td>
                        <td className="r">{t.shares !== null ? t.shares.toLocaleString("en-US") : "–"}</td>
                        <td className="r">{t.price !== null ? `$${fmtPrice(t.price)}` : "–"}</td>
                        <td className="r">{money(t.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                {ins.trades.length} purchases and sales since {fmtDate(ins.coverageStart)}
                {ins.truncated ? " (the data provider's limit was reached, so older filings are left out and the signals start later)" : ""}. Signals use the
                filing date, not the trade date, because that is when the public learned about the trade.
                {insiderStats.lastBuy ? ` Last purchase filed ${fmtDate(insiderStats.lastBuy.filed)} by ${insiderStats.lastBuy.owner}.` : " No open-market purchases in the data."}
              </p>
            </>
          ) : (
            <p className="muted">No open-market purchases or sales by insiders since {fmtDate(ins.coverageStart)}.</p>
          )
        ) : (
          <p className="muted">{notes?.insiders || "No insider data for this ticker."}</p>
        )}
      </Card>

      <div className="grid2">
        <Card title="Dividends by year" anchor="dividend-trend" sub={ev ? `Source: ${ev.source}, amounts per share adjusted for later splits` : undefined}>
          {divStats && divStats.years.length ? (
            <table className="compact">
              <thead>
                <tr>
                  <th>Year</th>
                  <th className="r">Payments</th>
                  <th className="r">Total per share</th>
                  <th className="r">Change</th>
                </tr>
              </thead>
              <tbody>
                {divStats.years.map((y, i) => (
                  <tr key={y.y}>
                    <td>
                      {y.y}
                      {i === 0 && String(y.y) === last.slice(0, 4) ? <span className="muted small"> (so far)</span> : null}
                    </td>
                    <td className="r">{y.count}</td>
                    <td className="r">
                      {cur}
                      {fmtNum(y.total, 3)}
                    </td>
                    <td className={`r ${isNum(y.change) ? (y.change >= 0 ? "pos" : "neg") : ""}`}>{fmtPct(y.change, 1, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">{ev ? "No dividends in the price history." : "This price source does not report dividends (only Yahoo Finance and Tiingo do)."}</p>
          )}
        </Card>

        <Card title="Splits and index membership" anchor="stock-splits">
          {ev && ev.splits.length ? (
            <ul className="small">
              {[...ev.splits].reverse().map((s) => (
                <li key={s.date}>
                  {fmtDate(s.date)}: {ratioText(s.ratio)}
                  {ev.repaired?.some((x) => x.date === s.date) ? (
                    <>
                      {" "}
                      <Badge kind="warn">repaired</Badge> <Info anchor="split-repair" />
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{ev ? "No stock splits in the price history." : "No split data from this price source."}</p>
          )}
          {mem ? (
            <p className="small">
              {mem.everMember
                ? `${report.symbol} ${memberNow ? "is" : "was"} in the ${mem.indexName}: ${mem.intervals
                    .map((iv) => `${iv.start ? fmtDate(iv.start) : "before 2000"} – ${iv.end ? fmtDate(iv.end) : "today"}`)
                    .join(", ")}.`
                : `${report.symbol} has not been in the ${mem.indexName} according to ${mem.source}.`}{" "}
              The membership signal compares the periods {MEMBERSHIP_LABELS.slice(1).map((l) => l.toLowerCase()).join(", ")}. <Info anchor="index-membership-signal" />
            </p>
          ) : (
            <p className="muted small">Index membership: {notes?.membership || "not available."}</p>
          )}
        </Card>
      </div>
    </>
  );
}

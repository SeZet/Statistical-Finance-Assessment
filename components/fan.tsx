"use client";

import { useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { HORIZON_LABELS, HORIZON_SHORT } from "@/lib/calendar";
import type { FanResult } from "@/lib/forecast";
import { fmtDate, fmtNum, fmtP, fmtPct, fmtPrice, fmtAxisPrice } from "@/lib/format";
import { isNum } from "@/lib/stats";
import { C, SignedBars, startIndexForYears } from "./charts";
import { Badge, Card, Info, Seg } from "./ui";


type Row = {
  d: string;
  price?: number;
  band90?: [number, number];
  band50?: [number, number];
  median?: number;
  baseline?: number;
};

function FanTip({ active, label, payload }: { active?: boolean; label?: string; payload?: readonly { payload?: Row }[] }) {
  const r = payload?.[0]?.payload;
  if (!active || !r) return null;
  return (
    <div className="tip">
      <div className="tip-h">{label ? fmtDate(label) : ""}</div>
      {isNum(r.price) && (
        <div className="tip-r">
          <span className="sw" style={{ background: C.ink }} />
          <span>Price</span>
          <b>{fmtPrice(r.price!)}</b>
        </div>
      )}
      {r.band90 && r.median !== undefined && !isNum(r.price) && (
        <>
          <div className="tip-r">
            <span className="sw" style={{ background: C.s1 }} />
            <span>Median</span>
            <b>{fmtPrice(r.median)}</b>
          </div>
          <div className="tip-r">
            <span className="sw" style={{ background: C.s1, opacity: 0.45 }} />
            <span>50% range</span>
            <b>
              {fmtPrice(r.band50![0])} – {fmtPrice(r.band50![1])}
            </b>
          </div>
          <div className="tip-r">
            <span className="sw" style={{ background: C.s1, opacity: 0.2 }} />
            <span>90% range</span>
            <b>
              {fmtPrice(r.band90[0])} – {fmtPrice(r.band90[1])}
            </b>
          </div>
          <div className="tip-r">
            <span className="sw" style={{ background: C.s2 }} />
            <span>Median without signals</span>
            <b>{fmtPrice(r.baseline!)}</b>
          </div>
        </>
      )}
    </div>
  );
}

export function FanCard({ fan, dates, prices }: { fan: FanResult; dates: string[]; prices: number[] }) {
  const [hist, setHist] = useState(1);
  // horizons marked on the chart: 4 weeks, 6 weeks, 12 weeks and half a year
  const MARKS = fan.horizons.slice(1).map((h) => h.horizon);
  const [wh, setWh] = useState(fan.horizons[3]?.horizon ?? fan.horizons[0]?.horizon);
  const data = useMemo(() => {
    const rows: Row[] = [];
    const n = dates.length;
    const start = startIndexForYears(dates, hist);
    const step = Math.max(1, Math.floor((n - start) / 500));
    for (let i = start; i < n - 1; i += step) rows.push({ d: dates[i], price: prices[i] });
    for (const p of fan.points) {
      rows.push({
        d: p.date,
        price: p.k === 0 ? prices[n - 1] : undefined,
        band90: [p.p05, p.p95],
        band50: [p.p25, p.p75],
        median: p.p50,
        baseline: p.baseline50,
      });
    }
    return rows;
  }, [fan, dates, prices, hist]);
  const markDates = MARKS.map((k) => ({ k, d: fan.points[k]?.date })).filter((m) => m.d);
  const weights = fan.horizons.find((h) => h.horizon === wh)?.weights ?? [];

  return (
    <Card title="Forecast cone: all signals combined" anchor="fan-chart" sub="Price history, then the range the price is expected to stay within. Dashed lines mark 4 weeks, 6 weeks, 12 weeks and half a year.">
      <div className="chart-controls">
        <Seg
          label="History shown"
          options={[
            { v: 0.5, l: "6M history" },
            { v: 1, l: "1Y history" },
            { v: 3, l: "3Y history" },
          ]}
          value={hist}
          onChange={setHist}
        />
      </div>
      <ResponsiveContainer width="100%" height={380}>
        <ComposedChart data={data} margin={{ top: 18, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="d" stroke={C.axis} tick={{ fill: C.ink2, fontSize: 12 }} tickLine={false} tickFormatter={(d: string) => d.slice(0, 7)} minTickGap={60} />
          <YAxis stroke={C.axis} tick={{ fill: C.ink2, fontSize: 12 }} tickLine={false} width={64} domain={["auto", "auto"]} tickFormatter={(v: number) => fmtAxisPrice(v)} />
          <Tooltip content={({ active, label, payload }) => <FanTip active={active} label={label as string} payload={payload as never} />} />
          <Legend wrapperStyle={{ fontSize: 12, color: C.ink2 }} />
          <Area dataKey="band90" name="90% range" stroke="none" fill={C.s1} fillOpacity={0.14} isAnimationActive={false} connectNulls={false} />
          <Area dataKey="band50" name="50% range" stroke="none" fill={C.s1} fillOpacity={0.3} isAnimationActive={false} connectNulls={false} />
          <Line dataKey="baseline" name="Median without signals" stroke={C.s2} strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false} />
          <Line dataKey="median" name="Median (signals combined)" stroke={C.s1} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line dataKey="price" name="Price" stroke={C.ink} strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false} />
          {markDates.map((m) => (
            <ReferenceLine key={m.k} x={m.d} stroke={C.axis} strokeDasharray="3 3" label={{ value: HORIZON_SHORT[m.k], position: "top", fill: C.ink2, fontSize: 12 }} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Horizon</th>
              <th className="r">Median price</th>
              <th className="r">50% range <Info anchor="fan-bands" /></th>
              <th className="r">90% range</th>
              <th className="r">Chance of a rise <Info anchor="fan-chart" /></th>
              <th className="r">Tilt from signals <Info anchor="signal-fusion" /></th>
              <th className="r">Bands held (50% / 90%) <Info anchor="fan-calibration" /></th>
              <th className="r">Fused-signal skill <Info anchor="fan-skill" /></th>
            </tr>
          </thead>
          <tbody>
            {fan.horizons.map((h) => {
              const tilt = Math.exp(h.drift - h.baselineDrift) - 1;
              const skillOk = h.skill.ic > 0 && h.skill.icPValue < 0.05;
              return (
                <tr key={h.horizon} className={MARKS.includes(h.horizon) ? "" : "muted"}>
                  <td>
                    {HORIZON_LABELS[h.horizon]}
                    <div className="muted small">{fmtDate(h.date)}</div>
                  </td>
                  <td className="r">
                    {fmtPrice(h.p50)}
                    <div className="muted small">{fmtPct(h.p50 / fan.lastPrice - 1, 1, true)}</div>
                  </td>
                  <td className="r">
                    {fmtPrice(h.p25)} – {fmtPrice(h.p75)}
                  </td>
                  <td className="r">
                    {fmtPrice(h.p05)} – {fmtPrice(h.p95)}
                    <div className="muted small">
                      {fmtPct(h.p05 / fan.lastPrice - 1, 0, true)} / {fmtPct(h.p95 / fan.lastPrice - 1, 0, true)}
                    </div>
                  </td>
                  <td className="r">
                    {fmtPct(h.pUp, 0)}
                    <div className="muted small">usual {fmtPct(h.pUpBaseline, 0)}</div>
                  </td>
                  <td className="r">{fmtPct(tilt, 2, true)}</td>
                  <td className="r">
                    {fmtPct(h.calibration.in50, 0)} / {fmtPct(h.calibration.in90, 0)}
                    <div className="muted small">n≈{Math.round(h.calibration.nEff)} independent</div>
                  </td>
                  <td className="r">
                    {skillOk ? <Badge kind="good">Some skill</Badge> : <Badge kind="neutral">No skill</Badge>}
                    <div className="muted small">
                      IC {fmtNum(h.skill.ic, 2)} · p {fmtP(h.skill.icPValue)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        The cone&apos;s width comes from GARCH volatility and the shape of past forecast errors (fat tails and skew included). Its tilt comes
        from combining all {weights.length} signals, shrunk hard toward the stock&apos;s usual drift, so expect it to be small. &ldquo;Bands
        held&rdquo; shows how often the 50% and 90% ranges actually contained the price in the walk-forward test (targets 50% and 90%).
      </p>
      <details className="weights">
        <summary>What drives the tilt? Signal weights in the combination</summary>
        <div className="chart-controls" style={{ marginTop: 8 }}>
          <Seg label="Horizon" options={fan.horizons.map((h) => ({ v: h.horizon, l: HORIZON_LABELS[h.horizon] }))} value={wh} onChange={setWh} />
        </div>
        <SignedBars rows={weights.map((w) => ({ label: w.signal, value: w.weight * 100 }))} format={(v) => `${v.toFixed(2)}%`} />
        <p className="muted small">
          Change in expected {wh}-day log return (in %) for a one-standard-deviation move in each signal&apos;s forecast, after shrinkage.
          Signals that overlap share credit, so single weights can be unstable. <Info anchor="signal-fusion" />
        </p>
      </details>
    </Card>
  );
}

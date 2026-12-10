"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { downsample, fmtDate, fmtPct, fmtPrice, fmtAxisPrice } from "@/lib/format";

export const C = {
  ink: "#e2e6eb",
  ink2: "#8b95a2",
  grid: "#1a2028",
  axis: "#2b333d",
  s1: "#3d8af7", // blue
  s2: "#f0893e", // orange
  s3: "#2fc2a0", // aqua
  band: "#5f6875",
  neg: "#f2575d",
  pos: "#3d8af7",
};

const axisProps = {
  stroke: C.axis,
  tick: { fill: C.ink2, fontSize: 12 },
  tickLine: false,
};

/** Visible history in years (by date, so it works for 5-day stock and 7-day crypto weeks alike). */
const RANGES: [string, number][] = [
  ["1Y", 1],
  ["3Y", 3],
  ["5Y", 5],
  ["10Y", 10],
  ["Max", Infinity],
];

/** Index of the first date within the last `years` years. */
export function startIndexForYears(dates: string[], years: number): number {
  if (!Number.isFinite(years) || !dates.length) return 0;
  const end = new Date(dates[dates.length - 1] + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() - Math.round(years * 12));
  const from = end.toISOString().slice(0, 10);
  const i = dates.findIndex((d) => d >= from);
  return i < 0 ? 0 : i;
}

export function RangePicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="seg" role="group" aria-label="Time range">
      {RANGES.map(([label, n]) => (
        <button key={label} className={value === n ? "on" : ""} onClick={() => onChange(n)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function yearTick(d: string) {
  return d ? d.slice(0, 7) : "";
}

interface TooltipRow {
  name: string;
  value: string;
  color: string;
}

function Tip({ active, label, rows }: { active?: boolean; label?: string; rows: TooltipRow[] }) {
  if (!active || !rows.length) return null;
  return (
    <div className="tip">
      <div className="tip-h">{label ? fmtDate(label) : ""}</div>
      {rows.map((r) => (
        <div key={r.name} className="tip-r">
          <span className="sw" style={{ background: r.color }} />
          <span>{r.name}</span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

type Payload = { name?: string | number; value?: number | string | (number | string)[]; color?: string; stroke?: string; fill?: string }[];

function rowsFrom(payload: Payload | undefined, fmt: (v: number) => string): TooltipRow[] {
  return (payload ?? [])
    .filter((p) => typeof p.value === "number" && Number.isFinite(p.value))
    .map((p) => ({ name: String(p.name), value: fmt(p.value as number), color: p.stroke || p.color || p.fill || C.ink }));
}

export function PriceChart(props: {
  dates: string[];
  prices: number[];
  sma50: number[];
  sma200: number[];
  bbUpper: number[];
  bbLower: number[];
}) {
  const [range, setRange] = useState(5);
  const [log, setLog] = useState(false);
  const [bands, setBands] = useState(true);
  const data = useMemo(() => {
    const n = props.dates.length;
    const start = Math.min(n, startIndexForYears(props.dates, range));
    const rows = [];
    for (let i = start; i < n; i++)
      rows.push({
        d: props.dates[i],
        price: props.prices[i],
        sma50: props.sma50[i],
        sma200: props.sma200[i],
        upper: props.bbUpper[i],
        lower: props.bbLower[i],
      });
    return downsample(rows);
  }, [props, range]);
  return (
    <div>
      <div className="chart-controls">
        <RangePicker value={range} onChange={setRange} />
        <label className="chk">
          <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /> Log scale
        </label>
        <label className="chk">
          <input type="checkbox" checked={bands} onChange={(e) => setBands(e.target.checked)} /> Bollinger bands
        </label>
      </div>
      <ResponsiveContainer width="100%" height={340}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="d" {...axisProps} tickFormatter={yearTick} minTickGap={60} />
          <YAxis {...axisProps} scale={log ? "log" : "auto"} domain={["auto", "auto"]} width={64} tickFormatter={(v) => fmtAxisPrice(v)} allowDataOverflow />
          <Tooltip content={({ active, label, payload }) => <Tip active={active} label={label as string} rows={rowsFrom(payload as unknown as Payload, fmtPrice)} />} />
          <Legend wrapperStyle={{ fontSize: 12, color: C.ink2 }} />
          {bands && <Line dataKey="upper" name="Upper Bollinger band" stroke={C.band} strokeDasharray="3 3" dot={false} strokeWidth={1} isAnimationActive={false} />}
          {bands && <Line dataKey="lower" name="Lower Bollinger band" stroke={C.band} strokeDasharray="3 3" dot={false} strokeWidth={1} isAnimationActive={false} />}
          <Line dataKey="price" name="Price (adjusted)" stroke={C.ink} dot={false} strokeWidth={1.5} isAnimationActive={false} />
          <Line dataKey="sma50" name="50-day average" stroke={C.s1} dot={false} strokeWidth={1.5} isAnimationActive={false} />
          <Line dataKey="sma200" name="200-day average" stroke={C.s2} dot={false} strokeWidth={1.5} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SeriesChart(props: {
  dates: string[];
  series: { key: string; name: string; values: number[]; color: string; area?: boolean }[];
  format: (v: number) => string;
  height?: number;
  domain?: [number | string, number | string];
  refY?: number;
  defaultRange?: number;
  log?: boolean;
  showRange?: boolean;
}) {
  const [range, setRange] = useState(props.defaultRange ?? Infinity);
  const data = useMemo(() => {
    const n = props.dates.length;
    const start = Math.min(n, startIndexForYears(props.dates, range));
    const rows: Record<string, number | string>[] = [];
    for (let i = start; i < n; i++) {
      const row: Record<string, number | string> = { d: props.dates[i] };
      for (const s of props.series) row[s.key] = s.values[i];
      rows.push(row);
    }
    return downsample(rows);
  }, [props.dates, props.series, range]);
  const anyArea = props.series.some((s) => s.area);
  const Chart = anyArea ? AreaChart : LineChart;
  return (
    <div>
      {props.showRange !== false && (
        <div className="chart-controls">
          <RangePicker value={range} onChange={setRange} />
        </div>
      )}
      <ResponsiveContainer width="100%" height={props.height ?? 260}>
        <Chart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="d" {...axisProps} tickFormatter={yearTick} minTickGap={60} />
          <YAxis {...axisProps} width={64} tickFormatter={props.format} domain={props.domain ?? ["auto", "auto"]} scale={props.log ? "log" : "auto"} allowDataOverflow={!!props.log} />
          <Tooltip content={({ active, label, payload }) => <Tip active={active} label={label as string} rows={rowsFrom(payload as unknown as Payload, props.format)} />} />
          {props.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12, color: C.ink2 }} />}
          {props.refY !== undefined && <ReferenceLine y={props.refY} stroke={C.axis} />}
          {props.series.map((s) =>
            s.area ? (
              <Area key={s.key} dataKey={s.key} name={s.name} stroke={s.color} fill={s.color} fillOpacity={0.18} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            ) : (
              <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars for a signed quantity (e.g. average return per bucket). Blue = positive, red = negative. */
export function SignedBars(props: { rows: { label: string; value: number; highlight?: boolean }[]; format: (v: number) => string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={props.height ?? Math.max(160, props.rows.length * 34 + 30)}>
      <BarChart data={props.rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
        <CartesianGrid stroke={C.grid} horizontal={false} />
        <XAxis type="number" {...axisProps} tickFormatter={props.format} />
        <YAxis type="category" dataKey="label" {...axisProps} width={190} interval={0} />
        <ReferenceLine x={0} stroke={C.axis} />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          content={({ active, payload }) => {
            const p = payload?.[0]?.payload as { label: string; value: number } | undefined;
            if (!active || !p) return null;
            return (
              <div className="tip">
                <div className="tip-h">{p.label}</div>
                <div className="tip-r">
                  <b>{props.format(p.value)}</b>
                </div>
              </div>
            );
          }}
        />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false} barSize={18}>
          {props.rows.map((r, i) => (
            <Cell key={i} fill={r.value >= 0 ? C.pos : C.neg} fillOpacity={r.highlight === false ? 0.45 : 1} stroke={r.highlight ? C.ink : undefined} strokeWidth={r.highlight ? 1.5 : 0} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export const pctFmt = (d = 0) => (v: number) => fmtPct(v, d);

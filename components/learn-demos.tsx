"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C } from "@/components/charts";
import { multipleTests, portfolioVol, priceRange, randomWalks, recoveryGain, survivorshipDemo } from "@/lib/learn-demos";
import type { DemoKind } from "@/lib/learn-content";

const PALETTE = [C.s1, C.s2, C.s3, "#8e5cd9", "#d4a017", "#e05297"];
const axis = { stroke: C.axis, tick: { fill: C.ink2, fontSize: 12 }, tickLine: false };

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <label className="ln-slider">
      <span>
        {label} <b>{fmt(value)}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function RandomWalks() {
  const [seed, setSeed] = useState(7);
  const walks = useMemo(() => randomWalks(seed), [seed]);
  const data = useMemo(() => walks[0].map((_, i) => Object.fromEntries([["d", i], ...walks.map((w, k) => [`w${k}`, w[i]])])), [walks]);
  const ends = walks.map((w) => w[w.length - 1] / 100 - 1);
  return (
    <>
      <div className="ln-demo-h">
        <b>Six random price paths over one year</b>
        <button className="btn" onClick={() => setSeed((s) => s + 1)}>
          Generate new paths
        </button>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="d" {...axis} ticks={[0, 63, 126, 189, 252]} tickFormatter={(d: number) => `${Math.round(d / 21)}m`} />
          <YAxis {...axis} width={44} domain={["auto", "auto"]} tickFormatter={(v: number) => v.toFixed(0)} />
          <ReferenceLine y={100} stroke={C.axis} strokeDasharray="4 4" />
          {walks.map((_, k) => (
            <Line key={k} dataKey={`w${k}`} stroke={PALETTE[k]} dot={false} strokeWidth={1.5} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <p className="small muted">
        One-year results: {ends.map((e) => `${e >= 0 ? "+" : ""}${(e * 100).toFixed(0)}%`).join(", ")}. Every path had exactly the same expected return (zero) and
        volatility (30% a year). The differences are luck.
      </p>
    </>
  );
}

function PriceRange() {
  const [vol, setVol] = useState(0.3);
  const [days, setDays] = useState(20);
  const r68 = priceRange(100, vol, days, 1);
  const r95 = priceRange(100, vol, days, 1.96);
  const fmt = (x: number) => `$${x.toFixed(0)}`;
  const weeks = days / 5;
  return (
    <>
      <div className="ln-demo-h">
        <b>Where could a $100 stock be?</b>
      </div>
      <div className="ln-sliders">
        <Slider label="Volatility per year" value={vol} min={0.1} max={0.8} step={0.05} onChange={setVol} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Horizon" value={days} min={5} max={252} step={5} onChange={setDays} fmt={(d) => (d >= 252 ? "1 year" : `${d} trading days (≈${weeks % 1 ? weeks.toFixed(1) : weeks} weeks)`)} />
      </div>
      <div className="ln-range">
        <div className="ln-range-bar">
          <span className="ln-r95" style={{ left: `${pos(r95[0])}%`, width: `${pos(r95[1]) - pos(r95[0])}%` }} />
          <span className="ln-r68" style={{ left: `${pos(r68[0])}%`, width: `${pos(r68[1]) - pos(r68[0])}%` }} />
          <span className="ln-mid" style={{ left: `${pos(100)}%` }} />
        </div>
        <div className="ln-range-scale small muted">
          <span>$40</span>
          <span>$100</span>
          <span>$250</span>
        </div>
      </div>
      <p>
        About 2 times in 3 (68%) the price ends between <b>{fmt(r68[0])}</b> and <b>{fmt(r68[1])}</b>. About 19 times in 20 (95%) it ends between{" "}
        <b>{fmt(r95[0])}</b> and <b>{fmt(r95[1])}</b>.
      </p>
    </>
  );
}
/** position on a log scale from $40 to $250 */
const pos = (x: number) => Math.min(100, Math.max(0, ((Math.log(x) - Math.log(40)) / (Math.log(250) - Math.log(40))) * 100));

function MultipleTesting() {
  const [m, setM] = useState(60);
  const [seed, setSeed] = useState(3);
  const res = useMemo(() => multipleTests(seed, m), [seed, m]);
  return (
    <>
      <div className="ln-demo-h">
        <b>Testing {m} useless signals</b>
        <button className="btn" onClick={() => setSeed((s) => s + 1)}>
          Run again
        </button>
      </div>
      <Slider label="Number of signals tested" value={m} min={10} max={200} step={10} onChange={setM} fmt={(v) => String(v)} />
      <div className="ln-dots" aria-label="One dot per signal">
        {res.p.map((p, i) => (
          <span key={i} className={p < 0.05 ? (res.q[i] < 0.05 ? "ln-dot hit both" : "ln-dot hit") : "ln-dot"} title={`Signal ${i + 1}: p = ${p.toFixed(3)}`} />
        ))}
      </div>
      <p>
        <b>{res.nRaw}</b> of {m} coin-flip signals look &quot;significant&quot; (p &lt; 0.05, orange dots), about the {Math.round(m * 0.05)} expected by chance. After the
        Benjamini-Hochberg correction, <b>{res.nBH}</b> survive{res.nBH === 0 ? ", which is the right answer" : ""}.
      </p>
    </>
  );
}

function Diversification() {
  const [vol, setVol] = useState(0.3);
  const [rho, setRho] = useState(0.3);
  const [n, setN] = useState(10);
  const data = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ n: i + 1, v: portfolioVol(vol, rho, i + 1) * 100 })), [vol, rho]);
  const pv = portfolioVol(vol, rho, n);
  return (
    <>
      <div className="ln-demo-h">
        <b>Risk of an equal-weight portfolio</b>
      </div>
      <div className="ln-sliders">
        <Slider label="Volatility of each stock" value={vol} min={0.15} max={0.6} step={0.05} onChange={setVol} fmt={(v) => `${Math.round(v * 100)}%`} />
        <Slider label="Correlation between stocks" value={rho} min={0} max={0.9} step={0.05} onChange={setRho} fmt={(v) => v.toFixed(2)} />
        <Slider label="Number of stocks" value={n} min={1} max={40} step={1} onChange={setN} fmt={(v) => String(v)} />
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="n" {...axis} ticks={[1, 5, 10, 20, 30, 40]} />
          <YAxis {...axis} width={44} domain={[0, Math.ceil(vol * 100)]} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`, "Portfolio volatility"]} labelFormatter={(l) => `${l} stocks`} />
          <ReferenceLine x={n} stroke={C.s2} strokeDasharray="4 4" />
          <ReferenceLine y={Math.sqrt(rho) * vol * 100} stroke={C.axis} strokeDasharray="4 4" />
          <Line dataKey="v" stroke={C.s1} dot={false} strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <p>
        With {n} stock{n > 1 ? "s" : ""} the portfolio&apos;s volatility is <b>{(pv * 100).toFixed(1)}%</b> instead of {Math.round(vol * 100)}%. The grey line is the floor
        that no number of similar stocks can get below ({(Math.sqrt(rho) * vol * 100).toFixed(1)}%), set by the correlation.
      </p>
    </>
  );
}

function Drawdown() {
  const [loss, setLoss] = useState(0.3);
  const g = recoveryGain(loss);
  return (
    <>
      <div className="ln-demo-h">
        <b>The maths of losses</b>
      </div>
      <Slider label="Loss" value={loss} min={0.05} max={0.9} step={0.05} onChange={setLoss} fmt={(v) => `−${Math.round(v * 100)}%`} />
      <div className="ln-bars">
        <div>
          <span className="small muted">Loss</span>
          <span className="ln-bar neg" style={{ width: `${Math.min(100, loss * 100) / 2}%` }} />
          <b>−{Math.round(loss * 100)}%</b>
        </div>
        <div>
          <span className="small muted">Gain to recover</span>
          <span className="ln-bar pos" style={{ width: `${Math.min(100, (g * 100) / 2)}%` }} />
          <b>+{Math.round(g * 100)}%</b>
        </div>
      </div>
      <p className="small muted">Each bar is drawn to the same scale, capped at +200%.</p>
    </>
  );
}

function Survivorship() {
  const [seed, setSeed] = useState(3);
  const [drop, setDrop] = useState(0.5);
  const res = useMemo(() => survivorshipDemo(seed, 10, drop), [seed, drop]);
  const data = res.allPath.map((v, i) => ({ m: i, all: v, surv: res.survivorPath[i] }));
  const pc = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  return (
    <>
      <div className="ln-demo-h">
        <b>200 stocks, all with zero expected return, followed for 10 years</b>
        <button className="btn" onClick={() => setSeed((s) => s + 1)}>
          New market
        </button>
      </div>
      <Slider label="Dropped from the index after falling below" value={drop} min={0.2} max={0.8} step={0.05} onChange={setDrop} fmt={(v) => `${Math.round(v * 100)}% of the start`} />
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="m" {...axis} ticks={[0, 24, 48, 72, 96, 120]} tickFormatter={(m: number) => `${m / 12}y`} />
          <YAxis {...axis} width={44} domain={["auto", "auto"]} tickFormatter={(v: number) => v.toFixed(0)} />
          <ReferenceLine y={100} stroke={C.axis} strokeDasharray="4 4" />
          <Tooltip formatter={(v) => (typeof v === "number" ? v.toFixed(1) : String(v))} labelFormatter={(m) => `Month ${m}`} />
          <Line dataKey="surv" name="Today's members only" stroke={C.s1} dot={false} strokeWidth={2} isAnimationActive={false} />
          <Line dataKey="all" name="Every stock (point in time)" stroke={C.s3} dot={false} strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <p className="small muted">
        <b style={{ color: C.s1 }}>Today&apos;s {res.survivors} members</b> averaged {pc(res.survivorCagr)} a year. <b style={{ color: C.s3 }}>All {res.total} stocks</b>, the
        ones an investor could really have bought at the start, averaged {pc(res.allCagr)}. The difference is pure survivorship bias: nobody had any skill,
        the losers were just removed from the list.
      </p>
    </>
  );
}

export function Demo({ kind }: { kind: DemoKind }) {
  return (
    <div className="ln-demo">
      <span className="ln-tag">Try it</span>
      {kind === "random-walks" && <RandomWalks />}
      {kind === "price-range" && <PriceRange />}
      {kind === "multiple-testing" && <MultipleTesting />}
      {kind === "diversification" && <Diversification />}
      {kind === "drawdown" && <Drawdown />}
      {kind === "survivorship" && <Survivorship />}
    </div>
  );
}

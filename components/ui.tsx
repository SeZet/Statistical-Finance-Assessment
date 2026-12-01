"use client";

import type { ReactNode } from "react";

export function Info({ anchor, label = "Explain" }: { anchor: string; label?: string }) {
  return (
    <a className="info" href={`/guide#${anchor}`} target="_blank" rel="noopener" title={`${label}: open the help guide`} aria-label={`${label} (help guide)`}>
      ?
    </a>
  );
}

export function Card({ title, anchor, children, sub }: { title: ReactNode; anchor?: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <section className="card">
      <div className="card-h">
        <h3>
          {title} {anchor && <Info anchor={anchor} />}
        </h3>
        {sub && <div className="card-sub">{sub}</div>}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, anchor, hint, tone }: { label: string; value: ReactNode; anchor?: string; hint?: ReactNode; tone?: "pos" | "neg" }) {
  return (
    <div className="stat">
      <div className="stat-l">
        {label} {anchor && <Info anchor={anchor} />}
      </div>
      <div className={`stat-v ${tone ?? ""}`}>{value}</div>
      {hint && <div className="stat-h">{hint}</div>}
    </div>
  );
}

export function Badge({ kind, children }: { kind: "good" | "warn" | "bad" | "neutral" | "bull" | "bear"; children: ReactNode }) {
  const icon = { good: "✓", warn: "!", bad: "✕", neutral: "•", bull: "▲", bear: "▼" }[kind];
  return (
    <span className={`badge badge-${kind}`}>
      <span aria-hidden>{icon}</span> {children}
    </span>
  );
}

export function Seg<T extends string | number>({ options, value, onChange, label }: { options: { v: T; l: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} className={o.v === value ? "on" : ""} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

"use client";

import { useMemo } from "react";
import type { Report } from "@/lib/analyze";
import { buildOutlook, type OutlookOptions } from "@/lib/outlook";
import { Badge, Card, Info } from "./ui";

const HIDEABLE = ["earnings", "fundamentals", "corporate"] as const;

/** Plain-text summary at the top of the Overview tab (rule-based, see lib/outlook.ts). */
export default function OutlookCard({ report, hideTabs, notes }: { report: Report; hideTabs: string[]; notes: OutlookOptions["notes"] }) {
  const o = useMemo(
    () => buildOutlook(report, { hide: HIDEABLE.filter((t) => hideTabs.includes(t)), notes }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [report, hideTabs.join(","), notes?.earnings, notes?.fundamentals, notes?.insiders],
  );
  const kind = o.tone === "bull" ? "bull" : o.tone === "bear" ? "bear" : o.tone === "warn" ? "warn" : "neutral";
  return (
    <Card title="Summary and outlook" anchor="outlook" sub={<Badge kind={kind}>{o.label}</Badge>}>
      <div className="outlook">
        <p className="outlook-verdict">
          <b>Does trading it make sense?</b> {o.verdictText}
        </p>
        {o.cautions.length > 0 && (
          <ul className="outlook-cautions">
            {o.cautions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {o.sections.map((s) => (
          <p key={s.id}>
            <b>{s.title}.</b> {s.text} <Info anchor={s.anchor} />
          </p>
        ))}
        {o.missing.length > 0 && (
          <p className="muted small">Not included: {o.missing.join(" ")}</p>
        )}
        <p className="muted small">
          Generated automatically from the numbers on this page by fixed rules, not by a person or an AI model. It describes statistics from
          past data and is not financial advice.
        </p>
      </div>
    </Card>
  );
}

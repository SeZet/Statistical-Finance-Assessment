import type { CSSProperties } from "react";
import type { ScreenHorizon, ScreenRow } from "@/lib/screen";
import { isNum } from "@/lib/stats";
import type { Member } from "@/lib/universe";

/** Screening progress and results of one universe (index, sector overview or sector). */
export interface IndexState {
  rows: Record<string, ScreenRow>;
  errors: Record<string, string>;
  done: number;
  total: number;
  running: boolean;
  members: Member[];
  listSource: string;
  listWarning?: string;
}

export const hasSkill = (h: ScreenHorizon) => h.ic > 0 && h.icP < 0.05;
/** A "favourable setup": the combined signal tilts up, has shown skill for this stock, and the chance of a rise is at least 55%. */
export const favourable = (h: ScreenHorizon) => h.tiltZ > 0 && hasSkill(h) && h.pUp >= 0.55;

/** Diverging tint: blue above the midpoint, red below, grey near it. */
export function tint(x: number, mid: number, span: number): CSSProperties {
  if (!isNum(x)) return {};
  const t = Math.max(-1, Math.min(1, (x - mid) / span));
  if (Math.abs(t) < 0.08) return {};
  const a = 0.08 + 0.32 * Math.abs(t);
  return { background: t > 0 ? `rgba(37,125,224,${a})` : `rgba(236,70,71,${a})` };
}


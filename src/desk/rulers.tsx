import { type CSSProperties, memo } from "react";
import { figure } from "@/ui/field";
import type { Unit } from "@/lib/card/sizes";
import { type Frame } from "./camera";

interface Props {
  axis: "x" | "y";
  /** Null before the page knows its size. The styles put everything in the same place until then. */
  frame: Frame | null;
  length?: number;
  unit: Unit;
  /** What the chosen parts cover. */
  chosen: { from: number; to: number } | null;
}

/** A ruler that counts from the corner of the cut card. */
export const Ruler = memo(function Ruler({ axis, frame, length = 0, unit, chosen }: Props) {
  const start = axis === "x" ? "ox" : "oy";
  const cell = frame?.cell ?? 0;
  const from = frame ? Math.floor(-frame[start] / cell) : -6;
  const to = frame ? Math.ceil((length - frame[start]) / cell) : 26;
  // A number every centimetre or inch, and fewer when they come close to each other.
  const every = unit === "in" ? (cell * 2 < 34 ? 4 : 2) : cell < 13 ? 5 : cell < 28 ? 2 : 1;
  const parts = unit === "in" ? (cell < 34 ? 4 : cell > 260 ? 16 : 8) : cell < 40 ? 5 : cell > 380 ? 20 : 10;
  const numbers = Array.from({ length: Math.min(400, to - from + 1) }, (_, i) => from + i).filter((n) => n % every === 0);
  return (
    <div className="mat-ruler" data-ruler={axis} aria-hidden="true" translate="no" style={{ "--parts": parts, "--from": from - 1, "--count": to - from + 2 } as CSSProperties}>
      <i className="mat-ticks" />
      {numbers.map((n) => (
        <span key={n} style={{ "--n": n } as CSSProperties}>
          {figure(unit === "in" ? n / 2 : n, 1)}
        </span>
      ))}
      {chosen && <b style={{ "--from": chosen.from, "--to": chosen.to } as CSSProperties} />}
      <i className="mat-hand" />
    </div>
  );
});

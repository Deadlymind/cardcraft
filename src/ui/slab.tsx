import type { ReactNode } from "react";
import "./slab.css";

/** Paper is a little darker where it was cut. */
export const cutEdge = (paper: string) => `color-mix(in oklab, ${paper} 86%, #3a2c1c)`;

/** A card in space. `--thick` is its thickness in pixels; the parent turns it. */
export function Slab({ front, back, paper, edge }: { front: ReactNode; back: ReactNode; paper: string; edge?: string }) {
  return (
    <div className="slab" style={{ "--slab-paper": paper, "--slab-edge": edge || cutEdge(paper) } as React.CSSProperties}>
      <div className="slab-face slab-back">{back}</div>
      <div className="slab-face slab-front">{front}</div>
      {/* After the faces. A browser without a graphics card cuts what comes later at the planes of what comes first, and lost half a face to an edge. */}
      {(["top", "bottom", "left", "right"] as const).map((at) => (
        <i key={at} className="slab-edge" data-at={at} />
      ))}
    </div>
  );
}

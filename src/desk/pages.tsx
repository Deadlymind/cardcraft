"use client";
import type { CSSProperties } from "react";
import { CardSvg } from "@/lib/card/card-svg";
import { MARK_CLEARANCE, MARK_LENGTH, markOffset, pagePadding, pdfPageSize, plateParts, type PdfOptions } from "@/lib/card/export/pdf";
import { cutLines, type SheetLayout } from "@/lib/card/export/sheet";
import type { Measure } from "@/lib/card/text";
import type { Design, SideKey } from "@/lib/card/types";

/** The card as the printer gets it: paper that brings its own colour stays out of the file. */
const inked = (design: Design, side: SideKey, plate: boolean): Design => {
  const { background } = design[side];
  if (!plate && !(design.look?.stock && background.type === "color")) return design;
  return { ...design, [side]: { ...design[side], background: { type: "color", color: "#ffffff" } } };
};

interface PageProps {
  design: Design;
  side: SideKey;
  measure: Measure | null;
  options: Pick<PdfOptions, "bleed" | "marks">;
  /** The page in solid black that a printer makes the foil from. */
  plate?: boolean;
  label: string;
}

/** One page of the PDF, from the same numbers. */
export function PageView({ design, side, measure, options, plate = false, label }: PageProps) {
  const bleed = options.bleed ? design.bleed : 0;
  const pad = pagePadding(bleed, options.marks);
  const { width, height } = pdfPageSize(design, options);
  const parts = plate ? plateParts(design, side) : null;
  const away = markOffset(bleed);
  const marks = [pad, pad + design.width]
    .flatMap((x) => [`M${x} ${pad - away}v${-MARK_LENGTH}`, `M${x} ${pad + design.height + away}v${MARK_LENGTH}`])
    .concat([pad, pad + design.height].flatMap((y) => [`M${pad - away} ${y}h${-MARK_LENGTH}`, `M${pad + design.width + away} ${y}h${MARK_LENGTH}`]));
  return (
    <svg className="page" style={{ "--ratio": width / height } as CSSProperties} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} direction="ltr">
      <rect width={width} height={height} fill="#ffffff" />
      <CardSvg
        design={inked(design, side, plate)}
        side={side}
        measure={measure}
        bleed={bleed}
        x={pad - bleed}
        y={pad - bleed}
        width={design.width + bleed * 2}
        height={design.height + bleed * 2}
        omit={parts ? design[side].elements.filter(({ id }) => !parts.has(id)).map(({ id }) => id) : undefined}
        paint={parts ? () => "#000000" : undefined}
        elementProps={parts ? () => ({ opacity: undefined }) : undefined}
      />
      {options.marks && <path className="page-marks" d={marks.join("")} />}
    </svg>
  );
}

/** One side of a print sheet. The backs lie in mirrored columns, as in the PDF. */
export function SheetView({ layout, cards, side, measure, marks, label }: { layout: SheetLayout; cards: readonly Design[]; side: SideKey; measure: Measure | null; marks: boolean; label: string }) {
  const { xs, ys } = cutLines(layout);
  const [left, right] = [layout.originX, layout.originX + layout.cols * layout.cellWidth];
  const [top, bottom] = [layout.originY, layout.originY + layout.rows * layout.cellHeight];
  return (
    <svg className="page" style={{ "--ratio": layout.pageWidth / layout.pageHeight } as CSSProperties} viewBox={`0 0 ${layout.pageWidth} ${layout.pageHeight}`} role="img" aria-label={label} direction="ltr">
      <rect width={layout.pageWidth} height={layout.pageHeight} fill="#ffffff" />
      {cards.map((card, i) => {
        const column = i % layout.cols;
        const x = layout.originX + (side === "front" ? column : layout.cols - 1 - column) * layout.cellWidth;
        const y = layout.originY + Math.floor(i / layout.cols) * layout.cellHeight;
        return <CardSvg key={i} design={inked(card, side, false)} side={side} measure={measure} bleed={layout.bleed} x={x} y={y} width={layout.cellWidth} height={layout.cellHeight} />;
      })}
      {marks && (
        <path
          className="page-marks"
          d={[
            ...xs.map((x) => `M${x} ${top - MARK_CLEARANCE}v${-MARK_LENGTH}M${x} ${bottom + MARK_CLEARANCE}v${MARK_LENGTH}`),
            // The numbers of the PDF count from below.
            ...ys.map((y) => `M${left - MARK_CLEARANCE} ${layout.pageHeight - y}h${-MARK_LENGTH}M${right + MARK_CLEARANCE} ${layout.pageHeight - y}h${MARK_LENGTH}`),
          ].join("")}
        />
      )}
    </svg>
  );
}

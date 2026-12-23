import type { PDFEmbeddedPage } from "pdf-lib";
import { t } from "@/i18n";
import { PAPERS } from "../sizes";
import type { Design, SideKey } from "../types";
import { buildCardPdf, MARK_CLEARANCE, MARK_LENGTH, MARK_WIDTH, sign, step, type PdfResult, type Work } from "./pdf";

export interface SheetOptions {
  paper: "a4" | "letter";
  /** Add a second page with the backs, for double-sided printing. */
  backs: boolean;
  /** Draw cut marks around the grid. */
  marks: boolean;
  /** Give every card its own bleed, separated by gutters. Fewer cards fit, but cuts are safer. */
  gutter: boolean;
}

export interface SheetLayout {
  pageWidth: number;
  pageHeight: number;
  landscape: boolean;
  cols: number;
  rows: number;
  count: number;
  cellWidth: number;
  cellHeight: number;
  originX: number;
  originY: number;
  bleed: number;
}

export const SHEET_MARGIN = 24;

/** Works out how many cards fit on a sheet, trying the paper both upright and on its side. */
export function sheetLayout(design: Pick<Design, "width" | "height" | "bleed">, options: Pick<SheetOptions, "paper" | "gutter">): SheetLayout {
  const paper = PAPERS.find((p) => p.id === options.paper) ?? PAPERS[0];
  const bleed = options.gutter ? design.bleed : 0;
  const cellWidth = design.width + bleed * 2;
  const cellHeight = design.height + bleed * 2;
  const fit = (pageWidth: number, pageHeight: number, landscape: boolean): SheetLayout => {
    const cols = Math.max(0, Math.floor((pageWidth - SHEET_MARGIN * 2 + 0.01) / cellWidth));
    const rows = Math.max(0, Math.floor((pageHeight - SHEET_MARGIN * 2 + 0.01) / cellHeight));
    return {
      pageWidth,
      pageHeight,
      landscape,
      cols,
      rows,
      count: cols * rows,
      cellWidth,
      cellHeight,
      originX: (pageWidth - cols * cellWidth) / 2,
      originY: (pageHeight - rows * cellHeight) / 2,
      bleed,
    };
  };
  const upright = fit(paper.width, paper.height, false);
  const sideways = fit(paper.height, paper.width, true);
  return sideways.count > upright.count ? sideways : upright;
}

/** The edge at which a printer has to turn the sheet, so that every back lands behind its front: the one that stands upright. */
export const turnsAt = ({ landscape }: Pick<SheetLayout, "landscape">): "long" | "short" => (landscape ? "short" : "long");

/** Where the cutting lines cross the edges of the grid, measured from the lower left corner of the sheet. */
export function cutLines(layout: SheetLayout): { xs: number[]; ys: number[] } {
  const lines = (count: number, origin: number, cell: number) => {
    const found = new Set<number>();
    for (let i = 0; i < count; i++) {
      found.add(Number((origin + i * cell + layout.bleed).toFixed(3)));
      found.add(Number((origin + (i + 1) * cell - layout.bleed).toFixed(3)));
    }
    return [...found];
  };
  return { xs: lines(layout.cols, layout.originX, layout.cellWidth), ys: lines(layout.rows, layout.originY, layout.cellHeight) };
}

/** One card for the sheets, as often as it is wanted. */
export interface SheetCard {
  design: Design;
  copies: number;
}

/** Which card lies in which place, sheet by sheet. The first place is at the top left. */
export function fillSheets(copies: readonly number[], perSheet: number): number[][] {
  const places = copies.flatMap((count, card) => Array.from({ length: count }, () => card));
  const sheets: number[][] = [];
  for (let i = 0; i < places.length; i += perSheet) sheets.push(places.slice(i, i + perSheet));
  return sheets;
}

export type SheetResult = PdfResult & { layout: SheetLayout; sheets: number };

/**
 * Lays cards out on A4 or Letter sheets with cut marks, for printing at home or at a copy shop.
 * The backs follow each sheet in mirrored columns, so that every back lands behind its own front
 * when the sheet is turned over sideways, like the page of a book.
 */
export async function buildSheetPdf(cards: readonly SheetCard[], options: SheetOptions, work: Work = {}): Promise<SheetResult> {
  const wanted = cards.filter((card) => card.copies > 0);
  const layout = sheetLayout(cards[0].design, options);
  if (layout.count === 0) throw new Error("This card is too large for the chosen paper");
  const sides: SideKey[] = options.backs ? ["front", "back"] : ["front"];
  const sheets = fillSheets(wanted.map((card) => card.copies), layout.count);
  const source = await buildCardPdf(wanted.map((card) => card.design), { sides, bleed: options.gutter, marks: false }, work);
  const lib = await import("pdf-lib");
  const doc = await lib.PDFDocument.create();
  const wishes = sign({ lib, doc }, t("{name} (print sheet)", { name: cards[0].design.name }));
  if (options.backs) wishes.setDuplex(turnsAt(layout) === "long" ? lib.Duplex.DuplexFlipLongEdge : lib.Duplex.DuplexFlipShortEdge);
  const embedded = await doc.embedPdf(source.bytes, Array.from({ length: source.pages }, (_, i) => i));
  const gridWidth = layout.cols * layout.cellWidth;
  const gridHeight = layout.rows * layout.cellHeight;
  const { xs, ys } = cutLines(layout);
  for (const sheet of sheets) {
    await step(work, wanted.length, wanted.length + 1);
    for (const [s] of sides.entries()) {
      const page = doc.addPage([layout.pageWidth, layout.pageHeight]);
      sheet.forEach((card, place) => {
        const row = Math.floor(place / layout.cols);
        const column = place % layout.cols;
        const x = layout.originX + (s === 0 ? column : layout.cols - 1 - column) * layout.cellWidth;
        // PDF pages count from below.
        const y = layout.originY + (layout.rows - 1 - row) * layout.cellHeight;
        const drawing: PDFEmbeddedPage = embedded[card * sides.length + s];
        page.drawPage(drawing, { x, y });
      });
      if (!options.marks) continue;
      const gap = MARK_CLEARANCE;
      page.pushOperators(lib.pushGraphicsState(), lib.setStrokingGrayscaleColor(0), lib.setLineWidth(MARK_WIDTH));
      for (const x of xs) {
        page.pushOperators(lib.moveTo(x, layout.originY - gap), lib.lineTo(x, layout.originY - gap - MARK_LENGTH), lib.stroke());
        page.pushOperators(lib.moveTo(x, layout.originY + gridHeight + gap), lib.lineTo(x, layout.originY + gridHeight + gap + MARK_LENGTH), lib.stroke());
      }
      for (const y of ys) {
        page.pushOperators(lib.moveTo(layout.originX - gap, y), lib.lineTo(layout.originX - gap - MARK_LENGTH, y), lib.stroke());
        page.pushOperators(lib.moveTo(layout.originX + gridWidth + gap, y), lib.lineTo(layout.originX + gridWidth + gap + MARK_LENGTH, y), lib.stroke());
      }
      page.pushOperators(lib.popGraphicsState());
    }
  }
  return { bytes: await doc.save(), pages: doc.getPageCount(), layout, sheets: sheets.length };
}

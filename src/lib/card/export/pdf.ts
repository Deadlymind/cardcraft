import type { PDFPage } from "pdf-lib";
import { inlineImages } from "../image";
import { mm } from "../sizes";
import type { Design, SideKey } from "../types";
import { createContext, drawArtwork, type PdfContext } from "./draw";

export interface PdfOptions {
  sides: SideKey[];
  /** Extend the page by the design's bleed on every edge. */
  bleed: boolean;
  /** Add crop marks outside the bleed. */
  marks: boolean;
  /** Add a page in solid black for the parts with a foil or a raised finish. */
  plate?: boolean;
}

export interface PdfResult {
  bytes: Uint8Array;
  pages: number;
}

/** Long work tells how far it is, and stops when somebody asks it to. */
export interface Work {
  signal?: AbortSignal;
  progress?: (done: number, all: number) => void;
}

/** Lets the page breathe between two cards. */
export async function step(work: Work, done: number, all: number): Promise<void> {
  work.signal?.throwIfAborted();
  work.progress?.(done, all);
  if (all > 1) await new Promise((next) => setTimeout(next));
  work.signal?.throwIfAborted();
}

export const MARK_LENGTH = 9;
export const MARK_CLEARANCE = 3;
export const MARK_WIDTH = 0.25;

/** Distance from the trim edge to the start of a crop mark. */
export function markOffset(bleed: number): number {
  return Math.max(bleed, mm(2)) + 1;
}

/** Distance from the trim edge to the edge of the PDF page. */
export function pagePadding(bleed: number, marks: boolean): number {
  return marks ? markOffset(bleed) + MARK_LENGTH + MARK_CLEARANCE : bleed;
}

/** The PDF page size in points for a design and a set of options. */
export function pdfPageSize(design: Design, options: Pick<PdfOptions, "bleed" | "marks">): { width: number; height: number } {
  const pad = pagePadding(options.bleed ? design.bleed : 0, options.marks);
  return { width: design.width + pad * 2, height: design.height + pad * 2 };
}

function drawCropMarks({ lib }: PdfContext, page: PDFPage, design: Design, pad: number, bleed: number) {
  const offset = markOffset(bleed);
  const left = pad;
  const right = pad + design.width;
  const bottom = pad;
  const top = pad + design.height;
  page.pushOperators(lib.pushGraphicsState(), lib.setStrokingGrayscaleColor(0), lib.setLineWidth(MARK_WIDTH));
  for (const x of [left, right]) {
    for (const [y, dir] of [
      [bottom, -1],
      [top, 1],
    ] as const) {
      page.pushOperators(lib.moveTo(x, y + dir * offset), lib.lineTo(x, y + dir * (offset + MARK_LENGTH)), lib.stroke());
      const dx = x === left ? -1 : 1;
      page.pushOperators(lib.moveTo(x + dx * offset, y), lib.lineTo(x + dx * (offset + MARK_LENGTH), y), lib.stroke());
    }
  }
  page.pushOperators(lib.popGraphicsState());
}

/** The elements of a side that get foil or relief. Pictures cannot: a plate knows only ink and no ink. */
export function plateParts(design: Design, side: SideKey): Set<string> {
  const { look } = design;
  if (!look || look.finish === "none") return new Set();
  return new Set(design[side].elements.filter((el) => look.parts.includes(el.id) && el.type !== "image" && el.type !== "qr" && !el.hidden).map((el) => el.id));
}

async function drawPage(ctx: PdfContext, design: Design, side: SideKey, options: PdfOptions, only?: Set<string>) {
  const bleed = options.bleed ? design.bleed : 0;
  const pad = pagePadding(bleed, options.marks);
  const size = pdfPageSize(design, options);
  const page = ctx.doc.addPage([size.width, size.height]);
  page.setTrimBox(pad, pad, design.width, design.height);
  page.setBleedBox(pad - bleed, pad - bleed, design.width + bleed * 2, design.height + bleed * 2);
  await drawArtwork(ctx, page, design, side, pad, pad, { bleed, only, stock: design.look?.stock });
  if (options.marks) drawCropMarks(ctx, page, design, pad, bleed);
}

/** What a PDF says about itself. The print window then offers the real size instead of "fit to page". */
export function sign({ lib, doc }: Pick<PdfContext, "lib" | "doc">, title: string) {
  doc.setTitle(title);
  doc.setCreator("CardCraft");
  doc.setProducer("CardCraft (pdf-lib)");
  const wishes = doc.catalog.getOrCreateViewerPreferences();
  wishes.setPrintScaling(lib.PrintScaling.None);
  return wishes;
}

/**
 * Builds a print-ready PDF: one page per side at the exact trim size plus optional bleed, with
 * live text in embedded fonts, vector shapes, icons and QR codes, and TrimBox / BleedBox set.
 * With several cards, the sides of each card follow one another.
 */
export async function buildCardPdf(source: Design | readonly Design[], options: PdfOptions, work: Work = {}): Promise<PdfResult> {
  const cards = await Promise.all((Array.isArray(source) ? (source as readonly Design[]) : [source as Design]).map(inlineImages));
  const ctx = await createContext(cards);
  for (const [i, design] of cards.entries()) {
    await step(work, i, cards.length);
    for (const side of options.sides) await drawPage(ctx, design, side, options);
    if (!options.plate) continue;
    ctx.plate = true;
    for (const side of options.sides) {
      const parts = plateParts(design, side);
      if (parts.size) await drawPage(ctx, design, side, options, parts);
    }
    ctx.plate = false;
  }
  sign(ctx, cards[0].name);
  const result = { bytes: await ctx.doc.save(), pages: ctx.doc.getPageCount() };
  await step(work, cards.length, cards.length);
  return result;
}

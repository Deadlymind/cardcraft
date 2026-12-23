import type { PDFDocument, PDFFont, PDFImage, PDFName, PDFOperator, PDFPage } from "pdf-lib";
import { t } from "@/i18n";
import { coverRect, gradientLine, imageRadius } from "@/components/card/card-svg";
import { hexToRgb } from "../color";
import { cardFontStack } from "../fonts";
import { iconPath } from "../icons";
import { dataUrlBytes, inlineImages } from "../image";
import { browserMeasure, ensureArtworkFonts, usedFontKeys } from "../measure";
import { qrMatrix, qrPath, qrPayload } from "../qr";
import { PAPERS, mm } from "../sizes";
import { isRendered, layoutText, lineWidth, resolveText, textDirection, type TextLayout } from "../text";
import type { Background, CardElement, Design, SideKey, TextElement } from "../types";
import { fontBytes } from "./font-data";

export interface PdfOptions {
  sides: SideKey[];
  /** Extend the page by the design's bleed on every edge. */
  bleed: boolean;
  /** Add crop marks outside the bleed. */
  marks: boolean;
}

export interface PdfResult {
  bytes: Uint8Array;
  /** Characters that none of the bundled fonts could draw. */
  missing: string[];
  rasterizedText: boolean;
}

export const MARK_LENGTH = 9;
const MARK_CLEARANCE = 3;
const MARK_WIDTH = 0.25;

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

type Lib = typeof import("pdf-lib");

interface Context {
  lib: Lib;
  doc: PDFDocument;
  fonts: Map<string, PDFFont>;
  charsets: Map<string, Set<number>>;
  images: Map<string, PDFImage>;
  /** Resource names already registered on each page, so a font or picture is listed once. */
  names: WeakMap<PDFPage, Map<string, PDFName>>;
  missing: Set<string>;
  rasterizedText: boolean;
}

const KAPPA = 0.5522847498;

/** Path operators for a rectangle with rounded corners, in the current coordinate system. */
function roundRect(lib: Lib, x: number, y: number, w: number, h: number, radius: number): PDFOperator[] {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r < 0.01) return [lib.moveTo(x, y), lib.lineTo(x + w, y), lib.lineTo(x + w, y + h), lib.lineTo(x, y + h), lib.closePath()];
  const k = r * (1 - KAPPA);
  return [
    lib.moveTo(x + r, y),
    lib.lineTo(x + w - r, y),
    lib.appendBezierCurve(x + w - k, y, x + w, y + k, x + w, y + r),
    lib.lineTo(x + w, y + h - r),
    lib.appendBezierCurve(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h),
    lib.lineTo(x + r, y + h),
    lib.appendBezierCurve(x + k, y + h, x, y + h - k, x, y + h - r),
    lib.lineTo(x, y + r),
    lib.appendBezierCurve(x, y + k, x + k, y, x + r, y),
    lib.closePath(),
  ];
}

function ellipsePath(lib: Lib, cx: number, cy: number, rx: number, ry: number): PDFOperator[] {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    lib.moveTo(cx + rx, cy),
    lib.appendBezierCurve(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry),
    lib.appendBezierCurve(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy),
    lib.appendBezierCurve(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry),
    lib.appendBezierCurve(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy),
    lib.closePath(),
  ];
}

const rgbOf = (lib: Lib, hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return lib.rgb(r, g, b);
};

function fillColor(lib: Lib, hex: string): PDFOperator {
  const [r, g, b] = hexToRgb(hex);
  return lib.setFillingRgbColor(r, g, b);
}

function strokeColor(lib: Lib, hex: string): PDFOperator {
  const [r, g, b] = hexToRgb(hex);
  return lib.setStrokingRgbColor(r, g, b);
}

function opacityState(ctx: Context, page: PDFPage, opacity: number): PDFName {
  return page.node.newExtGState("GS", ctx.doc.context.obj({ Type: "ExtGState", ca: opacity, CA: opacity }));
}

function resourceName(ctx: Context, page: PDFPage, key: string, create: () => PDFName): PDFName {
  let names = ctx.names.get(page);
  if (!names) {
    names = new Map();
    ctx.names.set(page, names);
  }
  let name = names.get(key);
  if (!name) {
    name = create();
    names.set(key, name);
  }
  return name;
}

function fontName(ctx: Context, page: PDFPage, key: string, font: PDFFont): PDFName {
  return resourceName(ctx, page, `font:${key}`, () => page.node.newFontDictionary(font.name, font.ref));
}

function imageName(ctx: Context, page: PDFPage, src: string, image: PDFImage): PDFName {
  return resourceName(ctx, page, `image:${src}`, () => page.node.newXObject("Image", image.ref));
}

async function embedImage(ctx: Context, src: string): Promise<PDFImage | null> {
  const hit = ctx.images.get(src);
  if (hit) return hit;
  if (!src.startsWith("data:")) return null;
  const { bytes, mime } = dataUrlBytes(src);
  const image = mime === "image/jpeg" ? await ctx.doc.embedJpg(bytes) : await ctx.doc.embedPng(bytes);
  ctx.images.set(src, image);
  return image;
}

/** Draws an embedded image into a rectangle of the top-left based card space. */
function drawImageOps(lib: Lib, name: PDFName, r: { x: number; y: number; w: number; h: number }): PDFOperator[] {
  return [lib.pushGraphicsState(), lib.concatTransformationMatrix(r.w, 0, 0, -r.h, r.x, r.y + r.h), lib.drawObject(name), lib.popGraphicsState()];
}

function addShading(ctx: Context, page: PDFPage, background: Extract<Background, { type: "gradient" }>, design: Design): PDFName {
  const { lib, doc } = ctx;
  const fn = doc.context.obj({ FunctionType: 2, Domain: [0, 1], C0: hexToRgb(background.from), C1: hexToRgb(background.to), N: 1 });
  let coords: number[];
  if (background.kind === "linear") {
    const l = gradientLine(design.width, design.height, background.angle);
    coords = [l.x1, l.y1, l.x2, l.y2];
  } else {
    coords = [design.width / 2, design.height / 2, 0, design.width / 2, design.height / 2, Math.hypot(design.width, design.height) / 2];
  }
  const shading = doc.context.register(
    doc.context.obj({ ShadingType: background.kind === "linear" ? 2 : 3, ColorSpace: "DeviceRGB", Coords: coords, Function: fn, Extend: [true, true] }),
  );
  const { Resources } = page.node.normalizedEntries();
  const key = lib.PDFName.of("Shading");
  let dict = Resources.lookupMaybe(key, lib.PDFDict);
  if (!dict) {
    dict = doc.context.obj({});
    Resources.set(key, dict);
  }
  const name = lib.PDFName.of(`Sh${dict.keys().length + 1}`);
  dict.set(name, shading);
  return name;
}

async function drawBackground(ctx: Context, page: PDFPage, design: Design, background: Background, bleed: number) {
  const { lib } = ctx;
  const box = { x: -bleed, y: -bleed, w: design.width + bleed * 2, h: design.height + bleed * 2 };
  if (background.type === "color") {
    page.pushOperators(fillColor(lib, background.color), lib.rectangle(box.x, box.y, box.w, box.h), lib.fill());
    return;
  }
  if (background.type === "gradient") {
    const name = addShading(ctx, page, background, design);
    page.pushOperators(lib.PDFOperator.of(lib.PDFOperatorNames.ShadingFill, [name]));
    return;
  }
  page.pushOperators(fillColor(lib, "#ffffff"), lib.rectangle(box.x, box.y, box.w, box.h), lib.fill());
  const image = await embedImage(ctx, background.src);
  if (image) page.pushOperators(...drawImageOps(lib, imageName(ctx, page, background.src, image), coverRect(box, background.naturalWidth, background.naturalHeight, "cover")));
  if (background.tintOpacity > 0) {
    page.pushOperators(
      lib.pushGraphicsState(),
      lib.setGraphicsState(opacityState(ctx, page, background.tintOpacity)),
      fillColor(lib, background.tint),
      lib.rectangle(box.x, box.y, box.w, box.h),
      lib.fill(),
      lib.popGraphicsState(),
    );
  }
}

/**
 * pdf-lib cannot apply the browser's script shaping or use system fallback fonts.
 * Render just the affected text box at 600 dpi, retaining the existing PDF
 * rotation and opacity. Bound the canvas for unusually large imported elements.
 */
async function drawShapedText(ctx: Context, page: PDFPage, el: TextElement, layout: TextLayout) {
  const padding = el.size;
  const width = Math.max(el.w, ...layout.lines.map((line) => lineWidth(line, el, browserMeasure)));
  const w = width + padding * 2;
  const h = layout.height + padding * 2;
  const scale = Math.min(600 / 72, 4096 / w, 4096 / h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Canvas is not available in this browser");
  const anchor = el.align === "left" ? 0 : el.align === "center" ? 0.5 : 1;
  const weight = layout.key.slice(layout.key.lastIndexOf("-") + 1);
  pen.scale(scale, scale);
  pen.font = `${weight} ${el.size}px ${cardFontStack(el.font)}`;
  pen.fontKerning = "none";
  pen.letterSpacing = `${layout.spacing}px`;
  pen.fillStyle = el.color;
  pen.textAlign = el.align;
  layout.lines.forEach((line, i) => {
    pen.direction = textDirection(line);
    pen.fillText(line, padding + (width + layout.spacing) * anchor, padding + layout.firstBaseline + i * layout.lineHeight);
  });
  const src = canvas.toDataURL("image/png");
  const image = await embedImage(ctx, src);
  if (!image) throw new Error("Could not render the card");
  ctx.rasterizedText = true;
  return drawImageOps(ctx.lib, imageName(ctx, page, src, image), {
    x: el.x - padding + (el.w - width) * anchor,
    y: el.y - padding,
    w: canvas.width / scale,
    h: canvas.height / scale,
  });
}

async function drawElement(ctx: Context, page: PDFPage, design: Design, el: CardElement) {
  const { lib } = ctx;
  const ops: PDFOperator[] = [];
  const text = el.type === "text" ? layoutText(el, resolveText(el, design.details), browserMeasure) : null;
  const h = text ? text.height : el.h;

  page.pushOperators(lib.pushGraphicsState());
  if (el.rotation) {
    const a = (el.rotation * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const cx = el.x + el.w / 2;
    const cy = el.y + h / 2;
    page.pushOperators(lib.concatTransformationMatrix(cos, sin, -sin, cos, cx - cx * cos + cy * sin, cy - cx * sin - cy * cos));
  }
  if (el.opacity < 1) page.pushOperators(lib.setGraphicsState(opacityState(ctx, page, el.opacity)));

  switch (el.type) {
    case "text": {
      const font = ctx.fonts.get(text!.key);
      if (!font) break;
      const charset = ctx.charsets.get(text!.key)!;
      const content = text!.lines.join("");
      if (typeof document !== "undefined" && (/[\u0590-\u09ff]/u.test(content) || Array.from(content).some((ch) => !charset.has(ch.codePointAt(0)!)))) {
        ops.push(...await drawShapedText(ctx, page, el, text!));
        break;
      }
      ops.push(lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0), lib.beginText(), lib.setFontAndSize(fontName(ctx, page, text!.key, font), el.size), fillColor(lib, el.color));
      ops.push(lib.setCharacterSpacing(text!.spacing));
      text!.lines.forEach((raw, i) => {
        const line = raw.replace(/\t/g, " ");
        if (!line) return;
        for (const ch of line) if (!charset.has(ch.codePointAt(0)!)) ctx.missing.add(ch);
        const width = font.widthOfTextAtSize(line, el.size) + Math.max(0, Array.from(line).length - 1) * text!.spacing;
        const x = el.align === "left" ? el.x : el.align === "center" ? el.x + (el.w - width) / 2 : el.x + el.w - width;
        const baseline = el.y + text!.firstBaseline + i * text!.lineHeight;
        ops.push(lib.setTextMatrix(1, 0, 0, 1, x, -baseline), lib.showText(font.encodeText(line)));
      });
      ops.push(lib.endText());
      break;
    }
    case "shape": {
      const hasFill = Boolean(el.fill);
      const hasStroke = Boolean(el.stroke) && el.strokeWidth > 0;
      if (!hasFill && !hasStroke) break;
      if (hasFill) ops.push(fillColor(lib, el.fill));
      if (hasStroke) ops.push(strokeColor(lib, el.stroke), lib.setLineWidth(el.strokeWidth));
      ops.push(...(el.shape === "ellipse" ? ellipsePath(lib, el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2) : roundRect(lib, el.x, el.y, el.w, el.h, el.radius)));
      ops.push(hasFill && hasStroke ? lib.fillAndStroke() : hasFill ? lib.fill() : lib.stroke());
      break;
    }
    case "image": {
      const image = await embedImage(ctx, el.src);
      if (!image) break;
      ops.push(...roundRect(lib, el.x, el.y, el.w, el.h, imageRadius(el)), lib.clip(), lib.endPath());
      ops.push(...drawImageOps(lib, imageName(ctx, page, el.src, image), coverRect(el, el.naturalWidth, el.naturalHeight, el.fit)));
      break;
    }
    case "icon": {
      // drawSvgPath flips the y axis itself, so undo our top-left based system around it.
      page.pushOperators(lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0), lib.setLineJoin(lib.LineJoinStyle.Round));
      page.drawSvgPath(iconPath(el.icon), { x: el.x, y: -el.y, scale: el.w / 24, borderColor: rgbOf(lib, el.color), borderWidth: el.stroke, borderLineCap: lib.LineCapStyle.Round });
      break;
    }
    case "qr": {
      const matrix = qrMatrix(qrPayload(el, design.details), el.ecc);
      if (!matrix) break;
      if (el.background) page.pushOperators(fillColor(lib, el.background), lib.rectangle(el.x, el.y, el.w, el.h), lib.fill());
      const { d, total } = qrPath(matrix, el.quiet);
      page.pushOperators(lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0));
      page.drawSvgPath(d, { x: el.x, y: -el.y, scale: el.w / total, color: rgbOf(lib, el.color) });
      break;
    }
  }
  page.pushOperators(...ops, lib.popGraphicsState());
}

function drawCropMarks(lib: Lib, page: PDFPage, design: Design, pad: number, bleed: number) {
  const offset = markOffset(bleed);
  const left = pad;
  const right = pad + design.width;
  const bottom = pad;
  const top = pad + design.height;
  const ops: PDFOperator[] = [lib.pushGraphicsState(), lib.setStrokingGrayscaleColor(0), lib.setLineWidth(MARK_WIDTH)];
  for (const x of [left, right]) {
    for (const [y, dir] of [
      [bottom, -1],
      [top, 1],
    ] as const) {
      ops.push(lib.moveTo(x, y + dir * offset), lib.lineTo(x, y + dir * (offset + MARK_LENGTH)), lib.stroke());
      const dx = x === left ? -1 : 1;
      ops.push(lib.moveTo(x + dx * offset, y), lib.lineTo(x + dx * (offset + MARK_LENGTH), y), lib.stroke());
    }
  }
  ops.push(lib.popGraphicsState());
  page.pushOperators(...ops);
}

/**
 * The font library reads ten bytes into every letter, also into an empty one at the very end of the file. Space Grotesk
 * and Bebas Neue end like that, and no card with them could be exported. The empty bytes are outside of every table.
 */
function withRoom(file: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(file.byteLength + 16);
  bytes.set(new Uint8Array(file));
  return bytes;
}

async function createContext(design: Design): Promise<Context> {
  const [lib, fontkitModule] = await Promise.all([import("pdf-lib"), import("@pdf-lib/fontkit")]);
  const doc = await lib.PDFDocument.create();
  doc.registerFontkit(fontkitModule.default);
  const keys = usedFontKeys(design);
  await ensureArtworkFonts(design, keys);
  const fonts = new Map<string, PDFFont>();
  const charsets = new Map<string, Set<number>>();
  for (const key of keys) {
    // Whole fonts are embedded and ligatures and kerning are switched off, so the PDF text is
    // set exactly like the editor's and stays selectable and searchable.
    const font = await doc.embedFont(withRoom(await fontBytes(key)), { subset: false, features: { liga: false, clig: false, kern: false, calt: false } });
    fonts.set(key, font);
    charsets.set(key, new Set(font.getCharacterSet()));
  }
  return { lib, doc, fonts, charsets, images: new Map(), names: new WeakMap(), missing: new Set(), rasterizedText: false };
}

async function drawSide(ctx: Context, design: Design, side: SideKey, options: Pick<PdfOptions, "bleed" | "marks">) {
  const { lib, doc } = ctx;
  const bleed = options.bleed ? design.bleed : 0;
  const pad = pagePadding(bleed, options.marks);
  const size = pdfPageSize(design, options);
  const page = doc.addPage([size.width, size.height]);
  page.setTrimBox(pad, pad, design.width, design.height);
  page.setBleedBox(pad - bleed, pad - bleed, design.width + bleed * 2, design.height + bleed * 2);
  // Work in the editor's coordinates: origin at the top-left trim corner, y pointing down.
  page.pushOperators(
    lib.pushGraphicsState(),
    lib.concatTransformationMatrix(1, 0, 0, -1, pad, pad + design.height),
    lib.rectangle(-bleed, -bleed, design.width + bleed * 2, design.height + bleed * 2),
    lib.clip(),
    lib.endPath(),
  );
  await drawBackground(ctx, page, design, design[side].background, bleed);
  for (const el of design[side].elements) {
    if (isRendered(el, design.details)) await drawElement(ctx, page, design, el);
  }
  page.pushOperators(lib.popGraphicsState());
  if (options.marks) drawCropMarks(lib, page, design, pad, bleed);
}

/**
 * Builds a print-ready PDF: one page per side at the exact trim size plus optional bleed, with
 * live text in embedded fonts, vector shapes, icons and QR codes, and TrimBox / BleedBox set.
 */
export async function buildCardPdf(source: Design, options: PdfOptions): Promise<PdfResult> {
  const design = await inlineImages(source);
  const ctx = await createContext(design);
  ctx.doc.setTitle(design.name);
  ctx.doc.setCreator("CardCraft");
  ctx.doc.setProducer("CardCraft (pdf-lib)");
  for (const side of options.sides) await drawSide(ctx, design, side, options);
  return { bytes: await ctx.doc.save(), missing: [...ctx.missing], rasterizedText: ctx.rasterizedText };
}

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

const SHEET_MARGIN = 24;

/** Works out how many cards fit on a sheet, trying the paper both upright and on its side. */
export function sheetLayout(design: Design, options: Pick<SheetOptions, "paper" | "gutter">): SheetLayout {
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

/**
 * Lays the card out several times on an A4 or Letter sheet with cut marks, for printing at home
 * or at a copy shop. The grid is centred, so the backs on page two line up with the fronts when
 * the sheet is printed double-sided.
 */
export async function buildSheetPdf(source: Design, options: SheetOptions): Promise<PdfResult & { layout: SheetLayout }> {
  const layout = sheetLayout(source, options);
  if (layout.count === 0) throw new Error("This card is too large for the chosen paper");
  const sides: SideKey[] = options.backs ? ["front", "back"] : ["front"];
  const card = await buildCardPdf(source, { sides, bleed: options.gutter, marks: false });
  const lib = await import("pdf-lib");
  const doc = await lib.PDFDocument.create();
  doc.setTitle(t("{name} (print sheet)", { name: source.name }));
  doc.setCreator("CardCraft");
  doc.setProducer("CardCraft (pdf-lib)");
  const embedded = await doc.embedPdf(
    card.bytes,
    sides.map((_, i) => i),
  );
  const gridWidth = layout.cols * layout.cellWidth;
  const gridHeight = layout.rows * layout.cellHeight;
  for (const cardPage of embedded) {
    const page = doc.addPage([layout.pageWidth, layout.pageHeight]);
    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        page.drawPage(cardPage, { x: layout.originX + c * layout.cellWidth, y: layout.originY + r * layout.cellHeight });
      }
    }
    if (!options.marks) continue;
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (let c = 0; c < layout.cols; c++) {
      xs.add(+(layout.originX + c * layout.cellWidth + layout.bleed).toFixed(3));
      xs.add(+(layout.originX + (c + 1) * layout.cellWidth - layout.bleed).toFixed(3));
    }
    for (let r = 0; r < layout.rows; r++) {
      ys.add(+(layout.originY + r * layout.cellHeight + layout.bleed).toFixed(3));
      ys.add(+(layout.originY + (r + 1) * layout.cellHeight - layout.bleed).toFixed(3));
    }
    const ops: PDFOperator[] = [lib.pushGraphicsState(), lib.setStrokingGrayscaleColor(0), lib.setLineWidth(MARK_WIDTH)];
    const gap = MARK_CLEARANCE;
    for (const x of xs) {
      ops.push(lib.moveTo(x, layout.originY - gap), lib.lineTo(x, layout.originY - gap - MARK_LENGTH), lib.stroke());
      ops.push(lib.moveTo(x, layout.originY + gridHeight + gap), lib.lineTo(x, layout.originY + gridHeight + gap + MARK_LENGTH), lib.stroke());
    }
    for (const y of ys) {
      ops.push(lib.moveTo(layout.originX - gap, y), lib.lineTo(layout.originX - gap - MARK_LENGTH, y), lib.stroke());
      ops.push(lib.moveTo(layout.originX + gridWidth + gap, y), lib.lineTo(layout.originX + gridWidth + gap + MARK_LENGTH, y), lib.stroke());
    }
    ops.push(lib.popGraphicsState());
    page.pushOperators(...ops);
  }
  return { bytes: await doc.save(), missing: card.missing, rasterizedText: card.rasterizedText, layout };
}

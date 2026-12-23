import type { PDFDocument, PDFFont, PDFImage, PDFName, PDFOperator, PDFPage, PDFRef } from "pdf-lib";
import { hexToRgb } from "../color";
import { cardFontStack } from "../fonts";
import { coverRect, gradientLine, imageRadius } from "../geometry";
import { isOutOfSight, visiblePart } from "../hidden";
import { iconPath } from "../icons";
import { cropPicture, dataUrlBytes } from "../image";
import { browserMeasure, ensureArtworkFonts, usedFontKeys } from "../measure";
import { qrMatrix, qrPath, qrPayload } from "../qr";
import { isRendered, layoutText, lineWidth, resolveText, textDirection, type TextLayout } from "../text";
import type { Background, CardElement, Design, SideKey, TextElement } from "../types";
import { fontBytes } from "./font-data";

/** Draws the artwork of one side into a PDF page, element by element, from the same model as the SVG. */

type Lib = typeof import("pdf-lib");

/** What this app needs of a font to set letter pairs. */
interface PairFont {
  unitsPerEm: number;
  layout(text: string, features: Record<string, boolean>): { glyphs: { id: number; advanceWidth: number }[]; positions: { xAdvance: number }[] };
}
const FEATURES = { liga: false, clig: false, calt: false };

export interface PdfContext {
  lib: Lib;
  doc: PDFDocument;
  fonts: Map<string, PDFFont>;
  pairs: Map<string, PairFont>;
  images: Map<string, PDFImage>;
  crops: Map<string, Promise<string>>;
  /** Words that the browser has drawn, see `shapedTextOps`. */
  stencils: Map<string, PDFRef>;
  /** Resource names already registered on each page, so a font or picture is listed once. */
  names: WeakMap<PDFPage, Map<string, PDFName>>;
  /** Draws everything in solid black, for the plate of a foil or a raised finish. */
  plate: boolean;
}

/**
 * The font library reads ten bytes into every letter, also into an empty one at the very end of the file. Space Grotesk
 * and Bebas Neue end like that, and no card with them could be exported. A few empty bytes behind the last table are
 * outside of everything a font names.
 */
function withRoom(file: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(file.byteLength + 16);
  bytes.set(new Uint8Array(file));
  return bytes;
}

/** One context for all cards of a file: every font and picture is embedded once. */
export async function createContext(designs: readonly Design[]): Promise<PdfContext> {
  const [lib, fontkitModule] = await Promise.all([import("pdf-lib"), import("@pdf-lib/fontkit")]);
  const doc = await lib.PDFDocument.create();
  doc.registerFontkit(fontkitModule.default);
  const keys = [...new Set(designs.flatMap((design) => usedFontKeys(design)))];
  await ensureArtworkFonts(designs, keys);
  const kerned = new Set(designs.flatMap((design) => usedFontKeys(design, true)));
  const fonts = new Map<string, PDFFont>();
  const pairs = new Map<string, PairFont>();
  const kit = fontkitModule.default as unknown as { create(bytes: Uint8Array): PairFont };
  for (const key of keys) {
    const bytes = withRoom(await fontBytes(key));
    // Whole fonts are embedded and ligatures are switched off, so the text is set exactly like the
    // editor's and stays selectable and searchable.
    const font = await doc.embedFont(bytes, { subset: false, features: { ...FEATURES, kern: false } });
    fonts.set(key, font);
    if (kerned.has(key)) pairs.set(key, kit.create(bytes));
  }
  return { lib, doc, fonts, pairs, images: new Map(), crops: new Map(), stencils: new Map(), names: new WeakMap(), plate: false };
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

/** A plate is black ink alone, not a mix of three colours. Black and grey on the card are grey in the file for the same reason: small letters stay sharp. */
function colorOf(ctx: PdfContext, hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return ctx.plate ? ctx.lib.cmyk(0, 0, 0, 1) : r === g && g === b ? ctx.lib.grayscale(r) : ctx.lib.rgb(r, g, b);
}
const fillColor = (ctx: PdfContext, hex: string): PDFOperator => ctx.lib.setFillingColor(colorOf(ctx, hex));
const strokeColor = (ctx: PdfContext, hex: string): PDFOperator => ctx.lib.setStrokingColor(colorOf(ctx, hex));

const opacityState = (ctx: PdfContext, page: PDFPage, opacity: number): PDFName => page.node.newExtGState("GS", ctx.doc.context.obj({ Type: "ExtGState", ca: opacity, CA: opacity }));

function resourceName(ctx: PdfContext, page: PDFPage, key: string, create: () => PDFName): PDFName {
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

const fontName = (ctx: PdfContext, page: PDFPage, key: string, font: PDFFont): PDFName => resourceName(ctx, page, `font:${key}`, () => page.node.newFontDictionary(font.name, font.ref));
const imageName = (ctx: PdfContext, page: PDFPage, src: string, image: PDFImage): PDFName => resourceName(ctx, page, `image:${src}`, () => page.node.newXObject("Image", image.ref));

async function embedImage(ctx: PdfContext, src: string): Promise<PDFImage | null> {
  const hit = ctx.images.get(src);
  if (hit) return hit;
  if (!src.startsWith("data:")) return null;
  const { bytes, mime } = dataUrlBytes(src);
  const image = mime === "image/jpeg" ? await ctx.doc.embedJpg(bytes) : await ctx.doc.embedPng(bytes);
  ctx.images.set(src, image);
  return image;
}

type Rect = { x: number; y: number; w: number; h: number };

/** Draws an embedded image into a rectangle of the top-left based card space. */
function drawImageOps(lib: Lib, name: PDFName, r: Rect): PDFOperator[] {
  return [lib.pushGraphicsState(), lib.concatTransformationMatrix(r.w, 0, 0, -r.h, r.x, r.y + r.h), lib.drawObject(name), lib.popGraphicsState()];
}

/** Places a picture in its box. What the box or the edge of the page cuts away is cut out of the file as well. */
async function pictureOps(ctx: PdfContext, page: PDFPage, design: Design, bleed: number, box: Rect & { rotation?: number }, picture: { src: string; naturalWidth: number; naturalHeight: number; fit: "cover" | "contain" }): Promise<PDFOperator[]> {
  const drawn = coverRect(box, picture.naturalWidth, picture.naturalHeight, picture.fit);
  const part = visiblePart(box, picture, { x1: -bleed, y1: -bleed, x2: design.width + bleed, y2: design.height + bleed });
  let { src } = picture;
  let place: Rect = drawn;
  if (part && src.startsWith("data:")) {
    const key = `${part.x},${part.y},${part.w},${part.h}|${src}`;
    let cut = ctx.crops.get(key);
    if (!cut) {
      cut = cropPicture(src, part);
      ctx.crops.set(key, cut);
    }
    src = await cut;
    const scale = drawn.w / picture.naturalWidth;
    place = { x: drawn.x + part.x * scale, y: drawn.y + part.y * scale, w: part.w * scale, h: part.h * scale };
  }
  const image = await embedImage(ctx, src);
  return image ? drawImageOps(ctx.lib, imageName(ctx, page, src, image), place) : [];
}

function addShading(ctx: PdfContext, page: PDFPage, background: Extract<Background, { type: "gradient" }>, design: Design): PDFName {
  const { lib, doc } = ctx;
  const fn = doc.context.obj({ FunctionType: 2, Domain: [0, 1], C0: hexToRgb(background.from), C1: hexToRgb(background.to), N: 1 });
  let coords: number[];
  if (background.kind === "linear") {
    const l = gradientLine(design.width, design.height, background.angle);
    coords = [l.x1, l.y1, l.x2, l.y2];
  } else {
    coords = [design.width / 2, design.height / 2, 0, design.width / 2, design.height / 2, Math.hypot(design.width, design.height) / 2];
  }
  const shading = doc.context.register(doc.context.obj({ ShadingType: background.kind === "linear" ? 2 : 3, ColorSpace: "DeviceRGB", Coords: coords, Function: fn, Extend: [true, true] }));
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

async function drawBackground(ctx: PdfContext, page: PDFPage, design: Design, background: Background, bleed: number) {
  const { lib } = ctx;
  const box = { x: -bleed, y: -bleed, w: design.width + bleed * 2, h: design.height + bleed * 2 };
  if (background.type === "color") {
    page.pushOperators(fillColor(ctx, background.color), lib.rectangle(box.x, box.y, box.w, box.h), lib.fill());
    return;
  }
  if (background.type === "gradient") {
    const name = addShading(ctx, page, background, design);
    page.pushOperators(lib.PDFOperator.of(lib.PDFOperatorNames.ShadingFill, [name]));
    return;
  }
  page.pushOperators(fillColor(ctx, "#ffffff"), lib.rectangle(box.x, box.y, box.w, box.h), lib.fill());
  page.pushOperators(...(await pictureOps(ctx, page, design, bleed, box, { ...background, fit: "cover" })));
  if (background.tintOpacity > 0) {
    page.pushOperators(
      lib.pushGraphicsState(),
      lib.setGraphicsState(opacityState(ctx, page, background.tintOpacity)),
      fillColor(ctx, background.tint),
      lib.rectangle(box.x, box.y, box.w, box.h),
      lib.fill(),
      lib.popGraphicsState(),
    );
  }
}

const PRINT_DOTS = 1200;
/** What a browser on a small phone can still hold. */
const MOST_PIXELS = 12_000_000;

/** One bit for each dot, on where the canvas is more than half covered. */
function stencilOf(canvas: HTMLCanvasElement, pen: CanvasRenderingContext2D): Uint8Array {
  const { width, height } = canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const row = Math.ceil(width / 8);
  const bits = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 127) bits[y * row + (x >> 3)] |= 128 >> (x & 7);
  return bits;
}

/**
 * Words that a PDF library cannot set: joined scripts, and letters that only the typefaces of the device have. The
 * browser draws them as a stencil with 1200 dots to the inch. A stencil has no shades of its own, so it is printed in
 * the plain ink of the text, as sharp as a printer gets. Only emoji bring their own colours, and become a picture.
 */
async function shapedTextOps(ctx: PdfContext, page: PDFPage, el: TextElement, layout: TextLayout): Promise<PDFOperator[]> {
  const { lib, doc } = ctx;
  const padding = layout.size;
  const width = Math.max(el.w, ...layout.lines.map((line) => lineWidth(line, el, browserMeasure, layout.size, layout.face.key)));
  const w = width + padding * 2;
  const h = layout.height + padding * 2;
  const coloured = /\p{Emoji_Presentation}|\ufe0f/u.test(layout.lines.join(""));
  const scale = Math.min((coloured ? PRINT_DOTS / 2 : PRINT_DOTS) / 72, 8192 / w, 8192 / h, Math.sqrt(MOST_PIXELS / (w * h)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("Canvas is not available in this browser");
  const anchor = el.align === "left" ? 0 : el.align === "center" ? 0.5 : 1;
  pen.scale(scale, scale);
  pen.font = `${layout.face.weight} ${layout.size}px ${cardFontStack(layout.face.font)}`;
  pen.fontKerning = el.kern ? "normal" : "none";
  pen.letterSpacing = `${layout.spacing}px`;
  pen.fillStyle = coloured && !ctx.plate ? el.color : "#000000";
  pen.textAlign = el.align;
  layout.lines.forEach((line, i) => {
    pen.direction = textDirection(line);
    pen.fillText(line, padding + (width + layout.spacing) * anchor, padding + layout.firstBaseline + i * layout.lineHeight);
  });
  const place = { x: el.x - padding + (el.w - width) * anchor, y: el.y - padding, w: canvas.width / scale, h: canvas.height / scale };
  if (coloured && !ctx.plate) {
    const src = canvas.toDataURL("image/png");
    const image = await embedImage(ctx, src);
    if (!image) throw new Error("Could not render the card");
    return drawImageOps(lib, imageName(ctx, page, src, image), place);
  }
  const key = JSON.stringify([layout, el.align, el.w, el.kern]);
  let ref = ctx.stencils.get(key);
  if (!ref) {
    ref = doc.context.register(doc.context.flateStream(stencilOf(canvas, pen), { Type: "XObject", Subtype: "Image", Width: canvas.width, Height: canvas.height, BitsPerComponent: 1, ImageMask: true, Decode: [1, 0] }));
    ctx.stencils.set(key, ref);
  }
  const stencil = ref;
  return [fillColor(ctx, el.color), ...drawImageOps(lib, resourceName(ctx, page, `stencil:${key}`, () => page.node.newXObject("Image", stencil)), place)];
}

/** The glyphs of a line, their width at size 1, and the operator that shows them. Pairs move closer where the font says so. */
export function setLine(ctx: Pick<PdfContext, "lib" | "doc">, font: PDFFont, pairs: PairFont | undefined, line: string): { width: number; show: PDFOperator } {
  const { lib, doc } = ctx;
  if (!pairs) return { width: font.widthOfTextAtSize(line, 1), show: lib.showText(font.encodeText(line)) };
  const { glyphs, positions } = pairs.layout(line, { ...FEATURES, kern: true });
  const parts = lib.PDFArray.withContext(doc.context);
  let hex = "";
  let width = 0;
  glyphs.forEach((glyph, i) => {
    hex += glyph.id.toString(16).toUpperCase().padStart(4, "0");
    const step = positions[i].xAdvance;
    width += step;
    const closer = ((glyph.advanceWidth - step) * 1000) / pairs.unitsPerEm;
    if (Math.abs(closer) > 0.01 && i < glyphs.length - 1) {
      parts.push(lib.PDFHexString.of(hex));
      parts.push(lib.PDFNumber.of(Number(closer.toFixed(2))));
      hex = "";
    }
  });
  if (hex) parts.push(lib.PDFHexString.of(hex));
  return { width: width / pairs.unitsPerEm, show: lib.PDFOperator.of(lib.PDFOperatorNames.ShowTextAdjusted, [parts]) };
}

/** Scripts whose letters join or change their places, and accents that have to be put above a letter. */
const shaped = /[\u0590-\u09ff]|\p{Mark}/u;

async function textOps(ctx: PdfContext, page: PDFPage, el: TextElement, text: TextLayout): Promise<PDFOperator[]> {
  const { lib } = ctx;
  const { key, lacks } = text.face;
  const font = ctx.fonts.get(key);
  if (!font) return [];
  if (typeof document !== "undefined" && (lacks.length || shaped.test(text.lines.join("")))) return shapedTextOps(ctx, page, el, text);
  const ops = [
    lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0),
    lib.beginText(),
    lib.setFontAndSize(fontName(ctx, page, key, font), text.size),
    fillColor(ctx, el.color),
    lib.setCharacterSpacing(text.spacing),
  ];
  text.lines.forEach((line, i) => {
    if (!line) return;
    const { width: unit, show } = setLine(ctx, font, el.kern ? ctx.pairs.get(key) : undefined, line);
    const width = unit * text.size + Math.max(0, Array.from(line).length - 1) * text.spacing;
    const x = el.align === "left" ? el.x : el.align === "center" ? el.x + (el.w - width) / 2 : el.x + el.w - width;
    ops.push(lib.setTextMatrix(1, 0, 0, 1, x, -(el.y + text.firstBaseline + i * text.lineHeight)), show);
  });
  ops.push(lib.endText());
  return ops;
}

async function drawElement(ctx: PdfContext, page: PDFPage, design: Design, el: CardElement, bleed: number) {
  const { lib } = ctx;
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
  if (el.opacity < 1 && !ctx.plate) page.pushOperators(lib.setGraphicsState(opacityState(ctx, page, el.opacity)));

  switch (el.type) {
    case "text":
      if (text) page.pushOperators(...(await textOps(ctx, page, el, text)));
      break;
    case "shape": {
      const hasFill = Boolean(el.fill);
      const hasStroke = Boolean(el.stroke) && el.strokeWidth > 0;
      if (!hasFill && !hasStroke) break;
      if (hasFill) page.pushOperators(fillColor(ctx, el.fill));
      if (hasStroke) page.pushOperators(strokeColor(ctx, el.stroke), lib.setLineWidth(el.strokeWidth));
      page.pushOperators(...(el.shape === "ellipse" ? ellipsePath(lib, el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2) : roundRect(lib, el.x, el.y, el.w, el.h, el.radius)));
      page.pushOperators(hasFill && hasStroke ? lib.fillAndStroke() : hasFill ? lib.fill() : lib.stroke());
      break;
    }
    case "image":
      page.pushOperators(...roundRect(lib, el.x, el.y, el.w, el.h, imageRadius(el)), lib.clip(), lib.endPath());
      page.pushOperators(...(await pictureOps(ctx, page, design, bleed, el, el)));
      break;
    case "icon":
      // drawSvgPath flips the y axis itself, so undo our top-left based system around it.
      page.pushOperators(lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0), lib.setLineJoin(lib.LineJoinStyle.Round));
      page.drawSvgPath(iconPath(el.icon), { x: el.x, y: -el.y, scale: el.w / 24, borderColor: colorOf(ctx, el.color), borderWidth: el.stroke, borderLineCap: lib.LineCapStyle.Round });
      break;
    case "qr": {
      const matrix = qrMatrix(qrPayload(el, design.details), el.ecc);
      if (!matrix) break;
      if (el.background && !ctx.plate) page.pushOperators(fillColor(ctx, el.background), lib.rectangle(el.x, el.y, el.w, el.h), lib.fill());
      const { d, total } = qrPath(matrix, el.quiet);
      page.pushOperators(lib.concatTransformationMatrix(1, 0, 0, -1, 0, 0));
      page.drawSvgPath(d, { x: el.x, y: -el.y, scale: el.w / total, color: colorOf(ctx, el.color) });
      break;
    }
  }
  page.pushOperators(lib.popGraphicsState());
}

export interface ArtworkOptions {
  bleed: number;
  /** Leaves out a plain background colour, for cards printed on paper of that colour. */
  stock?: boolean;
  /** Only these elements. */
  only?: ReadonlySet<string>;
}

/** Draws one side with its trim corner at (left, bottom) of the page, clipped to the bleed. */
export async function drawArtwork(ctx: PdfContext, page: PDFPage, design: Design, side: SideKey, left: number, bottom: number, options: ArtworkOptions) {
  const { lib } = ctx;
  const { bleed, only } = options;
  // Work in the editor's coordinates: origin at the top-left trim corner, y pointing down.
  page.pushOperators(
    lib.pushGraphicsState(),
    lib.concatTransformationMatrix(1, 0, 0, -1, left, bottom + design.height),
    lib.rectangle(-bleed, -bleed, design.width + bleed * 2, design.height + bleed * 2),
    lib.clip(),
    lib.endPath(),
  );
  const { background, elements } = design[side];
  if (!only && !(options.stock && background.type === "color")) await drawBackground(ctx, page, design, background, bleed);
  for (const [place, el] of elements.entries()) {
    if (only && !only.has(el.id)) continue;
    if (!isRendered(el, design.details) || isOutOfSight(design, side, place, bleed, browserMeasure)) continue;
    await drawElement(ctx, page, design, el, bleed);
  }
  page.pushOperators(lib.popGraphicsState());
}

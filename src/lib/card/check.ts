import { colorBehind, contrast, coveredBy, luminance, over, type PictureLook, type Rgb } from "./behind";
import { hexToOklch, hexToRgb, oklchToHex } from "./color";
import { inkBounds, inkPoints, inkRects } from "./extent";
import { boundsOf, centerOf, coverRect, rotatePoint, round2, type Bounds, type Point } from "./geometry";
import { patchElements, restack } from "./ops";
import { qrMatrix, qrPayload, QUIET_MODULES } from "./qr";
import { DEFAULT_BLEED, mm, PT_PER_MM } from "./sizes";
import { isRendered, layoutText, resolveText, type Measure } from "./text";
import { FIELD_KEYS, type CardElement, type Design, type FieldKey, type ImageElement, type QrElement, type SideKey, type TextElement } from "./types";
import { inCode } from "./vcard";

/**
 * The print check: what a printer would ring about. Every finding names the elements it is about,
 * and where one change settles it, it brings that change along.
 */

export const LEAST = {
  /** Smaller letters fill in with ink. */
  text: 5,
  /** Pictures below this look soft in print. */
  dpi: 250,
  /** Thinner lines may break up. The rounding of a resized card is let through. */
  line: 0.25,
  /** Contrast to the ground, for small letters and for large ones. */
  contrast: 3.5,
  contrastLarge: 2.8,
  /** The squares of a QR code, in millimetres. */
  module: 0.25,
  /** Bleed that printers ask for, in points. */
  bleed: mm(2),
} as const;
const LARGE = 11;
/** Letters of this size and more are drawn to be looked at, like a giant initial that runs off the card. */
const ARTWORK = 90;
const isArtwork = (el: CardElement): boolean => el.type === "text" && el.size >= ARTWORK;
/** Lengths that differ by less than this are the same, about a tenth of a millimetre. */
const SLACK = 0.25;

export type FindingKind = "bleed" | "cut" | "safe" | "covered" | "overlap" | "small" | "contrast" | "dpi" | "edge" | "thin" | "qr-empty" | "qr-size" | "qr-colour" | "qr-quiet" | "sample";
export type FixKind = "bleed" | "inside" | "front" | "one-line" | "larger" | "smaller" | "darker" | "lighter" | "extend" | "thicker" | "simpler" | "dark-on-white" | "quiet";

export interface Finding {
  /** Stays the same while the same thing is wrong. */
  id: string;
  kind: FindingKind;
  /** Null when it is about the whole card. */
  side: SideKey | null;
  /** The elements it is about. The background of a side has none. */
  ids: string[];
  /** The number that is wrong: points, dpi, millimetres or a ratio. */
  value?: number;
  /** The element that is in the way. */
  other?: string;
  fields?: FieldKey[];
  /** Worth knowing, and not wrong in itself. */
  note?: boolean;
  fix?: { kind: FixKind; apply: (design: Design) => Design };
}

const order: FindingKind[] = ["bleed", "cut", "safe", "covered", "overlap", "small", "contrast", "dpi", "edge", "thin", "qr-empty", "qr-size", "qr-colour", "qr-quiet", "sample"];

interface Context {
  design: Design;
  side: SideKey;
  measure?: Measure | null;
  look?: PictureLook;
}

const patch = (side: SideKey, id: string, change: Partial<CardElement>) => (design: Design) => patchElements(design, side, [id], () => change);

/** How far a picture can be enlarged is decided by the pixels that land on an inch. */
export function dpiOf(box: { x: number; y: number; w: number; h: number }, picture: Pick<ImageElement, "naturalWidth" | "naturalHeight">, fit: "cover" | "contain"): number {
  return picture.naturalWidth / (coverRect(box, picture.naturalWidth, picture.naturalHeight, fit).w / 72);
}

function beyond(ink: Bounds, area: Bounds): number {
  return Math.max(area.x1 - ink.x1, ink.x2 - area.x2, area.y1 - ink.y1, ink.y2 - area.y2);
}

/** Moves an element between the margins, and makes it narrower or smaller when it is too large for them. */
function moveInside(el: CardElement, { design, measure }: Context): Partial<CardElement> | null {
  const area = { x1: design.safe, y1: design.safe, x2: design.width - design.safe, y2: design.height - design.safe };
  const room = { w: area.x2 - area.x1, h: area.y2 - area.y1 };
  let next = el;
  let change: Partial<CardElement> = {};
  const ink = inkBounds(el, design, measure);
  if (!ink || room.w <= 4 || room.h <= 4) return null;
  if (ink.x2 - ink.x1 > room.w + SLACK || ink.y2 - ink.y1 > room.h + SLACK) {
    if (el.type === "text" && !el.rotation) change = { x: area.x1, w: round2(room.w), fit: true };
    else {
      const scale = Math.min(room.w / (ink.x2 - ink.x1), room.h / (ink.y2 - ink.y1)) * 0.995;
      const box = { w: round2(el.w * scale), h: round2(el.h * scale) };
      change = { ...box, x: el.x + (el.w - box.w) / 2, y: el.y + (el.h - box.h) / 2, ...(el.type === "text" ? { size: round2(el.size * scale) } : {}) };
    }
    next = { ...el, ...change } as CardElement;
  }
  const now = inkBounds(next, design, measure);
  if (!now) return null;
  const dx = now.x1 < area.x1 ? area.x1 - now.x1 : Math.min(0, area.x2 - now.x2);
  const dy = now.y1 < area.y1 ? area.y1 - now.y1 : Math.min(0, area.y2 - now.y2);
  return { ...change, x: round2(next.x + dx), y: round2(next.y + dy) };
}

/** The nearest shade of a colour that stands out from all of these grounds. */
export function readableInk(color: string, grounds: Rgb[], need: number): string | null {
  const worst = (hex: string) => Math.min(...grounds.map((ground) => contrast(hexToRgb(hex), ground)));
  const base = hexToOklch(color);
  for (let step = 1; step <= 50; step++) {
    for (const way of [-1, 1]) {
      const l = base.l + way * step * 0.02;
      if (l < 0 || l > 1) continue;
      const hex = oklchToHex({ ...base, l });
      if (worst(hex) >= need) return hex;
    }
  }
  return null;
}

function checkContrast(el: Extract<CardElement, { type: "text" | "icon" }>, place: number, size: number, context: Context): Finding | null {
  const { design, side, measure, look } = context;
  const color = hexToRgb(el.color);
  const grounds = inkPoints(el, design, measure).map((point) => colorBehind(design, side, place, point, look)).filter((ground): ground is Rgb => ground !== null);
  if (!grounds.length) return null;
  const need = size >= LARGE ? LEAST.contrastLarge : LEAST.contrast;
  const ratios = grounds.map((ground) => contrast(over(color, el.opacity, ground), ground));
  const weak = ratios.filter((ratio) => ratio < need);
  // A few points at the rim of a shape do not make a text unreadable.
  if (weak.length < ratios.length * 0.25) return null;
  const full = grounds.every((ground) => contrast(color, ground) >= need);
  const ink = full ? el.color : readableInk(el.color, grounds, need + 0.3);
  const lighter = ink !== null && luminance(hexToRgb(ink)) > luminance(color);
  return {
    id: `contrast-${el.id}`,
    kind: "contrast",
    side,
    ids: [el.id],
    value: Math.min(...ratios),
    fix: ink ? { kind: lighter || (full && luminance(color) > luminance(grounds[0])) ? "lighter" : "darker", apply: patch(side, el.id, { color: ink, opacity: 1 }) } : undefined,
  };
}

function checkQr(el: QrElement, place: number, context: Context): Finding[] {
  const { design, side, look } = context;
  const found: Finding[] = [];
  const about = { side, ids: [el.id] };
  const payload = qrPayload(el, design.details);
  const matrix = qrMatrix(payload, el.ecc);
  const nothing = el.mode === "vcard" && !Object.values(design.details).some((value) => value.trim());
  if (!matrix || nothing) return [{ ...about, id: `qr-empty-${el.id}`, kind: "qr-empty" }];

  const rim = el.quiet ? QUIET_MODULES * 2 : 0;
  const square = (size: number, width: number) => width / (size + rim) / PT_PER_MM;
  const now = square(matrix.size, el.w);
  if (now < LEAST.module) {
    const simple = el.ecc === "L" ? null : qrMatrix(payload, "L");
    const wide = (size: number) => (LEAST.module + 0.01) * PT_PER_MM * (size + rim);
    const largest = Math.min(design.width, design.height) - design.safe * 2;
    let fix: Finding["fix"];
    if (simple && square(simple.size, el.w) >= LEAST.module) fix = { kind: "simpler", apply: patch(side, el.id, { ecc: "L" }) };
    else {
      const size = simple?.size ?? matrix.size;
      const w = round2(wide(size));
      if (w <= largest) {
        const grown = { ...el, ecc: "L" as const, w, h: w, x: el.x + (el.w - w) / 2, y: el.y + (el.h - w) / 2 };
        fix = { kind: "larger", apply: patch(side, el.id, { ecc: "L", w, h: w, ...moveInside(grown, context) }) };
      }
    }
    found.push({ ...about, id: `qr-size-${el.id}`, kind: "qr-size", value: now, fix });
  }

  const centre = centerOf(el);
  const code = hexToRgb(el.color);
  const ground = el.background ? hexToRgb(el.background) : colorBehind(design, side, place, centre, look);
  if (ground && (contrast(code, ground) < 4 || luminance(code) > luminance(ground))) {
    found.push({ ...about, id: `qr-colour-${el.id}`, kind: "qr-colour", value: contrast(code, ground), fix: { kind: "dark-on-white", apply: patch(side, el.id, { color: "#111111", background: "#ffffff" }) } });
  } else if (!el.quiet && ground) {
    const out = (el.w / matrix.size) * 2.5;
    const ring: Point[] = [];
    for (const across of [0, 0.25, 0.5, 0.75, 1]) {
      const [x, y] = [el.x - out + (el.w + out * 2) * across, el.y - out + (el.h + out * 2) * across];
      ring.push({ x, y: el.y - out }, { x, y: el.y + el.h + out }, { x: el.x - out, y }, { x: el.x + el.w + out, y });
    }
    const busy = ring.some((point) => {
      const p = rotatePoint(point, centre, el.rotation);
      if (p.x < 0 || p.y < 0 || p.x > design.width || p.y > design.height) return true;
      const there = colorBehind(design, side, place, p, look);
      return there !== null && contrast(code, there) < 4;
    });
    if (busy) found.push({ ...about, id: `qr-quiet-${el.id}`, kind: "qr-quiet", fix: { kind: "quiet", apply: patch(side, el.id, { quiet: true, background: el.background || "#ffffff" }) } });
  }
  return found;
}

/** Straight edges that end at the cutting line instead of running out into the bleed. */
function checkEdge(el: Extract<CardElement, { type: "shape" | "image" }>, place: number, context: Context): Finding | null {
  const { design, side, look } = context;
  if (design.bleed < LEAST.bleed || el.rotation % 90 || (el.type === "shape" && (el.shape === "ellipse" || !el.fill))) return null;
  const box = el.type === "image" && el.fit === "contain" ? { ...coverRect(el, el.naturalWidth, el.naturalHeight, "contain"), rotation: el.rotation } : el;
  const b = boundsOf(box);
  const { bleed, width, height } = design;
  const stops = { left: b.x1 <= 0.75 && b.x1 > 0.1 - bleed, top: b.y1 <= 0.75 && b.y1 > 0.1 - bleed, right: b.x2 >= width - 0.75 && b.x2 < width + bleed - 0.1, bottom: b.y2 >= height - 0.75 && b.y2 < height + bleed - 0.1 };
  if (!Object.values(stops).some(Boolean) || b.x2 < 0 || b.y2 < 0 || b.x1 > width || b.y1 > height) return null;
  if (el.type === "shape") {
    // The same colour on both sides of the edge: nobody would see it.
    const middle = { x: Math.min(width - 1, Math.max(1, (b.x1 + b.x2) / 2)), y: Math.min(height - 1, Math.max(1, (b.y1 + b.y2) / 2)) };
    const ground = colorBehind(design, side, place, middle, look);
    if (ground && contrast(hexToRgb(el.fill), ground) < 1.03) return null;
  }
  const x1 = stops.left ? -bleed : box.x;
  const y1 = stops.top ? -bleed : box.y;
  const x2 = stops.right ? width + bleed : box.x + box.w;
  const y2 = stops.bottom ? height + bleed : box.y + box.h;
  return {
    id: `edge-${el.id}`,
    kind: "edge",
    side,
    ids: [el.id],
    fix: el.rotation % 180 ? undefined : { kind: "extend", apply: patch(side, el.id, { x: round2(x1), y: round2(y1), w: round2(x2 - x1), h: round2(y2 - y1), ...(el.type === "image" ? { fit: "cover" as const } : {}) }) },
  };
}

function checkThin(el: Extract<CardElement, { type: "shape" | "icon" }>, side: SideKey): Finding | null {
  const about = { id: `thin-${el.id}`, kind: "thin" as const, side, ids: [el.id] };
  const least = LEAST.line * 0.92;
  if (el.type === "icon") {
    const width = (el.stroke * el.w) / 24;
    return width < least ? { ...about, value: width, fix: { kind: "thicker", apply: patch(side, el.id, { stroke: round2(Math.min(6, (LEAST.line * 24) / el.w + 0.01)) }) } } : null;
  }
  if (el.stroke && el.strokeWidth > 0 && el.strokeWidth < least) return { ...about, value: el.strokeWidth, fix: { kind: "thicker", apply: patch(side, el.id, { strokeWidth: LEAST.line }) } };
  const thin = Math.min(el.w, el.h);
  if (el.fill && thin < least) return { ...about, value: thin, fix: { kind: "thicker", apply: patch(side, el.id, el.h <= el.w ? { h: LEAST.line } : { w: LEAST.line }) } };
  return null;
}

/** Letters of one text that lie over letters of another, or over a QR code. */
function checkOverlaps(context: Context): Finding[] {
  const { design, side, measure } = context;
  const list = design[side].elements.filter((el): el is TextElement | QrElement => (el.type === "text" || el.type === "qr") && !el.rotation && !isArtwork(el) && isRendered(el, design.details));
  const rects = list.map((el) => inkRects(el, design, measure));
  const found: Finding[] = [];
  for (let a = 0; a < list.length; a++) {
    for (let b = a + 1; b < list.length; b++) {
      const [one, two] = [list[a], list[b]];
      if (one.type === "qr" && two.type === "qr") continue;
      const hit = rects[a].some((p) =>
        rects[b].some((q) => {
          const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
          const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
          return w > 0.5 && h > 0.5 && w * h > Math.min(p.w * p.h, q.w * q.h) * 0.12;
        }),
      );
      if (!hit) continue;
      // A name that broke into a second line is the usual cause, and one smaller line settles it.
      const broken = [one, two].find((el): el is TextElement => {
        if (el.type !== "text" || el.fit) return false;
        const content = resolveText(el, design.details);
        return layoutText(el, content, measure).lines.length > content.split("\n").length;
      });
      found.push({
        id: `overlap-${one.id}-${two.id}`,
        kind: "overlap",
        side,
        ids: [one.id, two.id],
        fix: broken ? { kind: "one-line", apply: patch(side, broken.id, { fit: true }) } : undefined,
      });
    }
  }
  return found;
}

function checkElement(el: CardElement, place: number, context: Context): Finding[] {
  const { design, side, measure, look } = context;
  const found: Finding[] = [];
  const about = { side, ids: [el.id] };
  const ink = inkBounds(el, design, measure);
  if (!ink || isArtwork(el)) return found;
  const card: Bounds = { x1: 0, y1: 0, x2: design.width, y2: design.height };

  if (el.type === "text" || el.type === "icon" || el.type === "qr") {
    const out = beyond(ink, card);
    const inset = Math.min(design.safe, design.width / 3, design.height / 3);
    const close = beyond(ink, { x1: inset, y1: inset, x2: design.width - inset, y2: design.height - inset });
    if (out > SLACK || close > SLACK) {
      const change = moveInside(el, context);
      found.push({ ...about, id: `safe-${el.id}`, kind: out > SLACK ? "cut" : "safe", value: Math.max(0, -out), fix: change ? { kind: "inside", apply: patch(side, el.id, change) } : undefined });
    }
    const points = inkPoints(el, design, measure);
    const above = points.map((point) => coveredBy(design, side, place, point, look)).filter((other): other is CardElement => other !== null);
    if (above.length > points.length * 0.12) {
      found.push({ ...about, id: `covered-${el.id}`, kind: "covered", value: above.length / points.length, other: above[0].id, fix: { kind: "front", apply: (now) => restack(now, side, [el.id], "front") } });
    }
  }

  if (el.type === "text") {
    const { size } = layoutText(el, resolveText(el, design.details), measure);
    if (size < LEAST.text - 0.01) {
      // A line that was made smaller to fit may break instead.
      const change: Partial<CardElement> = el.fit && el.size >= LEAST.text ? { fit: undefined } : { size: LEAST.text };
      found.push({ ...about, id: `small-${el.id}`, kind: "small", value: size, fix: { kind: "larger", apply: patch(side, el.id, change) } });
    }
    const weak = checkContrast(el, place, size, context);
    if (weak) found.push(weak);
  }
  if (el.type === "icon") {
    const weak = checkContrast(el, place, LARGE, context);
    if (weak) found.push(weak);
  }
  if (el.type === "qr") found.push(...checkQr(el, place, context));
  if (el.type === "image") {
    const dpi = dpiOf(el, el, el.fit);
    if (dpi < LEAST.dpi - 0.5) {
      const scale = dpi / (LEAST.dpi + 5);
      const inside = beyond(ink, card) < -1;
      const w = round2(el.w * scale);
      const h = round2(el.h * scale);
      found.push({
        ...about,
        id: `dpi-${el.id}`,
        kind: "dpi",
        value: dpi,
        fix: inside && scale > 0.3 ? { kind: "smaller", apply: patch(side, el.id, { w, h, x: round2(el.x + (el.w - w) / 2), y: round2(el.y + (el.h - h) / 2) }) } : undefined,
      });
    }
  }
  if (el.type === "image" || el.type === "shape") {
    const edge = checkEdge(el, place, context);
    if (edge) found.push(edge);
  }
  if (el.type === "shape" || el.type === "icon") {
    const thin = checkThin(el, side);
    if (thin) found.push(thin);
  }
  return found;
}

/** The details that still come from the sample and can be read on the card or in its QR code. */
export function sampleFieldsShown(design: Design): FieldKey[] {
  const sample = design.sampleFields ?? [];
  if (!sample.length) return [];
  const elements = [...design.front.elements, ...design.back.elements].filter((el) => isRendered(el, design.details));
  const coded = elements.some((el) => el.type === "qr" && el.mode === "vcard") ? inCode(design.details) : [];
  const shown = new Set(elements.flatMap((el) => (el.type === "text" ? [el.field, el.initials] : el.type === "qr" && el.mode === "url" && !el.value.trim() ? ["website" as const] : [])));
  return FIELD_KEYS.filter((key) => sample.includes(key) && design.details[key].trim() && (coded.includes(key) || shown.has(key)));
}

export interface CheckOptions {
  measure?: Measure | null;
  look?: PictureLook;
  sides?: readonly SideKey[];
}

export function checkDesign(design: Design, { measure, look, sides = ["front", "back"] }: CheckOptions = {}): Finding[] {
  const found: Finding[] = [];
  if (design.bleed < LEAST.bleed - 0.01) {
    found.push({ id: "bleed", kind: "bleed", side: null, ids: [], value: design.bleed, fix: { kind: "bleed", apply: (now) => ({ ...now, bleed: DEFAULT_BLEED }) } });
  }
  for (const side of sides) {
    const context: Context = { design, side, measure, look };
    const { background, elements } = design[side];
    if (background.type === "image") {
      const box = { x: 0, y: 0, w: design.width + design.bleed * 2, h: design.height + design.bleed * 2 };
      const dpi = dpiOf(box, background, "cover");
      if (dpi < LEAST.dpi - 0.5) found.push({ id: `dpi-${side}`, kind: "dpi", side, ids: [], value: dpi });
    }
    elements.forEach((el, place) => {
      if (isRendered(el, design.details)) found.push(...checkElement(el, place, context));
    });
    found.push(...checkOverlaps(context));
  }
  const fields = sampleFieldsShown(design);
  if (fields.length) found.push({ id: "sample", kind: "sample", side: null, ids: [], fields, note: true });
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/**
 * Applies every fix there is, one after the other, until nothing more can be done by itself. `shown` is the
 * card that is looked at, for example with the details of one person. The changes go to the design itself.
 */
export function fixAll(design: Design, options: CheckOptions = {}, shown: (design: Design) => Design = (same) => same): Design {
  let next = design;
  const done = new Set<string>();
  for (let round = 0; round < 60; round++) {
    const finding = checkDesign(shown(next), options).find((one) => one.fix && !done.has(one.id));
    if (!finding?.fix) break;
    done.add(finding.id);
    next = finding.fix.apply(next);
  }
  return next;
}

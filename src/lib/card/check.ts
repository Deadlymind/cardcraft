import { colorBehind, contrast, luminance, over, type PictureLook, type Rgb, seenThrough } from "./behind";
import { hexToOklch, hexToRgb, oklchToHex } from "./color";
import { inkBounds, inkPoints, inkRects } from "./extent";
import { faceOf } from "./faces";
import { boundsIntersect, boundsOf, boundsOfEllipse, centerOf, commonArea, cornersOf, coverRect, rotatePoint, round2, type Bounds, type Box, type Point } from "./geometry";
import { patchElements, restack, setDetail } from "./ops";
import { qrMatrix, qrPayload, QUIET_MODULES } from "./qr";
import { DEFAULT_BLEED, mm, PT_PER_MM } from "./sizes";
import { isRendered, layoutText, resolveText, type Measure } from "./text";
import { FIELD_KEYS, type CardElement, type Design, type FieldKey, type ImageElement, type QrElement, type ShapeElement, type SideKey, type TextElement } from "./types";
import { inCode } from "./vcard";

/**
 * The print check: what a printer would ring about. Every finding names the elements it is about. Where one change
 * settles it, it brings that change along. The change has been tried before it is offered: the fault is gone, and
 * nothing else has become one.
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
  /** A cut can be off by half a millimetre. A strip or a frame that is narrower than this shows it. */
  rim: mm(1.5),
} as const;
const LARGE = 11;
/** Letters of this size and more are drawn to be looked at, like a giant initial that runs off the card. */
const ARTWORK = 90;
const isArtwork = (el: CardElement): boolean => el.type === "text" && el.size >= ARTWORK;
/** Lengths that differ by less than this are the same, about a tenth of a millimetre. */
const SLACK = 0.25;
/** So much room stays between parts that are moved apart: half a millimetre. */
const APART = 1.5;
/** A shape below this is a line, about a millimetre. */
const LINE = 3;
/** The share of a QR code that may be hidden. A code repairs twice as much, but a finger or a scratch wants some of it too. */
const BEARS = { L: 0.035, M: 0.075, Q: 0.125, H: 0.15 } as const;

export type FindingKind =
  | "bleed"
  | "cut"
  | "safe"
  | "covered"
  | "overlap"
  | "small"
  | "contrast"
  | "dpi"
  | "edge"
  | "frame"
  | "thin"
  | "qr-empty"
  | "qr-size"
  | "qr-colour"
  | "qr-quiet"
  | "sample"
  | "typeface"
  | "device";
export type FixKind =
  | "bleed"
  | "inside"
  | "apart"
  | "front"
  | "one-line"
  | "larger"
  | "smaller"
  | "darker"
  | "lighter"
  | "extend"
  | "thicker"
  | "simpler"
  | "stronger"
  | "dark-on-white"
  | "quiet"
  | "sample"
  | "typeface";

export interface Fix {
  kind: FixKind;
  apply: (design: Design) => Design;
}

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
  /** The typeface that stands in for the chosen one. */
  font?: string;
  /** Worth knowing, and not wrong in itself. */
  note?: boolean;
  fix?: Fix;
}

/** A finding with the ways to put it right, the best first. They are only worked out when somebody asks. */
interface Fault extends Omit<Finding, "fix"> {
  ways?: () => (Fix | null)[];
}

const order: FindingKind[] = ["bleed", "sample", "cut", "safe", "covered", "overlap", "small", "contrast", "dpi", "edge", "frame", "thin", "qr-empty", "qr-size", "qr-colour", "qr-quiet", "typeface", "device"];

interface Context {
  design: Design;
  side: SideKey;
  measure?: Measure | null;
  look?: PictureLook;
}

const patch = (side: SideKey, id: string, change: Partial<CardElement>) => (design: Design) => patchElements(design, side, [id], () => change);
const changed = <T extends CardElement>(el: T, change: Partial<CardElement>) => ({ ...el, ...change }) as T;

/** How far a picture can be enlarged is decided by the pixels that land on an inch. */
export function dpiOf(box: { x: number; y: number; w: number; h: number }, picture: Pick<ImageElement, "naturalWidth" | "naturalHeight">, fit: "cover" | "contain"): number {
  return picture.naturalWidth / (coverRect(box, picture.naturalWidth, picture.naturalHeight, fit).w / 72);
}

const sizeOf = (b: Bounds) => (b.x2 - b.x1) * (b.y2 - b.y1);

function beyond(ink: Bounds, area: Bounds): number {
  return Math.max(area.x1 - ink.x1, ink.x2 - area.x2, area.y1 - ink.y1, ink.y2 - area.y2);
}

const marginsOf = (design: Design): Bounds => ({ x1: design.safe, y1: design.safe, x2: design.width - design.safe, y2: design.height - design.safe });

/** Moves an element between the margins, and makes it narrower or smaller when it is too large for them. */
function moveInside(el: CardElement, { design, measure }: Context): Partial<CardElement> | null {
  const area = marginsOf(design);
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
    next = changed(el, change);
  }
  const now = inkBounds(next, design, measure);
  if (!now) return null;
  const dx = now.x1 < area.x1 ? area.x1 - now.x1 : Math.min(0, area.x2 - now.x2);
  const dy = now.y1 < area.y1 ? area.y1 - now.y1 : Math.min(0, area.y2 - now.y2);
  return { ...change, x: round2(next.x + dx), y: round2(next.y + dy) };
}

const isLine = (el: CardElement): el is ShapeElement => el.type === "shape" && el.shape !== "ellipse" && Boolean(el.fill) && Math.min(el.w, el.h) < LINE;
/** What words must not lie on. Fields and pictures are a ground for them. */
const isInTheWay = (el: CardElement): boolean => el.type === "text" ? !isArtwork(el) : el.type === "qr" || el.type === "icon" || isLine(el);

/** Shifts that bring an element between the margins without touching a neighbour, the shortest first. */
function freeShifts(el: CardElement, { design, side, measure }: Context): Point[] {
  const ink = inkBounds(el, design, measure);
  if (!ink) return [];
  const area = marginsOf(design);
  const others = design[side].elements.flatMap((one) => {
    const there = one.id !== el.id && isInTheWay(one) && isRendered(one, design.details) ? inkBounds(one, design, measure) : null;
    return there ? [there] : [];
  });
  const along = (from: number, to: number, low: number, high: number, edges: number[]) => [...new Set([0, low - from, high - to, ...edges])].filter((by) => from + by >= low - 0.01 && to + by <= high + 0.01);
  const across = along(ink.x1, ink.x2, area.x1, area.x2, others.flatMap((one) => [one.x2 + APART - ink.x1, one.x1 - APART - ink.x2]));
  const down = along(ink.y1, ink.y2, area.y1, area.y2, others.flatMap((one) => [one.y2 + APART - ink.y1, one.y1 - APART - ink.y2]));
  const touches = (x: number, y: number) => others.some((one) => ink.x1 + x < one.x2 + APART - 0.01 && ink.x2 + x > one.x1 - APART + 0.01 && ink.y1 + y < one.y2 + APART - 0.01 && ink.y2 + y > one.y1 - APART + 0.01);
  return across
    .flatMap((x) => down.map((y) => ({ x, y })))
    .filter(({ x, y }) => !touches(x, y))
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
    .slice(0, 4);
}

/** A change to an element, and the same change at the next free places for when it would run into something. */
function withPlaces(kind: FixKind, el: CardElement, change: Partial<CardElement> | null, context: Context): Fix[] {
  if (!change) return [];
  const next = changed(el, change);
  const places = freeShifts(next, context).map(({ x, y }) => ({ ...change, x: round2(next.x + x), y: round2(next.y + y) }));
  return [change, ...places].map((one) => ({ kind, apply: patch(context.side, el.id, one) }));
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

/** Whether words and signs can be read where they stand: on what lies behind them, and through what lies above them. */
function checkSight(el: Extract<CardElement, { type: "text" | "icon" }>, place: number, size: number, context: Context): Fault[] {
  const { design, side, measure, look } = context;
  const about = { side, ids: [el.id] };
  const color = hexToRgb(el.color);
  const need = size >= LARGE ? LEAST.contrastLarge : LEAST.contrast;
  const points = inkPoints(el, design, measure);
  const spots = points.flatMap((point) => {
    const ground = colorBehind(design, side, place, point, look);
    const base = ground ?? [0.5, 0.5, 0.5];
    const ink = over(color, el.opacity, base);
    const above = seenThrough(design, side, place, point, [ink, base], look);
    // Weak ink stays weak, and on a picture that nobody has looked at yet only something solid can be told.
    const limit = ground && contrast(ink, base) >= need ? need : 1.2;
    return [{ ground, ratio: ground ? contrast(ink, ground) : null, by: above.by && contrast(above.colors[0], above.colors[1]) < limit ? above.by : null }];
  });
  const found: Fault[] = [];
  const covered = spots.filter(({ by }) => by);
  if (covered.length > points.length * 0.12) {
    found.push({ ...about, id: `covered-${el.id}`, kind: "covered", value: covered.length / points.length, other: covered[0].by!.id, ways: () => [{ kind: "front", apply: (now) => restack(now, side, [el.id], "front") }] });
  }
  const known = spots.filter((spot): spot is typeof spot & { ground: Rgb; ratio: number } => spot.ground !== null);
  const weak = known.filter(({ ratio }) => ratio < need);
  // A few points at the rim of a shape do not make a text unreadable.
  if (known.length && weak.length >= known.length * 0.25) {
    const grounds = known.map(({ ground }) => ground);
    const ways = (): Fix[] => {
      const full = grounds.every((ground) => contrast(color, ground) >= need);
      const ink = full ? el.color : readableInk(el.color, grounds, need + 0.3);
      if (!ink) return [];
      const lighter = luminance(hexToRgb(ink)) > luminance(color) || (full && luminance(color) > luminance(grounds[0]));
      return [{ kind: lighter ? "lighter" : "darker", apply: patch(side, el.id, { color: ink, opacity: 1 }) }];
    };
    found.push({ ...about, id: `contrast-${el.id}`, kind: "contrast", value: Math.min(...known.map(({ ratio }) => ratio)), ways });
  }
  return found;
}

function checkQr(el: QrElement, place: number, context: Context): Fault[] {
  const { design, side, look } = context;
  const found: Fault[] = [];
  const about = { side, ids: [el.id] };
  const payload = qrPayload(el, design.details);
  const matrix = qrMatrix(payload, el.ecc);
  const nothing = el.mode === "vcard" && !inCode(design.details).length;
  if (!matrix || nothing) return [{ ...about, id: `qr-empty-${el.id}`, kind: "qr-empty" }];

  const rim = el.quiet ? QUIET_MODULES * 2 : 0;
  const square = (size: number, width: number) => width / (size + rim) / PT_PER_MM;
  const now = square(matrix.size, el.w);
  if (now < LEAST.module) {
    const ways = (): Fix[] => {
      const simple = el.ecc === "L" ? null : qrMatrix(payload, "L");
      const w = round2((LEAST.module + 0.01) * PT_PER_MM * ((simple ?? matrix).size + rim));
      const grown = { ...(simple ? { ecc: "L" as const } : {}), w, h: w, x: round2(el.x + (el.w - w) / 2), y: round2(el.y + (el.h - w) / 2) };
      const fits = w <= Math.min(design.width, design.height) - design.safe * 2;
      return [
        ...(simple && square(simple.size, el.w) >= LEAST.module ? [{ kind: "simpler" as const, apply: patch(side, el.id, { ecc: "L" }) }] : []),
        ...(fits ? withPlaces("larger", el, { ...grown, ...moveInside(changed(el, grown), context) }, context) : []),
      ];
    };
    found.push({ ...about, id: `qr-size-${el.id}`, kind: "qr-size", value: now, ways });
  }

  const centre = centerOf(el);
  // The squares and the field below them get paler together.
  const behind = colorBehind(design, side, place, centre, look);
  const ground = el.background ? over(hexToRgb(el.background), behind ? el.opacity : 1, behind ?? [1, 1, 1]) : behind;
  const code = ground ? over(hexToRgb(el.color), el.opacity, ground) : hexToRgb(el.color);
  if (ground && (contrast(code, ground) < 4 || luminance(code) > luminance(ground))) {
    found.push({ ...about, id: `qr-colour-${el.id}`, kind: "qr-colour", value: contrast(code, ground), ways: () => [{ kind: "dark-on-white", apply: patch(side, el.id, { color: "#111111", background: "#ffffff", opacity: 1 }) }] });
  } else if (!el.quiet && ground) {
    const out = (el.w / matrix.size) * 2.5;
    const ring: Point[] = [];
    for (const across of [0, 0.25, 0.5, 0.75, 1]) {
      const [x, y] = [el.x - out + (el.w + out * 2) * across, el.y - out + (el.h + out * 2) * across];
      ring.push({ x, y: el.y - out }, { x, y: el.y + el.h + out }, { x: el.x - out, y }, { x: el.x + el.w + out, y });
    }
    const busy = ring.some((point) => {
      const p = rotatePoint(point, centre, el.rotation);
      // Beside the card there is no ground at all, but that is told by the margin.
      if (p.x < 0 || p.y < 0 || p.x > design.width || p.y > design.height) return design.safe < out;
      const there = colorBehind(design, side, place, p, look);
      return there !== null && contrast(code, there) < 4;
    });
    if (busy) {
      // The edge is part of the code, so the code grows with it and its squares keep their size.
      const ways = () => {
        const w = round2((el.w * (matrix.size + QUIET_MODULES * 2)) / matrix.size);
        const quiet = { quiet: true, background: el.background || "#ffffff" };
        const grown = { ...quiet, w, h: w, x: round2(el.x + (el.w - w) / 2), y: round2(el.y + (el.h - w) / 2) };
        return [...withPlaces("quiet", el, { ...grown, ...moveInside(changed(el, grown), context) }, context), ...withPlaces("quiet", el, quiet, context)];
      };
      found.push({ ...about, id: `qr-quiet-${el.id}`, kind: "qr-quiet", ways });
    }
  }

  // Which squares lie below something else.
  const own = boundsOf(el);
  if (design[side].elements.slice(place + 1).some((other) => other.type !== "text" && other.type !== "icon" && boundsIntersect(boundsOf(other), own))) {
    const step = el.w / (matrix.size + rim);
    const [dark, light] = [code, ground ?? [1, 1, 1]] as const;
    let hidden = 0;
    let corners = 0;
    let by: CardElement | null = null;
    for (let row = 0; row < matrix.size; row++) {
      for (let column = 0; column < matrix.size; column++) {
        const point = rotatePoint({ x: el.x + (rim / 2 + column + 0.5) * step, y: el.y + (rim / 2 + row + 0.5) * step }, centre, el.rotation);
        const above = seenThrough(design, side, place, point, [dark, light], look);
        if (!above.by || contrast(above.colors[0], above.colors[1]) >= 2) continue;
        by ??= above.by;
        hidden += 1;
        // Without its three large corners a phone does not even see that there is a code.
        if ((row < 8 && (column < 8 || column >= matrix.size - 8)) || (row >= matrix.size - 8 && column < 8)) corners += 1;
      }
    }
    const share = hidden / (matrix.size * matrix.size);
    if (by && (share > BEARS[el.ecc] || corners > 2)) {
      found.push({
        ...about,
        id: `covered-${el.id}`,
        kind: "covered",
        value: share,
        other: by.id,
        ways: () => [...(el.ecc === "H" ? [] : [{ kind: "stronger" as const, apply: patch(side, el.id, { ecc: "H" }) }]), ...["", "#ffffff"].map((background) => ({ kind: "front" as const, apply: (now: Design) => patch(side, el.id, background && !el.background ? { background } : {})(restack(now, side, [el.id], "front")) }))],
      });
    }
  }
  return found;
}

const gapsOf = (b: Bounds, { width, height }: Design) => ({ left: b.x1, top: b.y1, right: width - b.x2, bottom: height - b.y2 });
type Gaps = ReturnType<typeof gapsOf>;
const sidesWhere = (gaps: Gaps, wrong: (gap: number) => boolean) => (Object.keys(gaps) as (keyof Gaps)[]).filter((key) => wrong(gaps[key]));

/** Straight edges that end at the cutting line or shortly before it, instead of running out into the bleed. */
function checkEdge(el: ShapeElement | ImageElement, place: number, context: Context): Fault | null {
  const { design, side, look } = context;
  if (design.bleed < LEAST.bleed || el.rotation % 90 || (el.type === "shape" && (el.shape === "ellipse" || !el.fill))) return null;
  const box: Box = el.type === "image" && el.fit === "contain" ? { ...coverRect(el, el.naturalWidth, el.naturalHeight, "contain"), rotation: el.rotation } : el;
  const b = boundsOf(box);
  const { bleed, width, height } = design;
  if (b.x2 < 0 || b.y2 < 0 || b.x1 > width || b.y1 > height) return null;
  const gaps = gapsOf(b, design);
  // The long side of a line is not an edge that can grow.
  const lies = (key: keyof Gaps) => (key === "left" || key === "right" ? b.x2 - b.x1 >= LINE : b.y2 - b.y1 >= LINE);
  const shows = (key: keyof Gaps) => {
    const spots = [0.08, 0.3, 0.5, 0.7, 0.92].map((part) => {
      const [x, y] = [Math.max(0.5, b.x1) + (Math.min(width - 0.5, b.x2) - Math.max(0.5, b.x1)) * part, Math.max(0.5, b.y1) + (Math.min(height - 0.5, b.y2) - Math.max(0.5, b.y1)) * part];
      return key === "left" ? { x: Math.max(0.5, b.x1 + 0.5), y } : key === "right" ? { x: Math.min(width - 0.5, b.x2 - 0.5), y } : key === "top" ? { x, y: Math.max(0.5, b.y1 + 0.5) } : { x, y: Math.min(height - 0.5, b.y2 - 0.5) };
    });
    // The same colour on both sides of the edge: nobody would see it.
    return spots.some((point) => {
      const [own, ground] = [colorBehind(design, side, place + 1, point, look), colorBehind(design, side, place, point, look)];
      return !own || !ground || contrast(own, ground) >= 1.03;
    });
  };
  const stops = sidesWhere(gaps, (gap) => gap > 0.1 - bleed && gap < LEAST.rim).filter((key) => lies(key) && shows(key));
  if (!stops.length) return null;
  const reach = Math.max(...stops.map((key) => gaps[key]));
  const ways = (): Fix[] => {
    const next = { x1: stops.includes("left") ? -bleed : b.x1, y1: stops.includes("top") ? -bleed : b.y1, x2: stops.includes("right") ? width + bleed : b.x2, y2: stops.includes("bottom") ? height + bleed : b.y2 };
    const [across, down] = [next.x2 - next.x1, next.y2 - next.y1];
    // A box that stands on its side has its width and height the other way round.
    const [w, h] = el.rotation % 180 ? [down, across] : [across, down];
    const grown = { x: round2((next.x1 + next.x2 - w) / 2), y: round2((next.y1 + next.y2 - h) / 2), w: round2(w), h: round2(h) };
    const extend: Fix = { kind: "extend", apply: patch(side, el.id, { ...grown, ...(el.type === "image" ? { fit: "cover" as const } : {}) }) };
    // A small part that stands on the card belongs between the margins, a band or a photo at the rim runs off it.
    const small = beyond(b, { x1: 0, y1: 0, x2: width, y2: height }) < -0.75 && stops.every((key) => (key === "left" || key === "right" ? b.y2 - b.y1 < height / 2 : b.x2 - b.x1 < width / 2));
    const inside = moveInside(el, context);
    return [...(small && inside ? [{ kind: "inside" as const, apply: patch(side, el.id, inside) }] : []), extend];
  };
  return { id: `edge-${el.id}`, kind: "edge", side, ids: [el.id], value: reach > 0.75 ? reach : undefined, ways };
}

/** Outlines, circles and lines that run so close along the cut that everybody sees when it is off a little. */
function checkFrame(el: ShapeElement, context: Context): Fault | null {
  const { design, side } = context;
  const outline = el.stroke && el.strokeWidth > 0 ? el.strokeWidth : 0;
  const line = isLine(el);
  const round = el.shape === "ellipse";
  if (!(outline && !el.fill) && !line && !round) return null;
  if (!round && el.rotation % 90) return null;
  const b = round ? boundsOfEllipse(el) : boundsOf(el);
  if (b.x2 < 0 || b.y2 < 0 || b.x1 > design.width || b.y1 > design.height) return null;
  const gaps = gapsOf(b, design);
  /** How deep the ink is at that side, seen from the cut. */
  const depth = (key: keyof Gaps) => (outline && !el.fill ? outline : key === "left" || key === "right" ? b.x2 - b.x1 : b.y2 - b.y1);
  const near = (Object.keys(gaps) as (keyof Gaps)[]).filter((key) => {
    // The ends of a line are no edge along the cut.
    if (line && depth(key) >= LINE) return false;
    const outer = gaps[key] - outline / 2;
    const inner = outer + depth(key);
    // A curve that runs off the card is cut on purpose, and so is a broad border that fills the bleed.
    if (round) return outer > -mm(0.5) && outer < LEAST.rim;
    return inner > 0 && outer < LEAST.rim && !(outer <= 0.1 - design.bleed && inner >= LEAST.rim);
  });
  if (!near.length) return null;
  const ways = (): Fix[] => {
    if (round) return withPlaces("inside", el, moveInside(el, context), context);
    return [...new Set([design.safe, mm(2)])].map((margin) => {
      const at = margin + outline / 2;
      const next = { ...b };
      if (line) {
        const [dx, dy] = [near.includes("left") ? at - gaps.left : near.includes("right") ? gaps.right - at : 0, near.includes("top") ? at - gaps.top : near.includes("bottom") ? gaps.bottom - at : 0];
        Object.assign(next, { x1: b.x1 + dx, x2: b.x2 + dx, y1: b.y1 + dy, y2: b.y2 + dy });
      } else {
        if (near.includes("left")) next.x1 = at;
        if (near.includes("top")) next.y1 = at;
        if (near.includes("right")) next.x2 = design.width - at;
        if (near.includes("bottom")) next.y2 = design.height - at;
      }
      const [across, down] = [next.x2 - next.x1, next.y2 - next.y1];
      const [w, h] = el.rotation % 180 ? [down, across] : [across, down];
      return { kind: "inside" as const, apply: patch(side, el.id, { x: round2((next.x1 + next.x2 - w) / 2), y: round2((next.y1 + next.y2 - h) / 2), w: round2(w), h: round2(h) }) };
    });
  };
  return { id: `frame-${el.id}`, kind: "frame", side, ids: [el.id], value: Math.max(0, Math.min(...near.map((key) => gaps[key] - outline / 2))), ways };
}

function checkThin(el: Extract<CardElement, { type: "shape" | "icon" }>, side: SideKey): Fault | null {
  const about = { id: `thin-${el.id}`, kind: "thin" as const, side, ids: [el.id] };
  const least = LEAST.line * 0.92;
  const thicker = (change: Partial<CardElement>) => () => [{ kind: "thicker" as const, apply: patch(side, el.id, change) }];
  if (el.type === "icon") {
    const width = (el.stroke * el.w) / 24;
    return width < least ? { ...about, value: width, ways: thicker({ stroke: round2(Math.min(6, (LEAST.line * 24) / el.w + 0.01)) }) } : null;
  }
  if (el.stroke && el.strokeWidth > 0 && el.strokeWidth < least) return { ...about, value: el.strokeWidth, ways: thicker({ strokeWidth: LEAST.line }) };
  const thin = Math.min(el.w, el.h);
  if (el.fill && thin < least) return { ...about, value: thin, ways: thicker(el.h <= el.w ? { h: LEAST.line } : { w: LEAST.line }) };
  return null;
}

/** Words that lie over other words, a QR code, a sign or a line. */
function checkOverlaps(context: Context): Fault[] {
  const { design, side, measure } = context;
  const list = design[side].elements.filter((el) => isInTheWay(el) && isRendered(el, design.details));
  const parts = list.map((el) => {
    const centre = centerOf(el.type === "text" ? { ...el, h: layoutText(el, resolveText(el, design.details), measure).height } : el);
    const quad = (r: Omit<Box, "rotation">): Point[] => cornersOf({ ...r, rotation: 0 }).map((p) => rotatePoint(p, centre, el.rotation));
    const rects = inkRects(el, design, measure);
    // The lines of a sign rarely reach the corners of its box.
    const inset = el.type === "icon" ? el.w * 0.1 : 0.25;
    return {
      el,
      bounds: inkBounds(el, design, measure),
      // Two parts may touch.
      solid: rects.filter((r) => r.w > inset * 2 && r.h > inset * 2).map((r) => ({ area: r.w * r.h, quad: quad({ x: r.x + inset, y: r.y + inset, w: r.w - inset * 2, h: r.h - inset * 2 }) })),
      // Between the top of the small letters and the line they stand on. A line below that only underlines.
      core: rects.map((r) => ({ w: r.w, h: r.h * 0.55, quad: quad({ x: r.x, y: r.y + r.h * 0.15, w: r.w, h: r.h * 0.55 }) })),
      line: isLine(el) ? { long: Math.max(el.w, el.h), thick: Math.min(el.w, el.h), quad: quad(el) } : null,
    };
  });
  const found: Fault[] = [];
  for (let a = 0; a < parts.length; a++) {
    for (let b = a + 1; b < parts.length; b++) {
      const [one, two] = [parts[a], parts[b]];
      const words = [one, two].filter(({ el }) => el.type === "text").length;
      const line = one.line ? one : two.line ? two : null;
      const other = line === one ? two : one;
      const codes = [one, two].filter(({ el }) => el.type === "qr");
      if ((!words && codes.length !== 1) || (line && other.line)) continue;
      if (!one.bounds || !two.bounds || one.bounds.x1 >= two.bounds.x2 || one.bounds.x2 <= two.bounds.x1 || one.bounds.y1 >= two.bounds.y2 || one.bounds.y2 <= two.bounds.y1) continue;
      let hit: boolean;
      if (line?.line) {
        const { long, thick, quad } = line.line;
        hit = other.core.some((core) => commonArea(core.quad, quad) > 0.4 * thick * Math.min(long, core.w, core.h));
      } else {
        // A small sign in the middle of a QR code is a logo, as long as the code can bear it.
        const least = !words && codes[0].el.type === "qr" ? codes[0].el.w * codes[0].el.h * BEARS[codes[0].el.ecc] : 0;
        hit = one.solid.some((p) => two.solid.some((q) => commonArea(p.quad, q.quad) > (least || Math.min(p.area, q.area) * 0.12)));
      }
      if (!hit) continue;
      const ways = () => {
        // A name that broke into a second line is the usual cause, and one smaller line settles it.
        const broken = [one.el, two.el].find((el): el is TextElement => {
          if (el.type !== "text" || el.fit) return false;
          const content = resolveText(el, design.details);
          return layoutText(el, content, measure).lines.length > content.split("\n").length;
        });
        const free = [one.el, two.el].filter((el) => !el.locked);
        const large = sizeOf(one.bounds!) > sizeOf(two.bounds!) ? one.el : two.el;
        const moves = (free.length ? free : [one.el, two.el])
          // The smaller part gives way, and a line or a code stays where it is as long as the words can go.
          .flatMap((el) => freeShifts(el, context).map((shift) => ({ el, shift, far: Math.hypot(shift.x, shift.y) * (el.type === "qr" || el.type === "shape" ? 3 : el === large ? 1.5 : 1) })))
          .sort((p, q) => p.far - q.far)
          .slice(0, 5);
        return [
          ...(broken ? [{ kind: "one-line" as const, apply: patch(side, broken.id, { fit: true }) }] : []),
          ...moves.map(({ el, shift }) => ({ kind: "apart" as const, apply: patch(side, el.id, { x: round2(el.x + shift.x), y: round2(el.y + shift.y) }) })),
        ];
      };
      found.push({ id: `overlap-${one.el.id}-${two.el.id}`, kind: "overlap", side, ids: [one.el.id, two.el.id], ways });
    }
  }
  return found;
}

/** Letters below the least size, with everything that can make them larger. */
function checkSize(el: TextElement, size: number, context: Context): Fault | null {
  if (size >= LEAST.text - 0.01) return null;
  const { design, side, measure } = context;
  const ways = () => {
    const area = marginsOf(design);
    if (!el.fit || el.size < LEAST.text) return withPlaces("larger", el, { size: LEAST.text }, context);
    // A line that was made smaller to fit gets all the room there is. If that is not enough, it may break.
    const [left, right] = [el.x - area.x1, area.x2 - el.x - el.w];
    const more = el.align === "left" ? { w: el.w + right } : el.align === "right" ? { x: area.x1, w: el.w + left } : { x: el.x - Math.min(left, right), w: el.w + Math.min(left, right) * 2 };
    const wide = Object.fromEntries(Object.entries(more).map(([key, value]) => [key, round2(value)])) as Partial<CardElement>;
    const enough = !el.rotation && layoutText(changed(el, wide), resolveText(el, design.details), measure).size >= LEAST.text;
    return [...(enough ? withPlaces("larger", el, wide, context) : []), ...withPlaces("larger", el, { fit: undefined }, context)];
  };
  return { id: `small-${el.id}`, kind: "small", side, ids: [el.id], value: size, ways };
}

function checkElement(el: CardElement, place: number, context: Context): Fault[] {
  const { design, side, measure } = context;
  const found: (Fault | null)[] = [];
  const about = { side, ids: [el.id] };
  const ink = inkBounds(el, design, measure);
  if (!ink) return [];
  if (el.type === "text") {
    const { size, face } = layoutText(el, resolveText(el, design.details), measure);
    // Both print as they are shown. They are said because the card looks different from what was chosen.
    if (face.lacks.length) found.push({ ...about, id: `device-${el.id}`, kind: "device", note: true });
    else if (face.instead) found.push({ ...about, id: `typeface-${el.id}`, kind: "typeface", font: face.font, note: true, ways: () => [{ kind: "typeface", apply: patch(side, el.id, { font: face.font, weight: face.weight }) }] });
    if (!isArtwork(el)) found.push(checkSize(el, size, context), ...checkSight(el, place, size, context));
  }
  if (isArtwork(el)) return found.filter((one) => one !== null);

  const card: Bounds = { x1: 0, y1: 0, x2: design.width, y2: design.height };
  if (el.type === "text" || el.type === "icon" || el.type === "qr") {
    const out = beyond(ink, card);
    const inset = Math.min(design.safe, design.width / 3, design.height / 3);
    const close = beyond(ink, { x1: inset, y1: inset, x2: design.width - inset, y2: design.height - inset });
    if (out > SLACK || close > SLACK) found.push({ ...about, id: `safe-${el.id}`, kind: out > SLACK ? "cut" : "safe", value: Math.max(0, -out), ways: () => withPlaces("inside", el, moveInside(el, context), context) });
  }
  if (el.type === "icon") found.push(...checkSight(el, place, LARGE, context));
  if (el.type === "qr") found.push(...checkQr(el, place, context));
  // Nobody sees a field or a picture that lies beside the card.
  if ((el.type === "image" || el.type === "shape") && !boundsIntersect(ink, card)) return [];
  if (el.type === "image") {
    const dpi = dpiOf(el, el, el.fit);
    if (dpi < LEAST.dpi - 0.5) {
      const ways = (): Fix[] => {
        const scale = dpi / (LEAST.dpi + 5);
        const w = round2(el.w * scale);
        const h = round2(el.h * scale);
        return beyond(ink, card) < -1 && scale > 0.3 ? [{ kind: "smaller", apply: patch(side, el.id, { w, h, x: round2(el.x + (el.w - w) / 2), y: round2(el.y + (el.h - h) / 2) }) }] : [];
      };
      found.push({ ...about, id: `dpi-${el.id}`, kind: "dpi", value: dpi, ways });
    }
  }
  if (el.type === "image" || el.type === "shape") found.push(checkEdge(el, place, context));
  if (el.type === "shape") found.push(checkFrame(el, context));
  if (el.type === "shape" || el.type === "icon") found.push(checkThin(el, side));
  return found.filter((one) => one !== null);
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

function faultsOf(design: Design, { measure, look, sides = ["front", "back"] }: CheckOptions): Fault[] {
  const found: Fault[] = [];
  if (design.bleed < LEAST.bleed - 0.01) found.push({ id: "bleed", kind: "bleed", side: null, ids: [], value: design.bleed, ways: () => [{ kind: "bleed", apply: (now) => ({ ...now, bleed: DEFAULT_BLEED }) }] });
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
  if (fields.length) {
    // On a card of one's own it can be seen at a glance. On five hundred cards of others nobody looks for it.
    const team = Boolean(design.team?.people.length);
    found.push({ id: "sample", kind: "sample", side: null, ids: [], fields, note: !team, ways: team ? () => [{ kind: "sample", apply: (now) => fields.reduce((next, key) => setDetail(next, key, ""), now) }] : undefined });
  }
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** The first way that settles a fault and leaves no new one behind. */
function fixOf(design: Design, { id, side, note, ways }: Fault, before: ReadonlySet<string>, options: CheckOptions): Fix | undefined {
  const sides = side ? [side] : options.sides;
  return ways?.().find((way): way is Fix => {
    if (!way) return false;
    const after = faultsOf(way.apply(design), { ...options, sides });
    return after.every((one) => one.id !== id && ((one.note && !note) || before.has(one.id)));
  });
}
const idsOf = (faults: readonly Fault[]): ReadonlySet<string> => new Set(faults.map(({ id }) => id));

export function checkDesign(design: Design, options: CheckOptions = {}): Finding[] {
  const faults = faultsOf(design, options);
  const before = idsOf(faults);
  return faults.map((fault) => {
    const { ways, ...finding } = fault;
    const fix = ways && fixOf(design, fault, before, options);
    return fix ? { ...finding, fix } : finding;
  });
}

/** How many things a printer would ask about on the card of one person. Made-up details are the same on all of them and are said once, for the design. */
export const countFaults = (design: Design, options: CheckOptions): number => faultsOf(design, options).filter(({ note, kind }) => !note && kind !== "sample").length;

/** Whether colour or a picture of these sides runs to the cutting line, so that a cut without bleed would show. */
export const runsOff = (design: Design, sides: readonly SideKey[]): boolean =>
  sides.some((side) => {
    const { background, elements } = design[side];
    const paper = background.type === "color" && (design.look?.stock || /^#f{3}(f{3})?$/i.test(background.color));
    return !paper || elements.some((el) => (el.type === "shape" || el.type === "image") && isRendered(el, design.details) && beyond(boundsOf(el), { x1: 0, y1: 0, x2: design.width, y2: design.height }) > SLACK);
  });

/** Whether a text on the card is set in another typeface than the chosen one, because that one lacks its letters. */
export const hasOtherTypefaces = (design: Design): boolean =>
  [...design.front.elements, ...design.back.elements].some((el) => {
    if (el.type !== "text" || !isRendered(el, design.details)) return false;
    const { instead, lacks } = faceOf(el, resolveText(el, design.details));
    return instead || lacks.length > 0;
  });

/**
 * Applies every fix there is, one after the other, until nothing more can be done by itself. `shown` is the
 * card that is looked at, for example with the details of one person. The changes go to the design itself.
 */
export function fixAll(design: Design, options: CheckOptions = {}, shown: (design: Design) => Design = (same) => same): Design {
  let next = design;
  const done = new Set<string>();
  for (let round = 0; round < 60; round++) {
    const now = shown(next);
    const faults = faultsOf(now, options);
    const before = idsOf(faults);
    let fix: Fix | undefined;
    for (const fault of faults) {
      if (fault.note || done.has(fault.id)) continue;
      fix = fixOf(now, fault, before, options);
      if (fix) {
        done.add(fault.id);
        break;
      }
    }
    if (!fix) break;
    next = fix.apply(next);
  }
  return next;
}

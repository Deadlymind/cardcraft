import { boxOf, inkBounds, inkRects } from "@/lib/card/extent";
import { boundsIntersect, boundsOf, centerOf, normalizeAngle, rotatePoint, round2, snapAxis, unionBounds, type Bounds, type Box, type Point } from "@/lib/card/geometry";
import { fontMetrics } from "@/lib/card/fonts";
import { isRendered, layoutText, resolveText, type Measure } from "@/lib/card/text";
import type { CardElement, Design, SideKey, TextElement } from "@/lib/card/types";

/**
 * What a hand can do with the parts of a card, without a browser: which part lies under a point, where
 * something comes to rest, how it grows and turns, and how far it is from its neighbours. Every length
 * is in points of the card; the mat turns pixels into points before it asks.
 */

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

/** A line the parts have come to rest on. */
export interface Guide {
  axis: "x" | "y";
  at: number;
}

type Known = Pick<Design, "details">;

export interface Room {
  design: Design;
  side: SideKey;
  measure?: Measure | null;
}

/** The part of the card that a person sees: the ink, or the box where there is none. */
export const extentOf = (el: CardElement, design: Known, measure?: Measure | null): Bounds => inkBounds(el, design, measure) ?? boundsOf(boxOf(el, design, measure));

const seen = (el: CardElement, design: Known) => !el.hidden && isRendered(el, design.details);

// ---------------------------------------------------------------------------------------------
// Finding
// ---------------------------------------------------------------------------------------------

/** How far a point is from the ink of a part, 0 when it lies on it. */
export function distanceTo(el: CardElement, p: Point, design: Known, measure?: Measure | null): number {
  const box = boxOf(el, design, measure);
  const at = rotatePoint(p, centerOf(box), -el.rotation);
  const outside = (r: { x: number; y: number; w: number; h: number }) => Math.hypot(Math.max(r.x - at.x, 0, at.x - r.x - r.w), Math.max(r.y - at.y, 0, at.y - r.y - r.h));
  if (el.type === "text") {
    const rects = inkRects(el, design, measure);
    if (!rects.length) return outside(box);
    // The gaps between the lines belong to the text as well.
    const all = unionBounds(rects.map((r) => ({ x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y + r.h })))!;
    return outside({ x: all.x1, y: all.y1, w: all.x2 - all.x1, h: all.y2 - all.y1 });
  }
  if (el.type !== "shape" || el.shape === "line") return outside(box);
  if (el.shape === "ellipse") {
    const [rx, ry] = [Math.max(0.01, el.w / 2), Math.max(0.01, el.h / 2)];
    const c = centerOf(box);
    const far = Math.hypot((at.x - c.x) / rx, (at.y - c.y) / ry);
    const gap = (far - 1) * Math.min(rx, ry);
    return el.fill ? Math.max(0, gap) : Math.max(0, Math.abs(gap) - el.strokeWidth / 2);
  }
  if (el.fill) return outside(box);
  // An outline is only its line. What lies inside it stays within reach.
  const inside = Math.min(at.x - box.x, box.x + box.w - at.x, at.y - box.y, box.y + box.h - at.y);
  return inside > 0 ? Math.max(0, inside - el.strokeWidth / 2) : outside(box);
}

/**
 * The part under a point. A small part nearby wins against a large field right below the point: nobody
 * can hit a line of 6 pt with a thumb. Locked parts let the hand through.
 */
export function partAt(p: Point, reach: number, { design, side, measure }: Room): CardElement | null {
  const large = design.width * design.height * 0.3;
  let near: { el: CardElement; far: number } | null = null;
  let field: CardElement | null = null;
  for (const el of [...design[side].elements].reverse()) {
    if (el.locked || !seen(el, design)) continue;
    const far = distanceTo(el, p, design, measure);
    if (far > reach) continue;
    const { x1, y1, x2, y2 } = extentOf(el, design, measure);
    if ((x2 - x1) * (y2 - y1) > large) {
      if (far === 0) field ??= el;
      continue;
    }
    if (far === 0 && !field) return el;
    if (!field && (!near || far < near.far - 0.01)) near = { el, far };
  }
  return near?.el ?? field;
}

/** Every free part that a frame touches. A field that holds the whole frame stays where it is. */
export function partsIn(frame: Bounds, { design, side, measure }: Room): string[] {
  return design[side].elements
    .filter((el) => {
      if (el.locked || !seen(el, design)) return false;
      const b = extentOf(el, design, measure);
      const holds = b.x1 < frame.x1 && b.y1 < frame.y1 && b.x2 > frame.x2 && b.y2 > frame.y2;
      return !holds && boundsIntersect(frame, b);
    })
    .map(({ id }) => id);
}

// ---------------------------------------------------------------------------------------------
// Moving
// ---------------------------------------------------------------------------------------------

export interface Lines {
  xs: number[];
  ys: number[];
}

/** The lines of a part that others line up with: its edges and its middle, and for words the line they stand on. */
export function linesOf(el: CardElement, design: Known, measure?: Measure | null): Lines {
  const b = extentOf(el, design, measure);
  const lines: Lines = { xs: [b.x1, (b.x1 + b.x2) / 2, b.x2], ys: [b.y1, (b.y1 + b.y2) / 2, b.y2] };
  if (el.type !== "text" || el.rotation) return lines;
  const layout = layoutText(el, resolveText(el, design.details), measure);
  const base = el.y + layout.firstBaseline + (layout.lines.length - 1) * layout.lineHeight;
  const top = el.y + layout.firstBaseline - fontMetrics(layout.face.key).capHeight * layout.size;
  return { xs: lines.xs, ys: [top, (top + base) / 2, base] };
}

/** Where something can come to rest: the edges of the card, its middle, its safe margin and the other parts. */
export function restingLines({ design, side, measure }: Room, moving: readonly string[]): Lines {
  const { width, height, safe } = design;
  const xs = [0, width / 2, width, safe, width - safe];
  const ys = [0, height / 2, height, safe, height - safe];
  for (const el of design[side].elements) {
    if (moving.includes(el.id) || !seen(el, design)) continue;
    const lines = linesOf(el, design, measure);
    xs.push(...lines.xs);
    ys.push(...lines.ys);
  }
  return { xs, ys };
}

export interface Move {
  dx: number;
  dy: number;
  guides: Guide[];
}

/** How far the parts go, given how far the hand has gone. Within `reach` of a line they come to rest on it. */
export function moveBy(hand: { dx: number; dy: number }, lines: Lines, rest: Lines | null, { reach, straight }: { reach: number; straight?: boolean }): Move {
  let { dx, dy } = hand;
  const across = Math.abs(dx) >= Math.abs(dy);
  if (straight) [dx, dy] = across ? [dx, 0] : [0, dy];
  const guides: Guide[] = [];
  if (rest) {
    const x = straight && !across ? null : snapAxis(lines.xs.map((v) => v + dx), rest.xs, reach);
    const y = straight && across ? null : snapAxis(lines.ys.map((v) => v + dy), rest.ys, reach);
    if (x && x.line !== null) {
      dx += x.offset;
      guides.push({ axis: "x", at: x.line });
    }
    if (y && y.line !== null) {
      dy += y.offset;
      guides.push({ axis: "y", at: y.line });
    }
  }
  return { dx, dy, guides };
}

export interface Gap {
  axis: "x" | "y";
  /** From the neighbour or the edge to the part. */
  from: number;
  to: number;
  /** Where the line is drawn on the other axis. */
  at: number;
  /** The same as on the opposite side. */
  even: boolean;
}

/** The distances to the nearest neighbour or the edge of the card on all four sides. */
export function gapsOf(b: Bounds, { design, side, measure }: Room, own: readonly string[]): Gap[] {
  const others = design[side].elements
    .filter((el) => !own.includes(el.id) && seen(el, design))
    .map((el) => extentOf(el, design, measure))
    // What lies behind the part is its ground, not its neighbour.
    .filter((o) => !(o.x1 <= b.x1 && o.y1 <= b.y1 && o.x2 >= b.x2 && o.y2 >= b.y2));
  const side1 = (axis: "x" | "y"): Gap[] => {
    const [lo, hi, a, z] = axis === "x" ? (["x1", "x2", "y1", "y2"] as const) : (["y1", "y2", "x1", "x2"] as const);
    const end = axis === "x" ? design.width : design.height;
    const beside = others.filter((o) => o[a] < b[z] && o[z] > b[a]);
    const before = Math.max(0, ...beside.filter((o) => o[hi] <= b[lo] + 0.01).map((o) => o[hi]));
    const after = Math.min(end, ...beside.filter((o) => o[lo] >= b[hi] - 0.01).map((o) => o[lo]));
    const at = (b[a] + b[z]) / 2;
    const [first, second] = [b[lo] - before, after - b[hi]];
    const even = first > 1 && Math.abs(first - second) < 0.05;
    return [
      ...(first > 0.2 ? [{ axis, from: before, to: b[lo], at, even }] : []),
      ...(second > 0.2 ? [{ axis, from: b[hi], to: after, at, even }] : []),
    ];
  };
  return [...side1("x"), ...side1("y")];
}

// ---------------------------------------------------------------------------------------------
// Growing and turning
// ---------------------------------------------------------------------------------------------

/** The point of a box that stays where it is while a handle is pulled, as a share of its width and height. */
export const stays = (handle: Handle, text = false): Point => ({
  x: handle.includes("w") ? 1 : handle.includes("e") ? 0 : 0.5,
  // The first line of a text stays in its place when the text gets wider or narrower.
  y: handle.includes("n") ? 1 : handle.includes("s") || text ? 0 : 0.5,
});

/** A box of another size, turned like the first one, with one of its points in the same place. */
export function boxAround(start: Box, w: number, h: number, fixed: Point): Box {
  const c = centerOf(start);
  const anchor = rotatePoint({ x: start.x + start.w * fixed.x, y: start.y + start.h * fixed.y }, c, start.rotation);
  const middle = rotatePoint({ x: anchor.x + (0.5 - fixed.x) * w, y: anchor.y + (0.5 - fixed.y) * h }, anchor, start.rotation);
  return { x: middle.x - w / 2, y: middle.y - h / 2, w, h, rotation: start.rotation };
}

export interface Pull {
  w: number;
  h: number;
  /** How much larger it is, when both sides grow alike. */
  scale: number;
}

/** The size of a box whose handle has been pulled to a point. */
export function pull(start: Box, handle: Handle, to: Point, { alike, least = 1 }: { alike: boolean; least?: number }): Pull {
  const at = rotatePoint(to, centerOf(start), -start.rotation);
  const w = handle.includes("e") ? at.x - start.x : handle.includes("w") ? start.x + start.w - at.x : start.w;
  const h = handle.includes("s") ? at.y - start.y : handle.includes("n") ? start.y + start.h - at.y : start.h;
  if (!alike || handle.length < 2) return { w: Math.max(least, w), h: Math.max(least, h), scale: 1 };
  // The hand rarely follows the diagonal. Its nearest point on it counts.
  const scale = Math.max(least / Math.max(start.w, 0.01), least / Math.max(start.h, 0.01), (w * start.w + h * start.h) / (start.w * start.w + start.h * start.h));
  return { w: start.w * scale, h: start.h * scale, scale };
}

const cap = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
/** The sizes a text can have, the same as in the field beside the card. */
export const TYPE_SIZE = { min: 3, max: 200 };

/** One part with its handle pulled. Words grow from their corners and get another width from their sides. */
export function resized(el: CardElement, start: Box, handle: Handle, to: Point, { design, measure, alike }: { design: Known; measure?: Measure | null; alike: boolean }): CardElement {
  const corner = handle.length === 2;
  if (el.type === "text") {
    if (corner) {
      const { scale } = pull(start, handle, to, { alike: true, least: 2 });
      const by = cap(el.size * scale, TYPE_SIZE.min, TYPE_SIZE.max) / el.size;
      const next = boxAround(start, start.w * by, start.h * by, stays(handle));
      return { ...el, size: el.size * by, x: next.x, y: next.y, w: next.w };
    }
    const { w } = pull(start, handle, to, { alike: false, least: 6 });
    const { h } = boxOf({ ...el, w }, design, measure);
    const next = boxAround(start, w, h, stays(handle, true));
    return { ...el, x: next.x, y: next.y, w };
  }
  if (el.type === "shape" && el.shape === "line") {
    const { w } = pull(start, handle.includes("w") ? "w" : "e", to, { alike: false });
    const next = boxAround(start, w, el.h, stays(handle.includes("w") ? "w" : "e"));
    return { ...el, x: next.x, y: next.y, w };
  }
  const square = el.type === "icon" || el.type === "qr";
  const size = pull(start, handle, to, { alike: alike || square, least: square ? 4 : 1 });
  const next = boxAround(start, size.w, size.h, stays(handle));
  return { ...el, x: next.x, y: next.y, w: next.w, h: next.h };
}

/** A part that grows with others around one point. */
export function grown(el: CardElement, by: number, from: Point): CardElement {
  const next = { ...el, x: from.x + (el.x - from.x) * by, y: from.y + (el.y - from.y) * by, w: el.w * by, h: el.h * by };
  if (next.type === "text") return { ...next, h: el.h, size: next.size * by };
  if (next.type === "shape") return { ...next, strokeWidth: next.strokeWidth * by, radius: next.radius * by };
  return next;
}

/** A part that is turned with others around one point. */
export function turned(el: CardElement, box: Box, degrees: number, around: Point): CardElement {
  const from = centerOf(box);
  const to = rotatePoint(from, around, degrees);
  return { ...el, x: el.x + to.x - from.x, y: el.y + to.y - from.y, rotation: normalizeAngle(el.rotation + degrees) };
}

/** The angle a hand has turned something to. It rests on the eighths of a circle, or on steps of 15 degrees. */
export function angleTo(centre: Point, to: Point, { steps, free }: { steps?: boolean; free?: boolean } = {}): number {
  const angle = (Math.atan2(to.y - centre.y, to.x - centre.x) * 180) / Math.PI + 90;
  if (steps) return normalizeAngle(Math.round(angle / 15) * 15);
  const near = Math.round(angle / 45) * 45;
  return normalizeAngle(!free && Math.abs(angle - near) < 3 ? near : angle);
}

/** Numbers as they go into the card: a hundredth of a point is less than any printer can show. */
export function tidy<T extends CardElement>(el: T): T {
  const next = { ...el, x: round2(el.x), y: round2(el.y), w: round2(el.w), h: round2(el.h) };
  if (next.type === "text") next.size = round2(next.size);
  if (next.type === "shape") {
    next.strokeWidth = round2(next.strokeWidth);
    next.radius = round2(next.radius);
  }
  return next;
}

// ---------------------------------------------------------------------------------------------
// Lining up
// ---------------------------------------------------------------------------------------------

export type Edge = "left" | "middle" | "right" | "top" | "centre" | "bottom";

const holds: Partial<Record<Edge, TextElement["align"]>> = { left: "left", middle: "center", right: "right" };
const share = { left: 0, center: 0.5, right: 1 };

/**
 * Lines parts up: one with the card, several with each other. Words line up by their letters, so the left
 * edge of a name and of a photo really stand below each other. One line of words also begins, ends or has its
 * middle there from now on, so it stays in line when the next person has a longer name.
 */
export function linedUp(parts: readonly CardElement[], edge: Edge, { design, measure }: Room): Map<string, { x: number; y: number; align?: TextElement["align"] }> {
  const free = parts.filter((el) => !el.locked);
  const boxes = new Map(free.map((el) => [el.id, extentOf(el, design, measure)]));
  const { safe, width, height } = design;
  const alone = free.length === 1;
  const all = alone ? null : unionBounds([...boxes.values()]);
  const moved = new Map<string, { x: number; y: number; align?: TextElement["align"] }>();
  for (const el of free) {
    const b = boxes.get(el.id)!;
    // Alone on the card, a part goes to the safe margin. If it is there already, it goes on to the edge.
    const first = (now: number) => (Math.abs(now - safe) < 0.05 ? 0 : safe);
    const last = (now: number, size: number) => (Math.abs(size - safe - now) < 0.05 ? size : size - safe);
    let [dx, dy] = [0, 0];
    if (edge === "left") dx = (all ? all.x1 : first(b.x1)) - b.x1;
    if (edge === "right") dx = (all ? all.x2 : last(b.x2, width)) - b.x2;
    if (edge === "middle") dx = (all ? (all.x1 + all.x2) / 2 : width / 2) - (b.x1 + b.x2) / 2;
    if (edge === "top") dy = (all ? all.y1 : first(b.y1)) - b.y1;
    if (edge === "bottom") dy = (all ? all.y2 : last(b.y2, height)) - b.y2;
    if (edge === "centre") dy = (all ? (all.y1 + all.y2) / 2 : height / 2) - (b.y1 + b.y2) / 2;
    const align = holds[edge];
    if (align && measure && el.type === "text" && el.align !== align && !el.rotation && layoutText(el, resolveText(el, design.details), measure).lines.length === 1) {
      // The letters go where they would go anyway, only their box lies differently.
      const slack = el.w - (b.x2 - b.x1);
      moved.set(el.id, { x: round2(el.x + dx + slack * (share[el.align] - share[align])), y: round2(el.y + dy), align });
      continue;
    }
    if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) moved.set(el.id, { x: round2(el.x + dx), y: round2(el.y + dy) });
  }
  return moved;
}

/** Puts the same space between three or more parts. The outer two stay. */
export function spreadOut(parts: readonly CardElement[], axis: "x" | "y", { design, measure }: Room): Map<string, { x: number; y: number }> {
  const [lo, hi] = axis === "x" ? (["x1", "x2"] as const) : (["y1", "y2"] as const);
  const row = parts.filter((el) => !el.locked).map((el) => ({ el, b: extentOf(el, design, measure) }));
  row.sort((a, z) => a.b[lo] + a.b[hi] - z.b[lo] - z.b[hi]);
  const moved = new Map<string, { x: number; y: number }>();
  if (row.length < 3) return moved;
  const room = row[row.length - 1].b[hi] - row[0].b[lo] - row.reduce((sum, { b }) => sum + b[hi] - b[lo], 0);
  const gap = room / (row.length - 1);
  let at = row[0].b[lo];
  for (const { el, b } of row) {
    const by = at - b[lo];
    if (Math.abs(by) > 0.004) moved.set(el.id, { x: round2(el.x + (axis === "x" ? by : 0)), y: round2(el.y + (axis === "y" ? by : 0)) });
    at += b[hi] - b[lo] + gap;
  }
  return moved;
}

// ---------------------------------------------------------------------------------------------
// Something new
// ---------------------------------------------------------------------------------------------

/**
 * A place for something new: where it covers nothing, as near as possible to where it would like to be. Words
 * of the card look for a line below the other words, everything else for the middle.
 */
export function freePlace<T extends CardElement>(el: T, { design, side, measure }: Room): T {
  const own = extentOf(el, design, measure);
  const [w, h] = [own.x2 - own.x1, own.y2 - own.y1];
  const { width, height, safe } = design;
  const large = width * height * 0.3;
  const others = design[side].elements.filter((one) => seen(one, design));
  const taken = others.map((one) => extentOf(one, design, measure)).filter((b) => (b.x2 - b.x1) * (b.y2 - b.y1) < large);
  const words = others.filter((one) => one.type === "text" && !one.rotation).map((one) => extentOf(one, design, measure));
  const last = el.type === "text" && el.field ? words.sort((a, b) => b.y2 - a.y2)[0] : undefined;
  const wish = last ? { x: last.x1, y: last.y2 + 4 } : { x: (width - w) / 2, y: (height - h) / 2 };
  const [right, low] = [Math.max(safe, width - safe - w), Math.max(safe, height - safe - h)];
  let best = { x: wish.x, y: wish.y, cost: Number.POSITIVE_INFINITY };
  const look = (x: number, y: number) => {
    const covered = taken.reduce((sum, b) => sum + Math.max(0, Math.min(b.x2, x + w) - Math.max(b.x1, x) + 3) * Math.max(0, Math.min(b.y2, y + h) - Math.max(b.y1, y) + 3), 0);
    const cost = covered * 1000 + Math.hypot(x - wish.x, (y - wish.y) * 1.4);
    if (cost < best.cost - 1e-6) best = { x, y, cost };
  };
  for (let y = safe; y <= low + 0.01; y += 3) for (let x = safe; x <= right + 0.01; x += 3) look(x, y);
  // The place it would like best, when that is inside the safe margin.
  if (wish.x >= safe - 0.01 && wish.x <= right + 0.01 && wish.y >= safe - 0.01 && wish.y <= low + 0.01) look(wish.x, wish.y);
  if (words.length) for (let y = safe; y <= low + 0.01; y += 3) look(Math.min(right, Math.max(safe, words[0].x1)), y);
  return { ...el, x: round2(el.x + best.x - own.x1), y: round2(el.y + best.y - own.y1) };
}

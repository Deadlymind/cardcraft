import { resolveText } from "./text";
import type { CardElement, Design, Side } from "./types";

/**
 * Fits a design to a new trim size. Everything gets larger or smaller by one factor, so nothing is
 * squeezed. What stands close together moves as one group: groups near an edge keep their distance to
 * it, the ones between share the room that is left over. Colour fields that reach an edge still reach it
 * afterwards, and a frame keeps the same distance on all sides.
 */

/** What ends this close to an edge touches it. */
const EDGE = 1.5;

/** What gets smaller with the card, but not below what can be printed. */
const shrink = (value: number, scale: number, least: number): number => Math.max(value * scale, Math.min(value, least));

interface Extent {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** The height of a line of text, or of anything else. */
  tall: number;
  /** It runs off the card, so it belongs to that edge first. */
  off: boolean;
}

/** About where the ink of an element is. The letters are only estimated: nothing can be measured here. */
function extentOf(el: CardElement, design: Design): Extent {
  const runsOff = (y2: number) => el.x < -EDGE || el.y < -EDGE || el.x + el.w > design.width + EDGE || y2 > design.height + EDGE;
  if (el.type !== "text") return { x1: el.x, y1: el.y, x2: el.x + el.w, y2: el.y + el.h, tall: el.h, off: runsOff(el.y + el.h) };
  const lines = resolveText(el, design.details).split("\n");
  const longest = Math.max(1, ...lines.map((line) => Array.from(line).length)) * el.size * 0.5;
  const width = Math.min(el.w, longest);
  const rows = el.fit ? lines.length : Math.max(lines.length, Math.ceil(longest / el.w));
  const x1 = el.align === "left" ? el.x : el.align === "center" ? el.x + (el.w - width) / 2 : el.x + el.w - width;
  const tall = el.size * el.lineHeight;
  return { x1, y1: el.y, x2: x1 + width, y2: el.y + rows * tall, tall, off: runsOff(el.y + rows * tall) };
}

/** What share of the spare room goes in front of a group: none near the start, all of it near the end. */
function share(before: number, after: number, room: number): number {
  const near = room * 0.22;
  if (before <= near && after > near) return 0;
  if (after <= near && before > near) return 1;
  if (Math.abs(before - after) < room * 0.06 || before + after <= 0) return 0.5;
  return before ** 2 / (before ** 2 + after ** 2);
}

/**
 * Puts elements that stand close together into groups: the gap is no larger than a line is high. A
 * rule between two lines counts like one of them. Returns one group number for each element.
 */
function groupsOf(extents: Extent[], unit: number): number[] {
  const group = extents.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : root(group[i]));
  extents.forEach((a, i) => {
    for (let j = 0; j < i; j++) {
      const b = extents[j];
      const line = Math.min(a.tall, b.tall) > 4 * unit ? Math.min(a.tall, b.tall) : Math.max(a.tall, b.tall);
      const [nearX, nearY] = a.off || b.off ? [1, 1] : [18 * unit, Math.min(14 * unit, line)];
      if (Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2) <= nearX && Math.max(a.y1, b.y1) - Math.min(a.y2, b.y2) <= nearY) group[root(i)] = root(j);
    }
  });
  return extents.map((_, i) => root(i));
}

/** The new place of something that reaches both edges, lies on one of them, or frames the card. Null when it stands free. */
function hold(start: number, length: number, room: number, next: number, scale: number): { start: number; length: number } | null {
  const end = start + length;
  const first = start <= EDGE;
  const last = end >= room - EDGE;
  const frame = !first && !last && length > room * 0.7 && Math.abs(room - end - start) < 2;
  if ((first && last) || frame) return { start: start * scale, length: next - start * scale + (end - room) * scale };
  if (first) return { start: start * scale, length: length * scale };
  if (last) return { start: next - (room - start) * scale, length: length * scale };
  return null;
}

export function resizeDesign(design: Design, width: number, height: number, sizeId: string): Design {
  const { width: W, height: H } = design;
  if (Math.abs(W - width) < 0.01 && Math.abs(H - height) < 0.01) return design.sizeId === sizeId ? design : { ...design, sizeId };
  const s = Math.min(width / W, height / H);
  const spareX = width - W * s;
  const spareY = height - H * s;
  const unit = Math.min(W, H) / 144;

  const fitSide = (side: Side): Side => {
    const isField = (el: CardElement) => ((el.type === "shape" && el.shape !== "ellipse") || el.type === "image") && el.rotation === 0;
    const held = side.elements.map((el) => {
      if (!isField(el)) return null;
      const across = hold(el.x, el.w, W, width, s);
      const down = hold(el.y, el.h, H, height, s);
      return across || down ? { across, down } : null;
    });
    // Fields lie below everything, so they must not tie the groups on them together.
    const free = side.elements.flatMap((el, i) => (held[i]?.across && held[i]?.down ? [] : [i]));
    const extents = free.map((i) => extentOf(side.elements[i], design));
    const groups = groupsOf(extents, unit);
    const shift = new Map<number, { x: number; y: number }>();
    for (const g of new Set(groups)) {
      const members = extents.filter((_, i) => groups[i] === g);
      const [x1, y1] = [Math.min(...members.map((m) => m.x1)), Math.min(...members.map((m) => m.y1))];
      const [x2, y2] = [Math.max(...members.map((m) => m.x2)), Math.max(...members.map((m) => m.y2))];
      const aligns = new Set(free.flatMap((i, at) => (groups[at] === g && side.elements[i].type === "text" ? [(side.elements[i] as { align: string }).align] : [])));
      let acrossShare = share(x1, W - x2, W);
      // A long line reaches from edge to edge. It still belongs to the side it starts from.
      if (acrossShare === 0.5 && aligns.size === 1 && x2 - x1 > W * 0.55) acrossShare = aligns.has("left") ? 0 : aligns.has("right") ? 1 : 0.5;
      shift.set(g, { x: spareX * acrossShare, y: spareY * share(y1, H - y2, H) });
    }
    const fit = (el: CardElement, i: number): CardElement => {
      const at = free.indexOf(i);
      const move = at < 0 ? { x: 0, y: 0 } : (shift.get(groups[at]) ?? { x: 0, y: 0 });
      const { across, down } = held[i] ?? {};
      const box = {
        x: across ? across.start : el.x * s + move.x,
        y: down ? down.start : el.y * s + move.y,
        w: across ? across.length : el.w * s,
        h: down ? down.length : el.type === "text" ? el.h : el.h * s,
      };
      if (el.type === "text") {
        // A line that had the whole width gets the room that is left over as well.
        const wide = el.w > W * 0.6 && el.align !== "center" ? spareX : 0;
        return { ...el, ...box, x: el.align === "right" ? box.x - wide * (move.x > 0 ? 1 : 0) : box.x, w: box.w + wide, size: Math.max(3, shrink(el.size, s, 5)) };
      }
      if (el.type === "shape") return { ...el, ...box, strokeWidth: shrink(el.strokeWidth, s, 0.25), radius: el.radius * s };
      return { ...el, ...box };
    };
    return { ...side, elements: side.elements.map(fit) };
  };
  return { ...design, sizeId, width, height, front: fitSide(design.front), back: fitSide(design.back) };
}

import { fontMetrics } from "./fonts";
import { centerOf, coverRect, rotatePoint, type Bounds, type Box, type Point } from "./geometry";
import { layoutText, lineWidth, resolveText, type Measure } from "./text";
import type { CardElement, Design } from "./types";

/**
 * Where the ink of an element really is. The box of a text is often much wider than its letters, and
 * the letters of a long word reach past a box that is too narrow.
 */

/** The box of an element with its real height, for selecting and moving. */
export function boxOf(el: CardElement, design: Pick<Design, "details">, measure?: Measure | null): Box {
  const h = el.type === "text" ? layoutText(el, resolveText(el, design.details), measure).height : el.h;
  return { x: el.x, y: el.y, w: el.w, h, rotation: el.rotation };
}

/** The unrotated rectangles that hold ink, one for each line of a text. */
export function inkRects(el: CardElement, design: Pick<Design, "details">, measure?: Measure | null): Omit<Box, "rotation">[] {
  if (el.type === "text") {
    const content = resolveText(el, design.details);
    const layout = layoutText(el, content, measure);
    const { capHeight } = fontMetrics(layout.face.key);
    return layout.lines.flatMap((line, i) => {
      if (!line.trim()) return [];
      const w = measure ? lineWidth(line, el, measure, layout.size, layout.face.key) : Math.min(el.w, line.length * layout.size * 0.5);
      const x = el.align === "left" ? el.x : el.align === "center" ? el.x + (el.w - w) / 2 : el.x + el.w - w;
      const baseline = el.y + layout.firstBaseline + i * layout.lineHeight;
      const deep = /[gjpqy,;ÇçQŞş]|[^\u0000-\u024f]/.test(line) ? 0.22 : 0.02;
      return [{ x, y: baseline - capHeight * layout.size, w, h: (capHeight + deep) * layout.size }];
    });
  }
  if (el.type === "image" && el.fit === "contain") return [coverRect(el, el.naturalWidth, el.naturalHeight, "contain")];
  const grow = el.type === "shape" && el.stroke ? el.strokeWidth / 2 : 0;
  return [{ x: el.x - grow, y: el.y - grow, w: el.w + grow * 2, h: el.h + grow * 2 }];
}

/** The bounds of the ink on the card, turned with the element. Null when it draws nothing. */
export function inkBounds(el: CardElement, design: Pick<Design, "details">, measure?: Measure | null): Bounds | null {
  const rects = inkRects(el, design, measure);
  if (!rects.length) return null;
  if (!el.rotation) {
    return {
      x1: Math.min(...rects.map((r) => r.x)),
      y1: Math.min(...rects.map((r) => r.y)),
      x2: Math.max(...rects.map((r) => r.x + r.w)),
      y2: Math.max(...rects.map((r) => r.y + r.h)),
    };
  }
  const centre = centerOf(boxOf(el, design, measure));
  const all = rects.flatMap((r) => [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    { x: r.x, y: r.y + r.h },
  ]).map((p) => rotatePoint(p, centre, el.rotation));
  return { x1: Math.min(...all.map((p) => p.x)), y1: Math.min(...all.map((p) => p.y)), x2: Math.max(...all.map((p) => p.x)), y2: Math.max(...all.map((p) => p.y)) };
}

/** Points spread over the ink, in card coordinates, for looking at what lies there. */
export function inkPoints(el: CardElement, design: Pick<Design, "details">, measure?: Measure | null): Point[] {
  const centre = centerOf(boxOf(el, design, measure));
  return inkRects(el, design, measure).flatMap((r) => {
    const across = Math.min(14, Math.max(4, Math.round(r.w / 8)));
    const points: Point[] = [];
    for (let i = 0; i < across; i++) for (const down of [0.25, 0.75]) points.push(rotatePoint({ x: r.x + (r.w * (i + 0.5)) / across, y: r.y + r.h * down }, centre, el.rotation));
    return points;
  });
}

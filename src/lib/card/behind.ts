import { hexToRgb } from "./color";
import { centerOf, coverRect, gradientLine, rotatePoint, type Point } from "./geometry";
import { isRendered } from "./text";
import type { Background, CardElement, Design, SideKey } from "./types";

/**
 * What colour lies at a point of the card, worked out from the model instead of from pixels. The
 * print check asks this to see whether a text can be read where it stands.
 */

export type Rgb = [number, number, number];

/** The colour of a picture at a place between 0 and 1 in both directions, with its opacity. Null while it is unknown. */
export type PictureLook = (src: string, u: number, v: number) => [number, number, number, number] | null;

/** One colour laid over another. */
export const over = (top: Rgb, alpha: number, below: Rgb): Rgb => [0, 1, 2].map((i) => top[i] * alpha + below[i] * (1 - alpha)) as Rgb;

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = ([r, g, b]: Rgb): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
/** From 1 (the same) to 21 (black on white). */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function backgroundAt(design: Design, background: Background, p: Point, look?: PictureLook): Rgb | null {
  if (background.type === "color") return hexToRgb(background.color);
  if (background.type === "gradient") {
    const from = hexToRgb(background.from);
    const to = hexToRgb(background.to);
    let part: number;
    if (background.kind === "radial") {
      part = Math.hypot(p.x - design.width / 2, p.y - design.height / 2) / (Math.hypot(design.width, design.height) / 2);
    } else {
      const line = gradientLine(design.width, design.height, background.angle);
      const [dx, dy] = [line.x2 - line.x1, line.y2 - line.y1];
      part = ((p.x - line.x1) * dx + (p.y - line.y1) * dy) / (dx * dx + dy * dy || 1);
    }
    return over(to, Math.min(1, Math.max(0, part)), from);
  }
  const box = { x: -design.bleed, y: -design.bleed, w: design.width + design.bleed * 2, h: design.height + design.bleed * 2 };
  const drawn = coverRect(box, background.naturalWidth, background.naturalHeight, "cover");
  const seen = look?.(background.src, (p.x - drawn.x) / drawn.w, (p.y - drawn.y) / drawn.h);
  if (!seen) return null;
  const picture = over([seen[0], seen[1], seen[2]], seen[3], [1, 1, 1]);
  return over(hexToRgb(background.tint), background.tintOpacity, picture);
}

/**
 * What one element puts on a point: its colour and how much of what is below it hides. Null where
 * it draws nothing, "unknown" where a picture has not been looked at yet. Letters and lines of
 * icons are thin, so they do not count as a ground.
 */
function paintAt(el: CardElement, point: Point, look?: PictureLook): { color: Rgb; alpha: number } | "unknown" | null {
  if (el.type === "text" || el.type === "icon") return null;
  const p = rotatePoint(point, centerOf(el), -el.rotation);
  const grow = el.type === "shape" && el.stroke ? el.strokeWidth / 2 : 0;
  const inside = (extra: number) => p.x >= el.x - extra && p.x <= el.x + el.w + extra && p.y >= el.y - extra && p.y <= el.y + el.h + extra;
  if (!inside(grow)) return null;
  if (el.type === "qr") return el.background ? { color: hexToRgb(el.background), alpha: el.opacity } : null;
  if (el.type === "image") {
    const drawn = coverRect(el, el.naturalWidth, el.naturalHeight, el.fit);
    const [u, v] = [(p.x - drawn.x) / drawn.w, (p.y - drawn.y) / drawn.h];
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    const seen = look?.(el.src, u, v);
    if (!seen) return "unknown";
    return seen[3] > 0 ? { color: [seen[0], seen[1], seen[2]], alpha: seen[3] * el.opacity } : null;
  }
  // How far the point is from the outline, negative inside.
  let distance: number;
  if (el.shape === "ellipse") {
    const [rx, ry] = [el.w / 2, el.h / 2];
    const reach = Math.hypot((p.x - el.x - rx) / rx, (p.y - el.y - ry) / ry);
    distance = (reach - 1) * Math.min(rx, ry);
  } else {
    distance = Math.max(el.x - p.x, p.x - el.x - el.w, el.y - p.y, p.y - el.y - el.h);
  }
  if (el.stroke && el.strokeWidth > 0 && Math.abs(distance) <= el.strokeWidth / 2) return { color: hexToRgb(el.stroke), alpha: el.opacity };
  return el.fill && distance <= 0 ? { color: hexToRgb(el.fill), alpha: el.opacity } : null;
}

/** The colour at a point below the element with this place in the stack. Null when a picture there is not known yet. */
export function colorBehind(design: Design, side: SideKey, place: number, point: Point, look?: PictureLook): Rgb | null {
  let color = backgroundAt(design, design[side].background, point, look);
  for (const el of design[side].elements.slice(0, place)) {
    if (!isRendered(el, design.details)) continue;
    const paint = paintAt(el, point, look);
    if (!paint) continue;
    if (paint === "unknown") color = null;
    else if (paint.alpha >= 0.999) color = paint.color;
    else if (color) color = over(paint.color, paint.alpha, color);
  }
  return color;
}

/** What becomes of colours at a point below everything that lies above this place, and the element that changes them most. */
export function seenThrough(design: Design, side: SideKey, place: number, point: Point, colors: readonly Rgb[], look?: PictureLook): { colors: readonly Rgb[]; by: CardElement | null } {
  let seen = colors;
  let by: CardElement | null = null;
  let most = 0;
  for (const el of design[side].elements.slice(place + 1)) {
    if (!isRendered(el, design.details)) continue;
    const paint = paintAt(el, point, look);
    if (!paint) continue;
    // A JPEG has no holes, so it hides what is below it, whatever it shows.
    const hides = paint === "unknown" ? (el.type === "image" && /^data:image\/jpeg|\.jpg$/.test(el.src.slice(0, 40)) ? el.opacity : 0) : paint.alpha;
    if (!hides) continue;
    const color: Rgb = paint === "unknown" ? [0.5, 0.5, 0.5] : paint.color;
    seen = seen.map((below) => over(color, hides, below));
    if (hides > most) [most, by] = [hides, el];
  }
  return { colors: seen, by };
}

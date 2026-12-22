import { inkBounds } from "./extent";
import { centerOf, coverRect, imageRadius, rotatePoint, type Bounds, type Point } from "./geometry";
import { isRendered, type Measure } from "./text";
import type { CardElement, Design, SideKey } from "./types";

/**
 * What nobody can see on the card must not be found in the file either: an old phone number below a
 * white box, a text beside the card, the part of a photo that was cropped away.
 */

/** The part of a straight, solid element that surely hides what is below it. */
function solidInset(el: CardElement): number | null {
  if (el.opacity < 1) return null;
  if (el.type === "shape" && el.shape !== "ellipse" && el.fill) return Math.min(el.radius, el.w / 2, el.h / 2) * 0.3;
  // Only a JPEG is sure to have no holes.
  if (el.type === "image" && el.fit === "cover" && el.src.startsWith("data:image/jpeg")) return imageRadius(el) * 0.3;
  return null;
}

const holds = (el: CardElement, inset: number, point: Point): boolean => {
  const p = rotatePoint(point, centerOf(el), -el.rotation);
  return p.x >= el.x + inset && p.x <= el.x + el.w - inset && p.y >= el.y + inset && p.y <= el.y + el.h - inset;
};

/** Whether an element lies completely below another one, or completely beside the page. */
export function isOutOfSight(design: Design, side: SideKey, place: number, bleed: number, measure?: Measure | null): boolean {
  const { elements } = design[side];
  const ink = inkBounds(elements[place], design, measure);
  if (!ink) return false;
  if (ink.x2 < -bleed || ink.y2 < -bleed || ink.x1 > design.width + bleed || ink.y1 > design.height + bleed) return true;
  const rim = 0.5;
  const corners = [
    { x: ink.x1 - rim, y: ink.y1 - rim },
    { x: ink.x2 + rim, y: ink.y1 - rim },
    { x: ink.x2 + rim, y: ink.y2 + rim },
    { x: ink.x1 - rim, y: ink.y2 + rim },
  ];
  return elements.slice(place + 1).some((top) => {
    if (!isRendered(top, design.details)) return false;
    const inset = solidInset(top);
    return inset !== null && corners.every((corner) => holds(top, inset, corner));
  });
}

export interface Crop {
  /** In the pixels of the picture. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The part of a picture that can be seen through its box and on the page, or null when that is (nearly) all of it. */
export function visiblePart(box: { x: number; y: number; w: number; h: number; rotation?: number }, picture: { naturalWidth: number; naturalHeight: number; fit: "cover" | "contain" }, page: Bounds): Crop | null {
  const { naturalWidth, naturalHeight, fit } = picture;
  const drawn = coverRect(box, naturalWidth, naturalHeight, fit);
  const seen: Bounds = { x1: Math.max(drawn.x, box.x), y1: Math.max(drawn.y, box.y), x2: Math.min(drawn.x + drawn.w, box.x + box.w), y2: Math.min(drawn.y + drawn.h, box.y + box.h) };
  if (!box.rotation) {
    seen.x1 = Math.max(seen.x1, page.x1);
    seen.y1 = Math.max(seen.y1, page.y1);
    seen.x2 = Math.min(seen.x2, page.x2);
    seen.y2 = Math.min(seen.y2, page.y2);
  }
  if (seen.x2 <= seen.x1 || seen.y2 <= seen.y1) return null;
  const scale = naturalWidth / drawn.w;
  // Whole pixels, and one more on each side, so that no edge shows.
  const x = Math.max(0, Math.floor((seen.x1 - drawn.x) * scale) - 1);
  const y = Math.max(0, Math.floor((seen.y1 - drawn.y) * scale) - 1);
  const w = Math.min(naturalWidth, Math.ceil((seen.x2 - drawn.x) * scale) + 1) - x;
  const h = Math.min(naturalHeight, Math.ceil((seen.y2 - drawn.y) * scale) + 1) - y;
  return w * h < naturalWidth * naturalHeight * 0.985 ? { x, y, w, h } : null;
}

import type { ImageElement } from "./types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function rotatePoint(p: Point, c: Point, degrees: number): Point {
  if (!degrees) return p;
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export function centerOf(b: Box): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function cornersOf(b: Box): Point[] {
  const c = centerOf(b);
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ].map((p) => rotatePoint(p, c, b.rotation));
}

/** The axis-aligned bounds of a (possibly rotated) box. */
export function boundsOf(b: Box): Bounds {
  const pts = cornersOf(b);
  return {
    x1: Math.min(...pts.map((p) => p.x)),
    y1: Math.min(...pts.map((p) => p.y)),
    x2: Math.max(...pts.map((p) => p.x)),
    y2: Math.max(...pts.map((p) => p.y)),
  };
}

export function unionBounds(list: Bounds[]): Bounds | null {
  if (list.length === 0) return null;
  return {
    x1: Math.min(...list.map((b) => b.x1)),
    y1: Math.min(...list.map((b) => b.y1)),
    x2: Math.max(...list.map((b) => b.x2)),
    y2: Math.max(...list.map((b) => b.y2)),
  };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

export function normalizeAngle(degrees: number): number {
  let a = degrees % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return Math.round(a * 10) / 10;
}

export interface SnapResult {
  /** How far to shift to land on the snap line (0 when nothing is close). */
  offset: number;
  /** The line snapped to, for drawing a guide. */
  line: number | null;
}

/** Finds the closest target within `threshold` of any of the moving positions. */
export function snapAxis(moving: number[], targets: number[], threshold: number): SnapResult {
  let best: SnapResult = { offset: 0, line: null };
  let bestDistance = threshold;
  for (const m of moving) {
    for (const t of targets) {
      const d = Math.abs(t - m);
      if (d < bestDistance) {
        bestDistance = d;
        best = { offset: t - m, line: t };
      }
    }
  }
  return best;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** The two ends of a CSS-style linear gradient line across a box (0° points up, 90° right). */
export function gradientLine(width: number, height: number, angle: number) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  return { x1: width / 2 - dx * half, y1: height / 2 - dy * half, x2: width / 2 + dx * half, y2: height / 2 + dy * half };
}

/** Where a "cover" image lands when it fills a box: the drawn rectangle, which overflows the box. */
export function coverRect(box: { x: number; y: number; w: number; h: number }, naturalWidth: number, naturalHeight: number, fit: "cover" | "contain") {
  const scale = fit === "cover" ? Math.max(box.w / naturalWidth, box.h / naturalHeight) : Math.min(box.w / naturalWidth, box.h / naturalHeight);
  const w = naturalWidth * scale;
  const h = naturalHeight * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** Corner radius of an image mask in points. */
export function imageRadius(el: Pick<ImageElement, "w" | "h" | "radius">): number {
  return (Math.min(el.w, el.h) / 2) * Math.min(1, Math.max(0, el.radius));
}

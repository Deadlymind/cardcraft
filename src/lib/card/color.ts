/** Colour helpers: hex parsing, OKLCH conversion and the brand colour swap. */

export const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Normalises "#abc", "abc" or "#AABBCC" to "#aabbcc"; returns null when it is not a hex colour. */
export function normalizeHex(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (s.startsWith("#")) s = s.slice(1);
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/.test(s) ? `#${s}` : null;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? "#000000";
  return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const part = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function oklchToLinearRgb({ l: L, c, h }: Oklch): [number, number, number] {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Converts to hex, lowering chroma until the colour fits in sRGB. */
export function oklchToHex(color: Oklch): string {
  let c = Math.max(0, color.c);
  const l = Math.min(1, Math.max(0, color.l));
  for (let i = 0; i < 24; i++) {
    const rgb = oklchToLinearRgb({ l, c, h: color.h });
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return rgbToHex(toGamma(Math.max(0, rgb[0])), toGamma(Math.max(0, rgb[1])), toGamma(Math.max(0, rgb[2])));
    c *= 0.92;
  }
  const rgb = oklchToLinearRgb({ l, c: 0, h: 0 });
  return rgbToHex(toGamma(Math.max(0, rgb[0])), toGamma(Math.max(0, rgb[1])), toGamma(Math.max(0, rgb[2])));
}

/** Black or white, whichever reads better on the given colour. */
export function readableOn(hex: string): string {
  return hexToOklch(hex).l > 0.66 ? "#111111" : "#ffffff";
}

const hueDistance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * Builds the mapping used by the brand colour swap. The old brand colour becomes the new one
 * exactly. Tints and shades of the old brand (colours with a similar hue) follow it, keeping
 * their own lightness and relative saturation. Neutrals and unrelated colours are untouched.
 */
export function brandMapper(from: string, to: string): (color: string) => string {
  const source = normalizeHex(from) ?? "#000000";
  const target = normalizeHex(to) ?? "#000000";
  const a = hexToOklch(source);
  const b = hexToOklch(target);
  const cache = new Map<string, string>();
  return (color: string) => {
    const hex = normalizeHex(color);
    if (!hex) return color;
    if (hex === source) return target;
    const hit = cache.get(hex);
    if (hit) return hit;
    const c = hexToOklch(hex);
    let out = hex;
    if (a.c > 0.04 && c.c > 0.03 && hueDistance(c.h, a.h) < 28) {
      out = oklchToHex({ l: c.l, c: Math.min(0.37, b.c * (c.c / a.c)), h: (b.h + (c.h - a.h) + 360) % 360 });
    }
    cache.set(hex, out);
    return out;
  };
}

/** A colour on the way from one to another. */
export function mixHex(from: string, to: string, part: number): string {
  const [a, b] = [hexToRgb(from), hexToRgb(to)];
  const [r, g, blue] = a.map((value, i) => value + (b[i] - value) * part);
  return rgbToHex(r, g, blue);
}

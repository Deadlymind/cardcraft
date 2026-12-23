import { cardFontStack, cssFamily } from "./fonts";
import type { Design } from "./types";
import { faceOf } from "./faces";
import { isRendered, resolveText, textDirection, type Measure } from "./text";

/**
 * Text measuring in the browser. Widths come from a hidden SVG <text> element with the same
 * kerning and ligature settings as the card renderer, so line breaks match what is drawn.
 */

const BASE = 100;
const cache = new Map<string, number>();
const listeners = new Set<() => void>();
let node: SVGTextElement | null = null;
let version = 0;
let hooked = false;

function splitKey(key: string): { id: string; weight: number } {
  const i = key.lastIndexOf("-");
  return { id: key.slice(0, i), weight: Number(key.slice(i + 1)) };
}

function fontSpec(key: string): string {
  const { id, weight } = splitKey(key);
  return `${weight} ${BASE}px "${cssFamily(id)}"`;
}

function bump() {
  cache.clear();
  version += 1;
  for (const l of listeners) l();
}

function hook() {
  if (hooked || typeof document === "undefined" || !document.fonts) return;
  hooked = true;
  document.fonts.addEventListener("loadingdone", bump);
}

function ensureNode(): SVGTextElement {
  if (node && node.isConnected) return node;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none";
  node = document.createElementNS("http://www.w3.org/2000/svg", "text");
  node.style.cssText = "font-variant-ligatures:none;white-space:pre";
  svg.appendChild(node);
  document.body.appendChild(svg);
  return node;
}

export const browserMeasure: Measure = (text, key, size, kern) => {
  if (!text) return 0;
  hook();
  const id = `${key}|${kern ? 1 : 0}|${text}`;
  let width = cache.get(id);
  if (width === undefined) {
    const { id: family, weight } = splitKey(key);
    const el = ensureNode();
    el.setAttribute("font-family", cardFontStack(family));
    el.setAttribute("direction", textDirection(text));
    el.setAttribute("font-weight", String(weight));
    el.setAttribute("font-size", String(BASE));
    el.style.fontKerning = kern ? "normal" : "none";
    el.textContent = text;
    width = el.getComputedTextLength();
    // Only remember widths measured with the real font; a fallback font would give wrong breaks.
    if (document.fonts?.check(fontSpec(key))) cache.set(id, width);
  }
  return (width * size) / BASE;
};

export function subscribeFonts(listener: () => void): () => void {
  hook();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function fontsVersion(): number {
  return version;
}

/** Loads the given font files and resolves when they can be measured and drawn. */
export async function ensureFonts(keys: string[]): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  hook();
  const missing = keys.filter((k) => !document.fonts.check(fontSpec(k)));
  if (missing.length === 0) return;
  await Promise.all(missing.map((k) => document.fonts.load(fontSpec(k)).catch(() => [])));
  bump();
}

/** Every font file that the words of a design need, on both sides. `kerned` asks only for those that set letter pairs. */
export function usedFontKeys(design: Design, kerned = false): string[] {
  const keys = new Set<string>();
  for (const el of [...design.front.elements, ...design.back.elements]) {
    if (el.type === "text" && isRendered(el, design.details) && (!kerned || el.kern)) keys.add(faceOf(el, resolveText(el, design.details)).key);
  }
  return [...keys];
}

export function artworkText(design: Design): string {
  return [...design.front.elements, ...design.back.elements]
    .map((el) => el.type === "text" && isRendered(el, design.details) ? resolveText(el, design.details) : "")
    .join("");
}

/** Loads what these cards need: their own fonts, and the letters of other scripts that those lack. */
export async function ensureArtworkFonts(designs: readonly Design[], keys: string[]): Promise<void> {
  await ensureFonts(keys);
  if (typeof document === "undefined" || !document.fonts) return;
  const content = designs.map(artworkText).join("");
  const font = '400 100px "Loadout Script"';
  if (content && !document.fonts.check(font, content)) {
    await document.fonts.load(font, content);
    bump();
  }
}

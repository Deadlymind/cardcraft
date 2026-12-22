import { readFileSync } from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import type { Measure } from "../text";

/** Text widths from the font files themselves, for tests that run without a browser. */

interface Font {
  unitsPerEm: number;
  layout(text: string, features: Record<string, boolean>): { advanceWidth: number };
}
const kit = fontkit as unknown as { create(bytes: Uint8Array): Font };
const fonts = new Map<string, Font>();

export const fontFile = (key: string): Uint8Array => new Uint8Array(readFileSync(`public/fonts/${key}.ttf`));

export const measure: Measure = (text, key, size, kern = false) => {
  let font = fonts.get(key);
  if (!font) {
    font = kit.create(fontFile(key));
    fonts.set(key, font);
  }
  return (font.layout(text, { liga: false, clig: false, calt: false, kern }).advanceWidth * size) / font.unitsPerEm;
};

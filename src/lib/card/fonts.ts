import metrics from "./font-metrics.json";

export interface FontFamily {
  id: string;
  name: string;
  category: "Sans" | "Serif" | "Display" | "Mono" | "Script";
  weights: number[];
}

/** The bundled card fonts. Each weight is one TTF file in /public/fonts, named `<id>-<weight>.ttf`. */
export const FONTS: FontFamily[] = [
  { id: "dm-sans", name: "DM Sans", category: "Sans", weights: [400, 500, 700] },
  { id: "outfit", name: "Outfit", category: "Sans", weights: [300, 400, 600, 800] },
  { id: "space-grotesk", name: "Space Grotesk", category: "Sans", weights: [400, 500, 700] },
  { id: "manrope", name: "Manrope", category: "Sans", weights: [400, 600, 800] },
  { id: "playfair-display", name: "Playfair Display", category: "Serif", weights: [400, 700] },
  { id: "lora", name: "Lora", category: "Serif", weights: [400, 700] },
  { id: "libre-baskerville", name: "Libre Baskerville", category: "Serif", weights: [400, 700] },
  { id: "dm-serif-display", name: "DM Serif Display", category: "Display", weights: [400] },
  { id: "bebas-neue", name: "Bebas Neue", category: "Display", weights: [400] },
  { id: "oswald", name: "Oswald", category: "Display", weights: [400, 600] },
  { id: "space-mono", name: "Space Mono", category: "Mono", weights: [400, 700] },
  { id: "caveat", name: "Caveat", category: "Script", weights: [400, 700] },
];

export const DEFAULT_FONT = "dm-sans";

export const WEIGHT_NAMES: Record<number, string> = {
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "Semibold",
  700: "Bold",
  800: "Extra bold",
};

export function fontFamily(id: string): FontFamily {
  return FONTS.find((f) => f.id === id) ?? FONTS[0];
}

/** The closest weight the family actually ships. */
export function nearestWeight(id: string, weight: number): number {
  const family = fontFamily(id);
  return family.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), family.weights[0]);
}

/** Identifies one font file, for example "dm-sans-500". */
export function fontKey(id: string, weight: number): string {
  const family = fontFamily(id);
  return `${family.id}-${nearestWeight(family.id, weight)}`;
}

export function fontUrl(key: string): string {
  return `/fonts/${key}.ttf`;
}

/** The CSS family name the bundled font is registered under. Prefixed so an installed copy is never used instead. */
export function cssFamily(id: string): string {
  return `cc-${fontFamily(id).id}`;
}

/** Match the editor, standalone SVG and browser-shaped PDF fallback. */
export function cardFontStack(id: string): string {
  return `"${cssFamily(id)}", "Loadout Script", system-ui, sans-serif`;
}

export interface FontMetrics {
  ascent: number;
  descent: number;
  capHeight: number;
}

const table = metrics as Record<string, FontMetrics>;

/** Vertical metrics as fractions of the font size. */
export function fontMetrics(key: string): FontMetrics {
  return table[key] ?? { ascent: 0.95, descent: 0.25, capHeight: 0.7 };
}

/** `@font-face` rules for the bundled fonts. `source` can swap the file URL for a data URL. */
export function fontFaceCss(keys?: string[], source: (key: string) => string = fontUrl): string {
  const rules: string[] = [];
  for (const family of FONTS) {
    for (const weight of family.weights) {
      const key = `${family.id}-${weight}`;
      if (keys && !keys.includes(key)) continue;
      rules.push(
        `@font-face{font-family:"${cssFamily(family.id)}";font-style:normal;font-weight:${weight};font-display:swap;src:url("${source(key)}") format("truetype")}`,
      );
    }
  }
  return rules.join("\n");
}

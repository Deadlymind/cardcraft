import { locale, rtl } from "@/i18n";

export const PT_PER_INCH = 72;
export const PT_PER_MM = 72 / 25.4;

export type Unit = "mm" | "in";

export const mm = (value: number) => value * PT_PER_MM;
export const inch = (value: number) => value * PT_PER_INCH;

export function fromPt(points: number, unit: Unit): number {
  return unit === "mm" ? points / PT_PER_MM : points / PT_PER_INCH;
}

export function toPt(value: number, unit: Unit): number {
  return unit === "mm" ? value * PT_PER_MM : value * PT_PER_INCH;
}

/** A length for display, for example "85 mm" or "3.5 in". */
export function formatLength(points: number, unit: Unit, withUnit = true): string {
  const value = fromPt(points, unit);
  const text = unit === "mm" ? String(+value.toFixed(1)) : String(+value.toFixed(3));
  if (locale() !== "en") {
    return new Intl.NumberFormat(locale(), {
      ...(withUnit ? { style: "unit", unit: unit === "mm" ? "millimeter" : "inch" } : {}),
      maximumFractionDigits: 3,
    }).format(Number(text));
  }
  return withUnit ? `${text} ${unit}` : text;
}

export interface SizePreset {
  id: string;
  name: string;
  /** Landscape trim size in points. */
  width: number;
  height: number;
  note: string;
  unit: Unit;
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: "us", name: "US / Canada", width: inch(3.5), height: inch(2), note: "3.5 × 2 in", unit: "in" },
  { id: "eu", name: "Europe", width: mm(85), height: mm(55), note: "85 × 55 mm", unit: "mm" },
  { id: "iso", name: "ISO credit card", width: mm(85.6), height: mm(53.98), note: "85.6 × 53.98 mm", unit: "mm" },
  { id: "square", name: "Square", width: inch(2.5), height: inch(2.5), note: "2.5 × 2.5 in", unit: "in" },
];

export const CUSTOM_SIZE_LIMITS = { min: mm(25), max: mm(210) };
export const DEFAULT_BLEED = mm(3);
export const DEFAULT_SAFE = mm(3);
export const MAX_BLEED = mm(6);
export const MAX_SAFE = mm(10);

export function sizeLabel(width: number, height: number, unit: Unit): string {
  const size = `${formatLength(width, unit, false)} × ${formatLength(height, unit)}`;
  return rtl() ? `\u2066${size}\u2069` : size;
}

export interface Paper {
  id: "a4" | "letter";
  name: string;
  width: number;
  height: number;
}

export const PAPERS: Paper[] = [
  { id: "a4", name: "A4 (210 × 297 mm)", width: mm(210), height: mm(297) },
  { id: "letter", name: "US Letter (8.5 × 11 in)", width: inch(8.5), height: inch(11) },
];

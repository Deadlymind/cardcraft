import { locale } from "@/i18n";
import { fontKey, fontMetrics } from "./fonts";
import type { CardElement, Details, TextElement } from "./types";

/** Smaller than this, a line breaks after all: nobody could read it. */
const SMALLEST_FIT = 3;

/** Artwork has physical left/right edges, independent of the interface direction. */
export function textDirection(text: string): "ltr" | "rtl" {
  return /^[^\p{Letter}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(text) ? "rtl" : "ltr";
}

function letterSpacing(el: TextElement, text: string): number {
  // Tracking breaks joining forms and combining marks in these scripts.
  return /[\u0600-\u09ff]/u.test(text) ? 0 : el.spacing * el.size;
}

/** Returns the advance width of `text` in points at `size`, without letter spacing. */
export type Measure = (text: string, key: string, size: number, kern?: boolean) => number;

/** "Mira Okafor" becomes "MO", "Ana Ruiz-Vega" becomes "AR", "Whitcombe & Rowe" becomes "W&R", "Coca-Cola" becomes "CC". */
export function initialsOf(text: string): string {
  const partners = /\S\s*&\s*\S/.test(text);
  const cut = (signs: RegExp) => (partners ? text : text.split(",")[0]).split(signs).filter((word) => /[\p{Letter}\p{Number}]/u.test(word));
  // Without partners, what follows a comma is a title: "Jane Doe, CPA". A double name counts once, unless it stands alone.
  const whole = cut(/[\s,&+/.]+/);
  const words = whole.length > 1 ? whole : cut(/[\s,&+/.-]+/);
  const picked = words.length > 2 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => (Array.from(word).find((sign) => /[\p{Letter}\p{Number}]/u.test(sign)) ?? "").toLocaleUpperCase()).join(partners ? "&" : "");
}

/** The string a text element shows: its linked detail or its own text, upper-cased when asked. */
export function resolveText(el: TextElement, details: Details): string {
  const raw = el.initials ? initialsOf(details[el.initials] ?? "") : el.field ? (details[el.field] ?? "") : el.text;
  if (!el.upper) return raw;
  return el.sampleText ? raw.toLocaleUpperCase(locale()) : raw.toUpperCase();
}

/** Elements linked to an empty detail are skipped everywhere, as are hidden ones. */
export function isRendered(el: CardElement, details: Details): boolean {
  if (el.hidden) return false;
  if ((el.type === "text" || el.type === "icon") && el.field && !(details[el.field] ?? "").trim()) return false;
  if (el.type === "text" && el.initials) return initialsOf(details[el.initials] ?? "") !== "";
  if (el.type === "text" && !el.field && !el.text) return false;
  return true;
}

export interface TextLayout {
  lines: string[];
  /** The size the lines are drawn in. Smaller than asked for when a long line had to fit. */
  size: number;
  /** Distance between baselines, in points. */
  lineHeight: number;
  height: number;
  /** From the top of the box to the first baseline. */
  firstBaseline: number;
  /** Letter spacing in points. */
  spacing: number;
  key: string;
}

/** Width of one laid-out line including the spacing between (not after) its characters. */
export function lineWidth(line: string, el: TextElement, measure: Measure, size = el.size): number {
  const count = Array.from(line).length;
  return measure(line, fontKey(el.font, el.weight), size, el.kern) + (Math.max(0, count - 1) * letterSpacing(el, line) * size) / el.size;
}

/** The size at which the longest line of a fitting text is as wide as its box. */
function fittedSize(el: TextElement, content: string, measure: Measure): number {
  const widest = Math.max(...content.split("\n").map((line) => lineWidth(line, el, measure)));
  if (widest <= el.w + 0.05) return el.size;
  return Math.max(Math.min(SMALLEST_FIT, el.size), Math.floor(((el.size * el.w) / widest) * 100) / 100);
}

/**
 * Breaks the text into lines. Explicit line breaks are always kept. When a measuring function is
 * available, lines longer than the box are wrapped at spaces; without one (server rendering)
 * the text is left unwrapped.
 */
export function layoutText(el: TextElement, content: string, measure?: Measure | null): TextLayout {
  const key = fontKey(el.font, el.weight);
  const metrics = fontMetrics(key);
  const size = el.fit && measure ? fittedSize(el, content, measure) : el.size;
  const lines: string[] = [];
  for (const paragraph of content.split("\n")) {
    if (!measure || lineWidth(paragraph, el, measure, size) <= el.w + 0.05) {
      lines.push(paragraph);
      continue;
    }
    let current = "";
    for (const word of paragraph.split(" ")) {
      const trial = current ? `${current} ${word}` : word;
      if (current && lineWidth(trial, el, measure, size) > el.w + 0.05) {
        lines.push(current);
        current = word;
      } else {
        current = trial;
      }
    }
    lines.push(current);
  }
  // The baseline stays where the full size puts it, so a long name does not hop up from the line below.
  const lineHeight = el.size * el.lineHeight;
  const content_ = (metrics.ascent + metrics.descent) * el.size;
  return {
    lines,
    size,
    lineHeight,
    height: Math.max(1, lines.length) * lineHeight,
    firstBaseline: (lineHeight - content_) / 2 + metrics.ascent * el.size,
    spacing: (letterSpacing(el, content) * size) / el.size,
    key,
  };
}

export interface LayoutContext {
  details: Details;
  measure?: Measure | null;
}

/** The height of any element; text height comes from its layout. */
export function elementHeight(el: CardElement, ctx: LayoutContext): number {
  if (el.type !== "text") return el.h;
  return layoutText(el, resolveText(el, ctx.details), ctx.measure).height;
}

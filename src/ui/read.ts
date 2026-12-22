import { toPt, type Unit } from "@/lib/card/sizes";

/** Reads what people type: "3,5", "٣٫٥", "3 1/2", "85 mm", "3.5 in". */

/** The digits of other scripts count from a zero of their own. */
const zeros = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10];
const latin = (text: string): string =>
  text
    .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\uff10-\uff19]/g, (digit) => {
      const code = digit.charCodeAt(0);
      return String(code - zeros.findLast((zero) => zero <= code)!);
    })
    .replace(/[\u066b،]/g, ".")
    .replace(/[\u2212\u2013]/g, "-")
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, "");

export function readNumber(text: string): number | undefined {
  const plain = latin(text).trim().replace(/\s*(%|°|px|pt)$/i, "").replace(",", ".");
  const parts = /^([+-]?)(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(plain);
  if (parts) {
    const [, sign, whole, top, below] = parts;
    if (!Number(below)) return undefined;
    return (sign === "-" ? -1 : 1) * (Number(whole ?? 0) + Number(top) / Number(below));
  }
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : undefined;
}

/** A length in points. Without a unit of its own it counts in the unit of the field. */
export function readLength(text: string, unit: Unit): number | undefined {
  const [, number, own] = /^(.*?)\s*(mm|cm|in|inch|inches|zoll|pouces|"|″|”|pt)?$/i.exec(latin(text).trim()) ?? [];
  const value = number === undefined ? undefined : readNumber(number);
  if (value === undefined) return undefined;
  const named = own?.toLowerCase();
  if (named === "mm") return toPt(value, "mm");
  if (named === "cm") return toPt(value * 10, "mm");
  if (named === "pt") return value;
  return toPt(value, named ? "in" : unit);
}

/** "#1D5A4B", "1d5a4b", "rgb(29, 90, 75)". Three digits only count when somebody is done typing. */
export function readColor(text: string, done = false): string | undefined {
  const plain = text.trim().toLowerCase();
  const [, hex] = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/.exec(plain) ?? [];
  if (hex?.length === 6) return `#${hex}`;
  if (hex && done) return `#${[...hex].map((digit) => digit + digit).join("")}`;
  const parts = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/.exec(plain)?.slice(1, 4).map(Number);
  if (parts?.every((part) => part <= 255)) return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
  return undefined;
}


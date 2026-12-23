import { locale } from "@/i18n";
import type { FieldKey } from "./types";

/** Signs nobody sees: a place where a word may break, a joint without a width. */
const unseen = /[\u00ad\u200b\u2060\ufeff]/g;
/** Signs that only say in which direction to read. The contacts of Windows put them around every phone number. */
const turns = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const rightToLeft = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
/** Numbers and addresses that a machine reads. */
const forMachines: readonly FieldKey[] = ["phone", "email", "website", "linkedin", "instagram", "social"];

/**
 * Text as it belongs on a card and into its code. What comes along unseen when somebody copies from a web page, a
 * PDF or an address book goes, and a letter with a separate accent becomes one letter, as every typeface has it.
 */
export function tidy(text: string, field?: FieldKey): string {
  const clean = text.replace(/\r\n?|[\u000b\u2028\u2029]/g, "\n").replace(unseen, "").normalize("NFC");
  return (field && forMachines.includes(field)) || !rightToLeft.test(clean) ? clean.replace(turns, "") : clean;
}

const dotted = /[ğĞıİ]/;
/**
 * The language that decides how a text looks in capitals: in Turkish an i keeps its dot, and in Greek the accents go.
 * The letters say which one it is, and not the device. `around` is what else stands on the card.
 */
export function capitalsOf(text: string, around: readonly string[] = []): "tr" | "el" | "en" {
  // Turkish words have no q, w or x.
  if (dotted.test(text) || (!/[qwx]/i.test(text) && (locale() === "tr" || around.some((one) => dotted.test(one))))) return "tr";
  return /\p{Script=Greek}/u.test(text) ? "el" : "en";
}

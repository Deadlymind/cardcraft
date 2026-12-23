import { locale, t } from "@/i18n";
import type { Design, Side } from "./types";

const cardMessages = new Set([
  "Could not read the file", "Could not open that image", "The browser could not open this image",
  "That image is larger than 100 MB", "Canvas is not available in this browser", "Could not render the card",
  "Could not rasterise the card", "Could not encode the PNG", "Could not load the font",
  "This card is too large for the chosen paper",
]);

export function cardError(error: unknown, fallback: string): string {
  if (error instanceof Error && cardMessages.has(error.message)) return t(error.message);
  return t(fallback);
}

/** A read-only view. Undo, autosave and all edits continue to use the source design. */
export function displayDesign(source: Design, lang = locale()): Design {
  if (lang === "en") return source;
  const base = source.sampleCopy?.base ?? source.name;
  let name = source.sampleName ? t(base) : base;
  for (let n = source.sampleCopy?.count ?? 0; n > 0; n--) {
    name = t("{name} copy", { name }).slice(0, 80);
  }
  const details = { ...source.details };
  for (const key of source.sampleFields ?? []) {
    // Keep fictional identities, postal addresses, contact handles and URLs literal.
    if ((key === "title" || key === "tagline") && details[key]) details[key] = t(details[key]);
  }
  const side = (value: Side): Side => ({
    ...value,
    elements: value.elements.map((el) => {
      if (el.sampleLabel && el.label) el = { ...el, label: t(el.label) };
      if (el.type === "text" && el.sampleText) return { ...el, text: t(el.text) };
      if (el.type === "text" && el.field === "title" && source.sampleFields?.includes(el.field)) {
        return { ...el, sampleText: true };
      }
      return el;
    }),
  });
  return {
    ...source,
    name,
    details,
    front: side(source.front),
    back: side(source.back),
  };
}

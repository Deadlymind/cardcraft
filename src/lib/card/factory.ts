import { readableOn } from "./color";
import type { LoadedImage } from "./image";
import { uid, type CardElement, type Design, type FieldKey, type SideKey } from "./types";

/** A colour that reads on the side's background: dark on light stock, white on dark. */
export function inkFor(design: Design, side: SideKey): string {
  const bg = design[side].background;
  if (bg.type === "color") return readableOn(bg.color) === "#ffffff" ? "#ffffff" : "#16161a";
  if (bg.type === "gradient") return readableOn(bg.from) === "#ffffff" ? "#ffffff" : "#16161a";
  return bg.tintOpacity > 0.3 ? "#ffffff" : "#16161a";
}

const base = (design: Design, w: number, h: number) => ({
  id: uid(),
  x: Math.round((design.width - w) / 2),
  y: Math.round((design.height - h) / 2),
  w,
  h,
  rotation: 0,
  opacity: 1,
});

/** The font the design already uses most, so new text matches. */
function mainFont(design: Design, side: SideKey): string {
  const counts = new Map<string, number>();
  for (const el of [...design[side].elements, ...design.front.elements, ...design.back.elements]) {
    if (el.type === "text") counts.set(el.font, (counts.get(el.font) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "dm-sans";
}

/** The initials of the name, for a monogram that follows whoever the card belongs to. */
export function newInitials(design: Design, side: SideKey): CardElement {
  return {
    ...base(design, 60, 30),
    type: "text",
    text: "",
    initials: design.details.name.trim() || !design.details.company.trim() ? "name" : "company",
    font: mainFont(design, side),
    weight: 700,
    size: 24,
    color: design.brand,
    spacing: 0,
    lineHeight: 1.2,
    align: "center",
    kern: true,
    fit: true,
  };
}

export function newText(design: Design, side: SideKey, kind: "heading" | "body", field?: FieldKey): CardElement {
  const heading = kind === "heading";
  const w = Math.min(design.width - 24, heading ? 150 : 120);
  return {
    ...base(design, w, 12),
    type: "text",
    text: field ? "" : heading ? "Heading" : "Your text here",
    sampleText: !field || undefined,
    field,
    font: mainFont(design, side),
    weight: heading ? 700 : 400,
    size: heading ? 14 : 7.5,
    color: inkFor(design, side),
    spacing: 0,
    lineHeight: heading ? 1.2 : 1.3,
    align: "left",
    kern: true,
    // A detail differs from person to person, so its line gets smaller before it breaks.
    fit: field && field !== "address" && field !== "tagline" ? true : undefined,
  };
}

export function newShape(design: Design, shape: "rect" | "ellipse" | "line"): CardElement {
  if (shape === "line") return { ...base(design, 60, 1), type: "shape", shape, fill: design.brand, stroke: "", strokeWidth: 0, radius: 0 };
  const size = shape === "rect" ? { w: 60, h: 36 } : { w: 44, h: 44 };
  return { ...base(design, size.w, size.h), type: "shape", shape, fill: design.brand, stroke: "", strokeWidth: 0, radius: 0 };
}

export function newImage(design: Design, image: LoadedImage): CardElement {
  const max = Math.min(design.width, design.height) * 0.55;
  const scale = Math.min(max / image.naturalWidth, max / image.naturalHeight);
  // At least 1 pt each way: a very thin picture used to become a box of height 0 that nothing could select.
  const w = Math.max(1, Math.round(image.naturalWidth * scale));
  const h = Math.max(1, Math.round(image.naturalHeight * scale));
  return { ...base(design, w, h), type: "image", ...image, fit: "contain", radius: 0 };
}

export function newIcon(design: Design, side: SideKey, icon: string): CardElement {
  return { ...base(design, 10, 10), type: "icon", icon, color: inkFor(design, side) === "#ffffff" ? "#ffffff" : design.brand, stroke: 2 };
}

export function newQr(design: Design, mode: "vcard" | "url"): CardElement {
  const size = Math.round(Math.min(design.width, design.height) * 0.42);
  return { ...base(design, size, size), type: "qr", mode, value: "", color: "#111111", background: "#ffffff", ecc: "M", quiet: true };
}

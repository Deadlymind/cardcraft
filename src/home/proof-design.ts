import { Builder, plain } from "@/lib/card/templates/builder";
import { DEFAULT_BLEED, DEFAULT_SAFE, mm } from "@/lib/card/sizes";
import { EMPTY_DETAILS, type Design } from "@/lib/card/types";

/** A card with five mistakes in it, for the print check to find. */
export function proofDesign(): Design {
  const red = "#c8392b";
  const ink = "#1c2326";
  const width = mm(85);
  const height = mm(55);
  const f = new Builder("f")
    // It ends where the card is cut.
    .rect(0, 0, 88, height, red, { label: "Red field" })
    .initials(8, 50, 72, "company", { font: "dm-serif-display", size: 34, color: "#ffffff", align: "center", lineHeight: 1.2 })
    .field(104, 22, 118, "name", { font: "dm-serif-display", size: 17, color: ink, lineHeight: 1.1 })
    .field(104, 42, 118, "title", { size: 8, color: ink })
    // Pale letters on white.
    .field(104, 60, 118, "tagline", { size: 7, color: "#c3c9cc" })
    // Smaller than ink can hold. The line above takes two lines in some languages.
    .text(104, 82, 78, { text: "Tue to Sat, 8 to 18", size: 3.8, color: ink, sampleText: true })
    // Too close to the knife.
    .field(104, 143.5, 70, "phone", { size: 7, color: ink })
    // Too many squares for its size.
    .qr(194, 100, 34, { color: ink, background: "", quiet: false, ecc: "M", label: "QR code" });
  return {
    id: "proof",
    name: "Proof",
    template: "minimal",
    sizeId: "eu",
    width,
    height,
    bleed: DEFAULT_BLEED,
    safe: DEFAULT_SAFE,
    brand: red,
    details: {
      ...EMPTY_DETAILS,
      name: "Wren Adebayo",
      title: "Florist",
      company: "Fern & Fold",
      phone: "+1 (555) 010-0171",
      email: "wren@fernandfold.example",
      website: "fernandfold.example",
      tagline: "Flowers that apologise for you.",
    },
    // Said in the language of the page.
    sampleFields: ["title", "tagline"],
    front: { background: plain("#ffffff"), elements: f.elements },
    back: { background: plain(red), elements: [] },
    updatedAt: 0,
  };
}

import { DEFAULT_BLEED, DEFAULT_SAFE, SIZE_PRESETS, inch } from "./sizes";
import { resizeDesign } from "./ops";
import {
  EMPTY_DETAILS,
  FIELD_KEYS,
  uid,
  type Background,
  type CardElement,
  type Design,
  type Details,
  type FieldKey,
  type IconElement,
  type ImageElement,
  type QrElement,
  type ShapeElement,
  type Side,
  type TextElement,
} from "./types";

/**
 * The starter designs. Each is drawn for a 3.5 × 2 inch card (252 × 144 pt; the vertical one for
 * 144 × 252 pt) and fitted to other sizes by `resizeDesign`. Shapes that touch an edge run 18 pt
 * past it so they cover the bleed. All names, numbers and addresses are made up.
 */

const W = inch(3.5);
const H = inch(2);
/** How far edge-to-edge artwork extends past the trim line. */
const B = 18;

export const SAMPLE_PHOTO = { src: "/samples/photo.jpg", naturalWidth: 1200, naturalHeight: 1200 };

type TextProps = Partial<Omit<TextElement, "type" | "id" | "x" | "y" | "w">>;

class Builder {
  private n = 0;
  readonly elements: CardElement[] = [];
  constructor(private prefix: string) {}

  private id() {
    this.n += 1;
    return `${this.prefix}${this.n}`;
  }

  text(x: number, y: number, w: number, props: TextProps): this {
    const el: TextElement = {
      id: this.id(),
      type: "text",
      x,
      y,
      w,
      h: 10,
      rotation: 0,
      opacity: 1,
      text: "",
      font: "dm-sans",
      weight: 400,
      size: 7,
      color: "#111111",
      spacing: 0,
      lineHeight: 1.25,
      align: "left",
      ...props,
    };
    this.elements.push(el);
    return this;
  }

  field(x: number, y: number, w: number, field: FieldKey, props: TextProps): this {
    return this.text(x, y, w, { ...props, field });
  }

  shape(shape: ShapeElement["shape"], x: number, y: number, w: number, h: number, props: Partial<ShapeElement> = {}): this {
    this.elements.push({ id: this.id(), type: "shape", shape, x, y, w, h, rotation: 0, opacity: 1, fill: "#111111", stroke: "", strokeWidth: 0, radius: 0, ...props });
    return this;
  }

  rect(x: number, y: number, w: number, h: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("rect", x, y, w, h, { fill, ...props });
  }

  ellipse(x: number, y: number, w: number, h: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("ellipse", x, y, w, h, { fill, ...props });
  }

  line(x: number, y: number, w: number, thickness: number, fill: string, props: Partial<ShapeElement> = {}): this {
    return this.shape("line", x, y, w, thickness, { fill, ...props });
  }

  icon(x: number, y: number, size: number, icon: string, color: string, field?: FieldKey, props: Partial<IconElement> = {}): this {
    this.elements.push({ id: this.id(), type: "icon", x, y, w: size, h: size, rotation: 0, opacity: 1, icon, color, stroke: 2, field, ...props });
    return this;
  }

  qr(x: number, y: number, size: number, props: Partial<QrElement> = {}): this {
    this.elements.push({ id: this.id(), type: "qr", x, y, w: size, h: size, rotation: 0, opacity: 1, mode: "vcard", value: "", color: "#111111", background: "#ffffff", ecc: "M", quiet: true, ...props });
    return this;
  }

  image(x: number, y: number, w: number, h: number, props: Partial<ImageElement> = {}): this {
    this.elements.push({ id: this.id(), type: "image", x, y, w, h, rotation: 0, opacity: 1, fit: "cover", radius: 0, ...SAMPLE_PHOTO, ...props });
    return this;
  }

  /** A contact row: a small icon followed by a linked detail. */
  row(x: number, y: number, w: number, icon: string, field: FieldKey, iconColor: string, props: TextProps, iconSize = 8): this {
    const size = props.size ?? 7;
    const lineHeight = (props.lineHeight ?? 1.25) * size;
    this.icon(x, y + (lineHeight - iconSize) / 2, iconSize, icon, iconColor, field);
    return this.field(x + iconSize + 5, y, w - iconSize - 5, field, props);
  }
}

const color = (c: string): Background => ({ type: "color", color: c });

export interface Template {
  id: string;
  name: string;
  description: string;
  brand: string;
  vertical?: boolean;
  details: Details;
  build: () => { front: Side; back: Side };
}

const details = (d: Partial<Details>): Details => ({ ...EMPTY_DETAILS, ...d });

export const TEMPLATES: Template[] = [
  {
    id: "minimal",
    name: "Minimal",
    description: "Quiet type, generous space and one small spot of colour.",
    brand: "#e4572e",
    details: details({
      name: "Mira Okafor",
      title: "Architect",
      company: "Okafor Studio",
      phone: "+1 (555) 010-0142",
      email: "mira@okaforstudio.example",
      website: "okaforstudio.example",
      address: "18 Kiln Lane, Portland, OR",
      tagline: "Quiet buildings for busy lives.",
    }),
    build() {
      const ink = "#16161a";
      const grey = "#6b6b73";
      const f = new Builder("f")
        .ellipse(20, 20, 7, 7, "#e4572e")
        .field(32, 18.6, 180, "company", { size: 7.5, weight: 500, spacing: 0.12, upper: true, color: ink, lineHeight: 1.3 })
        .field(20, 60, 212, "name", { size: 15, weight: 500, color: ink, lineHeight: 1.2 })
        .field(20, 80, 212, "title", { size: 7.5, color: grey })
        .line(20, 98, 24, 0.75, "#e4572e")
        .field(20, 111, 104, "phone", { size: 6.5, color: ink })
        .field(20, 120.5, 104, "email", { size: 6.5, color: ink })
        .field(128, 111, 104, "website", { size: 6.5, color: ink, align: "right" })
        .field(128, 120.5, 104, "address", { size: 6.5, color: grey, align: "right" });
      const b = new Builder("b")
        .ellipse(122.5, 44, 7, 7, "#e4572e")
        .field(26, 60, 200, "company", { size: 11, weight: 500, spacing: 0.3, upper: true, color: "#ffffff", align: "center" })
        .field(26, 80, 200, "tagline", { size: 6.5, color: "#9a9aa3", align: "center" })
        .field(26, 118, 200, "website", { size: 6.5, color: "#9a9aa3", align: "center", spacing: 0.06 });
      return { front: { background: color("#ffffff"), elements: f.elements }, back: { background: color(ink), elements: b.elements } };
    },
  },
  {
    id: "bold",
    name: "Bold",
    description: "Huge condensed type on a block of saturated colour.",
    brand: "#2443ff",
    details: details({
      name: "Jonas Vale",
      title: "Creative Director",
      company: "Northwind Studio",
      phone: "+1 (555) 010-0177",
      email: "jonas@northwind.example",
      website: "northwind.example",
      address: "240 Dock Street, Chicago, IL",
      tagline: "Ideas with a spine.",
      instagram: "@northwind.studio",
    }),
    build() {
      const brand = "#2443ff";
      const sun = "#ffd60a";
      const ink = "#0b0b0f";
      const f = new Builder("f")
        .ellipse(204, -40, 86, 86, sun)
        .field(18, 30, 216, "name", { font: "bebas-neue", size: 46, color: "#ffffff", lineHeight: 0.95, upper: true, spacing: 0.01 })
        .field(19, 77, 200, "title", { font: "space-grotesk", size: 8, weight: 500, spacing: 0.14, upper: true, color: sun })
        .field(19, 117, 110, "company", { font: "space-grotesk", size: 8, weight: 700, color: "#ffffff" })
        .field(133, 117.6, 100, "website", { font: "space-grotesk", size: 7, color: "#ffffff", align: "right" });
      const b = new Builder("b")
        .rect(-B, -B, B + 92, H + B * 2, brand)
        .qr(18, 36, 56, { color: ink, background: "#ffffff" })
        .text(6, 100, 80, { text: "Scan to save", font: "space-grotesk", size: 5.5, weight: 500, spacing: 0.18, upper: true, color: "#ffffff", align: "center" })
        .field(108, 18, 130, "name", { font: "bebas-neue", size: 17, color: ink, upper: true, lineHeight: 1 })
        .row(108, 46, 130, "phone", "phone", brand, { font: "space-grotesk", size: 7, color: ink }, 7.5)
        .row(108, 60, 130, "mail", "email", brand, { font: "space-grotesk", size: 7, color: ink }, 7.5)
        .row(108, 74, 130, "globe", "website", brand, { font: "space-grotesk", size: 7, color: ink }, 7.5)
        .row(108, 88, 130, "pin", "address", brand, { font: "space-grotesk", size: 7, color: ink }, 7.5)
        .field(108, 117, 130, "instagram", { font: "space-grotesk", size: 7, weight: 700, color: brand });
      return { front: { background: color(brand), elements: f.elements }, back: { background: color("#ffffff"), elements: b.elements } };
    },
  },
  {
    id: "classic",
    name: "Classic",
    description: "Centred serif type inside a fine double rule.",
    brand: "#1f4d3a",
    details: details({
      name: "Eleanor Whitcombe",
      title: "Attorney at Law",
      company: "Whitcombe & Rowe",
      phone: "+44 20 7946 0155",
      email: "eleanor@whitcomberowe.example",
      website: "whitcomberowe.example",
      address: "12 Chancery Row, London",
      tagline: "Counsel since 1987.",
    }),
    build() {
      const brand = "#1f4d3a";
      const cream = "#f7f2e7";
      const ink = "#2a2a28";
      const f = new Builder("f")
        .rect(9, 9, 234, 126, "", { stroke: brand, strokeWidth: 0.75 })
        .rect(12, 12, 228, 120, "", { stroke: brand, strokeWidth: 0.25 })
        .field(26, 25, 200, "company", { font: "lora", size: 6.5, spacing: 0.28, upper: true, color: brand, align: "center" })
        .field(26, 46, 200, "name", { font: "playfair-display", size: 17, weight: 700, color: ink, align: "center", lineHeight: 1.2 })
        .field(26, 69, 200, "title", { font: "lora", size: 7.5, color: "#6a675f", align: "center" })
        .line(114, 86, 24, 0.6, brand)
        .field(26, 94, 200, "phone", { font: "lora", size: 6.5, color: ink, align: "center" })
        .field(26, 103.5, 200, "email", { font: "lora", size: 6.5, color: ink, align: "center" })
        .field(26, 113, 200, "website", { font: "lora", size: 6.5, color: ink, align: "center" });
      const b = new Builder("b")
        .rect(9, 9, 234, 126, "", { stroke: cream, strokeWidth: 0.5 })
        .text(26, 36, 200, { text: "W&R", font: "playfair-display", size: 34, weight: 700, color: cream, align: "center", lineHeight: 1.1, label: "Monogram" })
        .field(26, 83, 200, "company", { font: "lora", size: 7, spacing: 0.3, upper: true, color: cream, align: "center" })
        .field(26, 99, 200, "tagline", { font: "lora", size: 6.5, color: "#c9c3a8", align: "center" });
      return { front: { background: color(cream), elements: f.elements }, back: { background: color(brand), elements: b.elements } };
    },
  },
  {
    id: "creative",
    name: "Creative",
    description: "Overlapping shapes, a friendly sans and a handwritten line.",
    brand: "#7c3aed",
    details: details({
      name: "Pia Lindqvist",
      title: "Illustrator",
      company: "Studio Pia",
      phone: "+1 (555) 010-0123",
      email: "hello@studiopia.example",
      website: "studiopia.example",
      tagline: "Drawings that smile back.",
      instagram: "@studio.pia",
    }),
    build() {
      const brand = "#7c3aed";
      const amber = "#fbbf24";
      const pink = "#f472b6";
      const ink = "#1e1b2e";
      const f = new Builder("f")
        .ellipse(-34, -44, 132, 132, brand)
        .ellipse(66, 50, 46, 46, amber)
        .rect(14, 96, 56, 22, pink, { radius: 11, rotation: -16 })
        .ellipse(92, 14, 18, 18, "", { stroke: brand, strokeWidth: 2 })
        .field(126, 30, 114, "name", { font: "outfit", size: 13.5, weight: 800, color: ink, lineHeight: 1.15 })
        .field(126, 47, 114, "title", { font: "outfit", size: 7.5, color: brand, weight: 600 })
        .field(126, 61, 114, "tagline", { font: "caveat", size: 11, weight: 700, color: ink, lineHeight: 1.05 })
        .field(126, 97, 114, "email", { font: "outfit", size: 6.8, color: ink })
        .field(126, 106.5, 114, "website", { font: "outfit", size: 6.8, color: ink })
        .field(126, 116, 114, "instagram", { font: "outfit", size: 6.8, weight: 600, color: brand });
      const b = new Builder("b")
        .ellipse(176, -30, 104, 104, amber)
        .ellipse(-24, 92, 76, 76, pink)
        .ellipse(40, 18, 16, 16, "", { stroke: "#ffffff", strokeWidth: 2 })
        .field(26, 50, 200, "company", { font: "outfit", size: 14, weight: 800, color: "#ffffff", align: "center", lineHeight: 1.15 })
        .field(26, 69, 200, "tagline", { font: "caveat", size: 12, weight: 700, color: "#fde68a", align: "center", lineHeight: 1.1 })
        .field(26, 114, 200, "website", { font: "outfit", size: 7, weight: 600, color: "#ffffff", align: "center" });
      return { front: { background: color("#fdf6ec"), elements: f.elements }, back: { background: color(brand), elements: b.elements } };
    },
  },
  {
    id: "corporate",
    name: "Corporate",
    description: "A colour band with a logo mark and tidy contact rows.",
    brand: "#0f5cc0",
    details: details({
      name: "Daniel Reyes",
      title: "Senior Account Manager",
      company: "Meridian Logistics",
      phone: "+1 (555) 010-0164",
      email: "d.reyes@meridian.example",
      website: "meridian.example",
      address: "900 Harbor Blvd, Long Beach, CA",
      tagline: "On time, every time.",
      linkedin: "in/daniel-reyes",
    }),
    build() {
      const brand = "#0f5cc0";
      const deep = "#0a4494";
      const ink = "#14213d";
      const row = { font: "manrope", size: 7, color: ink };
      const f = new Builder("f")
        .rect(-B, -B, B + 80, H + B * 2, brand)
        .ellipse(26, 30, 28, 28, "", { stroke: "#ffffff", strokeWidth: 2.5, label: "Logo ring" })
        .rect(34.5, 38.5, 11, 11, "#ffffff", { rotation: 45, label: "Logo diamond" })
        .field(5, 70, 70, "company", { font: "manrope", size: 7.5, weight: 800, color: "#ffffff", align: "center", lineHeight: 1.2 })
        .field(8, 96, 64, "tagline", { font: "manrope", size: 5, color: "#ffffff", align: "center", opacity: 0.85, lineHeight: 1.3 })
        .field(94, 20, 146, "name", { font: "manrope", size: 13, weight: 800, color: ink, lineHeight: 1.2 })
        .field(94, 37, 146, "title", { font: "manrope", size: 7, weight: 600, color: brand })
        .line(94, 52, 146, 0.5, "#d5dbe6")
        .row(94, 60, 146, "phone", "phone", brand, row)
        .row(94, 74, 146, "mail", "email", brand, row)
        .row(94, 88, 146, "globe", "website", brand, row)
        .row(94, 102, 146, "pin", "address", brand, row)
        .rect(80, 137, W - 80 + B, 7 + B, deep);
      const b = new Builder("b")
        .ellipse(106, 28, 40, 40, "", { stroke: "#ffffff", strokeWidth: 3, label: "Logo ring" })
        .rect(118.5, 40.5, 15, 15, "#ffffff", { rotation: 45, label: "Logo diamond" })
        .field(26, 80, 200, "company", { font: "manrope", size: 12, weight: 800, color: "#ffffff", align: "center" })
        .field(26, 98, 200, "tagline", { font: "manrope", size: 6.5, color: "#ffffff", align: "center", opacity: 0.85 })
        .field(26, 119, 200, "website", { font: "manrope", size: 7, weight: 600, color: "#ffffff", align: "center" });
      return { front: { background: color("#ffffff"), elements: f.elements }, back: { background: color(brand), elements: b.elements } };
    },
  },
  {
    id: "dark",
    name: "Dark",
    description: "Near-black stock with a warm metallic accent.",
    brand: "#d4a853",
    details: details({
      name: "Kenji Arakawa",
      title: "Sound Designer",
      company: "Low Tide Audio",
      phone: "+1 (555) 010-0118",
      email: "kenji@lowtide.example",
      website: "lowtide.example",
      tagline: "Mixes that breathe.",
    }),
    build() {
      const night = "#0e0e11";
      const gold = "#d4a853";
      const paper = "#f2efe8";
      const dim = "#8d8a84";
      const mono = { font: "space-mono", size: 6.2, color: "#b9b5ad" };
      const f = new Builder("f")
        .rect(20, 24, 1, 96, gold)
        .field(32, 25, 200, "name", { font: "space-grotesk", size: 16, weight: 700, color: paper, lineHeight: 1.2 })
        .field(32, 46, 200, "title", { font: "space-grotesk", size: 7, weight: 500, spacing: 0.2, upper: true, color: gold })
        .field(32, 91, 120, "phone", mono)
        .field(32, 100.5, 120, "email", mono)
        .field(32, 110, 120, "website", mono)
        .field(142, 110, 90, "company", { font: "space-grotesk", size: 6.2, weight: 500, spacing: 0.2, upper: true, color: dim, align: "right" });
      const b = new Builder("b")
        .ellipse(88, 12, 76, 76, "", { stroke: gold, strokeWidth: 1 })
        .qr(103, 27, 46, { color: night, background: paper })
        .field(26, 100, 200, "company", { font: "space-grotesk", size: 8, weight: 700, spacing: 0.25, upper: true, color: gold, align: "center" })
        .field(26, 114, 200, "tagline", { font: "space-grotesk", size: 6, color: dim, align: "center" });
      return { front: { background: color(night), elements: f.elements }, back: { background: color(night), elements: b.elements } };
    },
  },
  {
    id: "photo",
    name: "Photo",
    description: "A picture down one side and across the whole back.",
    brand: "#c8553d",
    details: details({
      name: "Amara Diallo",
      title: "Wedding Photographer",
      company: "Diallo Photo",
      phone: "+1 (555) 010-0191",
      email: "hello@diallophoto.example",
      website: "diallophoto.example",
      tagline: "Honest light, real moments.",
      instagram: "@diallo.photo",
    }),
    build() {
      const brand = "#c8553d";
      const ink = "#231f1c";
      const row = { font: "dm-sans", size: 6.8, color: ink };
      const f = new Builder("f")
        .image(-B, -B, B + 104, H + B * 2)
        .field(120, 28, 120, "name", { font: "dm-serif-display", size: 15, color: ink, lineHeight: 1.2 })
        .field(120, 48, 120, "title", { font: "dm-sans", size: 6.5, weight: 500, spacing: 0.14, upper: true, color: brand })
        .row(120, 74, 120, "phone", "phone", brand, row, 7.5)
        .row(120, 87, 120, "mail", "email", brand, row, 7.5)
        .row(120, 100, 120, "instagram", "instagram", brand, row, 7.5)
        .field(120, 120, 120, "website", { font: "dm-sans", size: 6.8, weight: 700, color: ink });
      const b = new Builder("b")
        .field(26, 44, 200, "company", { font: "dm-serif-display", size: 19, color: "#ffffff", align: "center", lineHeight: 1.2 })
        .line(114, 74, 24, 0.75, "#ffffff")
        .field(26, 83, 200, "tagline", { font: "dm-sans", size: 7.5, color: "#ffffff", align: "center" })
        .field(26, 117, 200, "website", { font: "dm-sans", size: 6.2, weight: 500, spacing: 0.2, upper: true, color: "#ffffff", align: "center" });
      return {
        front: { background: color("#faf7f2"), elements: f.elements },
        back: { background: { type: "image", ...SAMPLE_PHOTO, tint: ink, tintOpacity: 0.5 }, elements: b.elements },
      };
    },
  },
  {
    id: "vertical",
    name: "Vertical",
    description: "A portrait card with a monogram badge and a QR code on the back.",
    brand: "#0d9488",
    vertical: true,
    details: details({
      name: "Noor Haddad",
      title: "Product Designer",
      company: "Fieldnote",
      phone: "+1 (555) 010-0136",
      email: "noor@fieldnote.example",
      website: "fieldnote.example",
      tagline: "Scan to save my contact",
      linkedin: "in/noor-haddad",
    }),
    build() {
      const brand = "#0d9488";
      const light = "#14b8a6";
      const ink = "#0f2a2e";
      const row = { font: "outfit", size: 6.8, color: ink };
      const VW = H;
      const VH = W;
      const f = new Builder("f")
        .rect(-B, -B, VW + B * 2, B + 104, brand)
        .ellipse(72, -34, 120, 120, light)
        .field(14, 15, 116, "company", { font: "outfit", size: 7, weight: 600, spacing: 0.2, upper: true, color: "#ffffff" })
        .ellipse(44, 76, 56, 56, "#ffffff", { label: "Badge" })
        .text(44, 93.2, 56, { text: "NH", font: "outfit", size: 18, weight: 800, color: brand, align: "center", lineHeight: 1.2, label: "Monogram" })
        .field(12, 141, 120, "name", { font: "outfit", size: 13, weight: 800, color: ink, align: "center", lineHeight: 1.2 })
        .field(12, 158, 120, "title", { font: "outfit", size: 7, color: "#4b6b70", align: "center" })
        .row(24, 183, 108, "phone", "phone", brand, row, 7.5)
        .row(24, 196, 108, "mail", "email", brand, row, 7.5)
        .row(24, 209, 108, "globe", "website", brand, row, 7.5)
        .row(24, 222, 108, "linkedin", "linkedin", brand, row, 7.5);
      const b = new Builder("b")
        .ellipse(-44, 168, 132, 132, light)
        .rect(34, 50, 76, 76, "#ffffff", { radius: 8, label: "QR tile" })
        .qr(42, 58, 60, { color: ink, background: "", quiet: false })
        .field(12, 138, 120, "tagline", { font: "outfit", size: 7, weight: 600, color: "#ffffff", align: "center" })
        .field(12, 196, 120, "name", { font: "outfit", size: 10, weight: 800, color: "#ffffff", align: "center" })
        .field(12, 210, 120, "website", { font: "outfit", size: 6.5, color: "#ffffff", align: "center" });
      void VH;
      return { front: { background: color("#ffffff"), elements: f.elements }, back: { background: color(brand), elements: b.elements } };
    },
  },
];

export function getTemplate(id: string): Template {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

/** A template at its native size, used for previews. */
export function templateDesign(id: string): Design {
  const t = getTemplate(id);
  const sides = t.build();
  for (const el of [...sides.front.elements, ...sides.back.elements]) {
    if (el.label) el.sampleLabel = true;
    if (el.type === "text" && el.text === "Scan to save") el.sampleText = true;
  }
  return {
    sampleFields: [...FIELD_KEYS],
    sampleName: true,
    id: `template-${t.id}`,
    name: `${t.name} card`,
    template: t.id,
    sizeId: "us",
    width: t.vertical ? H : W,
    height: t.vertical ? W : H,
    bleed: DEFAULT_BLEED,
    safe: DEFAULT_SAFE,
    brand: t.brand,
    details: { ...t.details },
    front: sides.front,
    back: sides.back,
    updatedAt: 0,
  };
}

/** A new design from a template, with its own id. */
export function createDesign(templateId: string): Design {
  return { ...templateDesign(templateId), id: uid("d"), updatedAt: Date.now() };
}

/** True while the details are still the sample ones of the design's template. */
export function hasSampleDetails(design: Design): boolean {
  if (design.sampleFields?.length !== FIELD_KEYS.length) return false;
  const sample = getTemplate(design.template).details;
  return (Object.keys(sample) as FieldKey[]).every((k) => sample[k] === design.details[k]);
}

/**
 * Swaps the artwork of a design for another template. The card keeps its id, name, size preset,
 * bleed and safe margin; details the user has typed are kept, untouched sample details are
 * replaced by the new template's. The card turns portrait or landscape to suit the template.
 */
export function applyTemplate(design: Design, templateId: string): Design {
  const t = getTemplate(templateId);
  const fresh = templateDesign(t.id);
  const long = Math.max(design.width, design.height);
  const short = Math.min(design.width, design.height);
  const sized = resizeDesign(fresh, t.vertical ? short : long, t.vertical ? long : short, design.sizeId);
  const preset = SIZE_PRESETS.find((p) => p.id === design.sizeId);
  const replaceSample = hasSampleDetails(design);
  return {
    ...sized,
    id: design.id,
    name: design.name,
    sampleName: design.sampleName,
    sampleCopy: design.sampleCopy,
    sampleFields: replaceSample ? fresh.sampleFields : design.sampleFields,
    sizeId: preset ? preset.id : "custom",
    bleed: design.bleed,
    safe: design.safe,
    details: replaceSample ? { ...t.details } : design.details,
    updatedAt: Date.now(),
  };
}

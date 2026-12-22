import { inch } from "../sizes";
import { DEFAULT_LOOK, EMPTY_DETAILS, type Details, type Look, type Side } from "../types";
import { Builder, plain, SAMPLE_PHOTO } from "./builder";

/**
 * The starter designs. Each is drawn for a card of 3.5 × 2 inches (252 × 144 pt; upright ones for
 * 144 × 252 pt) and fitted to other sizes by `resizeDesign`. Shapes that touch an edge run 18 pt
 * past it, so that they cover the bleed. All names, numbers and addresses are made up.
 */

const W = inch(3.5);
const H = inch(2);
/** How far artwork that reaches the edge goes on past the cutting line. */
const B = 18;

export interface Template {
  id: string;
  name: string;
  description: string;
  brand: string;
  vertical?: boolean;
  details: Details;
  build: () => { front: Side; back: Side; look?: Partial<Look> };
}

const details = (d: Partial<Details>): Details => ({ ...EMPTY_DETAILS, ...d });
const look = (own: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...own });

export const TEMPLATES: Template[] = [
  {
    id: "engraved",
    name: "Engraved",
    description: "Heavy white cotton, one fine serif and a corner dipped in copper.",
    brand: "#b8622b",
    details: details({
      name: "Ida Marlow",
      title: "Bookbinder",
      company: "Marlow & Daughter",
      phone: "+1 (555) 010-0108",
      email: "ida@marlow.example",
      website: "marlow.example",
      address: "6 Thread Street, Millbrook",
      tagline: "Books that outlive their covers.",
    }),
    build() {
      const copper = "#b8622b";
      const ink = "#14231f";
      const small = { size: 6.8, color: ink };
      const corner = 58;
      const f = new Builder("f")
        .rect(W - corner / 2, -corner / 2, corner, corner, copper, { rotation: 45, label: "Copper corner" })
        .field(20, 38, 212, "name", { font: "playfair-display", size: 26, color: ink, lineHeight: 1.15 })
        .field(20.5, 70, 212, "title", { size: 9, color: "#46554f" })
        .field(20.5, 106.5, 112, "phone", small)
        .field(20.5, 116, 112, "email", small)
        .field(136, 116, 96, "website", { ...small, align: "right" });
      const b = new Builder("b")
        .rect(-corner / 2, -corner / 2, corner, corner, copper, { rotation: 45, label: "Copper corner" })
        .initials(20, 34, 122, "name", { font: "playfair-display", size: 62, color: copper, lineHeight: 1.1 })
        .field(20.5, 113, 130, "company", { ...small, size: 7.5 })
        .qr(170, 58, 62, { color: ink, background: "", quiet: false });
      return {
        front: { background: plain("#ffffff"), elements: f.elements },
        back: { background: plain("#ffffff"), elements: b.elements },
        look: look({ thickness: 0.6, finish: "foil", foil: copper, parts: ["f1", "b1", "b2"] }),
      };
    },
  },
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
      const ink = "#17181c";
      const grey = "#62646d";
      const small = { size: 6.5, color: ink };
      const f = new Builder("f")
        .field(20, 17.5, 190, "name", { size: 12, weight: 500, color: ink, lineHeight: 1.2 })
        .field(20, 32, 190, "title", { size: 12, color: grey, lineHeight: 1.2 })
        .ellipse(222, 20.5, 10, 10, "#e4572e", { label: "Spot" })
        .field(20, 107, 100, "phone", small)
        .field(20, 117, 100, "email", small)
        .field(132, 107, 100, "website", { ...small, align: "right" })
        .field(132, 117, 100, "address", { ...small, color: grey, align: "right", fit: true });
      const b = new Builder("b")
        .ellipse(90, 36, 72, 72, "#e4572e", { label: "Spot" })
        .field(20, 117, 100, "company", { size: 6.5, color: "#ffffff" })
        .field(132, 117, 100, "tagline", { size: 6.5, color: "#a9abb4", align: "right", fit: true });
      return { front: { background: plain("#ffffff"), elements: f.elements }, back: { background: plain(ink), elements: b.elements } };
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
      const small = { font: "space-grotesk", size: 7, color: ink, weight: 500 };
      const f = new Builder("f")
        .field(18, 16, 130, "title", { font: "space-grotesk", size: 8.5, weight: 700, color: sun })
        .field(134, 16, 100, "company", { font: "space-grotesk", size: 8.5, weight: 500, color: "#ffffff", align: "right" })
        .field(17, 63, 219, "name", { font: "bebas-neue", size: 72, color: "#ffffff", lineHeight: 0.95, upper: true });
      const b = new Builder("b")
        .initials(16, 14, 110, "name", { font: "bebas-neue", size: 72, color: brand, lineHeight: 0.95, upper: true })
        .qr(180, 20, 54, { color: ink, background: "", quiet: false })
        .field(18, 98, 130, "phone", small)
        .field(18, 107.5, 130, "email", small)
        .field(18, 117, 130, "website", small)
        .field(134, 107.5, 100, "instagram", { ...small, align: "right" })
        .field(134, 117, 100, "address", { ...small, align: "right", fit: true });
      return { front: { background: plain(brand), elements: f.elements }, back: { background: plain(sun), elements: b.elements } };
    },
  },
  {
    id: "classic",
    name: "Classic",
    description: "Centred serif type inside a fine double rule.",
    brand: "#5c1a2b",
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
      const brand = "#5c1a2b";
      const cream = "#f8f3e8";
      const ink = "#2a2426";
      const small = { font: "lora", size: 6.6, color: ink, align: "center" as const };
      const f = new Builder("f")
        .rect(9.5, 9.5, 233, 125, "", { stroke: brand, strokeWidth: 0.9 })
        .rect(12.5, 12.5, 227, 119, "", { stroke: brand, strokeWidth: 0.3 })
        .field(26, 28, 200, "name", { font: "playfair-display", size: 18, weight: 700, color: ink, align: "center", lineHeight: 1.2 })
        .field(26, 52, 200, "title", { font: "lora", size: 8, color: "#6b5d60", align: "center" })
        .line(108, 71.5, 36, 0.5, brand)
        .field(26, 81, 200, "company", { ...small, size: 7.6, weight: 700, color: brand })
        .field(26, 93, 200, "phone", small)
        .field(26, 102.5, 200, "email", small)
        .field(26, 112, 200, "address", small);
      const b = new Builder("b")
        .rect(9.5, 9.5, 233, 125, "", { stroke: cream, strokeWidth: 0.5 })
        .initials(26, 34, 200, "company", { font: "playfair-display", size: 40, weight: 700, color: cream, align: "center", lineHeight: 1.1, label: "Monogram" })
        .field(26, 88, 200, "company", { font: "lora", size: 8.5, color: cream, align: "center" })
        .field(26, 101, 200, "tagline", { font: "lora", size: 6.6, color: "#d9c0b6", align: "center" });
      return { front: { background: plain(cream), elements: f.elements }, back: { background: plain(brand), elements: b.elements }, look: look({ edge: brand }) };
    },
  },
  {
    id: "creative",
    name: "Creative",
    description: "Overlapping shapes, a friendly sans and a handwritten line.",
    brand: "#e8442e",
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
      const tomato = "#e8442e";
      const cobalt = "#1f49c8";
      const ink = "#1b1a2b";
      const small = { font: "outfit", size: 7, color: ink };
      const f = new Builder("f")
        .rect(-B, -B, B + 104, H + B * 2, tomato)
        .ellipse(16, 24, 30, 30, "#ffffff", { label: "Eye" })
        .ellipse(58, 24, 30, 30, "#ffffff", { label: "Eye" })
        .ellipse(31, 33, 14, 14, ink, { label: "Pupil" })
        .ellipse(73, 33, 14, 14, ink, { label: "Pupil" })
        .ellipse(18, 62, 68, 60, "#ffffff", { label: "Smile" })
        .rect(12, 58, 80, 34, tomato, { label: "Upper lip" })
        .rect(47, 44, 11, 40, "#f5b82e", { radius: 5.5, rotation: 12, label: "Nose" })
        .field(122, 22, 112, "name", { font: "outfit", size: 14, weight: 800, color: ink, lineHeight: 1.15 })
        .field(122, 39, 112, "title", { font: "outfit", size: 8, color: ink })
        .field(122, 98, 112, "phone", small)
        .field(122, 107.5, 112, "email", small)
        .field(122, 117, 112, "instagram", small);
      const b = new Builder("b")
        .ellipse(60, 20, 34, 34, "#ffffff", { label: "Eye" })
        .ellipse(158, 20, 34, 34, "#ffffff", { label: "Eye" })
        .ellipse(69, 35, 16, 16, ink, { label: "Pupil" })
        .ellipse(167, 35, 16, 16, ink, { label: "Pupil" })
        .ellipse(46, 26, 160, 104, "#ffffff", { label: "Smile" })
        .rect(38, 20, 176, 58, cobalt, { label: "Upper lip" });
      // The eyes lie above the shape that cuts the smile.
      const [left, right, one, two, smile, lip] = b.elements;
      b.elements.splice(0, 6, smile, lip, left, right, one, two);
      b.field(64, 87, 124, "tagline", { font: "caveat", size: 14, weight: 700, color: ink, align: "center", lineHeight: 1.1, fit: true });
      return { front: { background: plain("#ffffff"), elements: f.elements }, back: { background: plain(cobalt), elements: b.elements } };
    },
  },
  {
    id: "corporate",
    name: "Corporate",
    description: "A colour band with a logo mark and tidy contact rows.",
    brand: "#173a63",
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
      const brand = "#173a63";
      const sky = "#8fc1ea";
      const ink = "#152238";
      const row = { font: "manrope", size: 7, color: ink };
      const mark = (one: Builder, x: number, y: number, size: number) =>
        one
          .ellipse(x, y, size, size, "", { stroke: "#ffffff", strokeWidth: size * 0.075, label: "Logo ring" })
          .ellipse(x + size * 0.27, y, size * 0.46, size, "", { stroke: sky, strokeWidth: size * 0.075, label: "Logo meridian" })
          .line(x - size * 0.14, y + size * 0.4625, size * 1.28, size * 0.075, "#ffffff", { label: "Logo horizon" });
      const f = new Builder("f").rect(-B, -B, B + 84, H + B * 2, brand);
      mark(f, 26, 30, 32)
        .field(9.5, 70, 65, "company", { font: "manrope", size: 7.6, weight: 800, color: "#ffffff", align: "center", lineHeight: 1.2, fit: undefined })
        .field(100, 20, 134, "name", { font: "manrope", size: 13.5, weight: 800, color: ink, lineHeight: 1.2 })
        .field(100, 37.5, 134, "title", { font: "manrope", size: 7.2, weight: 600, color: "#3c628f" })
        .row(100, 72, 134, "phone", "phone", "#3c628f", row)
        .row(100, 86, 134, "mail", "email", "#3c628f", row)
        .row(100, 100, 134, "globe", "website", "#3c628f", row)
        .row(100, 114, 134, "pin", "address", "#3c628f", { ...row, fit: true });
      const b = new Builder("b");
      mark(b, 104, 29, 44)
        .field(26, 86, 200, "company", { font: "manrope", size: 13, weight: 800, color: "#ffffff", align: "center" })
        .field(26, 104, 200, "tagline", { font: "manrope", size: 7, color: sky, align: "center" });
      return { front: { background: plain("#ffffff"), elements: f.elements }, back: { background: plain(brand), elements: b.elements } };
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
      const night = "#131217";
      const gold = "#d4a853";
      const paper = "#f3efe6";
      const small = { font: "space-grotesk", size: 6.8, color: "#c3beb4" };
      // One slow swell with a quicker one on top, like the envelope of a wave coming in.
      const tide = (i: number) => 5 + 54 * Math.sin((Math.PI * (i + 0.5)) / 34) ** 2 * (0.6 + 0.4 * Math.cos(i * 1.9));
      const f = new Builder("f")
        .repeat(34, (one, i) => one.rect(20 + i * 6.37, 51 - tide(i) / 2, 1.8, tide(i), gold, { radius: 0.9, label: "Wave" }))
        .field(20, 97, 130, "name", { font: "space-grotesk", size: 13, weight: 700, color: paper, lineHeight: 1.2 })
        .field(20, 114, 130, "title", { font: "space-grotesk", size: 7.4, color: gold })
        .field(142, 105, 92, "email", { ...small, align: "right" })
        .field(142, 114.5, 92, "phone", { ...small, align: "right" });
      const b = new Builder("b")
        .qr(20, 41, 62, { color: night, background: paper })
        .field(98, 52, 134, "company", { font: "space-grotesk", size: 14, weight: 700, color: gold, lineHeight: 1.2 })
        .field(98, 70, 134, "tagline", { font: "space-grotesk", size: 7.4, color: paper })
        .field(98, 82, 134, "website", small);
      return {
        front: { background: plain(night), elements: f.elements },
        back: { background: plain(night), elements: b.elements },
        look: look({ thickness: 0.7, finish: "foil", foil: gold, edge: gold, parts: f.elements.filter((el) => el.type === "shape").map((el) => el.id).concat("b2") }),
      };
    },
  },
  {
    id: "photo",
    name: "Photo",
    description: "A picture down one side and across the whole back.",
    brand: "#c04a32",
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
      const brand = "#c04a32";
      const ink = "#2a1c18";
      const small = { size: 7, color: ink };
      const f = new Builder("f")
        .image(-B, -B, B + 112, H + B * 2)
        .field(128, 18, 106, "name", { font: "dm-serif-display", size: 17, color: ink, lineHeight: 1.1 })
        .field(128, 39, 106, "title", { size: 7.6, color: brand, weight: 500 })
        .field(128, 98, 106, "phone", small)
        .field(128, 107.5, 106, "email", small)
        .field(128, 117, 106, "instagram", small);
      const b = new Builder("b")
        .field(20, 86, 212, "company", { font: "dm-serif-display", size: 26, color: "#ffffff", lineHeight: 1.1 })
        .field(20.5, 117, 120, "tagline", { size: 7.4, color: "#ffffff" })
        .field(142, 117, 90, "website", { size: 7.4, color: "#ffffff", align: "right" });
      return {
        front: { background: plain("#ffffff"), elements: f.elements },
        back: { background: { type: "image", ...SAMPLE_PHOTO, tint: "#2a1c18", tintOpacity: 0.42 }, elements: b.elements },
      };
    },
  },
  {
    id: "vertical",
    name: "Vertical",
    description: "A portrait card with a monogram badge and a QR code on the back.",
    brand: "#b3123f",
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
      const red = "#b3123f";
      const pink = "#f7bfcb";
      const small = { font: "outfit", size: 7.2, color: red };
      const f = new Builder("f")
        .ellipse(18, 20, 108, 108, red, { label: "Badge" })
        .initials(18, 45, 108, "name", { font: "outfit", size: 46, weight: 800, color: pink, align: "center", lineHeight: 1.26, label: "Monogram" })
        .field(14, 145, 116, "name", { font: "outfit", size: 15, weight: 800, color: red, lineHeight: 1.15 })
        .field(14, 163, 116, "title", { font: "outfit", size: 8.4, color: red })
        .field(14, 207, 116, "phone", small)
        .field(14, 217, 116, "email", small)
        .field(14, 227, 116, "website", small);
      const b = new Builder("b")
        .qr(22, 24, 100, { color: "#7c0a2a", background: pink, label: "Code" })
        .field(14, 146, 116, "tagline", { font: "outfit", size: 15, weight: 800, color: pink, lineHeight: 1.15 })
        .field(14, 227, 116, "company", { ...small, color: pink });
      return { front: { background: plain(pink), elements: f.elements }, back: { background: plain(red), elements: b.elements } };
    },
  },
  {
    id: "initial",
    name: "Initial",
    description: "One giant letter that runs off the card.",
    brand: "#f2c21a",
    details: details({
      name: "Greta Solberg",
      title: "Structural Engineer",
      company: "Solberg & Holm",
      phone: "+1 (555) 010-0159",
      email: "greta@solbergholm.example",
      website: "solbergholm.example",
      address: "77 Span Road, Duluth, MN",
      tagline: "It holds. We checked twice.",
    }),
    build() {
      const yellow = "#f2c21a";
      const ink = "#1d1a12";
      const small = { font: "manrope", size: 7, color: ink, weight: 600 };
      const f = new Builder("f")
        .initials(116, -52, 260, "name", { font: "manrope", size: 250, weight: 800, color: "#ffffff", lineHeight: 1, label: "Giant letter", fit: undefined })
        .field(18, 17, 130, "name", { font: "manrope", size: 13, weight: 800, color: ink, lineHeight: 1.2 })
        .field(18, 33.5, 120, "title", { font: "manrope", size: 7.6, weight: 600, color: ink })
        .field(18, 98, 100, "phone", small)
        .field(18, 107.5, 100, "email", small)
        .field(18, 117, 100, "website", small);
      const b = new Builder("b")
        .field(18, 17, 216, "tagline", { font: "manrope", size: 21, weight: 800, color: yellow, lineHeight: 1.12 })
        .field(18, 107.5, 120, "company", { ...small, color: "#ffffff" })
        .field(18, 117, 120, "address", { ...small, color: "#ffffff", fit: true });
      return { front: { background: plain(yellow), elements: f.elements }, back: { background: plain(ink), elements: b.elements }, look: look({ thickness: 0.5, edge: yellow }) };
    },
  },
  {
    id: "loyalty",
    name: "Loyalty card",
    description: "Ten fields to stamp on the back, for a bakery, a café or a barber.",
    brand: "#23201c",
    details: details({
      name: "Osip Brandt",
      title: "Baker",
      company: "Slow Loaf",
      phone: "+1 (555) 010-0127",
      email: "hello@slowloaf.example",
      website: "slowloaf.example",
      address: "3 Mill Yard, open from six",
      tagline: "Every tenth loaf is on us.",
    }),
    build() {
      const kraft = "#c9a06f";
      const ink = "#23201c";
      const small = { font: "libre-baskerville", size: 6.6, color: ink };
      const f = new Builder("f")
        .field(18, 24, 216, "company", { font: "dm-serif-display", size: 44, color: ink, align: "center", lineHeight: 1.05 })
        .line(18, 79, 216, 1.6, ink)
        .line(18, 82.4, 216, 0.5, ink)
        .field(18, 94, 216, "address", { ...small, size: 8, align: "center", fit: true })
        .field(18, 113, 106, "website", small)
        .field(128, 113, 106, "phone", { ...small, align: "right" });
      const b = new Builder("b")
        .field(18, 18, 216, "tagline", { font: "dm-serif-display", size: 15, color: ink, align: "center", lineHeight: 1.15, fit: true })
        .repeat(10, (one, i) => one.ellipse(20 + (i % 5) * 44.5, 46 + Math.floor(i / 5) * 42, 34, 34, i === 9 ? ink : "", { stroke: ink, strokeWidth: 1.1, label: "Stamp" }))
        .icon(208, 98, 14, "heart", kraft, undefined, { stroke: 2.2 });
      return {
        front: { background: plain(kraft), elements: f.elements },
        back: { background: plain(kraft), elements: b.elements },
        look: look({ thickness: 0.5, stock: true }),
      };
    },
  },
  {
    id: "appointment",
    name: "Appointment card",
    description: "Lines for the next date on the back, for a practice, a salon or a workshop.",
    brand: "#16161a",
    details: details({
      name: "Otto Perl",
      title: "Piano tuner",
      company: "Perl & Fork",
      phone: "+1 (555) 010-0140",
      email: "otto@perlfork.example",
      website: "perlfork.example",
      tagline: "Your next appointment",
    }),
    build() {
      const ink = "#16161a";
      const ivory = "#fffdf6";
      const small = { font: "outfit", size: 7.2, color: ink };
      const key = W / 14;
      const f = new Builder("f")
        .repeat(13, (one, i) => one.rect(key * (i + 1) - 0.4, 66, 0.8, 78 + B, ink, { label: "Key" }))
        .rect(-B, 64.5, W + B * 2, 2, ink, { label: "Felt" })
        .repeat(14, (one, i) => ([0, 1, 3, 4, 5].includes(i % 7) ? one.rect(key * (i + 1) - 5.4, 66, 10.8, 46, ink, { label: "Key" }) : one))
        .field(18, 15, 130, "name", { font: "outfit", size: 17, weight: 600, color: ink, lineHeight: 1.15 })
        .field(18.5, 36, 130, "title", { font: "outfit", size: 8.4, color: ink })
        .field(134, 19, 100, "phone", { ...small, align: "right" })
        .field(134, 28.5, 100, "website", { ...small, align: "right" });
      const b = new Builder("b")
        .field(18, 16, 216, "tagline", { font: "outfit", size: 15, weight: 600, color: ivory, lineHeight: 1.15, fit: true })
        .repeat(3, (one, i) =>
          one
            .words(18, 54 + i * 23, 30, ["Day", "Date", "Time"][i], { font: "outfit", size: 8.4, color: ivory })
            .line(47, 63.6 + i * 23, 187, 0.6, ivory),
        )
        .field(18, 118, 216, "email", { ...small, size: 6.6, color: "#b9b6ae" });
      return { front: { background: plain(ivory), elements: f.elements }, back: { background: plain(ink), elements: b.elements } };
    },
  },
];

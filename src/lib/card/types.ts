/**
 * The card document model. Every length is in PostScript points (1/72 inch), the native unit of
 * PDF, so the editor, the PNG export and the PDF export share one coordinate system. The origin
 * is the top-left corner of the trimmed card and y grows downwards.
 */

export const FIELD_KEYS = ["name", "title", "company", "phone", "email", "website", "address", "tagline", "linkedin", "instagram", "social"] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
export type Details = Record<FieldKey, string>;

export type Align = "left" | "center" | "right";
export type SideKey = "front" | "back";

interface BaseElement {
  id: string;
  x: number;
  y: number;
  w: number;
  /** Ignored for text, whose height follows from its lines. */
  h: number;
  /** Degrees, clockwise, around the centre of the box. */
  rotation: number;
  opacity: number;
  locked?: boolean;
  hidden?: boolean;
  /** A custom layer name. */
  label?: string;
  /** Only starter layers carry these flags. They are private to browser storage. */
  sampleLabel?: boolean;
}

export interface TextElement extends BaseElement {
  sampleText?: boolean;
  type: "text";
  text: string;
  /** When set, the element shows this detail instead of `text` and disappears while it is empty. */
  field?: FieldKey;
  font: string;
  weight: number;
  /** Font size in points. */
  size: number;
  color: string;
  /** Letter spacing as a fraction of the font size (0.05 = 5%). */
  spacing: number;
  /** Line height as a multiple of the font size. */
  lineHeight: number;
  align: Align;
  upper?: boolean;
}

export interface ShapeElement extends BaseElement {
  type: "shape";
  shape: "rect" | "ellipse" | "line";
  /** Empty string means no fill. */
  fill: string;
  /** Empty string means no outline. */
  stroke: string;
  strokeWidth: number;
  /** Corner radius in points (rectangles and lines). */
  radius: number;
}

export interface ImageElement extends BaseElement {
  type: "image";
  /** A PNG or JPEG data URL (bundled samples may use a site path until they are inlined). */
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  fit: "cover" | "contain";
  /** Corner rounding from 0 (square) to 1 (fully round). */
  radius: number;
}

export interface IconElement extends BaseElement {
  type: "icon";
  icon: string;
  color: string;
  /** Stroke width in the icon's own 24-unit grid. */
  stroke: number;
  /** When set, the icon disappears while this detail is empty. */
  field?: FieldKey;
}

export interface QrElement extends BaseElement {
  type: "qr";
  mode: "vcard" | "url";
  /** Used in URL mode; falls back to the website detail when empty. */
  value: string;
  color: string;
  /** Empty string means transparent. */
  background: string;
  ecc: "L" | "M" | "Q" | "H";
  /** Whether to keep the four-module quiet zone inside the box. */
  quiet: boolean;
}

export type CardElement = TextElement | ShapeElement | ImageElement | IconElement | QrElement;
export type ElementType = CardElement["type"];

export type Background =
  | { type: "color"; color: string }
  | { type: "gradient"; kind: "linear" | "radial"; angle: number; from: string; to: string }
  | { type: "image"; src: string; naturalWidth: number; naturalHeight: number; tint: string; tintOpacity: number };

export interface Side {
  background: Background;
  elements: CardElement[];
}

export interface Design {
  sampleFields?: FieldKey[];
  sampleName?: boolean;
  sampleCopy?: { base: string; count: number };
  id: string;
  name: string;
  /** The template this design started from. */
  template: string;
  sizeId: string;
  /** Trim size in points. */
  width: number;
  height: number;
  /** Bleed on every edge, in points. */
  bleed: number;
  /** Safe margin inside the trim edge, in points. */
  safe: number;
  /** The brand colour used by the quick-swap. */
  brand: string;
  details: Details;
  front: Side;
  back: Side;
  updatedAt: number;
}

export const EMPTY_DETAILS: Details = {
  name: "",
  title: "",
  company: "",
  phone: "",
  email: "",
  website: "",
  address: "",
  tagline: "",
  linkedin: "",
  instagram: "",
  social: "",
};

export const FIELD_LABELS: Record<FieldKey, string> = {
  name: "Name",
  title: "Job title",
  company: "Company",
  phone: "Phone",
  email: "Email",
  website: "Website",
  address: "Address",
  tagline: "Tagline",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  social: "Other handle",
};

let counter = 0;
/** A short unique id for elements and designs. */
export function uid(prefix = "e"): string {
  counter += 1;
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${random}`;
}

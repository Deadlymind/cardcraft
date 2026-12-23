import { t } from "@/i18n";
import { brandMapper, normalizeHex } from "./color";
import { DEFAULT_FONT, FONTS, nearestWeight } from "./fonts";
import { ICONS } from "./icons";
import { CUSTOM_SIZE_LIMITS, DEFAULT_BLEED, DEFAULT_SAFE, MAX_BLEED, MAX_SAFE, SIZE_PRESETS } from "./sizes";
import {
  DEFAULT_LOOK,
  EMPTY_DETAILS,
  FIELD_KEYS,
  FIELD_LABELS,
  uid,
  type Background,
  type CardElement,
  type Design,
  type Details,
  type FieldKey,
  type Look,
  type Side,
  type SideKey,
  type Team,
} from "./types";

export function withSide(design: Design, side: SideKey, fn: (s: Side) => Side): Design {
  // The same object back when nothing changed, so the editor adds no empty Undo step.
  const next = fn(design[side]);
  return next === design[side] ? design : { ...design, [side]: next };
}

export function mapElements(design: Design, side: SideKey, fn: (el: CardElement) => CardElement): Design {
  return withSide(design, side, (s) => {
    const elements = s.elements.map(fn);
    return elements.every((e, i) => e === s.elements[i]) ? s : { ...s, elements };
  });
}

export function patchElements(design: Design, side: SideKey, ids: string[], patch: (el: CardElement) => Partial<CardElement>): Design {
  const set = new Set(ids);
  return mapElements(design, side, (el) => {
    if (!set.has(el.id)) return el;
    const p = { ...patch(el) } as Record<string, unknown>;
    if ("text" in p && el.type === "text" && el.sampleText) p.sampleText = undefined;
    if ("label" in p && el.sampleLabel) p.sampleLabel = undefined;
    return Object.keys(p).every((k) => (el as unknown as Record<string, unknown>)[k] === p[k]) ? el : ({ ...el, ...p } as CardElement);
  });
}

export function setDetail(design: Design, field: FieldKey, value: string): Design {
  return {
    ...design,
    sampleFields: design.sampleFields?.filter((key) => key !== field),
    details: { ...design.details, [field]: value },
  };
}

export function removeElements(design: Design, side: SideKey, ids: string[]): Design {
  const set = new Set(ids);
  return withSide(design, side, (s) => ({ ...s, elements: s.elements.filter((el) => !set.has(el.id)) }));
}

export function addElements(design: Design, side: SideKey, elements: CardElement[]): Design {
  return withSide(design, side, (s) => ({ ...s, elements: [...s.elements, ...elements] }));
}

/** Copies elements with fresh ids, offset a little so the copies are visible. */
export function cloneElements(elements: CardElement[], offset = 6): CardElement[] {
  return elements.map((el) => ({ ...el, id: uid(), x: el.x + offset, y: el.y + offset, locked: false }));
}

export type StackMove = "front" | "forward" | "backward" | "back";

/** Moves elements within the stacking order; later elements are drawn on top. */
export function restack(design: Design, side: SideKey, ids: string[], move: StackMove): Design {
  const set = new Set(ids);
  return withSide(design, side, (s) => {
    let list = [...s.elements];
    if (move === "front") list = [...list.filter((e) => !set.has(e.id)), ...list.filter((e) => set.has(e.id))];
    else if (move === "back") list = [...list.filter((e) => set.has(e.id)), ...list.filter((e) => !set.has(e.id))];
    else if (move === "forward") {
      for (let i = list.length - 2; i >= 0; i--) {
        if (set.has(list[i].id) && !set.has(list[i + 1].id)) [list[i], list[i + 1]] = [list[i + 1], list[i]];
      }
    } else {
      for (let i = 1; i < list.length; i++) {
        if (set.has(list[i].id) && !set.has(list[i - 1].id)) [list[i], list[i - 1]] = [list[i - 1], list[i]];
      }
    }
    return list.every((e, i) => e === s.elements[i]) ? s : { ...s, elements: list };
  });
}

/** A readable layer name. */
export function elementName(el: CardElement, details: Details): string {
  if (el.label) return el.label;
  switch (el.type) {
    case "text": {
      if (el.initials) return t("Initials");
      if (el.field) return details[el.field]?.trim() ? `${t(FIELD_LABELS[el.field])}: ${details[el.field].split("\n")[0]}` : t(`${FIELD_LABELS[el.field]} (empty)`);
      return el.text.split("\n")[0].slice(0, 40) || t("Text");
    }
    case "shape":
      return t(el.shape === "rect" ? "Rectangle" : el.shape === "ellipse" ? "Ellipse" : "Line");
    case "image":
      return t("Image");
    case "icon":
      return t(`${ICONS[el.icon]?.label ?? "Icon"} icon`);
    case "qr":
      return t(el.mode === "vcard" ? "QR code (contact)" : "QR code (link)");
  }
}

/** Its name without the words that it shows right now: "Job title" for "Job title: Bookbinder". */
export function partName(el: CardElement, details: Details): string {
  return !el.label && el.type === "text" && el.field && !el.initials ? t(FIELD_LABELS[el.field]) : elementName(el, details);
}

function mapBackgroundColors(bg: Background, fn: (c: string) => string): Background {
  if (bg.type === "color") return { ...bg, color: fn(bg.color) };
  if (bg.type === "gradient") return { ...bg, from: fn(bg.from), to: fn(bg.to) };
  return { ...bg, tint: fn(bg.tint) };
}

function mapElementColors(el: CardElement, fn: (c: string) => string): CardElement {
  const map = (c: string) => (c ? fn(c) : c);
  switch (el.type) {
    case "text":
    case "icon":
      return { ...el, color: map(el.color) };
    case "shape":
      return { ...el, fill: map(el.fill), stroke: map(el.stroke) };
    case "qr":
      return { ...el, color: map(el.color), background: map(el.background) };
    default:
      return el;
  }
}

/** Every distinct colour in the design, most used first. */
export function collectColors(design: Design): string[] {
  const counts = new Map<string, number>();
  const note = (c: string) => {
    const hex = normalizeHex(c);
    if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
    return c;
  };
  for (const side of [design.front, design.back]) {
    mapBackgroundColors(side.background, note);
    for (const el of side.elements) mapElementColors(el, note);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** The brand colour quick-swap: recolours both sides in one step. */
export function recolorDesign(design: Design, to: string): Design {
  const target = normalizeHex(to);
  if (!target || target === normalizeHex(design.brand)) return design;
  const map = brandMapper(design.brand, target);
  const side = (s: Side): Side => ({ background: mapBackgroundColors(s.background, map), elements: s.elements.map((el) => mapElementColors(el, map)) });
  const { look } = design;
  return { ...design, brand: target, front: side(design.front), back: side(design.back), look: look && { ...look, foil: map(look.foil), edge: look.edge && map(look.edge) } };
}

// ---------------------------------------------------------------------------------------------
// Validation of imported and stored designs
// ---------------------------------------------------------------------------------------------

const IMAGE_SRC_RE = /^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+|\/samples\/[a-z0-9-]+\.(jpg|png))$/;
const MAX_ELEMENTS = 300;

const num = (v: unknown, fallback: number, min = -1e5, max = 1e5) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const str = (v: unknown, fallback = "", max = 2000) => (typeof v === "string" ? v.slice(0, max) : fallback);
const color = (v: unknown, fallback: string) => (typeof v === "string" ? (normalizeHex(v) ?? fallback) : fallback);
const optionalColor = (v: unknown, fallback: string) => (v === "" ? "" : color(v, fallback));
const field = (v: unknown): FieldKey | undefined => (FIELD_KEYS.includes(v as FieldKey) ? (v as FieldKey) : undefined);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function cleanElement(raw: unknown, stored: boolean): CardElement | null {
  if (!isRecord(raw)) return null;
  const base = {
    id: str(raw.id, "", 60) || uid(),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    w: num(raw.w, 40, 0.5, 5000),
    h: num(raw.h, 40, 0.1, 5000),
    rotation: num(raw.rotation, 0, -360, 360),
    opacity: num(raw.opacity, 1, 0, 1),
    locked: raw.locked === true ? true : undefined,
    hidden: raw.hidden === true ? true : undefined,
    label: typeof raw.label === "string" && raw.label ? raw.label.slice(0, 80) : undefined,
    sampleLabel: stored && raw.sampleLabel === true ? true : undefined,
  };
  switch (raw.type) {
    case "text": {
      const font = FONTS.some((f) => f.id === raw.font) ? (raw.font as string) : DEFAULT_FONT;
      return {
        ...base,
        type: "text",
        text: str(raw.text),
        sampleText: stored && raw.sampleText === true ? true : undefined,
        field: field(raw.field),
        initials: raw.initials === "name" || raw.initials === "company" ? raw.initials : undefined,
        font,
        weight: nearestWeight(font, num(raw.weight, 400, 100, 900)),
        size: num(raw.size, 9, 2, 400),
        color: color(raw.color, "#111111"),
        spacing: num(raw.spacing, 0, -0.2, 2),
        lineHeight: num(raw.lineHeight, 1.25, 0.6, 4),
        align: raw.align === "center" || raw.align === "right" ? raw.align : "left",
        upper: raw.upper === true ? true : undefined,
        kern: raw.kern === true ? true : undefined,
        fit: raw.fit === true ? true : undefined,
      };
    }
    case "shape":
      return {
        ...base,
        type: "shape",
        shape: raw.shape === "ellipse" || raw.shape === "line" ? raw.shape : "rect",
        fill: optionalColor(raw.fill, "#111111"),
        stroke: optionalColor(raw.stroke, ""),
        strokeWidth: num(raw.strokeWidth, 0, 0, 200),
        radius: num(raw.radius, 0, 0, 2000),
      };
    case "image": {
      const src = str(raw.src, "", 36_000_000); // More than 2400 by 2400 pixels ever need: never cut a stored picture short
      if (!IMAGE_SRC_RE.test(src)) return null;
      return {
        ...base,
        type: "image",
        src,
        naturalWidth: num(raw.naturalWidth, 100, 1, 20000),
        naturalHeight: num(raw.naturalHeight, 100, 1, 20000),
        fit: raw.fit === "contain" ? "contain" : "cover",
        radius: num(raw.radius, 0, 0, 1),
      };
    }
    case "icon":
      return {
        ...base,
        type: "icon",
        icon: typeof raw.icon === "string" && ICONS[raw.icon] ? raw.icon : "star",
        color: color(raw.color, "#111111"),
        stroke: num(raw.stroke, 2, 0.25, 6),
        field: field(raw.field),
      };
    case "qr":
      return {
        ...base,
        type: "qr",
        mode: raw.mode === "url" ? "url" : "vcard",
        value: str(raw.value, "", 2000),
        color: color(raw.color, "#111111"),
        background: optionalColor(raw.background, "#ffffff"),
        ecc: raw.ecc === "L" || raw.ecc === "Q" || raw.ecc === "H" ? raw.ecc : "M",
        quiet: raw.quiet !== false,
      };
    default:
      return null;
  }
}

function cleanBackground(raw: unknown): Background {
  if (isRecord(raw)) {
    if (raw.type === "gradient") {
      return { type: "gradient", kind: raw.kind === "radial" ? "radial" : "linear", angle: num(raw.angle, 135, -360, 360), from: color(raw.from, "#ffffff"), to: color(raw.to, "#dddddd") };
    }
    if (raw.type === "image") {
      const src = str(raw.src, "", 36_000_000); // More than 2400 by 2400 pixels ever need: never cut a stored picture short
      if (IMAGE_SRC_RE.test(src)) {
        return {
          type: "image",
          src,
          naturalWidth: num(raw.naturalWidth, 100, 1, 20000),
          naturalHeight: num(raw.naturalHeight, 100, 1, 20000),
          tint: color(raw.tint, "#000000"),
          tintOpacity: num(raw.tintOpacity, 0, 0, 1),
        };
      }
    }
    if (raw.type === "color") return { type: "color", color: color(raw.color, "#ffffff") };
  }
  return { type: "color", color: "#ffffff" };
}

function cleanSide(raw: unknown, stored: boolean): Side {
  const r = isRecord(raw) ? raw : {};
  const elements = Array.isArray(r.elements) ? r.elements.slice(0, MAX_ELEMENTS).map((el) => cleanElement(el, stored)).filter((e): e is CardElement => e !== null) : [];
  const seen = new Set<string>();
  for (const el of elements) {
    if (seen.has(el.id)) el.id = uid();
    seen.add(el.id);
  }
  return { background: cleanBackground(r.background), elements };
}

function cleanLook(raw: unknown): Look | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    thickness: num(raw.thickness, DEFAULT_LOOK.thickness, 0.2, 2),
    edge: optionalColor(raw.edge, ""),
    finish: raw.finish === "foil" || raw.finish === "raised" ? raw.finish : "none",
    foil: color(raw.foil, DEFAULT_LOOK.foil),
    parts: Array.isArray(raw.parts) ? raw.parts.filter((id): id is string => typeof id === "string").slice(0, MAX_ELEMENTS * 2) : [],
    stock: raw.stock === true ? true : undefined,
  };
}

function cleanTeam(raw: unknown): Team | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.people) || !Array.isArray(raw.columns)) return undefined;
  const { columns: wanted } = raw;
  const columns = FIELD_KEYS.filter((key) => wanted.includes(key)).sort((a, b) => wanted.indexOf(a) - wanted.indexOf(b));
  const seen = new Set<string>();
  const people = raw.people.slice(0, 500).filter(isRecord).map((person) => {
    let id = str(person.id, "", 60) || uid("p");
    if (seen.has(id)) id = uid("p");
    seen.add(id);
    const details = isRecord(person.details) ? person.details : {};
    return { id, copies: Math.round(num(person.copies, 1, 0, 250)), details: Object.fromEntries(columns.map((key) => [key, str(details[key], "", 400)])) };
  });
  return columns.length || people.length ? { columns, people } : undefined;
}

/**
 * Rebuilds a design from untrusted JSON (an imported file or stored data), keeping only known
 * fields with sane values. Returns null when the input is not a design at all.
 */
export function normalizeDesign(raw: unknown, stored = false): Design | null {
  if (!isRecord(raw) || !isRecord(raw.front) || !isRecord(raw.back)) return null;
  const width = num(raw.width, SIZE_PRESETS[0].width, CUSTOM_SIZE_LIMITS.min, CUSTOM_SIZE_LIMITS.max);
  const height = num(raw.height, SIZE_PRESETS[0].height, CUSTOM_SIZE_LIMITS.min, CUSTOM_SIZE_LIMITS.max);
  const details = { ...EMPTY_DETAILS };
  const fields = stored && Array.isArray(raw.sampleFields) ? raw.sampleFields : null;
  if (isRecord(raw.details)) for (const key of FIELD_KEYS) details[key] = str(raw.details[key], "", 400);
  return {
    id: str(raw.id, "", 60) || uid("d"),
    name: str(raw.name, "Untitled card", 80) || "Untitled card",
    sampleName: (stored && raw.sampleName === true) || !str(raw.name) || undefined,
    sampleCopy: stored && isRecord(raw.sampleCopy) ? {
      base: str(raw.sampleCopy.base, "", 80),
      count: Math.floor(num(raw.sampleCopy.count, 1, 1, 80)),
    } : undefined,
    sampleFields: fields ? FIELD_KEYS.filter((key) => fields.includes(key)) : undefined,
    template: str(raw.template, "custom", 40),
    sizeId: str(raw.sizeId, "custom", 20),
    width,
    height,
    bleed: num(raw.bleed, DEFAULT_BLEED, 0, MAX_BLEED),
    safe: num(raw.safe, DEFAULT_SAFE, 0, MAX_SAFE),
    brand: color(raw.brand, "#bf5f33"),
    details,
    front: cleanSide(raw.front, stored),
    back: cleanSide(raw.back, stored),
    look: cleanLook(raw.look),
    team: cleanTeam(raw.team),
    updatedAt: num(raw.updatedAt, Date.now(), 0, 1e15),
  };
}

export const FILE_MARKER = "cardcraft-design";

/** A file is a portable snapshot. Only the cards in the browser remember which words are samples. */
const internal = new Set(["sampleFields", "sampleName", "sampleCopy", "sampleText", "sampleLabel"]);
const portable = (key: string, value: unknown): unknown => (internal.has(key) ? undefined : value);

export const serializeDesign = (design: Design): string => JSON.stringify({ format: FILE_MARKER, version: 1, design }, portable, 2);

/** Several cards in one file, as a copy to put away. */
export const serializeCards = (designs: readonly Design[]): string => JSON.stringify({ format: FILE_MARKER, version: 1, designs }, portable);

/** Reads the cards of a file that came from here. The list is empty when there are none in it. */
export function parseCards(text: string): Design[] {
  try {
    const data: unknown = JSON.parse(text);
    const own = isRecord(data) && data.format === FILE_MARKER;
    const list = own ? (Array.isArray(data.designs) ? data.designs : [data.design]) : [data];
    return list.map((one) => normalizeDesign(one)).filter((one): one is Design => one !== null);
  } catch {
    return [];
  }
}

/** Elements from outside, for example from the clipboard: only what is known, with sane values. */
export const cleanElements = (raw: unknown): CardElement[] => cleanSide({ elements: raw }, true).elements;

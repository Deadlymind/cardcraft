import { locale, t } from "@/i18n";
import type { SheetOptions } from "@/lib/card/export/sheet";
import type { Work } from "@/lib/card/export/pdf";
import { displayDesign } from "@/lib/card/presentation";
import { cardOf, personName, uniqueNames } from "@/lib/card/team";
import type { Design, Person, SideKey } from "@/lib/card/types";
import { buildVCard, fileStem } from "@/lib/card/vcard";
import { zip, type ZipEntry } from "@/lib/card/zip";

/** What somebody wants to have as a file. */
export type Format = "pdf" | "sheet" | "png" | "contact";

export interface Settings {
  format: Format;
  sides: "both" | SideKey;
  /** Colour beyond the cut, in the PDF and in the pictures. */
  bleed: boolean;
  marks: boolean;
  /** One more page in black for foil or raised varnish. */
  plate: boolean;
  paper: SheetOptions["paper"];
  backs: boolean;
  cuts: boolean;
  gutter: boolean;
  dpi: number;
  /** The cards of the whole list instead of the one on the mat. */
  everyone: boolean;
  /** A file for each person, together in one ZIP. */
  apart: boolean;
}

export const USUAL: Settings = { format: "pdf", sides: "both", bleed: true, marks: true, plate: true, paper: "a4", backs: true, cuts: true, gutter: false, dpi: 300, everyone: true, apart: false };
const KEY = "cardcraft:export";

/** The settings of the last time. Anything unknown becomes the usual again. */
export function readSettings(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Record<keyof Settings, unknown>> | null;
    if (!kept || typeof kept !== "object") return USUAL;
    const one = <T>(value: unknown, list: readonly T[], usual: T): T => (list.includes(value as T) ? (value as T) : usual);
    const on = (key: "bleed" | "marks" | "plate" | "backs" | "cuts" | "gutter" | "everyone" | "apart") => (typeof kept[key] === "boolean" ? (kept[key] as boolean) : USUAL[key]);
    return {
      format: one(kept.format, ["pdf", "sheet", "png", "contact"] as const, USUAL.format),
      sides: one(kept.sides, ["both", "front", "back"] as const, USUAL.sides),
      paper: one(kept.paper, ["a4", "letter"] as const, USUAL.paper),
      dpi: one(kept.dpi, [150, 300, 600], USUAL.dpi),
      bleed: on("bleed"),
      marks: on("marks"),
      plate: on("plate"),
      backs: on("backs"),
      cuts: on("cuts"),
      gutter: on("gutter"),
      everyone: on("everyone"),
      apart: on("apart"),
    };
  } catch {
    return USUAL;
  }
}
export function keepSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // The next export starts with the usual ones.
  }
}

export const sidesOf = (sides: Settings["sides"]): SideKey[] => (sides === "both" ? ["front", "back"] : [sides]);

export interface Printed {
  design: Design;
  person: Person | null;
  copies: number;
}

/** The cards that go into the files, each with the details of its owner. */
export function cardsFor(design: Design, person: Person | null, everyone: boolean, lang = locale()): Printed[] {
  const people = everyone ? (design.team?.people ?? []) : [];
  if (!people.length) return [{ design: displayDesign(cardOf(design, person), lang), person, copies: 1 }];
  return people.map((one) => ({ design: displayDesign(cardOf(design, one), lang), person: one, copies: one.copies }));
}

/** What the file of one card is called: after its owner, or after the card. */
export const stemOf = ({ design, person }: Printed): string => fileStem((person && personName(person)) || (design.sampleFields?.includes("name") ? "" : design.details.name) || design.name, t("Business card"));

export interface Made {
  files: File[];
  /** Characters no typeface of the card can draw. */
  missing: string[];
  /** Some words had to become a picture. */
  pictured: boolean;
}

const word = (text: string): string => fileStem(t(text));

/** Makes the files. The heavy parts are only loaded now. */
export async function makeFiles(design: Design, person: Person | null, settings: Settings, work: Work = {}): Promise<Made> {
  const cards = cardsFor(design, person, settings.everyone);
  const many = cards.length > 1;
  const missing = new Set<string>();
  let pictured = false;
  const note = (result: { missing: string[]; rasterizedText: boolean }) => {
    for (const sign of result.missing) missing.add(sign);
    pictured ||= result.rasterizedText;
  };
  const done = (files: File[]): Made => ({ files, missing: [...missing], pictured });
  const file = (bytes: BlobPart, name: string, type: string) => new File([bytes], name, { type });
  const whole = fileStem(design.name, t("Business card"));
  const names = many ? uniqueNames(cards.map(stemOf)).map((name) => name.replace(" ", "-")) : [stemOf(cards[0])];
  /** One after the other, with a breath between them. */
  const forEach = async (make: (card: Printed, name: string) => Promise<ZipEntry[]> | ZipEntry[]): Promise<ZipEntry[]> => {
    const entries: ZipEntry[] = [];
    for (const [i, card] of cards.entries()) {
      work.signal?.throwIfAborted();
      work.progress?.(i, cards.length);
      entries.push(...(await make(card, names[i])));
      await new Promise((next) => setTimeout(next));
    }
    work.progress?.(cards.length, cards.length);
    return entries;
  };
  const bundle = (entries: ZipEntry[], what: string) => new File([zip(entries, new Date())], `${whole}-${word(what)}.zip`, { type: "application/zip" });
  const bleed = settings.bleed && design.bleed > 0;

  switch (settings.format) {
    case "pdf": {
      const { buildCardPdf } = await import("@/lib/card/export/pdf");
      const options = { sides: sidesOf(settings.sides), bleed, marks: settings.marks, plate: settings.plate };
      if (many && settings.apart) {
        const entries = await forEach(async (card, name) => {
          const result = await buildCardPdf(card.design, options, { signal: work.signal });
          note(result);
          return [{ name: `${name}.pdf`, bytes: result.bytes }];
        });
        return done([bundle(entries, "Business cards")]);
      }
      const result = await buildCardPdf(cards.map((card) => card.design), options, work);
      note(result);
      return done([file(result.bytes as BlobPart, many ? `${whole}-${word("Business cards")}.pdf` : `${names[0]}-${word("Business card")}.pdf`, "application/pdf")]);
    }
    case "sheet": {
      const { buildSheetPdf, sheetLayout } = await import("@/lib/card/export/sheet");
      const options: SheetOptions = { paper: settings.paper, backs: settings.backs, marks: settings.cuts, gutter: settings.gutter && design.bleed > 0 };
      const { count } = sheetLayout(design, options);
      const result = await buildSheetPdf(cards.map((card) => ({ design: card.design, copies: many ? card.copies : count })), options, work);
      note(result);
      return done([file(result.bytes as BlobPart, `${many ? whole : names[0]}-${word("Print sheet")}-${settings.paper}.pdf`, "application/pdf")]);
    }
    case "png": {
      const { renderPng } = await import("@/lib/card/export/png");
      const entries = await forEach(async (card, name) => {
        const list: ZipEntry[] = [];
        for (const side of sidesOf(settings.sides)) {
          const blob = await renderPng(card.design, side, { dpi: settings.dpi, bleed });
          list.push({ name: `${name}-${word(side === "front" ? "Front" : "Back")}-${settings.dpi}dpi.png`, bytes: new Uint8Array(await blob.arrayBuffer()) });
        }
        return list;
      });
      if (many) return done([bundle(entries, "Pictures")]);
      return done(entries.map(({ name, bytes }) => file(bytes as BlobPart, name, "image/png")));
    }
    case "contact": {
      const entries = await forEach((card, name) => [{ name: `${name}.vcf`, bytes: new TextEncoder().encode(buildVCard(card.design.details)) }]);
      if (many) return done([bundle(entries, "Contacts")]);
      return done(entries.map(({ name, bytes }) => file(bytes as BlobPart, name, "text/vcard")));
    }
  }
}

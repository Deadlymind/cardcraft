import { describe, expect, it } from "vitest";
import fontkit from "@pdf-lib/fontkit";
import { faceOf, lettersOf } from "./faces";
import { FONTS, fontKey } from "./fonts";
import { fontFile } from "./testing/measure";

interface Font {
  characterSet: number[];
  hasGlyphForCodePoint(code: number): boolean;
}
const open = (key: string): Font => (fontkit as unknown as { create(bytes: Uint8Array): Font }).create(fontFile(key));

it("the table of letters says what the font files hold", () => {
  for (const { id, weights } of FONTS) {
    const files = weights.map((weight) => open(fontKey(id, weight)));
    const letters = lettersOf(id);
    // A letter counts when every weight has it.
    const held = files[0].characterSet.filter((code) => code >= 32 && code < 0xfffe && files.every((file) => file.hasGlyphForCodePoint(code)));
    expect(held.filter((code) => !letters.has(code)), id).toEqual([]);
    expect([...letters].filter((code) => !files.every((file) => file.hasGlyphForCodePoint(code))), id).toEqual([]);
  }
});

describe("a text with letters that its typeface lacks", () => {
  const own = (font: string, text: string) => {
    const { instead, lacks } = faceOf({ font, weight: 400 }, text);
    return !instead && !lacks.length;
  };
  it("stays where all of them are", () => {
    for (const { id } of FONTS) for (const text of ["Zoë Müller", "Łukasz Żółć", "Işıl Öğün", "Ștefan Țară", "01\u202f23\u202f45", "Jean\u2011Luc"]) expect(own(id, text), `${id}: ${text}`).toBe(true);
    expect(own("playfair-display", "Nguyễn Thị Ánh")).toBe(true);
    expect(own("manrope", "Θεοδώρα")).toBe(true);
  });

  it("is set in the nearest typeface that has them, in every script the typefaces know", () => {
    for (const { id } of FONTS)
      for (const text of ["Nguyễn Thị Ánh Tuyết", "Анна Щербакова", "Ґалаґан Їжак", "Θεοδώρα Παπαδημητρίου"]) {
        const face = faceOf({ font: id, weight: 400 }, text);
        expect(face.lacks, `${id}: ${text}`).toEqual([]);
        const file = open(face.key);
        expect([...face.text].filter((sign) => !file.hasGlyphForCodePoint(sign.codePointAt(0)!)), face.key).toEqual([]);
      }
    expect(faceOf({ font: "dm-sans", weight: 700 }, "Анна")).toMatchObject({ font: "manrope", instead: true });
    expect(faceOf({ font: "dm-sans", weight: 700 }, "Анна").weight).toBeGreaterThanOrEqual(600);
    // Bebas Neue has capitals only, and so has what stands in for it.
    expect(faceOf({ font: "bebas-neue", weight: 400 }, "Nguyễn")).toMatchObject({ font: "oswald", text: "NGUYỄN" });
  });

  it("is named when none of them has it", () => {
    expect(faceOf({ font: "lora", weight: 400 }, "山田 Yamada")).toMatchObject({ font: "lora", instead: false, lacks: ["山", "田"] });
  });
});

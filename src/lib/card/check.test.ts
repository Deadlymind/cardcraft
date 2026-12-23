import { describe, expect, it } from "vitest";
import { checkDesign, countFaults, fixAll, sampleFieldsShown, type FindingKind, type FixKind } from "./check";
import { findingText, fixText } from "./check-words";
import { addElements, patchElements } from "./ops";
import { resizeDesign } from "./resize";
import { mm, SIZE_PRESETS } from "./sizes";
import { TEMPLATES, templateDesign } from "./templates";
import { measure } from "./testing/measure";
import { uid, type CardElement, type Design, type IconElement, type ImageElement, type QrElement, type ShapeElement, type TextElement } from "./types";

const wrong = (design: Design) => checkDesign(design, { measure }).filter((finding) => !finding.note);
const kinds = (design: Design) => wrong(design).map((finding) => finding.kind);

/** An empty white card of 85 by 55 mm. */
const blank = (): Design => {
  const base = resizeDesign(templateDesign("minimal"), mm(85), mm(55), "eu");
  return { ...base, sampleFields: undefined, front: { background: { type: "color", color: "#ffffff" }, elements: [] }, back: { background: { type: "color", color: "#ffffff" }, elements: [] } };
};
const box = (x: number, y: number, w: number, h: number) => ({ id: uid(), x, y, w, h, rotation: 0, opacity: 1 });
const words = (change: Partial<TextElement> = {}): TextElement => ({ ...box(40, 60, 150, 10), type: "text", text: "Printed matter", font: "dm-sans", weight: 400, size: 9, color: "#1a1a1a", spacing: 0, lineHeight: 1.3, align: "left", ...change });
const shape = (change: Partial<ShapeElement> = {}): ShapeElement => ({ ...box(40, 40, 60, 30), type: "shape", shape: "rect", fill: "#204a9c", stroke: "", strokeWidth: 0, radius: 0, ...change });
const code = (change: Partial<QrElement> = {}): QrElement => ({ ...box(60, 30, 80, 80), type: "qr", mode: "url", value: "https://example.com", color: "#111111", background: "#ffffff", ecc: "M", quiet: true, ...change });
const picture = (change: Partial<ImageElement> = {}): ImageElement => ({ ...box(40, 40, 72, 72), type: "image", src: "/samples/photo.jpg", naturalWidth: 1200, naturalHeight: 1200, fit: "cover", radius: 0, ...change });
const sign = (change: Partial<IconElement> = {}): IconElement => ({ ...box(40, 40, 12, 12), type: "icon", icon: "phone", color: "#1a1a1a", stroke: 2, ...change });
const on = (...elements: CardElement[]) => addElements(blank(), "front", elements);
const [W, H] = [mm(85), mm(55)];

describe("the templates", () => {
  const sizes = SIZE_PRESETS.filter(({ id }) => id !== "square");
  it.each(TEMPLATES.map(({ id }) => id))("%s has nothing for a printer to ring about", (id) => {
    for (const preset of sizes) {
      const { vertical } = TEMPLATES.find((one) => one.id === id)!;
      const [width, height] = vertical ? [preset.height, preset.width] : [preset.width, preset.height];
      const design = resizeDesign(templateDesign(id), width, height, preset.id);
      expect(wrong(design).map((finding) => `${preset.id}: ${findingText(finding, design, "mm")}`)).toEqual([]);
    }
  });

  it("can be put right with one click where a square card is too small for them", () => {
    for (const { id } of TEMPLATES) {
      const square = resizeDesign(templateDesign(id), 180, 180, "square");
      expect(kinds(fixAll(square, { measure })), id).toEqual([]);
    }
  });
});

const small = { naturalWidth: 83, naturalHeight: 83 };
const people = { columns: ["name" as const], people: [{ id: "p1", copies: 1, details: { name: "Ada Byron" } }] };

/** Cards with one mistake each. Exactly this one is found, and its button leaves a card without any. */
const cases: [what: string, kind: FindingKind, fix: FixKind, design: Design][] = [
  ["no bleed", "bleed", "bleed", { ...on(words()), bleed: 0 }],
  ["one millimetre of bleed", "bleed", "bleed", { ...on(words()), bleed: mm(1) }],
  ["words close to the edge", "safe", "inside", on(words({ x: 3 }))],
  ["words over the edge", "cut", "inside", on(words({ x: -20 }))],
  ["a sign over the edge", "cut", "inside", on(sign({ x: W - 6 }))],
  ["a code over the edge", "cut", "inside", on(code({ y: -10 }))],
  ["letters of four points", "small", "larger", on(words({ size: 4 }))],
  ["a line made too small to fit", "small", "larger", on(words({ w: 18, fit: true }))],
  ["pale words", "contrast", "darker", on(words({ color: "#c9c9c9" }))],
  ["dark words on a dark field", "contrast", "lighter", on(shape({ x: 30, y: 50, w: 170, h: 30, fill: "#14231f" }), words({ color: "#33413d" }))],
  ["words with little strength", "contrast", "darker", on(words({ opacity: 0.15 }))],
  ["words below a field", "covered", "front", on(words(), shape({ x: 30, y: 50, w: 120, h: 40, fill: "#dfe8f4" }))],
  ["words below a field that half hides them", "covered", "front", on(words(), shape({ x: 30, y: 50, w: 120, h: 40, fill: "#ffffff", opacity: 0.7 }))],
  ["words over words", "overlap", "apart", on(words(), words({ y: 63, text: "Fine paper" }))],
  ["turned words over words", "overlap", "apart", on(words({ size: 12 }), words({ x: 34, y: 62, w: 60, rotation: 8, text: "Fine paper" }))],
  ["words over a sign", "overlap", "apart", on(sign({ x: 60, y: 58 }), words())],
  ["a line through words", "overlap", "apart", on(words(), shape({ shape: "line", x: 36, y: 66, w: 80, h: 0.5 }))],
  ["a name that breaks onto the next line", "overlap", "one-line", on(words({ w: 40 }), words({ y: 74, text: "Fine paper" }))],
  ["a photo with 99 dots to the inch", "dpi", "smaller", on(picture({ w: 60, h: 60, ...small }))],
  ["a field that stops at the cut", "edge", "extend", on(shape({ x: 0, y: 0, w: W, h: 30 }))],
  ["a band on its side that stops at the cut", "edge", "extend", on(shape({ x: W - 34, y: 50, w: 60, h: 8, rotation: 90 }))],
  ["a photo that ends a millimetre before the edge", "edge", "extend", on(picture({ x: mm(1), y: -10, w: 100, h: H + 20 }))],
  ["a small field a millimetre from the edge", "edge", "inside", on(shape({ x: W - 20 - mm(1), y: 60, w: 20, h: 20 }))],
  ["a frame on the cut", "frame", "inside", on(shape({ x: 0, y: 0, w: W, h: H, fill: "", stroke: "#204a9c", strokeWidth: 1 }))],
  ["a frame a millimetre from the cut", "frame", "inside", on(shape({ x: mm(1), y: mm(1), w: W - mm(2), h: H - mm(2), fill: "", stroke: "#204a9c", strokeWidth: 1 }))],
  ["a line along the cut", "frame", "inside", on(shape({ shape: "line", x: 20, y: H - 2, w: 100, h: 0.5 }))],
  ["a circle that touches the cut", "frame", "inside", on(shape({ shape: "ellipse", x: W - 30, y: 60, w: 30, h: 30 }))],
  ["a hairline", "thin", "thicker", on(shape({ shape: "line", h: 0.1, y: 80 }))],
  ["a thin outline", "thin", "thicker", on(shape({ fill: "", stroke: "#111111", strokeWidth: 0.1 }))],
  ["a sign with thin lines", "thin", "thicker", on(sign({ stroke: 0.3 }))],
  ["a tiny code", "qr-size", "larger", on(code({ w: 16, h: 16, value: "https://example.com/a-rather-long-address/that-needs-many-squares" }))],
  ["a light code on black", "qr-colour", "dark-on-white", on(code({ color: "#ffffff", background: "#111111" }))],
  ["a code with little strength", "qr-colour", "dark-on-white", on(code({ opacity: 0.3 }))],
  ["a code without an empty edge", "qr-quiet", "quiet", on(shape({ x: 40, y: 20, w: 140, h: 110, fill: "#204a9c" }), code({ quiet: false }))],
  ["a code below a logo", "covered", "stronger", on(code({ ecc: "L" }), shape({ x: 88, y: 58, w: 24, h: 24, fill: "#204a9c" }))],
  ["a code without one of its corners", "covered", "front", on(code(), shape({ x: 60, y: 30, w: 20, h: 20, fill: "#204a9c" }))],
  ["made-up details on every card of a list", "sample", "sample", { ...on(words({ text: "", field: "phone" })), sampleFields: ["phone"], team: people }],
];

describe("each mistake is found, named and put right", () => {
  it.each(cases)("%s", (_, kind, fix, design) => {
    const found = wrong(design);
    expect(found.map((finding) => finding.kind)).toEqual([kind]);
    expect(findingText(found[0], design, "mm")).not.toMatch(/undefined|NaN|\{/);
    expect(found[0].fix?.kind).toBe(fix);
    expect(fixText(fix, "in").length).toBeGreaterThan(3);
    const after = found[0].fix!.apply(design);
    expect(wrong(after).map((finding) => findingText(finding, after, "mm"))).toEqual([]);
  });

  it("a button is only there when it leaves nothing new behind", () => {
    // What hands do to a card: push parts over the edge, shrink, bleach and turn them.
    let buttons = 0;
    for (const id of ["engraved", "creative", "corporate", "appointment"]) {
      const design = resizeDesign(templateDesign(id), W, H, "eu");
      for (const side of ["front", "back"] as const) {
        for (const el of design[side].elements) {
          const changes: Partial<CardElement>[] = [{ x: -12 }, { x: W - el.w + 12 }, { y: H - 6 }, { x: 3 }, ...(el.type === "text" ? [{ size: 3 }, { color: "#999999", opacity: 0.4 }, { size: el.size * 2.4 }, { rotation: 90 }] : [])];
          for (const change of changes) {
            const bad = patchElements(design, side, [el.id], () => change);
            const before = checkDesign(bad, { measure });
            for (const { id: mine, fix } of before) {
              if (!fix) continue;
              buttons += 1;
              const after = checkDesign(fix.apply(bad), { measure }).map((finding) => finding.id);
              expect(after, `${id} ${side} ${el.id} ${JSON.stringify(change)}`).not.toContain(mine);
              expect(after.filter((one) => !before.some((finding) => finding.id === one)), `${id} ${side} ${el.id} ${JSON.stringify(change)}`).toEqual([]);
            }
          }
        }
      }
    }
    expect(buttons).toBeGreaterThan(200);
  });

  it("a QR code without contents is named, but only a person can fill it", () => {
    const design = { ...on(code({ mode: "url", value: "" })), details: { ...blank().details, website: "" } };
    const [finding] = wrong(design);
    expect(finding.kind).toBe("qr-empty");
    expect(finding.fix).toBeUndefined();
  });
});

describe("limits, worked out by hand", () => {
  it("counts the pixels of a picture on an inch of the card", () => {
    // 72 points are one inch, so 240 pixels are 240 dpi.
    const [finding] = wrong(on(picture({ naturalWidth: 240, naturalHeight: 240 })));
    expect(finding.kind).toBe("dpi");
    expect(finding.value).toBeCloseTo(240, 1);
    expect(wrong(on(picture({ naturalWidth: 250, naturalHeight: 250 })))).toEqual([]);
  });

  it("counts only what a cropped picture shows", () => {
    // 1000 by 500 pixels fill a square inch: the height decides, half of the width is cut away.
    expect(wrong(on(picture({ naturalWidth: 480, naturalHeight: 240 })))[0].value).toBeCloseTo(240, 1);
  });

  it("lets letters of exactly 5 points through", () => {
    expect(kinds(on(words({ size: 5 })))).toEqual([]);
    expect(kinds(on(words({ size: 4.9 })))).toEqual(["small"]);
  });

  it("reads contrast on what really lies behind the words", () => {
    const white = words({ color: "#ffffff" });
    expect(kinds(on(white))).toEqual(["contrast"]);
    expect(kinds(on(shape({ x: 30, y: 50, w: 170, h: 30, fill: "#14231f" }), white))).toEqual([]);
  });

  it("measures the ink and not the box of a text", () => {
    // The box runs off the card, the letters do not.
    expect(kinds(on(words({ w: 400 })))).toEqual([]);
  });

  it("says a millimetre when it is a millimetre", () => {
    const near = on(words({ x: mm(1) }));
    expect(findingText(wrong(near)[0], near, "mm")).toBe("“\u2068Printed matter\u2069” stands 1 mm from the edge. The safe margin is 3 mm.");
    const frame = on(shape({ x: mm(1), y: mm(1), w: W - mm(2), h: H - mm(2), fill: "", stroke: "#204a9c", strokeWidth: 0.25 }));
    expect(findingText(wrong(frame)[0], frame, "in")).toContain("runs 0.04 in from the edge");
  });

  it("says nothing about what is meant like that", () => {
    const fine: [string, Design][] = [
      ["a border that fills the bleed", on(shape({ x: 0, y: 0, w: W, h: H, fill: "", stroke: "#204a9c", strokeWidth: 24 }))],
      ["a circle that runs off the card", on(shape({ shape: "ellipse", x: W - 30, y: 60, w: 60, h: 60 }))],
      ["a small logo on a strong code", on(code({ ecc: "H" }), shape({ x: 92, y: 62, w: 16, h: 16, fill: "#204a9c" }))],
      ["a sign on a strong code", on(code({ ecc: "H" }), sign({ x: 92, y: 62, w: 16, h: 16 }))],
      ["a line below words", on(words(), shape({ shape: "line", x: 40, y: 70.5, w: 60, h: 0.5 }))],
      ["a veil that leaves the words readable", on(words(), shape({ x: 30, y: 50, w: 120, h: 40, fill: "#ffffff", opacity: 0.2 }))],
      ["a white field at the edge of a white card", on(shape({ x: 0, y: 0, w: 40, h: 40, fill: "#ffffff" }))],
      ["parts beside the card", on(picture({ x: W + 40, ...small, w: 40, h: 40 }))],
    ];
    for (const [what, design] of fine) expect(kinds(design), what).toEqual([]);
  });

  it("says when another typeface has to help out", () => {
    const greek = on(words({ text: "Θεοδώρα" }));
    const [note] = checkDesign(greek, { measure });
    expect([note.kind, note.note, note.font, note.fix?.kind]).toEqual(["typeface", true, "manrope", "typeface"]);
    expect(findingText(note, greek, "mm")).toBe("“\u2068Θεοδώρα\u2069” is set in Manrope, because DM Sans does not have all of its letters.");
    expect(checkDesign(note.fix!.apply(greek), { measure })).toEqual([]);
    expect(checkDesign(on(words({ text: "山田 太郎" })), { measure }).map((finding) => [finding.kind, finding.note, finding.fix])).toEqual([["device", true, undefined]]);
  });

  it("leaves hidden and empty things alone", () => {
    expect(kinds(on(words({ x: -20, hidden: true })))).toEqual([]);
    expect(kinds(patchElements(on(words({ size: 3 })), "front", [], () => ({})))).toEqual(["small"]);
  });
});

describe("details from the sample", () => {
  it("are a note while they can be read on the card", () => {
    const design = templateDesign("classic");
    const shown = sampleFieldsShown(design);
    expect(shown).toContain("name");
    const note = checkDesign(design, { measure }).find((finding) => finding.kind === "sample");
    expect(note?.note).toBe(true);
    expect(sampleFieldsShown({ ...design, sampleFields: undefined })).toEqual([]);
  });
  it("is only named where somebody can see or read it", () => {
    const card = templateDesign("engraved");
    // The tagline stands nowhere on this card, and the code leaves it out as well.
    expect(card.details.tagline).not.toBe("");
    expect(sampleFieldsShown(card)).toEqual(["name", "title", "company", "phone", "email", "website", "address"]);
    const plain = { ...card, back: { ...card.back, elements: card.back.elements.filter(({ type }) => type !== "qr") } };
    expect(sampleFieldsShown(plain)).toEqual(["name", "title", "company", "phone", "email", "website"]);
    expect(sampleFieldsShown({ ...card, sampleFields: ["tagline"] })).toEqual([]);
  });
});

it("counts for each person what is wrong with that card alone", () => {
  const list = { ...on(words({ text: "", field: "phone" }), words({ y: 90, text: "", field: "name", x: -20 })), sampleFields: ["phone" as const], team: people };
  // The made-up number is the same for everybody and is said once.
  expect(kinds(list)).toEqual(["sample", "cut"]);
  expect(countFaults(list, { measure })).toBe(1);
});

it("puts the card of one person right in the design of everybody", () => {
  const base = templateDesign("engraved");
  const pale = patchElements({ ...base, sampleFields: [] }, "front", ["f2"], () => ({ color: "#f2f2f2" }));
  const person = (design: Design): Design => ({ ...design, details: { ...design.details, name: "Tariq Aziz" } });
  expect(kinds(person(pale))).toContain("contrast");
  const fixed = fixAll(pale, { measure }, person);
  expect(kinds(person(fixed))).toEqual([]);
  // Only the ink has changed. The name on the design is still the one that was there.
  expect(fixed.details).toEqual(pale.details);
});

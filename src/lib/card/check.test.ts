import { describe, expect, it } from "vitest";
import { checkDesign, fixAll, sampleFieldsShown, type FindingKind } from "./check";
import { findingText, fixText } from "./check-words";
import { addElements, patchElements } from "./ops";
import { resizeDesign } from "./resize";
import { mm, SIZE_PRESETS } from "./sizes";
import { TEMPLATES, templateDesign } from "./templates";
import { measure } from "./testing/measure";
import { uid, type CardElement, type Design, type ImageElement, type QrElement, type ShapeElement, type TextElement } from "./types";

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
const on = (...elements: CardElement[]) => addElements(blank(), "front", elements);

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

describe("each mistake is found, named and put right", () => {
  const cases: [FindingKind, Design][] = [
    ["bleed", { ...on(words()), bleed: 0 }],
    ["safe", on(words({ x: 3 }))],
    ["cut", on(words({ x: -20 }))],
    ["small", on(words({ size: 4 }))],
    ["contrast", on(words({ color: "#c9c9c9" }))],
    ["covered", on(words(), shape({ x: 30, y: 50, w: 120, h: 40, fill: "#dfe8f4" }))],
    ["thin", on(shape({ shape: "line", h: 0.1, y: 80 }))],
    ["edge", on(shape({ x: 0, y: 0, w: mm(85), h: 30 }))],
    ["qr-size", on(code({ w: 16, h: 16, value: "https://example.com/a-rather-long-address/that-needs-many-squares" }))],
    ["qr-colour", on(code({ color: "#ffffff", background: "#111111" }))],
    ["qr-quiet", on(shape({ x: 40, y: 20, w: 140, h: 110, fill: "#204a9c" }), code({ quiet: false }))],
  ];
  it.each(cases)("%s", (kind, design) => {
    const found = wrong(design);
    const mine = found.find((finding) => finding.kind === kind);
    expect(found.map((finding) => finding.kind)).toContain(kind);
    expect(findingText(mine!, design, "mm")).not.toMatch(/undefined|NaN|\{/);
    expect(mine!.fix, "it can be put right").toBeDefined();
    expect(fixText(mine!.fix!.kind, "in").length).toBeGreaterThan(3);
    const after = wrong(mine!.fix!.apply(design));
    expect(after.map((finding) => finding.id)).not.toContain(mine!.id);
    expect(after.length).toBeLessThan(found.length);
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

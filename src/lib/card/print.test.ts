import { crc32 as reference } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cutLines, fillSheets, sheetLayout } from "./export/sheet";
import { isOutOfSight, visiblePart } from "./hidden";
import { addElements } from "./ops";
import { onStock, STOCKS } from "./papers";
import { checkDesign } from "./check";
import { resizeDesign } from "./resize";
import { mm, SIZE_PRESETS } from "./sizes";
import { getTemplate, templateDesign, TEMPLATES } from "./templates";
import { measure } from "./testing/measure";
import type { Design, ShapeElement } from "./types";
import { crc32, zip } from "./zip";

const eu = { width: mm(85), height: mm(55), bleed: mm(3) };
const us = { width: 252, height: 144, bleed: 9 };

describe("a print sheet", () => {
  it.each([
    ["ten cards of 85 by 55 mm lie edge to edge on A4", eu, "a4", false, 2, 5, 10],
    ["nine with bleed around each, on A4 turned sideways", eu, "a4", true, 3, 3, 9],
    ["ten US cards on Letter", us, "letter", false, 2, 5, 10],
    ["eight with bleed", us, "letter", true, 2, 4, 8],
  ] as const)("%s", (_name, card, paper, gutter, cols, rows, count) => {
    const layout = sheetLayout(card, { paper, gutter });
    expect([layout.cols, layout.rows, layout.count]).toEqual([cols, rows, count]);
    // Centred, and inside of what a printer can reach.
    expect(layout.originX * 2 + layout.cols * layout.cellWidth).toBeCloseTo(layout.pageWidth, 6);
    expect(layout.originX).toBeGreaterThanOrEqual(24);
    expect(layout.originY).toBeGreaterThanOrEqual(24);
  });

  it("says when a card does not fit at all", () => {
    expect(sheetLayout({ width: mm(210), height: mm(210), bleed: 0 }, { paper: "a4", gutter: false }).count).toBe(0);
  });

  it("has one cut between cards that touch, and two where bleed lies between them", () => {
    const touching = cutLines(sheetLayout(eu, { paper: "a4", gutter: false }));
    expect([touching.xs.length, touching.ys.length]).toEqual([3, 6]);
    const apart = sheetLayout(eu, { paper: "a4", gutter: true });
    const { xs, ys } = cutLines(apart);
    expect([xs.length, ys.length]).toEqual([6, 6]);
    expect(xs[1] - xs[0]).toBeCloseTo(mm(85), 2);
    expect(xs[2] - xs[1]).toBeCloseTo(mm(6), 2);
  });

  it("goes on with a new sheet when one is full", () => {
    expect(fillSheets([3, 0, 2], 4)).toEqual([[0, 0, 0, 2], [2]]);
    expect(fillSheets([10], 10)).toHaveLength(1);
    expect(fillSheets([0], 10)).toEqual([]);
  });
});

describe("a card in another size", () => {
  const every = TEMPLATES.map(({ id }) => id);
  it.each(every)("%s keeps its proportions and stays on the card", (id) => {
    const from = templateDesign(id);
    for (const { width, height, id: size } of SIZE_PRESETS) {
      const to = resizeDesign(from, width, height, size);
      const scale = Math.min(width / from.width, height / from.height);
      to.front.elements.forEach((el, i) => {
        const before = from.front.elements[i];
        if (el.type === "qr" || el.type === "icon") expect(el.w / el.h, `${size} ${el.id}`).toBeCloseTo(before.w / before.h, 5);
        if (el.type === "qr") expect(el.w).toBeCloseTo(before.w * scale, 5);
        if (el.type === "text" && before.type === "text") expect(el.size, `${size} ${el.id}`).toBeGreaterThanOrEqual(Math.min(5, before.size) - 0.001);
      });
    }
  });
  it("is the very same object when the size stays", () => {
    const card = templateDesign("classic");
    expect(resizeDesign(card, card.width, card.height, card.sizeId)).toBe(card);
  });
});

describe("a card on another paper", () => {
  it("can still be read", () => {
    const card = resizeDesign(templateDesign("engraved"), mm(85), mm(55), "eu");
    for (const stock of STOCKS) {
      const laid = onStock(card, stock.color);
      const wrong = checkDesign(laid, { measure }).filter((finding) => !finding.note);
      expect(wrong.map((finding) => finding.id), stock.name).toEqual([]);
      expect(laid.front.background).toEqual({ type: "color", color: stock.color });
    }
  });
  it("stays as it is on its own", () => {
    const card = templateDesign("engraved");
    const color = card.front.background.type === "color" ? card.front.background.color : "";
    expect(onStock(card, color).front).toBe(card.front);
  });
});

describe("what nobody can see", () => {
  const card: Design = { ...templateDesign("minimal"), front: { background: { type: "color", color: "#ffffff" }, elements: [] } };
  const block = (id: string, change: Partial<ShapeElement> = {}): ShapeElement => ({ id, type: "shape", shape: "rect", x: 40, y: 40, w: 60, h: 40, rotation: 0, opacity: 1, fill: "#224466", stroke: "", strokeWidth: 0, radius: 0, ...change });
  const secret = { id: "secret", type: "text" as const, x: 50, y: 50, w: 40, h: 10, rotation: 0, opacity: 1, text: "Old", font: "dm-sans", weight: 400, size: 8, color: "#000000", spacing: 0, lineHeight: 1.2, align: "left" as const };
  const out = (...elements: Design["front"]["elements"]) => isOutOfSight(addElements(card, "front", elements), "front", 0, card.bleed, measure);
  it("is left out of the files", () => {
    expect(out(secret, block("lid"))).toBe(true);
    expect(out({ ...secret, x: 400 })).toBe(true);
  });
  it("stays when a part of it still shows", () => {
    expect(out(secret)).toBe(false);
    expect(out(secret, block("lid", { x: 60 }))).toBe(false);
    expect(out(secret, block("lid", { opacity: 0.9 }))).toBe(false);
    expect(out(secret, block("lid", { fill: "", stroke: "#000000", strokeWidth: 2 }))).toBe(false);
    expect(out(secret, block("lid", { shape: "ellipse", w: 44, h: 14, x: 48, y: 48 }))).toBe(false);
  });
  it("is cut off pictures", () => {
    const page = { x1: 0, y1: 0, x2: 100, y2: 100 };
    const square = { naturalWidth: 1000, naturalHeight: 1000, fit: "cover" as const };
    expect(visiblePart({ x: 0, y: 0, w: 100, h: 100 }, square, page)).toBeNull();
    const half = visiblePart({ x: -50, y: 0, w: 100, h: 100 }, square, page)!;
    expect(half.x).toBeGreaterThan(400);
    expect(half.w).toBeLessThan(600);
  });
});

describe("a ZIP", () => {
  it("can be read back, names and bytes", async () => {
    const files = [
      { name: "Zoë Müller.pdf", bytes: new TextEncoder().encode("one") },
      { name: "空.vcf", bytes: new Uint8Array(70_000).map((_, i) => (i * 31) & 255) },
      { name: "empty.txt", bytes: new Uint8Array(0) },
    ];
    const blob = zip(files, new Date(2026, 11, 22, 14, 30, 8));
    const view = new DataView(await blob.arrayBuffer());
    const text = (at: number, length: number) => new TextDecoder().decode(new Uint8Array(view.buffer, at, length));
    const end = view.byteLength - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(3);
    let at = view.getUint32(end + 16, true);
    for (const file of files) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const [length, title, local] = [view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint32(at + 42, true)];
      expect(text(at + 46, title)).toBe(file.name);
      expect(view.getUint32(local, true)).toBe(0x04034b50);
      const data = new Uint8Array(view.buffer, local + 30 + view.getUint16(local + 26, true), length);
      expect(data.length).toBe(file.bytes.length);
      expect(view.getUint32(at + 16, true)).toBe(reference(data));
      expect((view.getUint16(at + 14, true) >> 9) + 1980).toBe(2026);
      at += 46 + title;
    }
    expect(at).toBe(end);
  });
  it("counts its sums like everybody", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

it("every template of the first version is still there", () => {
  for (const id of ["minimal", "bold", "classic", "creative", "corporate", "dark", "photo", "vertical"]) expect(getTemplate(id).id).toBe(id);
});

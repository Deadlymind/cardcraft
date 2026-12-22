import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFPage } from "pdf-lib";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildCardPdf, pdfPageSize } from "./export/pdf";
import { buildSheetPdf } from "./export/sheet";
import { addElements } from "./ops";
import { resizeDesign } from "./resize";
import { mm } from "./sizes";
import { templateDesign } from "./templates";
import { fontFile } from "./testing/measure";
import type { Design, ShapeElement } from "./types";

// There is no browser here to measure letters, so the widths come from the font files.
vi.mock("./measure", async (original) => ({ ...(await original<typeof import("./measure")>()), browserMeasure: (await import("./testing/measure")).measure }));

beforeAll(() => {
  vi.stubGlobal("fetch", (address: string) => Promise.resolve(new Response(fontFile(address.replace(/^\/fonts\/|\.ttf$/g, "")) as BodyInit)));
});

const card = (): Design => resizeDesign(templateDesign("engraved"), mm(85), mm(55), "eu");
const open = async (bytes: Uint8Array) => PDFDocument.load(bytes);
/** What the page draws, as text. */
const drawing = (page: PDFPage): string => {
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => page.doc.context.lookup(ref)) : [contents];
  return streams.map((stream) => new TextDecoder("latin1").decode(stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : (stream as unknown as { getUnencodedContents(): Uint8Array }).getUnencodedContents())).join("\n");
};
const names = (page: PDFPage, kind: string): string[] => (page.node.Resources()?.lookupMaybe(PDFName.of(kind), PDFDict)?.keys() ?? []).map(String);

describe("the PDF for the printer", () => {
  it("has a page for each side, cut at the size of the card", async () => {
    const { bytes, pages, missing } = await buildCardPdf(card(), { sides: ["front", "back"], bleed: true, marks: false });
    const doc = await open(bytes);
    expect(pages).toBe(2);
    expect(missing).toEqual([]);
    for (const page of doc.getPages()) {
      const [trim, bleed] = [page.getTrimBox(), page.getBleedBox()];
      expect(trim.width).toBeCloseTo((85 / 25.4) * 72, 3);
      expect(trim.height).toBeCloseTo((55 / 25.4) * 72, 3);
      expect(bleed.width).toBeCloseTo((91 / 25.4) * 72, 3);
      expect(trim.x).toBeCloseTo((3 / 25.4) * 72, 3);
      expect(page.getSize()).toEqual({ width: bleed.width, height: bleed.height });
    }
  });

  it("makes room for crop marks, which stay outside of the bleed", async () => {
    const options = { sides: ["front" as const], bleed: true, marks: true };
    const { bytes } = await buildCardPdf(card(), options);
    const [page] = (await open(bytes)).getPages();
    const size = pdfPageSize(card(), options);
    expect(page.getSize().width).toBeCloseTo(size.width, 3);
    const bleed = page.getBleedBox();
    const lines = [...drawing(page).matchAll(/([\d.]+) ([\d.]+) m\s+([\d.]+) ([\d.]+) l\s+S/g)].map((line) => line.slice(1).map(Number));
    expect(lines.length).toBeGreaterThanOrEqual(8);
    for (const [x1, y1, x2, y2] of lines.slice(-8)) {
      const outside = (x: number, y: number) => x < bleed.x || x > bleed.x + bleed.width || y < bleed.y || y > bleed.y + bleed.height;
      expect(outside(x1, y1) && outside(x2, y2)).toBe(true);
    }
  });

  it("holds the words as text, in the font of the card", async () => {
    const { bytes } = await buildCardPdf(card(), { sides: ["front"], bleed: false, marks: false });
    const [page] = (await open(bytes)).getPages();
    expect(names(page, "Font").length).toBeGreaterThan(0);
    expect(drawing(page)).toMatch(/T[jJ]/);
    expect(page.getSize().width).toBeCloseTo((85 / 25.4) * 72, 3);
  });

  it("leaves out what is hidden, covered or beside the card", async () => {
    const plain: Design = { ...card(), front: { background: { type: "color", color: "#ffffff" }, elements: [] } };
    const words = (id: string, change = {}) => ({ id, type: "text" as const, x: 40, y: 60, w: 100, h: 10, rotation: 0, opacity: 1, text: "Secret", font: "lora", weight: 400, size: 9, color: "#000000", spacing: 0, lineHeight: 1.2, align: "left" as const, ...change });
    const lid: ShapeElement = { id: "lid", type: "shape", shape: "rect", x: 20, y: 40, w: 160, h: 60, rotation: 0, opacity: 1, fill: "#ffffff", stroke: "", strokeWidth: 0, radius: 0 };
    const texts = async (design: Design) => (drawing((await open((await buildCardPdf(design, { sides: ["front"], bleed: true, marks: false })).bytes)).getPages()[0]).match(/T[jJ]/g) ?? []).length;
    expect(await texts(addElements(plain, "front", [words("a")]))).toBe(1);
    expect(await texts(addElements(plain, "front", [words("a", { hidden: true })]))).toBe(0);
    expect(await texts(addElements(plain, "front", [words("a", { x: 500 })]))).toBe(0);
    expect(await texts(addElements(plain, "front", [words("a"), lid]))).toBe(0);
  });

  it("puts the parts for the foil on pages of their own, in black ink only", async () => {
    const design = card();
    expect(design.look?.parts.length).toBeGreaterThan(0);
    const { bytes, pages } = await buildCardPdf(design, { sides: ["front", "back"], bleed: true, marks: false, plate: true });
    expect(pages).toBe(4);
    const plate = drawing((await open(bytes)).getPages()[2]);
    expect(plate).toMatch(/0 0 0 1 k/);
    expect(plate).not.toMatch(/ rg\b/);
  });

  it("holds every font once, however many people are on it", async () => {
    const design = card();
    const team = Array.from({ length: 12 }, (_, i) => ({ ...design, details: { ...design.details, name: `Person ${i}` } }));
    const one = await buildCardPdf(design, { sides: ["front"], bleed: true, marks: false });
    const many = await buildCardPdf(team, { sides: ["front"], bleed: true, marks: false });
    expect(many.pages).toBe(12);
    expect(many.bytes.length).toBeLessThan(one.bytes.length * 1.4);
  });

  it("stops when it is told to", async () => {
    const stop = new AbortController();
    const seen: number[] = [];
    const work = buildCardPdf(Array.from({ length: 8 }, card), { sides: ["front"], bleed: true, marks: false }, { signal: stop.signal, progress: (done) => { seen.push(done); if (done === 3) stop.abort(); } });
    await expect(work).rejects.toThrow(/abort/i);
    expect(seen).toEqual([0, 1, 2, 3]);
  });
});

describe("the print sheet", () => {
  /** Where the embedded cards lie on a page, and which card it is. */
  const places = (page: PDFPage) =>
    [...drawing(page).matchAll(/1 0 0 1 ([\d.-]+) ([\d.-]+) cm[\s\S]*?\/([\w-]+) Do/g)].map(([, x, y, name]) => ({ x: Number(x), y: Number(y), name }));

  it("lays every back behind its own front", async () => {
    const design = card();
    const people = Array.from({ length: 10 }, (_, i) => ({ design: { ...design, details: { ...design.details, name: `Person ${i}` } }, copies: 1 }));
    const { bytes, layout, sheets } = await buildSheetPdf(people, { paper: "a4", backs: true, marks: true, gutter: false });
    expect([layout.count, sheets]).toEqual([10, 1]);
    const [fronts, backs] = (await open(bytes)).getPages().map(places);
    expect(fronts).toHaveLength(10);
    expect(backs).toHaveLength(10);
    fronts.forEach((front, i) => {
      // Turned like the page of a book, left becomes right and the height stays.
      expect(backs[i].x).toBeCloseTo(layout.pageWidth - front.x - layout.cellWidth, 2);
      expect(backs[i].y).toBeCloseTo(front.y, 2);
    });
    expect(new Set(fronts.map((one) => `${one.x} ${one.y}`)).size).toBe(10);
  });

  it("goes on with another sheet and prints as many copies as asked for", async () => {
    const design = card();
    const { bytes, sheets } = await buildSheetPdf([{ design, copies: 12 }, { design, copies: 0 }, { design, copies: 3 }], { paper: "letter", backs: false, marks: false, gutter: false });
    const pages = (await open(bytes)).getPages();
    expect(sheets).toBe(pages.length);
    expect(pages.reduce((sum, page) => sum + places(page).length, 0)).toBe(15);
  });

  it("says when the card is larger than the paper", async () => {
    await expect(buildSheetPdf([{ design: { ...card(), width: mm(210), height: mm(210) }, copies: 1 }], { paper: "a4", backs: false, marks: true, gutter: true })).rejects.toThrow(/too large/);
  });
});

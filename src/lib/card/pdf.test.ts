import { Duplex, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PrintScaling, decodePDFRawStream, type PDFPage } from "pdf-lib";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildCardPdf, pdfPageSize } from "./export/pdf";
import { buildSheetPdf } from "./export/sheet";
import { inkRects } from "./extent";
import { fontMetrics, FONTS } from "./fonts";
import { addElements } from "./ops";
import { resizeDesign } from "./resize";
import { mm } from "./sizes";
import { readTable } from "./table";
import { cardOf, readTeam } from "./team";
import { TEMPLATES, templateDesign } from "./templates";
import { fontFile, measure } from "./testing/measure";
import { readPdf, type PdfPage } from "./testing/read-pdf";
import { readContact, readQrIn } from "./testing/read-qr";
import { isRendered, layoutText, resolveText } from "./text";
import type { Design, ShapeElement, TextElement } from "./types";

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
    const { bytes, pages } = await buildCardPdf(card(), { sides: ["front", "back"], bleed: true, marks: false });
    const doc = await open(bytes);
    expect(pages).toBe(2);
    // The print window offers the real size, not one that fits the paper.
    expect(doc.catalog.getViewerPreferences()?.getPrintScaling()).toBe(PrintScaling.None);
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

const empty = (): Design => ({ ...card(), front: { background: { type: "color", color: "#ffffff" }, elements: [] } });
const words = (change: Partial<TextElement> = {}): TextElement => ({ id: "words", type: "text", x: 40, y: 60, w: 100, h: 10, rotation: 0, opacity: 1, text: "Fine paper", font: "dm-sans", weight: 400, size: 9, color: "#1a1a1a", spacing: 0, lineHeight: 1.3, align: "left", ...change });
/** Pictures are cut to size by a browser, so the browser tests look at them. */
const withoutPictures = (design: Design): Design => {
  const side = ({ background, elements }: Design["front"]) => ({ background: background.type === "image" ? { type: "color" as const, color: "#ffffff" } : background, elements: elements.filter(({ type }) => type !== "image") });
  return { ...design, front: side(design.front), back: side(design.back) };
};
const front = { sides: ["front" as const], bleed: true, marks: true };
const frontOf = async (design: Design): Promise<PdfPage> => (await readPdf((await buildCardPdf(design, front)).bytes))[0];
/** The code of a page, read back from its squares. */
const codeOn = (page: PdfPage): string => {
  const parts = page.shapes.reduce((most, { parts: own }) => (own.length > most.length ? own : most), [] as PdfPage["shapes"][number]["parts"]);
  const [x, y, x2] = [Math.min(...parts.map((part) => part.x1)), Math.min(...parts.map((part) => part.y1)), Math.max(...parts.map((part) => part.x2))];
  return readQrIn({ x, y, w: x2 - x }, (px, py) => parts.some((part) => px > part.x1 && px < part.x2 && py > part.y1 && py < part.y2)).text;
};

describe("what the printer gets, taken apart", () => {
  it.each(TEMPLATES.map(({ id }) => id))("%s has every word where the screen shows it", async (id) => {
    const design = withoutPictures(templateDesign(id));
    const pages = await readPdf((await buildCardPdf(design, { sides: ["front", "back"], bleed: true, marks: true })).bytes);
    for (const [i, side] of (["front", "back"] as const).entries()) {
      const expected = design[side].elements.flatMap((el) => {
        if (el.type !== "text" || !isRendered(el, design.details)) return [];
        const { size, face, lines } = layoutText(el, resolveText(el, design.details), measure);
        const rects = inkRects(el, design, measure);
        return lines.filter((line) => line.trim()).map((text, line) => ({ text, size, x: rects[line].x, y: rects[line].y + fontMetrics(face.key).capHeight * size }));
      });
      expect(pages[i].loose).toEqual([]);
      expect(pages[i].words.map(({ text }) => text)).toEqual(expected.map(({ text }) => text));
      pages[i].words.forEach((word, k) => {
        // A hundredth of a point is less than a hundredth of a millimetre.
        expect(word.x).toBeCloseTo(expected[k].x, 1);
        expect(word.y).toBeCloseTo(expected[k].y, 1);
        expect(word.size).toBeCloseTo(expected[k].size, 2);
      });
    }
  });

  it("can hold every typeface in every weight", async () => {
    const all = FONTS.flatMap(({ id, weights }) => weights.map((weight, i) => words({ id: `${id}-${weight}`, font: id, weight, x: 20 + i * 40, w: 80 })));
    const page = await frontOf(addElements(empty(), "front", all));
    expect(page.words).toHaveLength(all.length);
    expect(new Set(page.words.map(({ font }) => font)).size).toBe(all.length);
  });

  it("keeps to the edges of a box, and turns around its middle", async () => {
    const line = 9 * 1.3;
    const { words: found } = await frontOf(addElements(empty(), "front", [words({ align: "right", text: "Fine paper\nTwo" }), words({ id: "turned", x: 100, y: 50, w: 60, rotation: 90 })]));
    const [one, two, turned] = found;
    expect(one.x + measure(one.text, "dm-sans-400", 9)).toBeCloseTo(140, 1);
    expect(two.x + measure(two.text, "dm-sans-400", 9)).toBeCloseTo(140, 1);
    expect(two.y - one.y).toBeCloseTo(line, 2);
    // The middle of the box is (130, 50 + half a line). A quarter turn takes 30 to the left into 30 up.
    const below = one.y - 60 - line / 2;
    expect(turned.turn).toBeCloseTo(90, 3);
    expect(turned.x).toBeCloseTo(130 - below, 1);
    expect(turned.y).toBeCloseTo(50 + line / 2 - 30, 1);
  });

  it("prints black and grey with black ink alone, and colours as they are", async () => {
    const page = await frontOf(addElements(empty(), "front", [words({ color: "#000000" }), words({ id: "b", y: 80, color: "#808080" }), words({ id: "c", y: 100, color: "#cc3300" })]));
    expect(page.words.map(({ color }) => color)).toEqual(["0 g", "0.502 g", "0.8 0.2 0 rg"]);
  });

  it("holds letters that the chosen typeface lacks as text too, in one that has them", async () => {
    const texts = ["Nguyễn Thị Ánh", "Щербакова", "Θεοδώρα"];
    const page = await frontOf(addElements(empty(), "front", texts.map((text, i) => words({ id: `t${i}`, text, font: "dm-sans", y: 30 + i * 20 }))));
    expect(page.words.map(({ text, font }) => [text, font])).toEqual(texts.map((text) => [text, "Manrope-Regular"]));
    // A narrow space from a French phone number becomes one that the typeface has.
    const phone = await frontOf(addElements(empty(), "front", [words({ text: "01\u202f23\u202f45" })]));
    expect(phone.words.map(({ text, font }) => [text.replace(/\s/g, " "), font])).toEqual([["01 23 45", "DMSans-Regular"]]);
  });

  it("puts a picture on its place, with all of its dots", async () => {
    const src = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const { pictures } = await frontOf(addElements(empty(), "front", [{ id: "p", type: "image", x: 40, y: 30, w: 36, h: 36, rotation: 0, opacity: 1, src, naturalWidth: 1, naturalHeight: 1, fit: "cover", radius: 0 }]));
    expect(pictures).toHaveLength(1);
    const [{ x, y, w, h, width, height }] = pictures;
    expect([x, y, w, h].map((value) => Math.round(value * 100) / 100)).toEqual([40, 30, 36, 36]);
    expect([width, height]).toEqual([1, 1]);
  });

  it("gives everybody a card of their own, words and code", async () => {
    const list = 'Name,Job title,Email,Phone\n"Okafor, Mira",Studio lead,mira@x.example,+1 555 010 0142\n"Brandt, Anselm","Printer; ""letterpress""",,+1 555 010 0143\n"Vogt, Lena",,lena@x.example,';
    const { team } = readTeam(readTable(list));
    const design = { ...card(), team };
    const cards = team.people.map((person) => cardOf(design, person));
    const pages = await readPdf((await buildCardPdf(cards, { sides: ["front", "back"], bleed: true, marks: true })).bytes);
    expect(pages).toHaveLength(6);
    const expected = [["Mira Okafor", "Studio lead", "+1 555 010 0142", "mira@x.example"], ["Anselm Brandt", 'Printer; "letterpress"', "+1 555 010 0143", undefined], ["Lena Vogt", undefined, undefined, "lena@x.example"]];
    expected.forEach(([name, title, phone, email], i) => {
      const [face, back] = [pages[i * 2], pages[i * 2 + 1]];
      expect(face.words.map(({ text }) => text)).toEqual([name, title, phone, email, design.details.website].filter(Boolean));
      const contact = readContact(codeOn(back));
      expect([contact.FN?.[0], contact.TITLE?.[0], contact.TEL?.[0], contact.EMAIL?.[0]]).toEqual([name, title, phone, email]);
    });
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

  it("tells the printer how to turn the paper", async () => {
    const wish = async (design: Design, backs: boolean) => {
      const { bytes, layout } = await buildSheetPdf([{ design, copies: 1 }], { paper: "a4", backs, marks: true, gutter: false });
      const wishes = (await open(bytes)).catalog.getViewerPreferences();
      return [layout.landscape, wishes?.getPrintScaling(), wishes?.getDuplex()];
    };
    // The backs are mirrored from left to right, so the paper turns at an edge that stands upright.
    expect(await wish(card(), true)).toEqual([false, PrintScaling.None, Duplex.DuplexFlipLongEdge]);
    expect(await wish({ ...card(), width: mm(55), height: mm(85) }, true)).toEqual([true, PrintScaling.None, Duplex.DuplexFlipShortEdge]);
    expect(await wish(card(), false)).toEqual([false, PrintScaling.None, undefined]);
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

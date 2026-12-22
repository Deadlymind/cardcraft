// Helpers for the tests of the editor and the home page.
import { expect, type Locator, type Page } from "@playwright/test";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFObject, type PDFPage } from "pdf-lib";
import { settle } from "./site";

/** Opens the editor and waits until the right card lies on the mat. */
export async function openDesk(page: Page, address = "/editor/"): Promise<void> {
  await page.goto(address);
  await settle(page, 300);
  await expect(page.locator(".desk-room[data-opened]")).toBeVisible();
}
export const card = (page: Page): Locator => page.locator(".mat-card");
/** The words on the card, as the engine draws them. */
export const words = (page: Page, text: string): Locator => page.locator(".mat-card text", { hasText: text });
export const bar = (page: Page, name: string | RegExp): Locator => page.locator(".bar").getByRole("button", { name });
export const rail = (page: Page, name: string): Locator => page.getByRole("group", { name: "Panels" }).getByRole("button", { name, exact: true });
export const panel = (page: Page): Locator => page.locator(".desk-panel");
export const props = (page: Page): Locator => page.locator(".desk-props");
export const windowOf = (page: Page, name: string): Locator => page.getByRole("dialog", { name });
export const message = (page: Page, text: string | RegExp): Locator => page.locator(".k-toasts").getByText(text).first();
export const state = (page: Page): Locator => page.locator(".bar-state");
/** One of a few choices side by side. */
export const choice = (within: Locator, name: string | RegExp): Locator => within.getByRole("radio", { name, exact: typeof name === "string" });
/** What a slider or a number field says. */
export const number = async (field: Locator): Promise<number> => Number((await field.inputValue()).replace(/[^\d.-]/g, ""));

type Point = { x: number; y: number };
export async function middle(what: Locator): Promise<Point> {
  const box = await what.boundingBox();
  if (!box) throw new Error("There is nothing to point at.");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
/** Where a place on the card is in the window. In points from the corner of the cut card. */
export const onCard = (page: Page, x: number, y: number): Promise<Point> =>
  page.locator(".mat-card > svg").evaluate((svg, at) => {
    const { x: left, y: top } = new DOMPoint(at.x, at.y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!);
    return { x: left, y: top };
  }, { x, y });
export async function drag(page: Page, from: Point, to: Point, before?: () => Promise<unknown>): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await before?.();
  await page.mouse.up();
}

/** On a phone the settings of the export stand below the picture of the pages, not on it. */
export async function stacked(page: Page): Promise<void> {
  const [view, settings] = await Promise.all([".export-view", ".export-set"].map((place) => page.locator(place).boundingBox()));
  expect(settings!.y).toBeGreaterThanOrEqual(view!.y + view!.height);
}

/** Words that end in the next line, letter by letter, in any of these places. */
export const torn = (page: Page, places: string): Promise<string[]> =>
  page.evaluate((selector) => {
    const found = new Set<string>();
    for (const place of document.querySelectorAll<HTMLElement>(selector)) {
      if (!place.checkVisibility()) continue;
      const nodes = document.createTreeWalker(place, NodeFilter.SHOW_TEXT);
      while (nodes.nextNode()) {
        const node = nodes.currentNode as Text;
        for (const { index, 0: word } of node.data.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + word.length);
          const tops = [...range.getClientRects()].filter(({ width }) => width > 0).map(({ top }) => top);
          if (tops.length && Math.max(...tops) - Math.min(...tops) > 8) found.add(word);
        }
      }
    }
    return [...found];
  }, places);

/** Presses something and reads the file that comes out. */
export async function downloaded(page: Page, press: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([page.waitForEvent("download"), press()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk as Buffer);
  return { name: file.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

const decoded = (stream: PDFObject | undefined): string => (stream instanceof PDFRawStream ? new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode()) : "");
/** What a page draws, as text. */
export function drawing(page: PDFPage): string {
  const contents = page.node.Contents();
  return (contents instanceof PDFArray ? contents.asArray().map((ref) => page.doc.context.lookup(ref)) : [contents]).map(decoded).join("\n");
}
/** The words of a page, read the way a PDF reader finds them. */
export const wordsOf = (page: PDFPage): string[] => wordsIn(page.node.Resources(), drawing(page));
function wordsIn(resources: PDFDict | undefined, drawn: string): string[] {
  const fonts = resources?.lookupMaybe(PDFName.of("Font"), PDFDict);
  const forms = resources?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  const letters = new Map<string, Map<string, string>>();
  for (const key of fonts?.keys() ?? []) {
    const map = new Map<string, string>();
    for (const [, block] of decoded(fonts!.lookup(key, PDFDict).lookup(PDFName.of("ToUnicode"))).matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
      for (const [, sign, text] of block.matchAll(/<([\da-f]+)>\s*<([\da-f]+)>/gi)) map.set(sign.toUpperCase(), String.fromCharCode(...(text.match(/.{4}/g) ?? []).map((code) => parseInt(code, 16))));
    letters.set(String(key), map);
  }
  const found: string[] = [];
  let now: Map<string, string> | undefined;
  for (const [, font, one, several, form] of drawn.matchAll(/(\/\S+) [\d.]+ Tf|<([\da-f]*)> Tj|\[([^\]]*)\] TJ|(\/\S+) Do/gi)) {
    if (font) now = letters.get(font);
    else if (form) {
      // On a print sheet every card is a small drawing of its own. A picture is not looked into.
      const inner = forms?.lookup(PDFName.of(form.slice(1)));
      if (inner instanceof PDFRawStream && inner.dict.lookup(PDFName.of("Subtype")) === PDFName.of("Form")) found.push(...wordsIn(inner.dict.lookupMaybe(PDFName.of("Resources"), PDFDict), decoded(inner)));
    } else found.push(((one ?? [...several.matchAll(/<([\da-f]*)>/gi)].map((part) => part[1]).join("")).match(/.{4}/g) ?? []).map((sign) => now?.get(sign.toUpperCase()) ?? "?").join(""));
  }
  return found;
}
export async function readPdf(bytes: Buffer): Promise<{ pages: PDFPage[]; words: string[][]; title: string }> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  return { pages, words: pages.map(wordsOf), title: doc.getTitle() ?? "" };
}

/** The files in a ZIP that was written without packing. */
export function readZip(bytes: Buffer): { name: string; bytes: Buffer }[] {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const files: { name: string; bytes: Buffer }[] = [];
  let at = bytes.readUInt32LE(end + 16);
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i += 1) {
    const [size, name, extra, comment, start] = [bytes.readUInt32LE(at + 20), bytes.readUInt16LE(at + 28), bytes.readUInt16LE(at + 30), bytes.readUInt16LE(at + 32), bytes.readUInt32LE(at + 42)];
    const from = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
    files.push({ name: bytes.toString("utf8", at + 46, at + 46 + name), bytes: bytes.subarray(from, from + size) });
    at += 46 + name + extra + comment;
  }
  return files;
}

/** The size of a PNG in pixels, and how many of them it says stand in an inch. */
export function readPng(bytes: Buffer): { width: number; height: number; dpi: number } {
  const at = bytes.indexOf("pHYs");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), dpi: at < 0 ? 0 : Math.round(bytes.readUInt32BE(at + 4) * 0.0254) };
}

/** Everything that is stored of the cards, straight from the browser. */
export const stored = (page: Page): Promise<{ id: string; name: string; details: Record<string, string> }[]> =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("cardcraft", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("designs", { keyPath: "id" });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const all = request.result.transaction("designs").objectStore("designs").getAll();
          all.onsuccess = () => {
            request.result.close();
            resolve(all.result);
          };
        };
      }),
  );
/** Puts cards into the storage, the way the version before the redesign did it. */
export async function store(page: Page, cards: readonly { id: string }[], current?: string): Promise<void> {
  await page.evaluate(
    ([list, id]) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("cardcraft", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("designs", { keyPath: "id" });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const work = request.result.transaction("designs", "readwrite");
          for (const one of list as unknown[]) work.objectStore("designs").put(one);
          work.oncomplete = () => {
            request.result.close();
            if (id) localStorage.setItem("cardcraft:current", id as string);
            resolve();
          };
        };
      }),
    [cards, current ?? null] as const,
  );
}

/** Something is dropped on the page from outside. */
export async function dropped(page: Page, files: readonly { name: string; mimeType: string; buffer: Buffer }[], at = "body"): Promise<void> {
  const data = await page.evaluateHandle((list) => {
    const transfer = new DataTransfer();
    for (const { name, type, text } of list) transfer.items.add(new File([Uint8Array.from(atob(text), (sign) => sign.charCodeAt(0))], name, { type }));
    return transfer;
  }, files.map(({ name, mimeType, buffer }) => ({ name, type: mimeType, text: buffer.toString("base64") })));
  for (const event of ["dragenter", "dragover", "drop"]) await page.locator(at).first().dispatchEvent(event, { dataTransfer: data });
}

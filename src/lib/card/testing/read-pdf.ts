import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, type PDFObject } from "pdf-lib";

/**
 * Takes a PDF apart, for the tests: what stands where on every page, as a printer sees it. Places are in points from
 * the upper left corner of the cut card, like the places in the design.
 */

type Matrix = readonly [number, number, number, number, number, number];
type Token = { kind: "number"; value: number } | { kind: "name" | "hex" | "operator" | "other"; value: string } | { kind: "list"; value: Token[] };

export interface Word {
  text: string;
  font: string;
  size: number;
  x: number;
  /** The line the letters stand on. */
  y: number;
  color: string;
  /** Degrees, clockwise. */
  turn: number;
}
export interface Shape {
  color: string;
  /** The bounds of each closed part. */
  parts: { x1: number; y1: number; x2: number; y2: number }[];
}
export interface Picture {
  width: number;
  height: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** One bit for each dot, printed in the ink that is chosen then. */
  stencil: boolean;
  /** How much of a stencil lets the ink through, from 0 to 1. */
  inked: number;
  color: string;
}
export interface PdfPage {
  size: { w: number; h: number };
  trim: { w: number; h: number };
  bleed: { w: number; h: number };
  words: Word[];
  shapes: Shape[];
  pictures: Picture[];
  /** Fonts that are not in the file. */
  loose: string[];
}

const latin = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
const contentOf = (stream: PDFObject | undefined): string => latin(stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : (stream as unknown as { getUnencodedContents(): Uint8Array }).getUnencodedContents());

/** The operators of a page with what stands before them. */
function read(source: string): { operator: string; args: Token[] }[] {
  const parts = source.match(/<<[\s\S]*?>>|<[0-9A-Fa-f\s]*>|\((?:\\.|[^\\)])*\)|\[|\]|\/[^\s/[\]<>()]*|[^\s/[\]<>()]+/g) ?? [];
  const steps: { operator: string; args: Token[] }[] = [];
  let args: Token[] = [];
  let list: Token[] | null = null;
  for (const part of parts) {
    if (part === "[") {
      list = [];
      continue;
    }
    if (part === "]") {
      args.push({ kind: "list", value: list ?? [] });
      list = null;
      continue;
    }
    const token: Token = /^[+-]?[\d.]+$/.test(part)
      ? { kind: "number", value: Number(part) }
      : part.startsWith("/")
        ? { kind: "name", value: part.slice(1) }
        : part.startsWith("<<") || part.startsWith("(")
          ? { kind: "other", value: part }
          : part.startsWith("<")
            ? { kind: "hex", value: part.slice(1, -1) }
            : { kind: "operator", value: part };
    if (list) list.push(token);
    else if (token.kind !== "operator") args.push(token);
    else {
      steps.push({ operator: token.value, args });
      args = [];
    }
  }
  return steps;
}

/** What the numbers in the text of a font stand for, from the table that lets people copy words out of a PDF. */
function lettersOf(source: string): Map<number, string> {
  const letters = new Map<number, string>();
  const word = (hex: string) => String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((four) => parseInt(four, 16)));
  for (const [, block] of source.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, from, to] of block.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) letters.set(parseInt(from, 16), word(to));
  return letters;
}

const multiply = (a: Matrix, b: Matrix): Matrix => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const move = (m: Matrix, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

export async function readPdf(bytes: Uint8Array): Promise<PdfPage[]> {
  const doc = await PDFDocument.load(bytes);
  const { context } = doc;
  return doc.getPages().map((page) => {
    const [trim, bleed] = [page.getTrimBox(), page.getBleedBox()];
    const { width, height } = page.getSize();
    const at = (m: Matrix, x: number, y: number) => {
      const p = move(m, x, y);
      return { x: p.x - trim.x, y: trim.y + trim.height - p.y };
    };
    const resources = page.node.Resources();
    const entries = (kind: string) => new Map((resources?.lookupMaybe(PDFName.of(kind), PDFDict)?.entries() ?? []).map(([name, value]) => [name.toString().slice(1), value] as const));
    const loose: string[] = [];
    const fonts = new Map(
      [...entries("Font")].map(([name, ref]) => {
        const font = context.lookup(ref, PDFDict);
        const title = String(font.get(PDFName.of("BaseFont"))).slice(1);
        const face = font.lookup(PDFName.of("DescendantFonts"), PDFArray).lookup(0, PDFDict).lookup(PDFName.of("FontDescriptor"), PDFDict);
        if (!["FontFile", "FontFile2", "FontFile3"].some((key) => face.get(PDFName.of(key)))) loose.push(title);
        return [name, { title: title.replace(/-\d+$/, ""), letters: lettersOf(contentOf(context.lookup(font.get(PDFName.of("ToUnicode"))))) }] as const;
      }),
    );
    const images = entries("XObject");
    const result: PdfPage = { size: { w: width, h: height }, trim: { w: trim.width, h: trim.height }, bleed: { w: bleed.width, h: bleed.height }, words: [], shapes: [], pictures: [], loose };

    const contents = page.node.Contents();
    const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => context.lookup(ref)) : [contents];
    let state: { matrix: Matrix; color: string } = { matrix: [1, 0, 0, 1, 0, 0], color: "0 g" };
    const kept: (typeof state)[] = [];
    let words: Matrix = [1, 0, 0, 1, 0, 0];
    let font = { name: "", size: 0 };
    let parts: { x: number; y: number }[][] = [];
    for (const { operator, args } of read(streams.map(contentOf).join("\n"))) {
      const n = args.map((arg) => (arg.kind === "number" ? arg.value : 0));
      const point = (i: number) => parts.at(-1)?.push(at(state.matrix, n[i], n[i + 1]));
      if (operator === "q") kept.push({ ...state });
      else if (operator === "Q") state = kept.pop() ?? state;
      else if (operator === "cm") state.matrix = multiply(n as unknown as Matrix, state.matrix);
      else if (/^(rg|g|k)$/.test(operator)) state.color = `${n.map((value) => +value.toFixed(3)).join(" ")} ${operator}`;
      else if (operator === "m") parts.push([at(state.matrix, n[0], n[1])]);
      else if (operator === "l") point(0);
      else if (operator === "c") [0, 2, 4].forEach(point);
      else if (operator === "re") parts.push([at(state.matrix, n[0], n[1]), at(state.matrix, n[0] + n[2], n[1] + n[3])]);
      else if (/^[fFbB]\*?$/.test(operator)) {
        result.shapes.push({ color: state.color, parts: parts.map((part) => ({ x1: Math.min(...part.map((p) => p.x)), y1: Math.min(...part.map((p) => p.y)), x2: Math.max(...part.map((p) => p.x)), y2: Math.max(...part.map((p) => p.y)) })) });
        parts = [];
      } else if (/^[nsS]$/.test(operator)) parts = [];
      else if (operator === "BT") words = [1, 0, 0, 1, 0, 0];
      else if (operator === "Tm") words = n as unknown as Matrix;
      else if (operator === "Td") words = multiply([1, 0, 0, 1, n[0], n[1]], words);
      else if (operator === "Tf") font = { name: String(args[0].value), size: n[1] };
      else if (operator === "Tj" || operator === "TJ") {
        const list = args[0].kind === "list" ? args[0].value : args;
        const known = fonts.get(font.name);
        const m = multiply(words, state.matrix);
        const text = list.map((token) => (token.kind === "hex" ? (token.value.match(/.{4}/g) ?? []).map((four) => known?.letters.get(parseInt(four, 16)) ?? "\ufffd").join("") : "")).join("");
        result.words.push({ text, font: known?.title ?? "", size: font.size * Math.hypot(m[2], m[3]), ...at(m, 0, 0), color: state.color, turn: (Math.atan2(-m[1], m[0]) * 180) / Math.PI });
      } else if (operator === "Do") {
        const image = context.lookup(images.get(String(args[0].value)));
        if (!(image instanceof PDFRawStream) || image.dict.get(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
        const pixels = (key: string) => image.dict.lookup(PDFName.of(key), PDFNumber).asNumber();
        const [a, b] = [at(state.matrix, 0, 1), at(state.matrix, 1, 0)];
        const stencil = String(image.dict.get(PDFName.of("ImageMask"))) === "true";
        const dots = stencil ? decodePDFRawStream(image).decode().reduce((sum, eight) => sum + eight.toString(2).replaceAll("0", "").length, 0) : 0;
        result.pictures.push({ width: pixels("Width"), height: pixels("Height"), x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, stencil, inked: dots / pixels("Width") / pixels("Height"), color: state.color });
      }
    }
    return result;
  });
}

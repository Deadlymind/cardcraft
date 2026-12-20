import qrcode from "qrcode-generator";
import type { Details, QrElement } from "./types";
import { buildVCard, normalizeUrl } from "./vcard";

export interface QrMatrix {
  /** Modules per side, without the quiet zone. */
  size: number;
  dark: boolean[];
}

const cache = new Map<string, QrMatrix | null>();

/** What the QR code says: a vCard built from the details, or a web address. */
export function qrPayload(el: Pick<QrElement, "mode" | "value">, details: Details): string {
  if (el.mode === "url") return normalizeUrl(el.value.trim() || details.website);
  return buildVCard(details, { compact: true });
}

/** Generates the module matrix locally. Returns null when the text is empty or too long for a QR code. */
export function qrMatrix(text: string, ecc: QrElement["ecc"]): QrMatrix | null {
  if (!text) return null;
  const key = `${ecc}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let matrix: QrMatrix | null = null;
  try {
    const bytes = new TextEncoder().encode(text);
    // The library takes "binary strings": one character per byte. Feeding it UTF-8 bytes this way
    // keeps accented names intact when the phone decodes the code as UTF-8.
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    const qr = qrcode(0, ecc);
    qr.addData(binary, "Byte");
    qr.make();
    const size = qr.getModuleCount();
    const dark: boolean[] = [];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark.push(qr.isDark(r, c));
    matrix = { size, dark };
  } catch {
    matrix = null;
  }
  if (cache.size > 200) cache.clear();
  cache.set(key, matrix);
  return matrix;
}

export const QUIET_MODULES = 4;

/**
 * The dark modules as one SVG path in a unit-less grid, with runs on a row merged into single
 * rectangles. `total` is the grid size including the quiet zone when one is requested.
 */
export function qrPath(matrix: QrMatrix, quiet: boolean): { d: string; total: number } {
  const offset = quiet ? QUIET_MODULES : 0;
  let d = "";
  for (let r = 0; r < matrix.size; r++) {
    let c = 0;
    while (c < matrix.size) {
      if (!matrix.dark[r * matrix.size + c]) {
        c += 1;
        continue;
      }
      let end = c;
      while (end + 1 < matrix.size && matrix.dark[r * matrix.size + end + 1]) end += 1;
      d += `M${c + offset} ${r + offset}h${end - c + 1}v1h-${end - c + 1}z`;
      c = end + 1;
    }
  }
  return { d, total: matrix.size + offset * 2 };
}

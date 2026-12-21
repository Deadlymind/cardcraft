import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { CardSvg } from "@/components/card/card-svg";
import { fontFaceCss } from "../fonts";
import { inlineImages } from "../image";
import { artworkText, browserMeasure, ensureArtworkFonts, usedFontKeys } from "../measure";
import type { Design, SideKey } from "../types";
import { fontDataUrl, scriptFontCss } from "./font-data";

export interface PngOptions {
  dpi: number;
  /** Include the bleed area around the trim edge. */
  bleed: boolean;
}

/** Pixel size of an exported side. */
export function pngSize(design: Design, options: PngOptions): { width: number; height: number } {
  const bleed = options.bleed ? design.bleed : 0;
  return {
    width: Math.round(((design.width + bleed * 2) / 72) * options.dpi),
    height: Math.round(((design.height + bleed * 2) / 72) * options.dpi),
  };
}

/**
 * One side as a standalone SVG document: the same markup the editor shows, with the fonts and
 * pictures embedded so it can be rasterised without touching the network.
 */
export async function renderSvg(source: Design, side: SideKey, bleed: number, size?: { width: number; height: number }): Promise<string> {
  const design = await inlineImages(source);
  const keys = usedFontKeys(design);
  await ensureArtworkFonts(design, keys);
  const urls = new Map<string, string>();
  await Promise.all(keys.map(async (k) => urls.set(k, await fontDataUrl(k))));
  const fontCss = fontFaceCss(keys, (k) => urls.get(k) ?? "") + await scriptFontCss(artworkText(design));
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(<CardSvg design={design} side={side} measure={browserMeasure} bleed={bleed} fontCss={fontCss} width={size?.width} height={size?.height} preserveAspectRatio={size ? "none" : undefined} />);
    });
    const svg = host.querySelector("svg");
    if (!svg) throw new Error("Could not render the card");
    return new XMLSerializer().serializeToString(svg);
  } finally {
    root.unmount();
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Writes the print resolution into the PNG (a pHYs chunk) so layout software places it at its real size. */
export function setPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  const IHDR_END = 33;
  if (png.length < IHDR_END || png[1] !== 0x50) return png;
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, IHDR_END), 0);
  out.set(chunk, IHDR_END);
  out.set(png.subarray(IHDR_END), IHDR_END + chunk.length);
  return out;
}

/** Rasterises one side to a PNG at the requested resolution. */
export async function renderPng(design: Design, side: SideKey, options: PngOptions): Promise<Blob> {
  const size = pngSize(design, options);
  const svg = await renderSvg(design, side, options.bleed ? design.bleed : 0, size);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not rasterise the card"));
      img.src = url;
    });
    if (img.decode) await img.decode().catch(() => undefined);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available in this browser");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not encode the PNG");
    const bytes = setPngDpi(new Uint8Array(await blob.arrayBuffer()), options.dpi);
    return new Blob([bytes as BlobPart], { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

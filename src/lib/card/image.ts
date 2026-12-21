import type { Design, Side } from "./types";

export interface LoadedImage {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}

const MAX_SIDE = 2400;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the file"));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The browser could not open this image"));
    img.src = src;
  });
}

/**
 * Reads a picked image entirely in the browser and stores it as a PNG or JPEG data URL, the two
 * formats a PDF can embed. JPEGs stay JPEG; everything else (PNG, WebP, GIF, SVG, AVIF) becomes
 * PNG so transparency survives. Very large pictures are scaled down to 2400 px on the long side,
 * which is still more than 600 DPI across a business card.
 */
export async function fileToImage(file: Blob): Promise<LoadedImage> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("That image is larger than 25 MB");
  const original = await readAsDataUrl(file);
  const img = await loadImage(original);
  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (!width || !height) {
    // SVG files without a size: give them a sensible raster size.
    width = 1200;
    height = 1200;
  }
  const isJpeg = file.type === "image/jpeg";
  const isPng = file.type === "image/png";
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  // Only PNGs pass through untouched. A JPEG is redrawn so that an EXIF rotation is baked in: the PDF
  // embeds the raw pixels and would otherwise show the photo on its side.
  if (scale === 1 && isPng && img.naturalWidth) {
    return { src: original, naturalWidth: width, naturalHeight: height };
  }
  const isVector = file.type === "image/svg+xml";
  const outScale = isVector ? MAX_SIDE / Math.max(width, height) : scale;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * outScale));
  canvas.height = Math.max(1, Math.round(height * outScale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const src = isJpeg ? canvas.toDataURL("image/jpeg", 0.92) : canvas.toDataURL("image/png");
  return { src, naturalWidth: canvas.width, naturalHeight: canvas.height };
}

const inlined = new Map<string, Promise<string>>();

function inlineSrc(src: string): Promise<string> {
  if (src.startsWith("data:")) return Promise.resolve(src);
  let pending = inlined.get(src);
  if (!pending) {
    pending = fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error("Could not open that image");
        return r.blob();
      })
      .then(readAsDataUrl);
    inlined.set(src, pending);
    pending.catch(() => inlined.delete(src));
  }
  return pending;
}

/** True when a bundled sample picture is still referenced by path instead of being stored in the design. */
export function hasLinkedImages(design: Design): boolean {
  return [design.front, design.back].some(
    (s) => (s.background.type === "image" && !s.background.src.startsWith("data:")) || s.elements.some((e) => e.type === "image" && !e.src.startsWith("data:")),
  );
}

/** Replaces bundled sample pictures by data URLs so the design is self-contained. */
export async function inlineImages(design: Design): Promise<Design> {
  if (!hasLinkedImages(design)) return design;
  const side = async (s: Side): Promise<Side> => ({
    background: s.background.type === "image" ? { ...s.background, src: await inlineSrc(s.background.src) } : s.background,
    elements: await Promise.all(s.elements.map(async (e) => (e.type === "image" ? { ...e, src: await inlineSrc(e.src) } : e))),
  });
  return { ...design, front: await side(design.front), back: await side(design.back) };
}

export function dataUrlBytes(src: string): { bytes: Uint8Array; mime: string } {
  const comma = src.indexOf(",");
  const mime = src.slice(5, src.indexOf(";"));
  const binary = atob(src.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { bytes, mime };
}

import { picture } from "@/kit/picture";
import type { Crop } from "./hidden";
import type { Design, Side } from "./types";

export interface LoadedImage {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
}

const MAX_SIDE = 2400;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
/** What the file field, a drop and a paste may bring. */
export const IMAGE_TYPES = ".png,.jpg,.jpeg,.webp,.gif,.svg,.avif,image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif";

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

/** An SVG without a width and a height has only a shape. Browsers disagree about its size, so it gets one. */
export function sizeSvg(text: string): string {
  const drawing = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (drawing.localName !== "svg") throw new Error("The browser could not open this image");
  const length = (name: string) => {
    const value = drawing.getAttribute(name) ?? "";
    return /^\s*[\d.]+\s*(px|pt|mm|cm|in|pc|q)?\s*$/i.test(value) ? Number.parseFloat(value) : 0;
  };
  if (length("width") > 0 && length("height") > 0) return text;
  const box = (drawing.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [w, h] = box.length === 4 && box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : [300, 150];
  const scale = 1000 / Math.max(w, h);
  drawing.setAttribute("width", String(w * scale));
  drawing.setAttribute("height", String(h * scale));
  return new XMLSerializer().serializeToString(drawing);
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser");
  ctx.imageSmoothingQuality = "high";
  return [canvas, ctx];
}

/**
 * Reads a picked image entirely in the browser and stores it as a PNG or JPEG data URL, the two
 * formats a PDF can embed. JPEGs stay JPEG; everything else (PNG, WebP, GIF, SVG, AVIF) becomes
 * PNG so transparency survives. Very large pictures are scaled down to 2400 px on the long side,
 * which is still more than 600 dpi across a business card.
 */
export async function fileToImage(file: File | Blob): Promise<LoadedImage> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("That image is larger than 25 MB");
  // Files from some folders come without a type, only with their name.
  const isVector = file.type === "image/svg+xml" || ("name" in file && /\.svg$/i.test(file.name));
  const isJpeg = file.type === "image/jpeg";
  const original = await readAsDataUrl(isVector ? new Blob([sizeSvg(await file.text())], { type: "image/svg+xml" }) : file);
  const img = await loadImage(original);
  const { naturalWidth: width, naturalHeight: height } = img;
  if (!width || !height) throw new Error("The browser could not open this image");
  const fits = Math.max(width, height) <= MAX_SIDE;
  // Only PNGs pass through untouched. A JPEG is redrawn so that an EXIF rotation is baked in: the PDF
  // embeds the raw pixels and would otherwise show the photo on its side. That also drops where it was taken.
  if (fits && file.type === "image/png") return { src: original, naturalWidth: width, naturalHeight: height };
  const scale = isVector || !fits ? MAX_SIDE / Math.max(width, height) : 1;
  const [canvas, ctx] = canvasOf(width * scale, height * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const src = await readAsDataUrl(await picture(canvas, isJpeg ? "image/jpeg" : "image/png", 0.92));
  return { src, naturalWidth: canvas.width, naturalHeight: canvas.height };
}

/** Cuts a part out of a stored picture, in the same format. */
export async function cropPicture(src: string, part: Crop): Promise<string> {
  const img = await loadImage(src);
  const [canvas, ctx] = canvasOf(part.w, part.h);
  ctx.drawImage(img, part.x, part.y, part.w, part.h, 0, 0, canvas.width, canvas.height);
  const type = src.startsWith("data:image/jpeg") ? "image/jpeg" : "image/png";
  return readAsDataUrl(await picture(canvas, type, 0.95));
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

"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { PictureLook } from "./behind";
import type { Design } from "./types";

/**
 * A quick look at the pictures of a card, small enough to ask for the colour of a place at once.
 * The print check needs it to say whether a text can be read on a photo.
 */

const SIDE = 64;
const seen = new Map<string, ImageData | null>();
const listeners = new Set<() => void>();
let version = 0;

async function open(src: string): Promise<void> {
  seen.set(src, null);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen) return;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(img, 0, 0, SIDE, SIDE);
    seen.set(src, pen.getImageData(0, 0, SIDE, SIDE));
    version += 1;
    for (const listener of listeners) listener();
  } catch {
    // It stays unknown, and the check says nothing about texts on it.
  }
}

export const pictureLook: PictureLook = (src, u, v) => {
  const data = seen.get(src)?.data;
  if (!data) return null;
  const at = (Math.min(SIDE - 1, Math.max(0, Math.floor(v * SIDE))) * SIDE + Math.min(SIDE - 1, Math.max(0, Math.floor(u * SIDE)))) * 4;
  return [data[at] / 255, data[at + 1] / 255, data[at + 2] / 255, data[at + 3] / 255];
};

const picturesOf = (design: Design): string[] =>
  [design.front, design.back].flatMap((side) => [...(side.background.type === "image" ? [side.background.src] : []), ...side.elements.flatMap((el) => (el.type === "image" ? [el.src] : []))]);

/** Looks at every picture of the card. The number changes when there is something new to know. */
export function usePictures(design: Design): number {
  useEffect(() => {
    for (const src of picturesOf(design)) if (!seen.has(src)) void open(src);
  }, [design]);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => 0,
  );
}

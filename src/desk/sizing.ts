"use client";
import { resizeDesign } from "@/lib/card/resize";
import { CUSTOM_SIZE_LIMITS, SIZE_PRESETS } from "@/lib/card/sizes";
import type { Design } from "@/lib/card/types";
import { edit, theCard } from "./store";

/** The card before its size was changed, and what became of it. */
let last: { from: Design; to: Design } | null = null;

/**
 * Another size for the card. Several changes in a row, as when somebody types a number, all start from the
 * same card, so nothing shrinks a little more with every key, and going straight back restores it exactly.
 */
export function resizeFrom(now: Design, before: { from: Design; to: Design } | null, width: number, height: number, sizeId: string): { from: Design; to: Design } {
  const from = before && before.to === now ? before.from : now;
  return { from, to: resizeDesign(from, width, height, sizeId) };
}

export function resizeTo(width: number, height: number, sizeId: string): void {
  const { min, max } = CUSTOM_SIZE_LIMITS;
  const fit = (length: number) => Math.min(max, Math.max(min, length));
  last = resizeFrom(theCard(), last, fit(width), fit(height), sizeId);
  const { to } = last;
  edit(() => to, "size");
}

export function takePreset(id: string): void {
  const preset = SIZE_PRESETS.find((one) => one.id === id);
  const { width, height } = theCard();
  if (!preset) resizeTo(width, height, "custom");
  else if (height > width) resizeTo(preset.height, preset.width, id);
  else resizeTo(preset.width, preset.height, id);
}

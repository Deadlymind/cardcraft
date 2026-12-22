"use client";
import { useSyncExternalStore } from "react";
import { browserMeasure, fontsVersion, subscribeFonts } from "./measure";
import type { Measure } from "./text";

/**
 * Text widths of the fonts that have arrived so far, or null while the page is still as it came from
 * the server. The function changes with every font, so whatever depends on it is worked out again.
 */
let known = -1;
let current: Measure = browserMeasure;

function now(): Measure {
  if (known !== fontsVersion()) {
    known = fontsVersion();
    current = (text, key, size, kern) => browserMeasure(text, key, size, kern);
  }
  return current;
}

export function useMeasure(): Measure | null {
  return useSyncExternalStore<Measure | null>(subscribeFonts, now, () => null);
}

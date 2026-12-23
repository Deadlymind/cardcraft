"use client";
import { useSyncExternalStore } from "react";
import { classicPrefs } from "@/lib/card/classic";
import { PLACE } from "@/lib/card/places";
import type { Unit } from "@/lib/card/sizes";

/** How somebody likes to work. It stays the same from card to card. */
export interface Prefs {
  unit: Unit;
  showBleed: boolean;
  showSafe: boolean;
  snap: boolean;
  /** How many pixels a millimetre takes on this screen, once somebody has held a bank card against it. */
  screen?: number;
}

const usual: Prefs = { unit: "mm", showBleed: true, showSafe: true, snap: true };
let now: Prefs | null = null;
const listeners = new Set<() => void>();

export function readPrefs(): Prefs {
  if (now) return now;
  now = usual;
  try {
    const raw = JSON.parse(localStorage.getItem(PLACE.prefs) ?? classicPrefs() ?? "null") as Partial<Prefs> | null;
    if (raw && typeof raw === "object") {
      now = {
        unit: raw.unit === "in" ? "in" : "mm",
        showBleed: raw.showBleed !== false,
        showSafe: raw.showSafe !== false,
        snap: raw.snap !== false,
        screen: typeof raw.screen === "number" && raw.screen > 1 && raw.screen < 40 ? raw.screen : undefined,
      };
    }
  } catch {
    // The usual ones are fine.
  }
  return now;
}

export function setPrefs(change: Partial<Prefs>): void {
  now = { ...readPrefs(), ...change };
  try {
    localStorage.setItem(PLACE.prefs, JSON.stringify(now));
  } catch {
    // It still counts for this visit.
  }
  for (const listener of listeners) listener();
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePrefs = (): Prefs => useSyncExternalStore(listen, readPrefs, () => usual);

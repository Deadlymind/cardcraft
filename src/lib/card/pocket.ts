import { normalizeDesign } from "./ops";
import { PLACE } from "./places";
import type { Design } from "./types";

/**
 * What a page leaves behind when it closes. The storage answers later, and a page that is closing may not live
 * to hear whether it has the card. localStorage is written at once, so a copy stays there until it is known.
 * That place has little room: a large picture is only named in the copy, and comes back from the stored cards,
 * which have had it since it was added.
 */
const ROOM = 500_000;
const LARGE = 40_000;

/** All pictures of a card, the large ones of a photo as well as small logos. */
export const picturesOf = (design: Design): string[] =>
  [design.front, design.back].flatMap(({ background, elements }) => [...(background.type === "image" ? [background.src] : []), ...elements.flatMap((el) => (el.type === "image" ? [el.src] : []))]);

/** A short name for a picture, from its length and all its letters. */
function markOf(picture: string): string {
  let sum = 0x811c9dc5;
  for (let i = 0; i < picture.length; i++) sum = Math.imul(sum ^ picture.charCodeAt(i), 0x01000193);
  return `picture:${picture.length}:${(sum >>> 0).toString(36)}`;
}
const isLarge = (value: unknown): value is string => typeof value === "string" && value.length > LARGE && value.startsWith("data:");

export function pack(design: Design): string {
  const heavy = picturesOf(design).reduce((sum, { length }) => sum + length, 0) > ROOM / 2;
  return JSON.stringify(design, (_key, value: unknown) => (heavy && isLarge(value) ? markOf(value) : value));
}

/** Large pictures come from the `stored` cards. Without a picture that is missing there, the part is left out. */
export function unpack(text: string, stored: readonly Design[]): Design | null {
  const named = text.includes('"picture:') ? stored.flatMap(picturesOf).filter(isLarge) : [];
  const known = new Map(named.map((picture) => [markOf(picture), picture]));
  try {
    return normalizeDesign(JSON.parse(text, (_key, value: unknown) => (typeof value === "string" ? (known.get(value) ?? value) : value)), true);
  } catch {
    return null;
  }
}

/** The cards of which a closing page has left a copy. */
export function leftBehind(): string[] {
  try {
    return Object.keys(localStorage).flatMap((key) => (key.startsWith(PLACE.last) ? [key.slice(PLACE.last.length)] : []));
  } catch {
    return [];
  }
}

export function lastCopy(id: string, stored: readonly Design[] = []): Design | null {
  try {
    return unpack(localStorage.getItem(PLACE.last + id) ?? "", stored);
  } catch {
    return null;
  }
}

export function leaveCopy(design: Design): void {
  try {
    const text = pack(design);
    if (text.length > ROOM) throw new Error("no room");
    localStorage.setItem(PLACE.last + design.id, text);
  } catch {
    // An older copy must not win over what is being stored now.
    dropCopy(design.id);
  }
}

/** With `at` only the copy of that moment goes. */
export function dropCopy(id: string, at?: number): void {
  try {
    if (at === undefined || lastCopy(id)?.updatedAt === at) localStorage.removeItem(PLACE.last + id);
  } catch {
    // Nothing can be stored here, so nothing is.
  }
}

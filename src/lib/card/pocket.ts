import type { Kept, Pocket } from "@/kit/keep";
import type { Design } from "./types";

/**
 * What was changed in the moment a page closes. The storage may not get it in time, so a copy goes to
 * localStorage, which is written at once. That has little room: a large picture is only named in the copy,
 * and comes back from the stored card, which has had it since it was added.
 */
export type LastCopy = Kept<Design> & { beside?: boolean };

const PREFIX = "cardcraft:last:";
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

export function pack(copy: LastCopy): string {
  const heavy = picturesOf(copy.value).reduce((sum, { length }) => sum + length, 0) > ROOM / 2;
  return JSON.stringify(copy, (_key, value: unknown) => (heavy && isLarge(value) ? markOf(value) : value));
}

/** `stored` is the same card as the storage has it. Without a picture that is missing there, the part is left out. */
export function unpack(text: string, stored: Design | null): LastCopy | null {
  const known = new Map((stored ? picturesOf(stored) : []).filter(isLarge).map((picture) => [markOf(picture), picture]));
  try {
    const copy: unknown = JSON.parse(text, (_key, value: unknown) => (typeof value === "string" ? (known.get(value) ?? value) : value));
    return copy && typeof copy === "object" && typeof (copy as LastCopy).at === "number" ? (copy as LastCopy) : null;
  } catch {
    return null;
  }
}

/** The cards of which a closing page has left a copy. */
export function leftBehind(): string[] {
  try {
    return Object.keys(localStorage).flatMap((key) => (key.startsWith(PREFIX) ? [key.slice(PREFIX.length)] : []));
  } catch {
    return [];
  }
}

export function lastCopy(id: string, stored: Design | null): LastCopy | null {
  try {
    return unpack(localStorage.getItem(PREFIX + id) ?? "", stored);
  } catch {
    return null;
  }
}

/** For the keeper of the kit. It finds nothing here: the storage has looked before a card is shown. */
export const cardPocket: Pocket = {
  read: () => null,
  write(id, copy) {
    try {
      const text = pack(copy as LastCopy);
      if (text.length > ROOM) throw new Error("no room");
      localStorage.setItem(PREFIX + id, text);
    } catch {
      // The storage is asked as well.
      cardPocket.remove(id);
    }
  },
  remove(id, at) {
    try {
      if (at === undefined || lastCopy(id, null)?.at === at) localStorage.removeItem(PREFIX + id);
    } catch {
      // Nothing can be stored here, so nothing is.
    }
  },
};

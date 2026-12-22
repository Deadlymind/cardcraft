import { beforeEach, describe, expect, it } from "vitest";
import { newImage } from "./factory";
import { normalizeDesign, withSide } from "./ops";
import { cardPocket, lastCopy, type LastCopy, leftBehind, pack, unpack } from "./pocket";
import { templateDesign } from "./templates";
import type { Design } from "./types";

const picture = (letter: string, length: number) => `data:image/png;base64,${letter.repeat(length)}`;
const card = templateDesign("engraved");
const withPictures = (...pictures: string[]): Design =>
  withSide(card, "front", (side) => ({ ...side, elements: [...side.elements, ...pictures.map((src) => newImage(card, { src, naturalWidth: 300, naturalHeight: 200 }))] }));
const copyOf = (value: Design, at = 5): LastCopy => ({ version: 1, at, value });
const shown = (design: Design | null | undefined) => design?.front.elements.flatMap((el) => (el.type === "image" ? [el.src] : []));

const place = Object.create({
  getItem(this: Record<string, string>, key: string) {
    return Object.keys(this).includes(key) ? this[key] : null;
  },
  setItem(this: Record<string, string>, key: string, value: string) {
    if (value.length > 2_000_000) throw new Error("full");
    this[key] = value;
  },
  removeItem(this: Record<string, string>, key: string) {
    delete this[key];
  },
}) as Record<string, string>;

describe("the copy of a closing page", () => {
  beforeEach(() => {
    for (const key of Object.keys(place)) delete place[key];
    Object.defineProperty(globalThis, "localStorage", { value: place, configurable: true });
  });

  it("holds the whole card, with a small logo that no storage has yet", () => {
    const design = withPictures(picture("a", 50_000));
    const back = unpack(pack(copyOf(design)), null);
    expect(back?.at).toBe(5);
    expect(normalizeDesign(back?.value, true)).toEqual(normalizeDesign(design, true));
  });

  it("only names a large photo, and takes it from the stored card", () => {
    const [photo, other, logo] = [picture("p", 900_000), picture("q", 900_000), picture("l", 400)];
    const design = withPictures(photo, logo);
    const text = pack(copyOf({ ...design, name: "The last word" }));
    expect(text.length).toBeLessThan(20_000);
    const back = unpack(text, withPictures(other, photo));
    expect(back?.value.name).toBe("The last word");
    expect(shown(back?.value)).toEqual([photo, logo]);
    // A photo that is nowhere leaves a gap. The rest of the card is there.
    const rest = normalizeDesign(unpack(text, withPictures(other))?.value, true);
    expect(shown(rest)).toEqual([logo]);
    expect(rest?.name).toBe("The last word");
  });

  it("goes when it is stored, and a newer one stays", () => {
    const design = templateDesign("bold");
    cardPocket.write(design.id, copyOf(design, 7));
    expect(leftBehind()).toEqual([design.id]);
    expect(lastCopy(design.id, null)?.value.id).toBe(design.id);
    cardPocket.remove(design.id, 6);
    expect(leftBehind()).toEqual([design.id]);
    cardPocket.remove(design.id, 7);
    expect(leftBehind()).toEqual([]);
  });

  it("is left out where there is no room, and an older one does not stay in its place", () => {
    const design = templateDesign("bold");
    cardPocket.write(design.id, copyOf(design));
    cardPocket.write(design.id, copyOf(withPictures(...Array.from({ length: 20 }, () => picture("s", 39_000)))));
    expect(leftBehind()).toEqual([]);
    place[`cardcraft:last:${design.id}`] = "{ torn";
    expect(lastCopy(design.id, null)).toBeNull();
  });
});

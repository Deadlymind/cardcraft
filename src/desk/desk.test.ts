import { beforeEach, describe, expect, it } from "vitest";
import { newShape, newText } from "@/lib/card/factory";
import { createDesign, templateDesign } from "@/lib/card/templates";
import type { Design, Person, TextElement } from "@/lib/card/types";
import { beside } from "./clipboard";
import { cardsFor, readSettings, stemOf, USUAL } from "./exporting";
import { resizeFrom } from "./sizing";
import { add, desk, drag, drop, edit, grab, lay, letGo, pick, pickAll, put, redo, remove, theCard, theirCard, undo } from "./store";

const kept = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) } });

const people: Person[] = [
  { id: "p1", copies: 1, details: { name: "Lena Vogt" } },
  { id: "p2", copies: 3, details: { name: "Tariq Aziz" } },
];
const rename = (name: string) => (design: Design): Design => ({ ...design, name });

describe("the desk", () => {
  beforeEach(() => lay(templateDesign("engraved")));

  it("takes back one change after the other, and typing as one", () => {
    edit(rename("A"), "name");
    edit(rename("Ab"), "name");
    edit((design) => ({ ...design, bleed: 3 }));
    expect([theCard().name, theCard().bleed]).toEqual(["Ab", 3]);
    undo();
    expect(theCard().name).toBe("Ab");
    undo();
    expect(theCard().name).toBe(templateDesign("engraved").name);
    redo();
    expect(theCard().name).toBe("Ab");
    edit((same) => same);
    expect(desk().line.future.length).toBe(1);
  });

  it("turns to the side where Undo changes something", () => {
    put({ side: "back" });
    add([newShape(theCard(), "rect")]);
    put({ side: "front", picked: [] });
    undo();
    expect(desk().side).toBe("back");
  });

  it("makes one step of a drag, and none of one that was given up", () => {
    const move = (x: number) => drag((design) => ({ ...design, front: { ...design.front, elements: design.front.elements.map((el, i) => (i ? el : { ...el, x })) } }));
    const before = theCard();
    grab();
    for (const x of [1, 2, 3]) move(x);
    drop();
    expect(desk().line.past.length).toBe(1);
    expect(theCard().front.elements[0].x).toBe(3);
    grab();
    move(50);
    letGo();
    expect(theCard().front.elements[0].x).toBe(3);
    expect(desk().line.past.length).toBe(1);
    undo();
    expect(theCard()).toBe(before);
  });

  it("chooses only what is there, and leaves locked parts alone", () => {
    const [first, second] = theCard().front.elements;
    edit((design) => ({ ...design, front: { ...design.front, elements: design.front.elements.map((el) => (el.id === first.id ? { ...el, locked: true } : el)) } }));
    pickAll();
    expect(desk().picked).not.toContain(first.id);
    pick([first.id, second.id]);
    remove();
    expect(theCard().front.elements.map(({ id }) => id)).toContain(first.id);
    expect(desk().picked).toEqual([first.id]);
  });

  it("shows somebody again when a list comes back, and nobody who was not on show", () => {
    const listOf = (...ones: Person[]) => (design: Design): Design => ({ ...design, team: { columns: ["name"], people: ones } });
    edit(listOf(...people));
    put({ person: "p2" });
    undo();
    expect([desk().person, theirCard().team]).toEqual([null, undefined]);
    redo();
    expect(theirCard().details.name).toBe("Lena Vogt");
    // Another list in its place, and the first one back.
    edit(listOf({ id: "q1", copies: 1, details: { name: "Sol Reyes" } }));
    put({ person: "q1" });
    undo();
    expect(theirCard().details.name).toBe("Lena Vogt");
    // The card of the design itself was on show.
    put({ person: null });
    redo();
    expect(desk().person).toBeNull();
  });

  it("shows the card of a person, until the person leaves the list", () => {
    edit((design) => ({ ...design, team: { columns: ["name"], people } }));
    put({ person: "p2" });
    expect(theirCard().details.name).toBe("Tariq Aziz");
    edit((design) => ({ ...design, team: { columns: ["name"], people: people.slice(0, 1) } }));
    expect(desk().person).toBeNull();
    expect(theirCard().details.name).toBe("Ida Marlow");
  });
});

it("another size starts from the same card while somebody types, and leads straight back", () => {
  const card = createDesign("classic");
  const small = resizeFrom(card, null, 100, 90, "custom");
  const large = resizeFrom(small.to, small, 300, 180, "custom");
  expect(large.from).toBe(card);
  const back = resizeFrom(large.to, large, card.width, card.height, card.sizeId);
  expect(back.to.front.elements).toEqual(card.front.elements);
  // After another change that card counts.
  const changed = { ...large.to, name: "Changed" };
  expect(resizeFrom(changed, large, 200, 120, "custom").from).toBe(changed);
});

it("pasted parts never lie exactly on the ones they come from", () => {
  const design = templateDesign("minimal");
  const text = { ...newText(design, "front", "body"), x: 20, y: 30 } as TextElement;
  const [one] = beside([text], [text]);
  expect([one.x, one.y]).toEqual([26, 36]);
  expect(one.id).not.toBe(text.id);
  const [two] = beside([text], [text, one]);
  expect([two.x, two.y]).toEqual([32, 42]);
  // On another card or side they keep their place.
  expect(beside([text], [])[0]).toMatchObject({ x: 20, y: 30 });
});

describe("the files", () => {
  const design = { ...templateDesign("engraved"), sampleFields: [], team: { columns: ["name" as const], people } };
  it("hold everybody on the list, or the one on the mat", () => {
    expect(cardsFor(design, null, true, "en").map((card) => [card.design.details.name, card.copies])).toEqual([["Lena Vogt", 1], ["Tariq Aziz", 3]]);
    expect(cardsFor(design, people[1], false, "en").map((card) => card.design.details.name)).toEqual(["Tariq Aziz"]);
    expect(cardsFor({ ...design, team: undefined }, null, true, "en")).toHaveLength(1);
  });
  it("are called after the person on the card, and never after somebody made up", () => {
    const [lena] = cardsFor(design, null, true, "en");
    expect(stemOf(lena)).toBe("lena-vogt");
    const own = { ...design, team: undefined, details: { ...design.details, name: "Zoë Müller" } };
    expect(stemOf({ design: own, person: null, copies: 1 })).toBe("zoë-müller");
    expect(stemOf({ design: { ...own, name: "Summer fair", sampleFields: ["name"] }, person: null, copies: 1 })).toBe("summer-fair");
  });
  it("start with the last settings, and with the usual ones when those make no sense", () => {
    expect(readSettings()).toEqual(USUAL);
    kept.set("cardcraft.mat.export", JSON.stringify({ format: "png", dpi: 600, marks: false, sides: "top", paper: 7 }));
    expect(readSettings()).toEqual({ ...USUAL, format: "png", dpi: 600, marks: false });
    kept.set("cardcraft.mat.export", "{");
    expect(readSettings()).toEqual(USUAL);
  });
});

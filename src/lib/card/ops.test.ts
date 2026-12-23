import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLASSIC_PARTS } from "./classic";
import { collectColors, normalizeDesign, parseCards, patchElements, recolorDesign, removeElements, restack, serializeCards, serializeDesign, withSide } from "./ops";
import { applyTemplate, clearCard, createDesign, EMPTY, getTemplate, hasSampleDetails, templateDesign, TEMPLATES } from "./templates";
import type { Design } from "./types";

/** A record as the first version of CardCraft stored it: no look, no team, no kerning, no fitting. */
const old = {
  id: "dm3x81a7k2",
  name: "My first card",
  template: "classic",
  sizeId: "eu",
  width: 240.945,
  height: 155.906,
  bleed: 8.504,
  safe: 8.504,
  brand: "#2f6b57",
  details: { name: "Ida Lindqvist", title: "Bookbinder", company: "Lindqvist & Daughters", phone: "+46 8 010 0101", email: "ida@binder.example", website: "binder.example", address: "3 Mill Lane", tagline: "", linkedin: "", instagram: "", social: "" },
  sampleFields: ["tagline"],
  front: {
    background: { type: "gradient", kind: "linear", angle: 120, from: "#f6f3ea", to: "#e5ded0" },
    elements: [
      { id: "e1", type: "text", x: 16, y: 20, w: 180, h: 12, rotation: 0, opacity: 1, text: "", field: "name", font: "lora", weight: 700, size: 15, color: "#22312b", spacing: 0.01, lineHeight: 1.2, align: "left" },
      { id: "e2", type: "text", x: 16, y: 60, w: 100, h: 12, rotation: 5, opacity: 0.8, text: "By hand,\nsince 1987", font: "lora", weight: 400, size: 8, color: "#22312b", spacing: 0, lineHeight: 1.3, align: "left", upper: true },
      { id: "e3", type: "shape", shape: "line", x: 16, y: 50, w: 60, h: 1, rotation: 0, opacity: 1, fill: "#2f6b57", stroke: "", strokeWidth: 0, radius: 0, locked: true, label: "Rule" },
      { id: "e4", type: "qr", x: 180, y: 90, w: 48, h: 48, rotation: 0, opacity: 1, mode: "vcard", value: "", color: "#22312b", background: "", ecc: "M", quiet: false },
      { id: "e5", type: "icon", icon: "phone", x: 16, y: 100, w: 8, h: 8, rotation: 0, opacity: 1, color: "#2f6b57", stroke: 2, field: "phone" },
      { id: "e6", type: "image", x: 180, y: 16, w: 40, h: 40, rotation: 0, opacity: 1, src: "data:image/png;base64,iVBORw0KGgo=", naturalWidth: 400, naturalHeight: 400, fit: "cover", radius: 0.5, hidden: true },
    ],
  },
  back: { background: { type: "color", color: "#2f6b57" }, elements: [] },
  updatedAt: 1760000000000,
};

describe("a card stored by the first version", () => {
  const design = normalizeDesign(structuredClone(old), true)!;
  it("opens with everything that was on it", () => {
    expect(design).toMatchObject(old);
    expect(design.front.elements).toHaveLength(6);
  });
  it("looks the same: its letters are set as before", () => {
    const texts = design.front.elements.filter((el) => el.type === "text");
    expect(texts.map((el) => [el.kern, el.fit, el.initials])).toEqual([[undefined, undefined, undefined], [undefined, undefined, undefined]]);
    expect(design.look).toBeUndefined();
    expect(design.team).toBeUndefined();
  });
  it("still has names for its parts in every language", () => {
    const files = readdirSync("public/locales");
    expect(files.length).toBe(19);
    for (const file of files) {
      const words = JSON.parse(readFileSync(`public/locales/${file}`, "utf8")) as Record<string, string>;
      expect(CLASSIC_PARTS.filter((name) => !words[name]), file).toEqual([]);
    }
  });
  it("goes into a file and comes back", () => {
    const [back] = parseCards(serializeDesign(design));
    expect(back.front).toEqual(design.front);
    expect(back.details).toEqual(design.details);
    expect(back.sampleFields).toBeUndefined();
  });
});

describe("a file from somewhere else", () => {
  it("is refused when it is no card", () => {
    for (const text of ["", "{", "[]", "null", '{"front":1,"back":2}', '{"format":"cardcraft-design"}']) expect(parseCards(text), text).toEqual([]);
  });
  it("is cleaned: nothing it holds can break the page", () => {
    const wild = {
      ...old,
      id: 4,
      width: 1e9,
      height: "tall",
      bleed: -4,
      brand: "red; background: url(x)",
      details: { name: ["x"], phone: "1".repeat(9000) },
      look: { thickness: 99, finish: "gold", foil: "#zzz", parts: ["e1", 3, null] },
      team: { columns: ["name", "nonsense", "phone"], people: [{ id: "p", copies: 1e6, details: { name: "A", other: "B" } }, "x", { id: "p" }] },
      front: { background: { type: "image", src: "https://example.com/x.png" }, elements: [{ type: "image", src: "javascript:alert(1)" }, { type: "ghost" }, null, { type: "text", id: "a", font: "nope", size: 1e9, color: "#FFF" }, { type: "text", id: "a" }] },
    };
    const design = normalizeDesign(wild)!;
    expect(design.width).toBeCloseTo(595.28, 1);
    expect(design.bleed).toBe(0);
    expect(design.brand).toBe("#bf5f33");
    expect(design.details.name).toBe("");
    expect(design.details.phone).toHaveLength(400);
    expect(design.look).toEqual({ thickness: 2, edge: "", finish: "none", foil: "#b8622b", parts: ["e1"] });
    expect(design.team?.columns).toEqual(["name", "phone"]);
    expect(design.team?.people.map((person) => person.copies)).toEqual([250, 1]);
    expect(design.team?.people[0].details).toEqual({ name: "A", phone: "" });
    expect(new Set(design.team?.people.map((person) => person.id)).size).toBe(2);
    expect(design.front.background).toEqual({ type: "color", color: "#ffffff" });
    const [first, second] = design.front.elements;
    expect(design.front.elements).toHaveLength(2);
    expect(first).toMatchObject({ font: "dm-sans", size: 400, color: "#ffffff" });
    expect(first.id).not.toBe(second.id);
  });
});

describe("changes", () => {
  const design = normalizeDesign(structuredClone(old), true)!;
  it("give the same card back when nothing changed, so that Undo has no empty steps", () => {
    expect(patchElements(design, "front", ["e1"], () => ({ size: 15 }))).toBe(design);
    expect(patchElements(design, "front", ["nobody"], () => ({ size: 1 }))).toBe(design);
    expect(restack(design, "front", ["e6"], "front")).toBe(design);
    expect(withSide(design, "back", (side) => side)).toBe(design);
    expect(recolorDesign(design, "#2F6B57")).toBe(design);
  });
  it("move parts up and down in their order", () => {
    const ids = (one: Design) => one.front.elements.map((el) => el.id).join(" ");
    expect(ids(restack(design, "front", ["e1", "e2"], "front"))).toBe("e3 e4 e5 e6 e1 e2");
    expect(ids(restack(design, "front", ["e1", "e2"], "forward"))).toBe("e3 e1 e2 e4 e5 e6");
    expect(ids(restack(design, "front", ["e5", "e6"], "backward"))).toBe("e1 e2 e3 e5 e6 e4");
    expect(ids(restack(design, "front", ["e6"], "back"))).toBe("e6 e1 e2 e3 e4 e5");
    expect(ids(removeElements(design, "front", ["e2", "e4"]))).toBe("e1 e3 e5 e6");
  });
  it("swap the brand colour on both sides and leave black and white alone", () => {
    const blue = recolorDesign({ ...design, look: { thickness: 0.4, edge: "", finish: "foil", foil: "#2f6b57", parts: [] } }, "#1b4fbf");
    expect(blue.brand).toBe("#1b4fbf");
    expect(blue.back.background).toEqual({ type: "color", color: "#1b4fbf" });
    expect(blue.look?.foil).toBe("#1b4fbf");
    expect(collectColors(blue)).not.toContain("#2f6b57");
    expect(blue.front.elements[5]).toBe(design.front.elements[5]);
  });
});

describe("a file with cards", () => {
  const one = normalizeDesign(structuredClone(old), true)!;
  it("brings back one card or many", () => {
    expect(parseCards(serializeDesign(one)).map(({ name }) => name)).toEqual([one.name]);
    const all = parseCards(serializeCards([one, { ...one, id: "two", name: "Two", team: { columns: ["name"], people: [{ id: "p1", copies: 4, details: { name: "Jon" } }] } }]));
    expect(all.map(({ name }) => name)).toEqual([one.name, "Two"]);
    expect(all[1].team?.people[0]).toMatchObject({ copies: 4, details: { name: "Jon" } });
    expect(all[0].front).toEqual(one.front);
  });
  it("is refused when it is something else", () => {
    for (const text of ["", "{", "[]", "null", "42", '{"format":"cardcraft-design"}', '{"name":"package","version":"1.0.0"}']) expect(parseCards(text), text).toEqual([]);
  });
});

describe("the templates", () => {
  it("have ids of their own, both sides, and made-up addresses", () => {
    expect(new Set(TEMPLATES.map(({ id }) => id)).size).toBe(TEMPLATES.length);
    for (const template of TEMPLATES) {
      const design = templateDesign(template.id);
      const all = [...design.front.elements, ...design.back.elements];
      expect(new Set(all.map(({ id }) => id)).size, template.id).toBe(all.length);
      expect(design.back.elements.length + (design.back.background.type === "color" ? 0 : 1), template.id).toBeGreaterThan(0);
      if (template.details.email) expect(template.details.email, template.id).toMatch(/\.example$/);
    }
  });
  it("give the card a name, and none of them twice the word card", () => {
    const names = TEMPLATES.map(({ id }) => templateDesign(id).name);
    expect(names).toContain("Engraved card");
    expect(names).toContain("Loyalty card");
    expect(names).toContain("Appointment card");
    expect(names.filter((name) => !/^[A-Z][a-z]+ card$/.test(name))).toEqual([]);
  });

  it("keep the details, the size and the team when another one is chosen", () => {
    const mine = { ...normalizeDesign(structuredClone(old), true)!, team: { columns: ["name" as const], people: [{ id: "p1", copies: 2, details: { name: "Jon" } }] } };
    const next = applyTemplate(mine, "bold");
    expect(next.details).toEqual(mine.details);
    expect([next.width, next.height, next.name, next.id]).toEqual([mine.width, mine.height, mine.name, mine.id]);
    expect(next.team).toEqual(mine.team);
    expect(next.template).toBe("bold");
  });
  it("bring their own details to a card that still shows a sample", () => {
    const fresh = createDesign("classic");
    expect(hasSampleDetails(fresh)).toBe(true);
    expect(applyTemplate(fresh, "bold").details.name).toBe(getTemplate("bold").details.name);
  });
  it("can be left out: an empty card keeps the details, the size and the paper", () => {
    const card = { ...createDesign("bold"), look: { ...templateDesign("engraved").look!, thickness: 0.5, stock: true } };
    const empty = clearCard(card);
    expect([empty.front.elements, empty.back.elements, empty.template]).toEqual([[], [], EMPTY]);
    expect([empty.id, empty.name, empty.width, empty.details]).toEqual([card.id, card.name, card.width, card.details]);
    // Neither foil nor a colour of the sheet stays behind for parts that are gone.
    expect(empty.look).toMatchObject({ parts: [], thickness: 0.5, stock: undefined });
    expect(clearCard(empty)).toBe(empty);
    expect(parseCards(serializeDesign(empty))[0]).toMatchObject({ template: EMPTY, front: { elements: [] }, back: { elements: [] } });
    // Nobody has typed anything, so the next template brings its own sample again.
    expect(applyTemplate(empty, "classic").details.name).toBe(getTemplate("classic").details.name);
  });
});

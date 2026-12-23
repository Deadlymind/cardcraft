import { beforeEach, describe, expect, it } from "vitest";
import { cardBefore, forgetVisitor, handOver, rememberCard, takeOver, visitorDesign, visitorDetails } from "./visitor";

const kept = new Map<string, string>();
const shelf = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
Object.assign(globalThis, { localStorage: shelf, sessionStorage: shelf });

const nora = { name: "Nora Field", title: "Surveyor", paper: "kraft" };

describe("the card of the home page", () => {
  beforeEach(() => kept.clear());

  it("goes to the editor once", () => {
    handOver(nora);
    expect(takeOver()).toEqual(nora);
    expect(takeOver()).toBeNull();
  });

  it("is not taken from something that is no card", () => {
    for (const held of ["", "[]", "{}", "null", '{"name":1,"title":"x"}', "{"]) {
      kept.set("cardcraft.mat.hand", held);
      expect(takeOver(), held).toBeNull();
    }
    kept.set("cardcraft.mat.hand", JSON.stringify({ name: "N".repeat(400), title: "T", paper: "gold" }));
    expect(takeOver()).toEqual({ name: "N".repeat(60), title: "T", paper: "white" });
  });

  it("is found again as long as its words and its paper are the same", () => {
    rememberCard(nora, "d1");
    expect(cardBefore({ ...nora, name: " Nora Field " })).toBe("d1");
    for (const change of [{ name: "Nora" }, { title: "" }, { paper: "white" }]) expect(cardBefore({ ...nora, ...change })).toBeNull();
    forgetVisitor();
    expect(cardBefore(nora)).toBeNull();
  });

  it("carries the words of the visitor and marks only the rest as a sample", () => {
    const card = visitorDesign(nora);
    expect(card.details).toMatchObject({ name: "Nora Field", title: "Surveyor", email: "hello@norafield.example", website: "norafield.example" });
    expect(card.sampleFields).not.toContain("name");
    expect(card.sampleFields).toContain("phone");
    expect(visitorDetails({ name: "Zoë Müller", title: "", paper: "white" }).website).toBe("zoemuller.example");
    // Letters that have no place in an address leave an example that belongs to nobody.
    expect(visitorDetails({ name: "田中 太郎", title: "", paper: "white" }).website).toBe("yourname.example");
  });
});

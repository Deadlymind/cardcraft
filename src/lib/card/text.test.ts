import { describe, expect, it } from "vitest";
import { initialsOf, isRendered, layoutText, lineWidth, resolveText, textDirection } from "./text";
import { measure } from "./testing/measure";
import { type Details, EMPTY_DETAILS, type FieldKey, type TextElement } from "./types";

const el = (change: Partial<TextElement> = {}): TextElement => ({ id: "t", type: "text", x: 0, y: 0, w: 100, h: 10, rotation: 0, opacity: 1, text: "", font: "dm-sans", weight: 400, size: 10, color: "#000000", spacing: 0, lineHeight: 1.2, align: "left", ...change });

describe("initials", () => {
  it.each([
    ["Mira Okafor", "MO"],
    ["Whitcombe & Rowe", "W&R"],
    ["Fieldnote", "F"],
    ["Jane Maria van Doe, CPA", "JD"],
    ["  ", ""],
    ["Élodie Ångström", "ÉÅ"],
    ["田中 太郎", "田太"],
    ["Dr. Ada Byron", "DB"],
    ["“Quoted” Name", "QN"],
    ["Wilhelmina Ferreira-Oyelaran", "WF"],
    ["Ana Ruiz-Vega", "AR"],
    ["Coca-Cola", "CC"],
    ["Smith - Jones", "SJ"],
  ])("%s becomes %s", (name, short) => {
    expect(initialsOf(name)).toBe(short);
  });
});

describe("a long name", () => {
  const long = "Alexandrina Konstantinopolsky-Featherstonehaugh";
  it("breaks into lines where cards from before did", () => {
    const layout = layoutText(el(), long, measure);
    expect(layout.lines).toEqual(["Alexandrina", "Konstantinopolsky-Featherstonehaugh"]);
    expect(layout.size).toBe(10);
  });

  it("gets smaller instead when it shall fit", () => {
    const layout = layoutText(el({ fit: true }), long, measure);
    expect(layout.lines).toEqual([long]);
    expect(layout.size).toBeLessThan(10);
    expect(lineWidth(long, el(), measure, layout.size)).toBeLessThanOrEqual(100.05);
    // As large as it can be, not just small enough.
    expect(lineWidth(long, el(), measure, layout.size)).toBeGreaterThan(99);
    // The line stays on its baseline and keeps its height, so nothing below it hops.
    expect(layout.firstBaseline).toBe(layoutText(el({ fit: true }), "Al", measure).firstBaseline);
    expect(layout.height).toBe(12);
  });

  it("breaks after all before it becomes too small to read", () => {
    const layout = layoutText(el({ fit: true, w: 40 }), `${long} ${long}`, measure);
    expect(layout.size).toBe(3);
    expect(layout.lines.length).toBeGreaterThan(1);
  });

  it("counts the spacing between letters", () => {
    expect(lineWidth("AAAA", el({ spacing: 0.1 }), measure)).toBeCloseTo(lineWidth("AAAA", el(), measure) + 3, 5);
  });
});

describe("what a text shows", () => {
  const details = { ...EMPTY_DETAILS, name: "Mira Okafor", company: "" };
  it("follows its detail, its initials or its own words", () => {
    expect(resolveText(el({ field: "name", text: "ignored" }), details)).toBe("Mira Okafor");
    expect(resolveText(el({ initials: "name" }), details)).toBe("MO");
    expect(resolveText(el({ text: "Hello", upper: true }), details)).toBe("HELLO");
  });
  it("has the capitals of its language, whatever the device speaks", () => {
    const loud = (field: FieldKey, own: Partial<Details>, font = "dm-sans") => resolveText(el({ field, upper: font !== "bebas-neue" || undefined, font }), { ...EMPTY_DETAILS, ...own });
    expect(loud("name", { name: "İsmail Kılıç" })).toBe("İSMAİL KILIÇ");
    expect(loud("name", { name: "Ali Demir", address: "Beyoğlu, İstanbul" })).toBe("ALİ DEMİR");
    expect(loud("name", { name: "Ali Demir", address: "Beyoğlu, İstanbul" }, "bebas-neue")).toBe("ALİ DEMİR");
    expect(loud("name", { name: "William Fox", address: "Beyoğlu, İstanbul" })).toBe("WILLIAM FOX");
    // Somebody with a Turkish name can work in Berlin.
    expect(loud("company", { name: "Ali Yıldız", company: "Berlin Digital" })).toBe("BERLIN DIGITAL");
    expect(loud("name", { name: "Ελένη Παπαδοπούλου" })).toBe("ΕΛΕΝΗ ΠΑΠΑΔΟΠΟΥΛΟΥ");
    expect(loud("name", { name: "Jörg Großmann-Núñez" })).toBe("JÖRG GROSSMANN-NÚÑEZ");
    expect(loud("name", { name: "Ida Marlow" }, "bebas-neue")).toBe("Ida Marlow");
    expect(initialsOf("ilker İnan")).toBe("İİ");
  });
  it("is nothing while its detail is empty", () => {
    expect(isRendered(el({ field: "company" }), details)).toBe(false);
    expect(isRendered(el({ initials: "company" }), details)).toBe(false);
    expect(isRendered(el({ field: "name" }), details)).toBe(true);
  });
  it("knows which way it runs", () => {
    expect(textDirection("مرحبا")).toBe("rtl");
    expect(textDirection("+971 50 مرحبا")).toBe("rtl");
    expect(textDirection("Hello مرحبا")).toBe("ltr");
  });
});

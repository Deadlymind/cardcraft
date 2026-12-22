import { describe, expect, it } from "vitest";
import { boxOf } from "@/lib/card/extent";
import { centerOf, cornersOf, rotatePoint } from "@/lib/card/geometry";
import { measure as testMeasure } from "@/lib/card/testing/measure";
import { templateDesign } from "@/lib/card/templates";
import type { CardElement, Design } from "@/lib/card/types";
import { angleTo, boxAround, freePlace, gapsOf, grown, type Handle, linedUp, moveBy, partAt, partsIn, resized, restingLines, spreadOut, stays, turned } from "./gestures";

const box = (id: string, x: number, y: number, w: number, h: number, more: Partial<CardElement> = {}): CardElement =>
  ({ id, type: "shape", shape: "rect", fill: "#000000", stroke: "", strokeWidth: 0, radius: 0, x, y, w, h, rotation: 0, opacity: 1, ...more }) as CardElement;
const words = (id: string, x: number, y: number, w: number, more: Partial<CardElement> = {}): CardElement =>
  ({ id, type: "text", text: "Mira Okafor", font: "dm-sans", weight: 400, size: 10, color: "#000000", spacing: 0, lineHeight: 1.2, align: "left", x, y, w, h: 12, rotation: 0, opacity: 1, ...more }) as CardElement;
/** An empty card of 200 by 100 points with a safe margin of 10. */
const card = (...elements: CardElement[]): Design => ({ ...templateDesign("minimal"), width: 200, height: 100, safe: 10, front: { background: { type: "color", color: "#ffffff" }, elements } });
const room = (...elements: CardElement[]) => ({ design: card(...elements), side: "front" as const, measure: testMeasure });

describe("finding a part under a point", () => {
  it("takes the topmost one and lets the hand through locked and hidden ones", () => {
    const place = { x: 50, y: 50 };
    expect(partAt(place, 2, room(box("a", 40, 40, 20, 20), box("b", 45, 45, 20, 20)))?.id).toBe("b");
    expect(partAt(place, 2, room(box("a", 40, 40, 20, 20), box("b", 45, 45, 20, 20, { locked: true })))?.id).toBe("a");
    expect(partAt(place, 2, room(box("a", 40, 40, 20, 20), box("b", 45, 45, 20, 20, { hidden: true })))?.id).toBe("a");
    expect(partAt({ x: 100, y: 80 }, 2, room(box("a", 40, 40, 20, 20)))).toBeNull();
  });
  it("prefers small words nearby to a field right below the point", () => {
    const here = room(box("field", 0, 0, 200, 100), words("name", 20, 20, 90));
    expect(partAt({ x: 40, y: 38 }, 10, here)?.id).toBe("name");
    expect(partAt({ x: 150, y: 80 }, 10, here)?.id).toBe("field");
  });
  it("does not find words below a field that covers them", () => {
    expect(partAt({ x: 40, y: 27 }, 4, room(words("name", 20, 20, 90), box("field", 0, 0, 200, 100)))?.id).toBe("field");
  });
  it("takes hold of an outline at its line only", () => {
    const frame = box("frame", 20, 20, 60, 40, { fill: "", stroke: "#000000", strokeWidth: 1 } as Partial<CardElement>);
    expect(partAt({ x: 50, y: 40 }, 3, room(frame))).toBeNull();
    expect(partAt({ x: 21, y: 40 }, 3, room(frame))?.id).toBe("frame");
  });
  it("finds a turned part where it really is", () => {
    const upright = box("bar", 50, 48, 60, 4, { rotation: 90 });
    expect(partAt({ x: 80, y: 24 }, 0.5, room(upright))?.id).toBe("bar");
    expect(partAt({ x: 55, y: 50 }, 0.5, room(upright))).toBeNull();
  });
  it("collects what a frame touches, but not the ground it was drawn on", () => {
    const here = room(box("ground", 0, 0, 200, 100), box("a", 20, 20, 10, 10), box("b", 60, 20, 10, 10), box("far", 150, 80, 10, 10), box("fixed", 40, 20, 10, 10, { locked: true }));
    expect(partsIn({ x1: 10, y1: 10, x2: 65, y2: 40 }, here)).toEqual(["a", "b"]);
  });
});

describe("moving", () => {
  const here = room(box("a", 30, 30, 20, 20), box("b", 100, 60, 30, 10));
  const lines = { xs: [30, 40, 50], ys: [30, 40, 50] };
  it("comes to rest on the safe margin and says on which line", () => {
    const { dx, dy, guides } = moveBy({ dx: -18.5, dy: 3 }, lines, restingLines(here, ["a"]), { reach: 2 });
    expect(dx).toBe(-20);
    expect(dy).toBe(3);
    expect(guides).toEqual([{ axis: "x", at: 10 }]);
  });
  it("comes to rest on another part", () => {
    expect(moveBy({ dx: 0, dy: 19 }, lines, restingLines(here, ["a"]), { reach: 2 }).dy).toBe(20);
  });
  it("keeps to one direction with Shift and follows the hand exactly without snapping", () => {
    expect(moveBy({ dx: 7, dy: 3 }, lines, null, { reach: 2, straight: true })).toEqual({ dx: 7, dy: 0, guides: [] });
    expect(moveBy({ dx: -18.5, dy: 3 }, lines, null, { reach: 2 })).toEqual({ dx: -18.5, dy: 3, guides: [] });
  });
  it("measures the way to the neighbour, or to the edge where there is none", () => {
    const gaps = gapsOf({ x1: 30, y1: 55, x2: 50, y2: 75 }, here, ["a"]);
    expect(gaps.map(({ axis, from, to }) => [axis, from, to])).toEqual([
      ["x", 0, 30],
      ["x", 50, 100],
      ["y", 0, 55],
      ["y", 75, 100],
    ]);
  });
  it("marks two equal distances", () => {
    expect(gapsOf({ x1: 90, y1: 10, x2: 110, y2: 20 }, room(), []).filter(({ even }) => even).map(({ axis }) => axis)).toEqual(["x", "x"]);
  });
});

describe("growing and turning", () => {
  const opposite: Record<Handle, number> = { nw: 2, ne: 3, se: 0, sw: 1, n: 2, e: 0, s: 0, w: 1 };
  it.each(["nw", "ne", "se", "sw"] as const)("keeps the opposite corner in place, also when turned (%s)", (handle) => {
    const el = box("a", 60, 30, 40, 20, { rotation: 30 });
    const start = boxOf(el, card(el));
    const next = resized(el, start, handle, { x: 120, y: 80 }, { design: card(el), alike: false });
    const [before, after] = [cornersOf(start)[opposite[handle]], cornersOf(boxOf(next, card(next)))[opposite[handle]]];
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });
  it("follows the pointer with the pulled corner", () => {
    const el = box("a", 60, 30, 40, 20);
    expect(resized(el, boxOf(el, card(el)), "se", { x: 130, y: 70 }, { design: card(el), alike: false })).toMatchObject({ x: 60, y: 30, w: 70, h: 40 });
    const alike = resized(el, boxOf(el, card(el)), "se", { x: 140, y: 70 }, { design: card(el), alike: true });
    expect(alike.w / alike.h).toBeCloseTo(2);
  });
  it("never turns a part inside out", () => {
    const el = box("a", 60, 30, 40, 20);
    const next = resized(el, boxOf(el, card(el)), "se", { x: 0, y: 0 }, { design: card(el), alike: false });
    expect(next).toMatchObject({ x: 60, y: 30, w: 1, h: 1 });
  });
  it("makes words larger from a corner and only wider from a side", () => {
    const el = words("a", 20, 20, 80);
    const here = { design: card(el), measure: testMeasure, alike: false };
    const start = boxOf(el, card(el), testMeasure);
    const larger = resized(el, start, "se", { x: 20 + start.w * 2, y: 20 + start.h * 2 }, here);
    expect(larger).toMatchObject({ x: 20, y: 20, size: 20, w: 160 });
    const narrow = resized(el, start, "e", { x: 50, y: 0 }, here);
    expect(narrow).toMatchObject({ x: 20, w: 30, size: 10 });
    // It breaks into two lines and its first line stays where it is.
    expect(narrow.y).toBeCloseTo(20);
    expect(boxOf(narrow, card(narrow), testMeasure).h).toBeCloseTo(24);
  });
  it("makes a line only longer", () => {
    const el = box("a", 20, 20, 80, 1, { shape: "line" } as Partial<CardElement>);
    expect(resized(el, boxOf(el, card(el)), "e", { x: 60, y: 90 }, { design: card(el), alike: false })).toMatchObject({ x: 20, y: 20, w: 40, h: 1 });
  });
  it("keeps QR codes and icons square", () => {
    const el = { ...box("a", 20, 20, 40, 40), type: "qr", mode: "url", value: "", color: "#000000", background: "", ecc: "M", quiet: true } as CardElement;
    const next = resized(el, boxOf(el, card(el)), "se", { x: 100, y: 66 }, { design: card(el), alike: false });
    expect(next.w).toBeCloseTo(next.h);
  });
  it("lets several parts grow around one corner", () => {
    expect(grown(words("a", 30, 40, 50), 2, { x: 10, y: 20 })).toMatchObject({ x: 50, y: 60, w: 100, size: 20 });
  });
  it("turns several parts around their common middle", () => {
    const el = box("a", 90, 40, 20, 20);
    const next = turned(el, boxOf(el, card(el)), 90, { x: 50, y: 50 });
    expect(centerOf(boxOf(next, card(next))).x).toBeCloseTo(50);
    expect(centerOf(boxOf(next, card(next))).y).toBeCloseTo(100);
    expect(next.rotation).toBe(90);
  });
  it("rests on the eighths of a circle", () => {
    const from = { x: 0, y: 0 };
    const at = (degrees: number) => rotatePoint({ x: 0, y: -10 }, from, degrees);
    expect(angleTo(from, at(43.5))).toBe(45);
    expect(angleTo(from, at(50))).toBe(50);
    expect(angleTo(from, at(43.5), { free: true })).toBe(43.5);
    expect(angleTo(from, at(50), { steps: true })).toBe(45);
    expect(angleTo(from, at(-90))).toBe(-90);
  });
  it("places a box by any of its points", () => {
    const start = { x: 0, y: 0, w: 10, h: 10, rotation: 45 };
    expect(boxAround(start, 10, 10, stays("e"))).toMatchObject({ x: 0, y: 0 });
  });
});

describe("lining up", () => {
  it("brings one part to the safe margin first and to the edge the second time", () => {
    const el = box("a", 60, 30, 40, 20);
    const once = linedUp([el], "left", room(el)).get("a")!;
    expect(once).toEqual({ x: 10, y: 30 });
    const there = { ...el, ...once };
    expect(linedUp([there], "left", room(there)).get("a")).toEqual({ x: 0, y: 30 });
  });
  it("lines several up with each other", () => {
    const [a, b] = [box("a", 20, 10, 40, 20), box("b", 100, 50, 20, 20)];
    expect(Object.fromEntries(linedUp([a, b], "right", room(a, b)))).toEqual({ a: { x: 80, y: 10 } });
  });
  it("lines words up by their letters, not by their box", () => {
    const el = words("a", 20, 20, 150, { align: "right" });
    const { x } = linedUp([el], "right", room(el)).get("a")!;
    expect(x + 150).toBeCloseTo(190);
  });
  it("keeps words in line when a longer name takes their place", () => {
    const el = words("a", 20, 20, 150, { align: "right" });
    expect(linedUp([el], "left", room(el)).get("a")).toEqual({ x: 10, y: 20, align: "left" });
    expect(linedUp([el], "middle", room(el)).get("a")).toEqual({ x: 25, y: 20, align: "center" });
    // A paragraph keeps the look of its lines, and turned words their box.
    for (const more of [{ text: "One line\nand another" }, { rotation: 90 }]) expect(linedUp([{ ...el, ...more } as CardElement], "left", room(el)).get("a")?.align).toBeUndefined();
  });
  it("puts the same space between three", () => {
    const row = [box("a", 0, 0, 10, 10), box("b", 15, 0, 10, 10), box("c", 90, 0, 10, 10)];
    expect(Object.fromEntries(spreadOut(row, "x", room(...row)))).toEqual({ b: { x: 45, y: 0 } });
  });
});

describe("something new", () => {
  it("lands in the middle of an empty card", () => {
    const el = freePlace(box("new", 0, 0, 40, 20), room());
    expect(el).toMatchObject({ x: 80, y: 40 });
  });
  it("does not cover what is there", () => {
    const here = room(box("a", 70, 35, 60, 30));
    const el = freePlace(box("new", 0, 0, 40, 20), here);
    const apart = el.x + 40 <= 70 || el.x >= 130 || el.y + 20 <= 35 || el.y >= 65;
    expect(apart).toBe(true);
  });
  it("puts a detail on a line of its own below the other words", () => {
    const here = room(words("name", 20, 20, 100));
    const el = freePlace(words("new", 0, 0, 100, { field: "phone", text: "" } as Partial<CardElement>), here);
    expect(el.x).toBeCloseTo(20, 0);
    expect(el.y).toBeGreaterThan(30);
  });
  it("does not take a field for something in the way", () => {
    expect(freePlace(box("new", 0, 0, 40, 20), room(box("ground", 0, 0, 200, 100)))).toMatchObject({ x: 80, y: 40 });
  });
});

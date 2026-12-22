import { describe, expect, it } from "vitest";
import { mm } from "@/lib/card/sizes";
import { readColor, readLength, readNumber } from "./read";

describe("reading what people type", () => {
  it("knows points, commas, fractions and other digits", () => {
    expect(["3.5", "3,5", " 3 1/2 ", "٣٫٥", "３.５", "३.५"].map(readNumber)).toEqual([3.5, 3.5, 3.5, 3.5, 3.5, 3.5]);
    expect(["-4", "−4", "50 %", "90°", "8 pt"].map(readNumber)).toEqual([-4, -4, 50, 90, 8]);
    expect(["", "-", "3.5.1", "abc", "1/0", "1e3"].map(readNumber)).toEqual(Array(6).fill(undefined));
  });
  it("turns lengths into points, whatever unit they carry", () => {
    expect(readLength("25.4", "mm")).toBeCloseTo(72);
    expect(readLength("1", "in")).toBeCloseTo(72);
    expect(readLength("2 in", "mm")).toBeCloseTo(144);
    expect(readLength("8.5 cm", "in")).toBeCloseTo(mm(85));
    expect(readLength("3 1/2″", "mm")).toBeCloseTo(252);
    expect(readLength("12 pt", "mm")).toBe(12);
    expect(readLength("wide", "mm")).toBeUndefined();
  });
  it("waits with three digits of a colour until somebody is done", () => {
    expect(readColor("#1d5")).toBeUndefined();
    expect(readColor("#1d5", true)).toBe("#11dd55");
    expect(readColor("1D5A4B")).toBe("#1d5a4b");
    expect(readColor("rgb(29, 90, 75)")).toBe("#1d5a4b");
    expect(readColor("rgb(300, 0, 0)", true)).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import { joinName, nameParts, turned } from "./names";
import { initialsOf } from "./text";
import { tidy } from "./tidy";

describe("a name and its parts", () => {
  it.each([
    // [as written, given names, family name, title]
    ["Ada Byron", "Ada", "Byron", ""],
    ["Byron, Ada", "Ada", "Byron", ""],
    ["Ada Byron, CPA", "Ada", "Byron", "CPA"],
    ["Byron, Ada, PhD", "Ada", "Byron", "PhD"],
    ["Martin Luther King, Jr.", "Martin Luther", "King", "Jr."],
    ["García Márquez, Gabriel José", "Gabriel José", "García Márquez", ""],
    ["von der Leyen, Ursula", "Ursula", "von der Leyen", ""],
    ["Tolkien, J. R. R.", "J. R. R.", "Tolkien", ""],
    ["Ada Byron, Dipl.-Ing.", "Ada", "Byron", "Dipl.-Ing."],
    ["山田 太郎", "太郎", "山田", ""],
    ["김 민수", "민수", "김", ""],
    ["Cher", "Cher", "", ""],
  ])("%s", (name, given, family, suffix) => {
    expect(nameParts(name)).toEqual({ given, family, suffix });
  });

  it("is written with the given name first, and in East Asia with the family name first", () => {
    expect(turned("Byron, Ada")).toBe("Ada Byron");
    expect(turned("Ada Byron, CPA")).toBe("Ada Byron, CPA");
    expect(joinName("Ada", "Byron")).toBe("Ada Byron");
    expect(joinName("小明", "王")).toBe("王小明");
    expect(initialsOf("Byron, Ada")).toBe("AB");
    expect(initialsOf("Ada Byron, CPA")).toBe("AB");
  });
});

it("copied text loses what nobody sees", () => {
  // The contacts of Windows wrap numbers in marks for the direction, and web pages bring joints without a width.
  expect(tidy("\u202a+49\u00a0170 1234567\u202c", "phone")).toBe("+49\u00a0170 1234567");
  expect(tidy("\ufeffada\u200b@studio.example", "email")).toBe("ada@studio.example");
  expect(tidy("Jose\u0301 \u200eGarci\u0301a")).toBe("José García");
  // Between Arabic words the marks are needed.
  expect(tidy("شركة \u200eACME\u200e")).toBe("شركة \u200eACME\u200e");
});

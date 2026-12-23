import { describe, expect, it } from "vitest";
import { isPlainPng, pictureType } from "./image";

const signs = (text: string) => Uint8Array.from(text, (sign) => sign.charCodeAt(0));
/** A PNG as far as its header goes: the chunks between the size and the pixels. */
const png = (chunks: [kind: string, data?: number[]][], depth = 8): Uint8Array => {
  const parts = [["IHDR", [0, 0, 0, 1, 0, 0, 0, 1, depth, 6, 0, 0, 0]] as const, ...chunks, ["IDAT", [0]] as const].map(([kind, data = []]) => {
    const part = new Uint8Array(12 + data.length);
    new DataView(part.buffer).setUint32(0, data.length);
    part.set(signs(kind), 4);
    part.set(data, 8);
    return part;
  });
  return Uint8Array.from([...signs("\x89PNG\r\n\x1a\n"), ...parts.flatMap((part) => [...part])]);
};

it("tells a picture by its first bytes, whatever it is called", () => {
  expect(pictureType(signs("\xff\xd8\xff\xe0\0\x10JFIF"))).toBe("image/jpeg");
  expect(pictureType(png([]))).toBe("image/png");
  expect(pictureType(signs('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe("image/svg+xml");
  expect(pictureType(signs('\xef\xbb\xbf\n<svg viewBox="0 0 1 1">'))).toBe("image/svg+xml");
  expect(pictureType(signs("GIF89a"))).toBe("");
});

describe("a PNG goes into the PDF as it is", () => {
  // One divided by 2.2, times 100000, is the gamma of sRGB: 45455.
  const gamma = (value: number) => ["gAMA", [0, 0, value >> 8, value & 255]] as [string, number[]];
  it("only when its numbers are plain sRGB", () => {
    expect(isPlainPng(png([]))).toBe(true);
    expect(isPlainPng(png([gamma(45455)]))).toBe(true);
    expect(isPlainPng(png([["sRGB", [0]], gamma(50000)]))).toBe(true);
    expect(isPlainPng(png([gamma(55556)]))).toBe(false);
    expect(isPlainPng(png([["iCCP", [80, 51, 0, 0]]]))).toBe(false);
    expect(isPlainPng(png([["eXIf", [77, 77]]]))).toBe(false);
    expect(isPlainPng(png([], 16))).toBe(false);
  });
});

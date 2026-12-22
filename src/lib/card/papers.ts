import { colorBehind, contrast, luminance } from "./behind";
import { readableInk } from "./check";
import { hexToOklch, hexToRgb, oklchToHex, rgbToHex } from "./color";
import { inkPoints } from "./extent";
import type { CardElement, Design, Side, SideKey } from "./types";

/** Papers that printers keep in stock. A card can be laid on any of them. */
export interface Stock {
  id: string;
  name: string;
  color: string;
}

export const STOCKS: readonly Stock[] = [
  { id: "white", name: "White", color: "#ffffff" },
  { id: "black", name: "Black", color: "#1d1f1f" },
  { id: "kraft", name: "Kraft", color: "#c79a68" },
  { id: "pink", name: "Pink", color: "#eeb6b0" },
];

/** The same ink for another paper: black becomes white on black paper, a colour only gets as light or dark as it must. */
function inkOn(color: string, paper: string, need: number): string {
  const ground = hexToRgb(paper);
  if (contrast(hexToRgb(color), ground) >= need) return color;
  const from = hexToOklch(color);
  if (from.c > 0.07) return readableInk(color, [ground], need) ?? color;
  // Softer greys stay softer than the others.
  const l = luminance(ground) < 0.3 ? Math.max(0.74, 1.04 - from.l * 0.42) : Math.min(0.46, 1.02 - from.l * 0.8);
  const turned = oklchToHex({ h: from.h, c: from.c * 0.25, l });
  return contrast(hexToRgb(turned), ground) >= need ? turned : (readableInk(turned, [ground], need) ?? turned);
}

/**
 * Lays the artwork on paper of another colour. Inks that could no longer be read are changed, and
 * shapes in the colour of the ground follow it, as if the paper showed through. What lies on another
 * shape stays as it is. A QR code on dark paper gets a light field: phones read dark on light.
 */
export function onStock(design: Design, paper: string, sides: readonly SideKey[] = ["front", "back"]): Design {
  const turn = (key: SideKey): Side => {
    const side = design[key];
    const { background } = side;
    if (background.type !== "color" || background.color === paper) return side;
    const before = background.color;
    const was = hexToRgb(before);
    const change = (el: CardElement, place: number): CardElement => {
      const onGround = () => {
        const points = inkPoints(el, design);
        return points.filter((point) => colorBehind(design, key, place, point)?.every((part, i) => Math.abs(part - was[i]) < 0.01)).length > points.length / 2;
      };
      if (el.type === "text" || el.type === "icon") return onGround() ? { ...el, color: inkOn(el.color, paper, el.type === "text" ? 4.5 : 3) } : el;
      if (el.type === "shape") {
        const free = onGround();
        const paint = (color: string) => (!color ? color : color === before ? paper : free ? inkOn(color, paper, 1.5) : color);
        return { ...el, fill: paint(el.fill), stroke: paint(el.stroke) };
      }
      if (el.type !== "qr") return el;
      if (luminance(hexToRgb(paper)) >= 0.3) return el.background === before ? { ...el, background: paper } : el;
      const light = (color: string) => color !== "" && luminance(hexToRgb(color)) > 0.4;
      return light(el.background) || !onGround() ? el : { ...el, background: "#fbfaf6", quiet: true, color: light(el.color) ? "#14231f" : el.color };
    };
    return { background: { type: "color", color: paper }, elements: side.elements.map(change) };
  };
  const turned = { ...design, front: sides.includes("front") ? turn("front") : design.front, back: sides.includes("back") ? turn("back") : design.back };
  // A shape that changed may carry words that can't be read on it any more.
  const settle = (key: SideKey): Side => {
    if (turned[key] === design[key]) return design[key];
    const elements = turned[key].elements.map((el, place) => {
      if (el.type !== "text" && el.type !== "icon") return el;
      const points = inkPoints(el, turned);
      const ground = colorBehind(turned, key, place, points[Math.floor(points.length / 2)] ?? { x: el.x, y: el.y });
      return ground ? { ...el, color: inkOn(el.color, rgbToHex(...ground), 2.8) } : el;
    });
    return { ...turned[key], elements };
  };
  return { ...turned, front: settle("front"), back: settle("back") };
}

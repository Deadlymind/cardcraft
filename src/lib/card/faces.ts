import table from "./font-letters.json";
import { fontFamily, fontKey, nearestWeight } from "./fonts";
import { capitalsOf } from "./tidy";

/**
 * Not every typeface has every letter: most of ours know no Vietnamese and no Cyrillic. A text with such letters
 * is set in the nearest of our typefaces that has them all. So it looks the same on the screen, in the pictures and in
 * the PDF, and stays text. Only what none of them has comes from the device: Arabic, Chinese, emoji.
 */

const sets = new Map<string, ReadonlySet<number>>();
/** The letters of a family, in all its weights. The table is written by scripts/font-metrics.mjs. */
export function lettersOf(family: string): ReadonlySet<number> {
  let set = sets.get(family);
  if (!set) {
    const all = new Set<number>();
    let at = 0;
    for (const run of (table as Record<string, string>)[family]?.split(" ") ?? []) {
      const [step, more = "0"] = run.split(".");
      at += parseInt(step, 36);
      for (const end = at + parseInt(more, 36); ; at += 1) {
        all.add(at);
        if (at === end) break;
      }
    }
    set = all;
    sets.set(family, set);
  }
  return set;
}

/** Signs that few typefaces have, and the one that looks the same. Phone numbers and copied text are full of them. */
const twins: Record<string, string> = {
  "\u2007": "\u00a0",
  "\u2008": "\u00a0",
  "\u2009": "\u00a0",
  "\u200a": "\u00a0",
  "\u202f": "\u00a0",
  "\u2002": " ",
  "\u2003": " ",
  "\u00a0": " ",
  "\t": " ",
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "\u2013",
  "\u2015": "\u2014",
  "\u2212": "\u2013",
  "\u02bc": "\u2019",
  "\u2027": "\u00b7",
  "\u2219": "\u00b7",
  "\u22c5": "\u00b7",
  "\u0218": "\u015e",
  "\u0219": "\u015f",
  "\u021a": "\u0162",
  "\u021b": "\u0163",
  "\ufb00": "ff",
  "\ufb01": "fi",
  "\ufb02": "fl",
  "\ufb03": "ffi",
  "\ufb04": "ffl",
};
const inFamily = (family: string, text: string): string => {
  const has = lettersOf(family);
  return text.replace(/[^\n -~]/gu, (sign) => (has.has(sign.codePointAt(0)!) ? sign : (twins[sign] ?? sign)));
};
const lacking = (family: string, text: string): string[] => {
  const has = lettersOf(family);
  return [...new Set(text)].filter((sign) => sign !== "\n" && !has.has(sign.codePointAt(0)!));
};

/** The families to look into, the most alike first. */
const near: Record<string, readonly string[]> = {
  "dm-sans": ["manrope", "space-grotesk"],
  outfit: ["manrope", "space-grotesk"],
  "space-grotesk": ["manrope"],
  manrope: ["space-grotesk", "oswald", "lora"],
  "playfair-display": ["lora", "manrope"],
  lora: ["playfair-display", "manrope"],
  "libre-baskerville": ["lora", "playfair-display", "manrope"],
  "dm-serif-display": ["playfair-display", "lora", "manrope"],
  "bebas-neue": ["oswald", "manrope"],
  oswald: ["manrope"],
  "space-mono": ["manrope", "lora"],
  caveat: ["lora", "playfair-display", "manrope"],
};
/** These look heavier than their name says. */
const heavy: Record<string, number> = { "dm-serif-display": 700, "bebas-neue": 600 };

export interface Face {
  /** The family that draws the text, its weight, and the file of both. */
  font: string;
  weight: number;
  key: string;
  /** The text with the signs that this family has. */
  text: string;
  /** Set in capitals, because the chosen typeface has no others. */
  capitals: boolean;
  /** Another family than the chosen one, because that one lacks letters. */
  instead: boolean;
  /** Letters that none of our typefaces can draw together with the others. The device does it. */
  lacks: string[];
}

export function faceOf(el: { font: string; weight: number }, content: string): Face {
  const own = fontFamily(el.font).id;
  const text = inFamily(own, content);
  let best: Face = { font: own, weight: nearestWeight(own, el.weight), key: fontKey(own, el.weight), text, capitals: false, instead: false, lacks: lacking(own, text) };
  for (const family of best.lacks.length ? (near[own] ?? []) : []) {
    const other = inFamily(family, content);
    const lacks = lacking(family, other);
    if (lacks.length < best.lacks.length) {
      const weight = nearestWeight(family, heavy[own] ?? el.weight);
      const capitals = own === "bebas-neue";
      best = { font: family, weight, key: fontKey(family, weight), text: capitals ? other.toLocaleUpperCase(capitalsOf(other)) : other, capitals, instead: true, lacks };
    }
    if (!lacks.length) break;
  }
  return best;
}

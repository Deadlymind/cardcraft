// Reads the bundled card fonts in public/fonts and writes two files that the app draws from:
//   src/lib/card/font-metrics.json   vertical metrics. The editor, the PNG export and the PDF export all place
//                                    text baselines from these numbers, so the three always agree.
//   src/lib/card/font-letters.json   the letters each family has in all its weights, see faces.ts.
// Run with: node scripts/font-metrics.mjs (only needed after adding or replacing a font).
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fontkit from "@pdf-lib/fontkit";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "fonts");
const metrics = {};
const letters = new Map();
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".ttf")).sort()) {
  const font = fontkit.create(await readFile(path.join(dir, file)));
  const em = font.unitsPerEm;
  const key = file.replace(/\.ttf$/, "");
  metrics[key] = {
    ascent: +(font.ascent / em).toFixed(4),
    descent: +(-font.descent / em).toFixed(4),
    capHeight: +((font.capHeight || font.ascent * 0.7) / em).toFixed(4),
    name: font.familyName,
  };
  const family = key.replace(/-\d+$/, "");
  letters.set(family, [...(letters.get(family) ?? []), new Set(font.characterSet)]);
}

/** Runs of letters: the distance from the last run and how many follow, in base 36. */
function runs(sets) {
  const all = [...sets[0]].filter((code) => code >= 32 && code < 0xfffe && sets.every((set) => set.has(code))).sort((a, b) => a - b);
  const list = [];
  for (const code of all) {
    const last = list[list.length - 1];
    if (last?.[1] === code - 1) last[1] = code;
    else list.push([code, code]);
  }
  let at = 0;
  return list
    .map(([from, to]) => {
      const text = `${(from - at).toString(36)}${to > from ? `.${(to - from).toString(36)}` : ""}`;
      at = to;
      return text;
    })
    .join(" ");
}

const save = (name, data) => writeFile(path.join(root, "src", "lib", "card", name), JSON.stringify(data, null, 2) + "\n");
await save("font-metrics.json", metrics);
await save("font-letters.json", Object.fromEntries([...letters].map(([family, sets]) => [family, runs(sets)])));
console.log(`font-metrics: wrote ${Object.keys(metrics).length} fonts`);

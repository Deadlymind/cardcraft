// Reads the bundled card fonts in public/fonts and writes their vertical metrics to
// src/lib/card/font-metrics.json. The editor, the PNG export and the PDF export all place
// text baselines from these numbers, so the three always agree.
// Run with: node scripts/font-metrics.mjs (only needed after adding or replacing a font).
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fontkit from "@pdf-lib/fontkit";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "fonts");
const metrics = {};
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".ttf")).sort()) {
  const font = fontkit.create(await readFile(path.join(dir, file)));
  const em = font.unitsPerEm;
  metrics[file.replace(/\.ttf$/, "")] = {
    ascent: +(font.ascent / em).toFixed(4),
    descent: +(-font.descent / em).toFixed(4),
    capHeight: +((font.capHeight || font.ascent * 0.7) / em).toFixed(4),
    name: font.familyName,
  };
}
await writeFile(path.join(root, "src", "lib", "card", "font-metrics.json"), JSON.stringify(metrics, null, 2) + "\n");
console.log(`font-metrics: wrote ${Object.keys(metrics).length} fonts`);

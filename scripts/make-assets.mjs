// Draws the bundled sample photo (used by the Photo template).
// Run with: node scripts/make-assets.mjs
// Uses sharp, which is installed alongside Next.js. All artwork is drawn here, so it is free to
// redistribute.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(path.join(root, "public", "samples"), { recursive: true });

/** Small seeded generator so every run produces the same files. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A warm dune landscape at golden hour, with film grain ---------------------------------
{
  const S = 1200;
  const rand = rng(11);
  const dune = (base, amp, seed, wave) => {
    const r = rng(seed);
    const phase = r() * 6;
    let d = `M0 ${S} L0 ${base}`;
    for (let x = 0; x <= S; x += 20) {
      const y = base - Math.sin(x / wave + phase) * amp - Math.sin(x / (wave * 0.37) + phase * 2) * amp * 0.25;
      d += ` L${x} ${y.toFixed(1)}`;
    }
    return `${d} L${S} ${S} Z`;
  };
  let birds = "";
  for (let i = 0; i < 5; i++) {
    const x = 180 + rand() * 520;
    const y = 190 + rand() * 170;
    const s = 9 + rand() * 9;
    birds += `<path d="M${x - s} ${y} q${s / 2} ${-s * 0.7} ${s} 0 q${s / 2} ${-s * 0.7} ${s} 0" fill="none" stroke="#5a2d22" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f6c79a"/><stop offset="0.45" stop-color="#f2a274"/><stop offset="0.75" stop-color="#e2775a"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.68" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fff3d6" stop-opacity="0.95"/><stop offset="0.25" stop-color="#ffdca8" stop-opacity="0.55"/><stop offset="1" stop-color="#ffdca8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="d1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9694c"/><stop offset="1" stop-color="#b24a36"/></linearGradient>
      <linearGradient id="d2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b94f3a"/><stop offset="1" stop-color="#8a3529"/></linearGradient>
      <linearGradient id="d3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8c382b"/><stop offset="1" stop-color="#5a221c"/></linearGradient>
      <linearGradient id="d4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b241e"/><stop offset="1" stop-color="#2e1311"/></linearGradient>
    </defs>
    <rect width="${S}" height="${S}" fill="url(#sky)"/>
    <rect width="${S}" height="${S}" fill="url(#glow)"/>
    <circle cx="816" cy="560" r="92" fill="#fff1cf"/>
    ${birds}
    <path d="${dune(650, 46, 3, 260)}" fill="url(#d1)"/>
    <path d="${dune(770, 62, 5, 210)}" fill="url(#d2)"/>
    <path d="${dune(900, 54, 8, 300)}" fill="url(#d3)"/>
    <path d="${dune(1050, 40, 13, 180)}" fill="url(#d4)"/>
  </svg>`;
  const grain = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const v = Math.floor(rand() * 255);
    grain[i * 4] = v;
    grain[i * 4 + 1] = v;
    grain[i * 4 + 2] = v;
    grain[i * 4 + 3] = 16;
  }
  const out = await sharp(Buffer.from(svg))
    .composite([{ input: grain, raw: { width: S, height: S, channels: 4 }, blend: "overlay" }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  await writeFile(path.join(root, "public", "samples", "photo.jpg"), out);
  console.log(`photo.jpg ${(out.length / 1024).toFixed(0)} KB`);
}

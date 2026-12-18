// Generates the bundled sample photo (used by the Photo template) and the Open Graph image.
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

// 1. A warm dune landscape at golden hour, with film grain ---------------------------------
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

// 2. Open Graph image ------------------------------------------------------------------------
{
  const W = 1200;
  const H = 630;
  const copper = "#b85c33";
  const ink = "#241c17";
  let grid = "";
  for (let x = 0; x <= W; x += 40) grid += `<path d="M${x} 0V${H}" stroke="#241c17" stroke-opacity="0.05"/>`;
  for (let y = 0; y <= H; y += 40) grid += `<path d="M0 ${y}H${W}" stroke="#241c17" stroke-opacity="0.05"/>`;
  const marks = (x, y, w, h) => {
    const o = 14;
    const l = 22;
    let d = "";
    for (const [cx, sx] of [[x, -1], [x + w, 1]]) {
      for (const [cy, sy] of [[y, -1], [y + h, 1]]) {
        d += `M${cx + sx * o} ${cy}h${sx * l}M${cx} ${cy + sy * o}v${sy * l}`;
      }
    }
    return `<path d="${d}" stroke="${ink}" stroke-width="1.5" fill="none"/>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#f7f3ec"/>
    ${grid}
    <g transform="translate(70 76)">
      <rect width="58" height="58" rx="14" fill="${copper}"/>
      <rect x="19" y="14.5" width="27" height="18" rx="3" fill="#fff" opacity="0.45"/>
      <rect x="12" y="23.5" width="31" height="20" rx="3.2" fill="#fff"/>
      <path d="M17.5 31h11M17.5 36.6h16" stroke="${copper}" stroke-width="2.8" stroke-linecap="round"/>
      <text x="76" y="41" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="${ink}">Card<tspan fill="${copper}">Craft</tspan></text>
    </g>
    <text font-family="Georgia, 'Times New Roman', serif" font-size="66" font-weight="700" fill="${ink}">
      <tspan x="70" y="268">Business cards,</tspan>
      <tspan x="70" y="344">ready for the</tspan>
      <tspan x="70" y="420" fill="${copper}">print shop.</tspan>
    </text>
    <text x="72" y="486" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="25" fill="#5d514a">Templates, a canvas editor, QR codes and</text>
    <text x="72" y="520" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="25" fill="#5d514a">print-ready PDF. Free, and nothing is uploaded.</text>

    <g transform="translate(700 150) rotate(-7 210 120)">
      <rect x="6" y="10" width="420" height="240" rx="6" fill="#000" opacity="0.12"/>
      <rect width="420" height="240" rx="6" fill="#16161a"/>
      <circle cx="210" cy="84" r="7" fill="#e4572e"/>
      <text x="210" y="134" text-anchor="middle" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="21" letter-spacing="7" fill="#fff">OKAFOR STUDIO</text>
      <text x="210" y="166" text-anchor="middle" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="12" fill="#9a9aa3">Quiet buildings for busy lives.</text>
    </g>
    <g transform="translate(730 300) rotate(4 210 120)">
      <rect x="6" y="12" width="420" height="240" rx="6" fill="#000" opacity="0.14"/>
      <rect width="420" height="240" rx="6" fill="#fff"/>
      ${marks(0, 0, 420, 240)}
      <circle cx="39" cy="41" r="6" fill="#e4572e"/>
      <text x="54" y="46" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="13" letter-spacing="2" font-weight="600" fill="#16161a">OKAFOR STUDIO</text>
      <text x="33" y="126" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="27" font-weight="600" fill="#16161a">Mira Okafor</text>
      <text x="33" y="150" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="13" fill="#6b6b73">Architect</text>
      <rect x="33" y="166" width="40" height="1.5" fill="#e4572e"/>
      <text x="33" y="198" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="#16161a">+1 (555) 010-0142</text>
      <text x="33" y="214" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="#16161a">mira@okaforstudio.example</text>
      <text x="387" y="198" text-anchor="end" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="#16161a">okaforstudio.example</text>
      <text x="387" y="214" text-anchor="end" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="11" fill="#6b6b73">18 Kiln Lane, Portland, OR</text>
    </g>
  </svg>`;
  const out = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(path.join(root, "public", "og.png"), out);
  console.log(`og.png ${(out.length / 1024).toFixed(0)} KB`);
}

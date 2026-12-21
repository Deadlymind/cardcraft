import { fontUrl } from "../fonts";

const cache = new Map<string, Promise<ArrayBuffer>>();

/** The bytes of a bundled font file, fetched once from the site's own /fonts folder. */
export function fontBytes(key: string): Promise<ArrayBuffer> {
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(fontUrl(key)).then((r) => {
      if (!r.ok) throw new Error("Could not load the font");
      return r.arrayBuffer();
    });
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

export async function fontDataUrl(key: string): Promise<string> {
  return dataUrl(await fontBytes(key), "ttf");
}

function dataUrl(buffer: ArrayBuffer, type: "ttf" | "woff2") {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:font/${type};base64,${btoa(binary)}`;
}

const scripts = [
  { id: "arabic", test: /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u, range: "U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF" },
  { id: "devanagari", test: /[\u0900-\u097f]/u, range: "U+0900-097F" },
  { id: "bengali", test: /[\u0980-\u09ff]/u, range: "U+0980-09FF" },
];

/** An SVG opened as an image cannot see the app's stylesheet or request its fonts. */
export async function scriptFontCss(content: string): Promise<string> {
  const rules = await Promise.all(scripts.filter(({ test }) => test.test(content)).map(async ({ id, range }) => {
    const response = await fetch(`/locale-fonts/noto-sans-${id}-${id}-wght-normal.woff2`);
    if (!response.ok) throw new Error("Could not load the font");
    const url = dataUrl(await response.arrayBuffer(), "woff2");
    return `@font-face{font-family:"Loadout Script";font-weight:100 900;unicode-range:${range};src:url("${url}") format("woff2")}`;
  }));
  return rules.join("\n");
}

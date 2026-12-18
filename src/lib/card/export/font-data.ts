import { fontUrl } from "../fonts";

const cache = new Map<string, Promise<ArrayBuffer>>();

/** The bytes of a bundled font file, fetched once from the site's own /fonts folder. */
export function fontBytes(key: string): Promise<ArrayBuffer> {
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(fontUrl(key)).then((r) => {
      if (!r.ok) throw new Error(`Could not load the font ${key}`);
      return r.arrayBuffer();
    });
    cache.set(key, pending);
    pending.catch(() => cache.delete(key));
  }
  return pending;
}

export async function fontDataUrl(key: string): Promise<string> {
  const bytes = new Uint8Array(await fontBytes(key));
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:font/ttf;base64,${btoa(binary)}`;
}

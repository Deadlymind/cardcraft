/**
 * Writes a ZIP without packing. PDFs, PNGs and contact files hardly get smaller, and this way it
 * needs no library.
 */

const table = (() => {
  const list = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    list[n] = c >>> 0;
  }
  return list;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

/** Date and time the way MS-DOS counted them, which is what a ZIP still holds. */
function stamp(when: Date): [time: number, date: number] {
  return [(when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()];
}

export function zip(entries: readonly ZipEntry[], when: Date): Blob {
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  const [time, date] = stamp(when);
  let offset = 0;
  let size = 0;
  for (const { name, bytes } of entries) {
    const title = new TextEncoder().encode(name);
    const crc = crc32(bytes);
    // The part that a local header and an entry of the directory have in common.
    const common = (view: DataView, at: number) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, 0x0800, true); // the name is UTF-8
      view.setUint16(at + 4, 0, true); // stored
      view.setUint16(at + 6, time, true);
      view.setUint16(at + 8, date, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, bytes.length, true);
      view.setUint32(at + 18, bytes.length, true);
      view.setUint16(at + 22, title.length, true);
    };
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    common(local, 4);
    parts.push(local.buffer, title as BlobPart, bytes as BlobPart);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    common(entry, 6);
    entry.setUint32(42, offset, true);
    directory.push(entry.buffer, title as BlobPart);
    offset += 30 + title.length + bytes.length;
    size += 46 + title.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], { type: "application/zip" });
}

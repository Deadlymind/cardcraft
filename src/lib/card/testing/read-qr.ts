/**
 * Reads a QR code back, for the tests: from its squares to its words, as a phone does it. Written after
 * ISO/IEC 18004 and apart from the library that makes the codes, so a mistake there cannot hide here.
 */

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

type Level = "L" | "M" | "Q" | "H";
/** For the versions from 1 on: words of correction for each block, blocks, words of data in them, and blocks with one more word. */
const BLOCKS: Record<Level, readonly (readonly [number, number, number, number])[]> = {
  L: [[7, 1, 19, 0], [10, 1, 34, 0], [15, 1, 55, 0], [20, 1, 80, 0], [26, 1, 108, 0], [18, 2, 68, 0], [20, 2, 78, 0], [24, 2, 97, 0], [30, 2, 116, 0], [18, 2, 68, 2], [20, 4, 81, 0], [24, 2, 92, 2], [26, 4, 107, 0], [30, 3, 115, 1], [22, 5, 87, 1], [24, 5, 98, 1], [28, 1, 107, 5], [30, 5, 120, 1], [28, 3, 113, 4], [28, 3, 107, 5]],
  M: [[10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0], [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1], [24, 4, 40, 5], [24, 5, 41, 5], [28, 7, 45, 3], [28, 10, 46, 1], [26, 9, 43, 4], [26, 3, 44, 11], [26, 3, 41, 13]],
  Q: [[13, 1, 13, 0], [22, 1, 22, 0], [18, 2, 17, 0], [26, 2, 24, 0], [18, 2, 15, 2], [24, 4, 19, 0], [18, 2, 14, 4], [22, 4, 18, 2], [20, 4, 16, 4], [24, 6, 19, 2], [28, 4, 22, 4], [26, 4, 20, 6], [24, 8, 20, 4], [20, 11, 16, 5], [30, 5, 24, 7], [24, 15, 19, 2], [28, 1, 22, 15], [28, 17, 22, 1], [26, 17, 21, 4], [30, 15, 24, 5]],
  H: [[17, 1, 9, 0], [28, 1, 16, 0], [22, 2, 13, 0], [16, 4, 9, 0], [22, 2, 11, 2], [28, 4, 15, 0], [26, 4, 13, 1], [26, 4, 14, 2], [24, 4, 12, 4], [28, 6, 15, 2], [24, 3, 12, 8], [28, 7, 14, 4], [22, 12, 11, 4], [24, 11, 12, 5], [24, 11, 12, 7], [30, 3, 15, 13], [28, 2, 14, 17], [28, 2, 14, 19], [26, 9, 13, 16], [28, 15, 15, 10]],
};

const MASKS: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Where the small eyes of a version stand. */
function eyes(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const last = version * 4 + 10;
  const step = Math.ceil((last - 6) / (2 * (count - 1))) * 2;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
}

export interface ReadCode {
  text: string;
  size: number;
  level: Level;
}

export function readQr(size: number, isDark: (row: number, column: number) => boolean): ReadCode {
  const version = (size - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 20) throw new Error(`A code has no ${size} squares`);
  for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (isDark(top + y, left + x) !== (Math.max(Math.abs(y - 3), Math.abs(x - 3)) !== 2)) throw new Error("A corner is damaged");
  }

  // The format says how strong the correction is and which pattern lies over the data.
  const spots = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const told = spots.reduce((bits, [r, c]) => (bits << 1) | Number(isDark(r, c)), 0);
  const format = Array.from({ length: 32 }, (_, data) => {
    let rest = data;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
    return ((data << 10) | rest) ^ 0x5412;
  }).indexOf(told);
  if (format < 0) throw new Error("The format is damaged");
  const level = (["M", "L", "H", "Q"] as const)[format >> 3];
  const masked = MASKS[format & 7];

  const small = eyes(version);
  const isPattern = (r: number, c: number) =>
    (r < 9 && (c < 9 || c >= size - 8)) ||
    (r >= size - 8 && c < 9) ||
    r === 6 ||
    c === 6 ||
    (version >= 7 && ((r < 6 && c >= size - 11) || (c < 6 && r >= size - 11))) ||
    small.some((y) => small.some((x) => !((y === 6 && (x === 6 || x === size - 7)) || (y === size - 7 && x === 6)) && Math.abs(r - y) <= 2 && Math.abs(c - x) <= 2));

  // Two columns at a time from the right, up and down in turn.
  const bits: number[] = [];
  let up = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) if (!isPattern(r, c)) bits.push(Number(isDark(r, c) !== masked(r, c)));
    }
    up = !up;
  }
  const words = Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((sum, bit) => (sum << 1) | bit, 0));

  const [check, count, long, longer] = BLOCKS[level][version - 1];
  const blocks = Array.from({ length: count + longer }, (_, i) => ({ long: i < count ? long : long + 1, data: [] as number[], check: [] as number[] }));
  let at = 0;
  for (let i = 0; i <= long; i++) for (const block of blocks) if (i < block.long) block.data.push(words[at++]);
  for (let i = 0; i < check; i++) for (const block of blocks) block.check.push(words[at++]);
  // Every block of an undamaged code has no remainder.
  for (const block of blocks) for (let i = 0; i < check; i++) if ([...block.data, ...block.check].reduce((sum, word) => times(sum, EXP[i]) ^ word, 0)) throw new Error("A block is damaged");

  const data = blocks.flatMap((block) => block.data);
  let next = 0;
  const take = (length: number) => {
    let value = 0;
    for (let i = 0; i < length; i++, next++) value = (value << 1) | ((data[next >> 3] >> (7 - (next & 7))) & 1);
    return value;
  };
  const bytes: number[] = [];
  while (next + 4 <= data.length * 8) {
    const mode = take(4);
    if (mode === 0) break;
    if (mode !== 4) throw new Error("Not a code of bytes");
    for (let length = take(version < 10 ? 8 : 16); length > 0; length--) bytes.push(take(8));
  }
  return { text: new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bytes)), size, level };
}

/** The same from anything that can say whether a place is dark. `box` holds the code exactly, without its empty edge. */
export function readQrIn(box: { x: number; y: number; w: number }, isDark: (x: number, y: number) => boolean): ReadCode {
  // The upper edge of the first corner is seven squares long, and then comes a light one.
  let edge = 0;
  while (edge < 2000 && isDark(box.x + (box.w * (edge + 0.5)) / 2000, box.y + box.w / 400)) edge += 1;
  const size = 17 + Math.round((14000 / edge - 17) / 4) * 4;
  const step = box.w / size;
  return readQr(size, (row, column) => isDark(box.x + (column + 0.5) * step, box.y + (row + 0.5) * step));
}

/** A contact as a phone reads it: long lines joined, signs unescaped, by the name of the line. */
export function readContact(text: string): Record<string, string[]> {
  const lines = text.replace(/\r\n[ \t]/g, "").split("\r\n").filter(Boolean);
  if (lines[0] !== "BEGIN:VCARD" || lines.at(-1) !== "END:VCARD") throw new Error("Not a contact");
  const plain = (part: string) => part.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
  return Object.fromEntries(
    lines.slice(1, -1).map((line) => {
      const colon = line.indexOf(":");
      const [name] = line.slice(0, colon).split(";");
      const parts = (line.slice(colon + 1).match(/(?:\\.|[^;\\])*(;|$)/g) ?? []).map((part) => plain(part.replace(/;$/, "")));
      const social = /TYPE=(\w+)/.exec(line.slice(0, colon))?.[1];
      return [name === "X-SOCIALPROFILE" && social ? `${name}/${social}` : name, name === "N" || name === "ADR" ? parts : [plain(line.slice(colon + 1))]];
    }),
  );
}

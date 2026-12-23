/**
 * Reads a table from a file or from the clipboard: commas, semicolons or tabs, quoted cells with
 * line breaks in them, and the encodings that Excel writes.
 */

export type Row = string[];

/** The text of a file. UTF-16 is what Excel calls "Unicode text"; without a mark and not valid UTF-8, it is an old Windows file. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const separators = ["\t", ";", ",", "|"] as const;

/** The sign between the cells: the one that splits the first lines most evenly. */
export function separatorOf(text: string): string {
  const counts = new Map<string, number[]>(separators.map((sign) => [sign, []]));
  let quoted = false;
  let lines = 0;
  let now = new Map<string, number>();
  for (const sign of `${text.slice(0, 20_000)}\n`) {
    if (sign === '"') quoted = !quoted;
    else if (sign === "\n" && !quoted) {
      if (now.size || lines) for (const one of separators) counts.get(one)?.push(now.get(one) ?? 0);
      now = new Map();
      lines += 1;
      if (lines === 20) break;
    } else if (!quoted && counts.has(sign)) now.set(sign, (now.get(sign) ?? 0) + 1);
  }
  let best = ",";
  let most = 0;
  for (const [sign, list] of counts) {
    const used = list.filter(Boolean);
    if (!used.length) continue;
    // Every line has the same number of separators in a real table. Commas inside an address do not.
    const usual = Math.min(...used);
    const score = (used.length / list.length) * (1 + usual) - (Math.max(...used) - usual) * 0.25;
    if (score > most) [best, most] = [sign, score];
  }
  return best;
}

export function readTable(source: string): Row[] {
  const whole = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  // A first line for Excel only: "sep=;" names the sign between the cells.
  const told = /^"?sep=(.)"?[;,\t]*\n/i.exec(whole);
  const text = told ? whole.slice(told[0].length) : whole;
  const separator = told ? told[1] : separatorOf(text);
  const rows: Row[] = [];
  let row: Row = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some(Boolean)) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const sign = text[i];
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (sign === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (sign === separator) endCell();
    else if (sign === "\n") endRow();
    else cell += sign;
  }
  endRow();
  return rows;
}

/** Writes a table that Excel, Numbers and Sheets open in one go. */
export function writeTable(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) => (/[",\n;\t]|^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

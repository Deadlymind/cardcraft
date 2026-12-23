import { guessColumns, isHeader, type Meaning, missing, nothing, plain, PLACE_PARTS, type PlacePart, readHeader } from "./columns";
import { isTurned, joinName, turned } from "./names";
import { setDetail } from "./ops";
import type { Row } from "./table";
import { tidy } from "./tidy";
import { FIELD_KEYS, uid, type Design, type Details, type FieldKey, type Person, type Team } from "./types";

/**
 * Cards for many people from one design. A column of the list replaces a detail of the card, even
 * where a cell is empty: nobody wants the phone number of a colleague. Details without a column are
 * the same for everybody.
 */

export const MOST_PEOPLE = 500;
export const MOST_COPIES = 250;

/** How somebody's table was understood. */
export interface ReadTeam {
  team: Team;
  /** The row with the names of the columns, if there is one. */
  header: Row | null;
  /** What each column was taken for, and one of its cells to know it by. */
  meanings: Meaning[];
  samples: string[];
  /** Filled columns that match no detail of a card, by their name or number. */
  ignored: string[];
  /** Whether every column says by its name what it holds. If not, somebody should look at them. */
  clear: boolean;
  /** Rows without a name or any other detail. */
  empty: number;
  /** Rows beyond the most this app takes. */
  tooMany: number;
  /** Phone numbers of which a spreadsheet has kept only the first digits: "4.47911E+11". */
  shortened: string[];
  /** People for whom the table asks for more cards than one person can have here. */
  clipped: number;
  /** A name that stood the other way round, before and after: "Byron, Ada" and "Ada Byron". */
  around: readonly [before: string, after: string] | null;
}

/** What somebody has said about the table, when the app has not understood all of it. */
export interface TeamChoice {
  meanings?: readonly Meaning[];
  /** Whether the first row names the columns. */
  header?: boolean;
}

/** One name from up to three columns. "Name" beside a first name is the family name, unless it holds both already. */
function wholeName(name: string, given: string, family: string, familyAhead: boolean): string {
  if (given && family) return joinName(given, family, familyAhead);
  const other = given || family;
  if (!name || !other || name.toLowerCase().includes(other.toLowerCase())) return name || other;
  return given ? joinName(given, name, familyAhead) : joinName(name, family, familyAhead);
}

/** One line from the parts of an address, in the order in which they stand in the table: every country has its own. */
export function placeOf(parts: readonly (readonly [part: PlacePart | "address", text: string])[]): string {
  const filled = parts.filter(([, text]) => text);
  const whole = filled.find(([part]) => part === "address" || part === "street");
  const city = filled.find(([part]) => part === "city");
  // Some lists have the whole address, and the town once more beside it.
  if (whole && city && city !== whole && ` ${plain(whole[1])} `.includes(` ${plain(city[1])} `)) return whole[1];
  let line = "";
  let before: string | null = null;
  for (const [part, text] of filled) {
    const close = (before === "zip" && (part === "city" || part === "region")) || (part === "zip" && (before === "city" || before === "region"));
    const dense = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u.test(line) && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\d]/u.test(text);
    line += `${!line || dense ? "" : close ? " " : ", "}${text}`;
    before = part;
  }
  return line;
}

const cut = /^\d([.,]\d+)?e\+\d+$/i;

/** Where the names of the columns stand. Some tables have a title above them. */
function headerAt(rows: readonly Row[]): number {
  const filled = (row: Row) => row.filter((cell) => cell.trim()).length;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    if (isHeader(rows[i], rows.slice(i + 1))) return i;
    // Only a row with a single cell can be a title. More of them are somebody's details.
    if (filled(rows[i]) > 1) break;
  }
  return -1;
}

/** Turns a table into people. */
export function readTeam(rows: readonly Row[], choice: TeamChoice = {}): ReadTeam {
  const filled = rows.filter((row) => row.some((cell) => cell.trim()));
  const found = headerAt(filled);
  const at = choice.header === false ? -1 : choice.header ? Math.max(0, found) : found;
  const header = at < 0 ? null : filled[at];
  const body = filled.slice(at + 1);
  const telling = body.map((row) => row.map((cell) => (nothing.test(cell.trim()) || missing.test(cell.trim()) ? "" : cell)));
  const width = Math.max(0, ...filled.map((row) => row.length));
  const named = header ? readHeader(header, telling) : [];
  // Without the name of anybody the names of the columns are not understood, and what is in them has to say it.
  const understood = named.some((meaning) => meaning === "name" || meaning === "first" || meaning === "last");
  const taken = choice.meanings ?? (understood ? named : guessColumns(telling, named));
  const meanings: Meaning[] = Array.from({ length: width }, (_, column) => taken[column] ?? null);
  const samples = meanings.map((_, column) => telling.find((row) => (row[column] ?? "").trim())?.[column]?.trim() ?? "");
  const ignored = meanings.flatMap((meaning, column) => (meaning === null && samples[column] ? [header?.[column]?.trim() || String(column + 1)] : []));
  const has = (meaning: Meaning) => meanings.includes(meaning);
  const placed = meanings.flatMap((meaning, column) => (meaning === "address" || (PLACE_PARTS as readonly Meaning[]).includes(meaning) ? [[meaning as PlacePart | "address", column] as const] : []));
  const columns = FIELD_KEYS.filter((key) => (key === "name" ? has("name") || has("first") || has("last") : key === "address" ? placed.length > 0 : has(key)));
  const familyAhead = /^(ho|ho va ten dem|ho dem)$/.test(plain(header?.[meanings.indexOf("last")] ?? ""));
  const read = (row: Row, column: number, field?: FieldKey) => {
    const text = tidy(row[column] ?? "", field).replace(/[ \t]{2,}/g, " ").trim().slice(0, 400);
    if ((field === "email" || field === "phone" || field === "website") && missing.test(text)) return "";
    return nothing.test(text) && !(field === "name" && /^null$/i.test(text)) ? "" : text;
  };
  // A list that has nearly everybody as "Byron, Ada" means Ada Byron.
  const names = has("name") ? body.map((row) => read(row, meanings.indexOf("name"), "name")).filter(Boolean) : [];
  const theirs = names.filter(isTurned);
  const around = theirs.length > names.length / 2;
  let empty = 0;
  let clipped = 0;
  const shortened: string[] = [];
  const people: Person[] = [];
  for (const row of body.slice(0, MOST_PEOPLE)) {
    const cell = (meaning: Meaning, field?: FieldKey) => read(row, meanings.indexOf(meaning), field);
    const details: Partial<Details> = {};
    for (const key of columns) details[key] = key === "address" ? placeOf(placed.map(([part, column]) => [part, read(row, column)] as const)) : has(key) ? cell(key, key) : "";
    if (columns.includes("phone")) details.phone = (details.phone ?? "").replace(/^'(?=[+\d(])/, "");
    if (columns.includes("name")) details.name = wholeName(around ? turned(details.name ?? "") : (details.name ?? ""), cell("first", "name"), cell("last", "name"), familyAhead);
    if (!Object.values(details).some(Boolean)) {
      empty += 1;
      continue;
    }
    if (cut.test(details.phone ?? "")) shortened.push(details.phone ?? "");
    const count = Number.parseInt(cell("copies").replace(/(?<=\d)[.,' ](?=\d{3}\b)/g, ""), 10);
    if (count > MOST_COPIES) clipped += 1;
    people.push({ id: uid("p"), copies: Number.isFinite(count) ? Math.min(MOST_COPIES, Math.max(0, count)) : 1, details });
  }
  const clear = header !== null && !ignored.length && meanings.every((meaning, column) => meaning === (named[column] ?? null));
  return { team: { columns, people }, header, meanings, samples, ignored, clear, empty, tooMany: Math.max(0, body.length - MOST_PEOPLE), shortened, clipped, around: around ? [theirs[0], turned(theirs[0])] : null };
}

export const newPerson = (columns: readonly FieldKey[]): Person => ({ id: uid("p"), copies: 1, details: Object.fromEntries(columns.map((key) => [key, ""])) });

/** The card of one person. */
export function cardOf(design: Design, person: Person | null | undefined): Design {
  if (!person || !design.team) return design;
  const details = { ...design.details };
  for (const key of design.team.columns) details[key] = person.details[key] ?? "";
  // What stands in the list is no sample any more.
  const columns = design.team.columns;
  return { ...design, details, sampleFields: design.sampleFields?.filter((key) => !columns.includes(key)) };
}

export function patchPerson(design: Design, id: string, change: Partial<Person>): Design {
  if (!design.team) return design;
  return { ...design, team: { ...design.team, people: design.team.people.map((person) => (person.id === id ? { ...person, ...change } : person)) } };
}

/** Writes a detail where it belongs: to the person on show when the list has a column for it, or to the card. */
export function writeDetail(design: Design, person: Person | null | undefined, field: FieldKey, value: string): Design {
  if (!person || !design.team?.columns.includes(field)) return setDetail(design, field, value);
  return patchPerson(design, person.id, { details: { ...person.details, [field]: value } });
}

/** What a person is called in lists and file names. */
export const personName = (person: Person): string => person.details.name || person.details.email || person.details.company || Object.values(person.details).find(Boolean) || "";

/** File names for everybody: the same name twice gets a number. */
export function uniqueNames(list: readonly string[]): string[] {
  const seen = new Map<string, number>();
  const taken = new Set<string>();
  return list.map((name) => {
    const key = name.toLowerCase();
    let count = seen.get(key) ?? 0;
    let unique: string;
    do {
      count += 1;
      unique = count === 1 ? name : `${name} ${count}`;
    } while (taken.has(unique.toLowerCase()));
    seen.set(key, count);
    taken.add(unique.toLowerCase());
    return unique;
  });
}

import { joinName } from "./names";
import { tidy } from "./tidy";
import { FIELD_KEYS, type Details, type FieldKey } from "./types";

/**
 * Reads the contact files that phones and address books write: vCard 2.1, 3.0 and 4.0, one contact or a whole
 * address book in one file. Only what belongs on a business card is taken. Notes, birthdays and private
 * addresses beside a work address stay in the file.
 */

export type Contact = Partial<Details>;

interface Property {
  name: string;
  /** The values of all parameters in lower case: "work", "pref", "quoted-printable" … */
  marks: string[];
  value: string;
}

/** Long lines go on in the next one, which begins with a space. Version 2.1 ends the line with "=" instead. */
function unfold(text: string): string[] {
  const lines: string[] = [];
  let soft = false;
  for (const line of text.replace(/^\ufeff/, "").split(/\r\n|\r|\n/)) {
    const last = lines.length - 1;
    if (soft) lines[last] = lines[last].slice(0, -1) + line;
    else if (/^[ \t]/.test(line) && last >= 0) lines[last] += line.slice(1);
    else lines.push(line);
    const now = lines[lines.length - 1];
    soft = now.endsWith("=") && /^[^:]*quoted-printable[^:]*:/i.test(now);
  }
  return lines;
}

function readProperty(line: string): Property | null {
  // The colon that ends the name is the first one outside quotation marks.
  const match = /^((?:"[^"]*"|[^":])+):([\s\S]*)$/.exec(line);
  if (!match) return null;
  const [name, ...parameters] = match[1].split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const marks = parameters.flatMap((parameter) => parameter.replace(/^[^=]*=/, "").replaceAll('"', "").toLowerCase().split(","));
  let value = match[2];
  if (marks.includes("quoted-printable")) {
    const charset = /charset=([^;:]+)/i.exec(match[1])?.[1] ?? "utf-8";
    const bytes = Uint8Array.from(
      value.replace(/=([\da-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16))),
      (sign) => sign.charCodeAt(0) & 255,
    );
    try {
      value = new TextDecoder(charset).decode(bytes);
    } catch {
      value = new TextDecoder().decode(bytes);
    }
  }
  // Apple puts a group in front: "item1.TEL".
  return { name: name.replace(/^[^.]*\./, "").trim().toUpperCase(), marks, value };
}

const plain = (value: string): string => value.replace(/\\([nN\\,;:])/g, (_, sign: string) => (sign === "n" || sign === "N" ? "\n" : sign)).trim();
/** The parts of a value with several, such as the family name and the first name. */
const parts = (value: string): string[] => (value.match(/(?:\\[\s\S]|[^;\\])*(?:;|$)/g) ?? []).map((part) => plain(part.replace(/;$/, "")));
const line = (words: readonly (string | undefined)[], between = " "): string => words.map((word) => word?.trim().replace(/\s*\n\s*/g, ", ")).filter(Boolean).join(between);

/** Of several numbers or addresses the one for work, and of those the preferred one. */
function best(all: readonly Property[], name: string, but: readonly string[] = []): string {
  const rank = ({ marks }: Property) => (marks.some((mark) => mark === "work") ? 4 : 0) + (marks.some((mark) => mark === "pref" || mark === "1") ? 2 : 0) + (marks.some((mark) => mark === "cell" || mark === "iphone") ? 1 : 0) - (marks.includes("home") ? 3 : 0);
  const own = all.filter((one) => one.name === name && plain(one.value) && !one.marks.some((mark) => but.includes(mark)));
  return own.length ? own.reduce((a, b) => (rank(b) > rank(a) ? b : a)).value : "";
}

/** Street, town, county, code and country, in the order in which they are usual on an envelope. */
function postal(value: string): string {
  const [box, extra, street, town, county, code, country] = parts(value);
  const place = county ? line([line([town, county], ", "), code]) : /^\d+$/.test(code ?? "") ? line([code, town]) : line([town, code]);
  return line([box, street, extra, place, country], ", ");
}

const bare = (address: string): string => plain(address).replace(/^https:\/\//i, "").replace(/\/$/, "");

function contactOf(all: readonly Property[]): Contact {
  const value = (name: string) => plain(all.find((one) => one.name === name && plain(one.value))?.value ?? "");
  const [family, given, middle, , suffix] = parts(all.find((one) => one.name === "N")?.value ?? "");
  const links = all.filter(({ name }) => name === "URL" || name === "X-SOCIALPROFILE" || name === "SOCIALPROFILE");
  const link = (site: RegExp, mark: string) => plain(links.find((one) => site.test(one.value) || one.marks.includes(mark))?.value ?? "");
  const linkedin = link(/linkedin\.com\//i, "linkedin");
  const instagram = link(/instagram\.com\//i, "instagram");
  const website = best(all.filter((one) => one.name !== "URL" || !/(linkedin|instagram|facebook|twitter|x)\.com\//i.test(one.value)), "URL");
  const found: Record<FieldKey, string> = {
    name: value("FN") || line([joinName(line([given, middle]), family ?? ""), suffix], ", "),
    title: value("TITLE") || value("ROLE"),
    company: parts(all.find((one) => one.name === "ORG")?.value ?? "")[0] ?? "",
    phone: plain(best(all, "TEL", ["fax", "homefax", "workfax", "otherfax", "pager"]).replace(/^tel:/i, "")),
    email: plain(best(all, "EMAIL")),
    website: bare(website),
    address: postal(best(all, "ADR")),
    tagline: "",
    linkedin: bare(linkedin).replace(/^www\./i, ""),
    instagram: instagram && `@${bare(instagram).replace(/^(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "")}`,
    // Written by this app: a handle without a network.
    social: plain(all.find((one) => one.name === "X-SOCIALPROFILE" && !one.marks.length)?.value ?? ""),
  };
  return Object.fromEntries(FIELD_KEYS.flatMap((key) => (tidy(found[key], key).trim() ? [[key, tidy(found[key], key).trim().slice(0, 400)]] : [])));
}

/** Everybody in the file who has at least a name, a company or an address. */
export function readContacts(text: string): Contact[] {
  const contacts: Contact[] = [];
  let open: Property[] | null = null;
  for (const row of unfold(text)) {
    if (/^\s*begin:vcard\s*$/i.test(row)) open = [];
    else if (/^\s*end:vcard\s*$/i.test(row)) {
      const contact = open ? contactOf(open) : {};
      if (Object.keys(contact).length) contacts.push(contact);
      open = null;
    } else if (open) {
      const property = readProperty(row);
      if (property) open.push(property);
    }
  }
  return contacts;
}

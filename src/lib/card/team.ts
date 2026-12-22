import { setDetail } from "./ops";
import type { Row } from "./table";
import { FIELD_KEYS, uid, type Design, type Details, type FieldKey, type Person, type Team } from "./types";

/**
 * Cards for many people from one design. A column of the list replaces a detail of the card, even
 * where a cell is empty: nobody wants the phone number of a colleague. Details without a column are
 * the same for everybody.
 */

export const MOST_PEOPLE = 500;
export const MOST_COPIES = 250;

/** What a column of somebody's table may be called, in the languages of the site. Compared without case, accents and signs. */
const names: Record<FieldKey, string[]> = {
  name: ["name", "full name", "display name", "person", "employee", "contact", "nom", "nom complet", "nombre", "nombre completo", "nome", "nome completo", "vollstandiger name", "mitarbeiter", "naam", "volledige naam", "imie i nazwisko", "ad soyad", "isim", "imya", "fio", "имя", "фио", "імя", "піб", "الاسم", "नाम", "নাম", "nama", "ho ten", "ho va ten", "氏名", "名前", "이름", "성명", "姓名", "名字", "نام"],
  title: ["title", "job title", "job", "role", "position", "function", "titre", "poste", "fonction", "cargo", "puesto", "ruolo", "mansione", "funzione", "funcao", "titel", "jobtitel", "funktion", "functie", "stanowisko", "unvan", "gorev", "должность", "посада", "المسمى الوظيفي", "الوظيفة", "पद", "পদবি", "jabatan", "chuc danh", "chuc vu", "役職", "肩書き", "職種", "직함", "직책", "职位", "职务", "عہدہ"],
  company: ["company", "organisation", "organization", "studio", "firm", "employer", "entreprise", "societe", "empresa", "azienda", "societa", "firma", "unternehmen", "bedrijf", "sirket", "компания", "компанія", "الشركة", "कंपनी", "কোম্পানি", "perusahaan", "cong ty", "会社", "会社名", "회사", "公司", "کمپنی"],
  phone: ["phone", "phone number", "telephone", "tel", "mobile", "cell", "mobile phone", "work phone", "business phone", "telefono", "telefone", "telefon", "telefonnummer", "handy", "mobil", "movil", "portable", "telefoon", "cellulare", "celular", "numer telefonu", "телефон", "الهاتف", "फोन", "ফোন", "telepon", "dien thoai", "電話", "電話番号", "전화", "전화번호", "电话", "手机", "فون"],
  email: ["email", "e mail", "mail", "email address", "e mail address", "courriel", "correo", "correo electronico", "posta elettronica", "e mail adresse", "emailadres", "e posta", "eposta", "почта", "электронная почта", "пошта", "البريد الإلكتروني", "ईमेल", "ইমেইল", "surel", "メール", "メールアドレス", "이메일", "邮箱", "电子邮件", "ای میل"],
  website: ["website", "web", "web site", "url", "site", "homepage", "site web", "sitio web", "pagina web", "sito", "sito web", "webseite", "strona", "strona internetowa", "web sitesi", "сайт", "الموقع", "वेबसाइट", "ওয়েবসাইট", "situs", "trang web", "ウェブサイト", "웹사이트", "网站", "网址", "ویب سائٹ"],
  address: ["address", "street", "location", "office", "adresse", "direccion", "indirizzo", "endereco", "adres", "anschrift", "адрес", "адреса", "العنوان", "पता", "ঠিকানা", "alamat", "dia chi", "住所", "주소", "地址", "پتہ"],
  tagline: ["tagline", "slogan", "motto", "line", "claim", "eslogan", "haslo", "слоган", "キャッチコピー", "슬로건", "标语"],
  linkedin: ["linkedin", "linked in", "linkedin url", "linkedin profile"],
  instagram: ["instagram", "insta", "ig"],
  social: ["handle", "social", "other handle", "twitter", "x", "mastodon", "bluesky", "threads", "tiktok", "github"],
};
const first = ["first name", "firstname", "given name", "forename", "prenom", "nombre de pila", "vorname", "voornaam", "imie", "ad", "имя", "ім я", "nome proprio", "名"];
const last = ["last name", "lastname", "surname", "family name", "nom de famille", "apellido", "apellidos", "cognome", "sobrenome", "nachname", "achternaam", "nazwisko", "soyad", "фамилия", "прізвище", "姓"];
const copies = ["copies", "count", "quantity", "qty", "amount", "number of cards", "exemplaires", "cantidad", "copias", "copie", "anzahl", "menge", "stuckzahl", "aantal", "liczba", "adet", "количество", "кількість", "العدد", "jumlah", "so luong", "枚数", "수량", "数量"];

/** "E-Mail" and "é_mail" become "e mail". */
export const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/(?<=[a-z])\p{Mark}+/giu, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, " ")
    .trim();

export type Meaning = FieldKey | "first" | "last" | "copies" | null;

/** What the columns of a table mean, from their names. */
export function readHeader(header: readonly string[]): Meaning[] {
  const taken = new Set<Meaning>();
  const claim = (meaning: Meaning): Meaning => {
    if (meaning === null || taken.has(meaning)) return null;
    taken.add(meaning);
    return meaning;
  };
  const words = header.map(plain);
  const hasLast = words.some((word) => last.includes(word));
  return words.map((word) => {
    if (!word) return null;
    if (hasLast && first.includes(word)) return claim("first");
    if (last.includes(word)) return claim("last");
    if (copies.includes(word)) return claim("copies");
    // "Nom" and "Name" beside a first name are the family name.
    const field = FIELD_KEYS.find((key) => names[key].includes(word)) ?? FIELD_KEYS.find((key) => names[key].some((name) => name.length > 4 && word.startsWith(`${name} `)));
    if (field) return claim(field);
    return first.includes(word) ? claim("first") : null;
  });
}

const looks: [FieldKey, RegExp][] = [
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ["linkedin", /linkedin\.com\//i],
  ["instagram", /instagram\.com\//i],
  ["website", /^(https?:\/\/|www\.)\S+$|^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i],
  ["phone", /^\+?[\d\s().\/-]{6,}$/],
];

/** What the columns mean when the table has no names for them, from what is in the cells. */
export function guessColumns(rows: readonly Row[]): Meaning[] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const taken = new Set<Meaning>();
  const found: Meaning[] = Array.from({ length: width }, (_, column) => {
    const cells = rows.map((row) => (row[column] ?? "").trim()).filter(Boolean);
    const hit = cells.length ? looks.find(([field, look]) => !taken.has(field) && cells.filter((cell) => look.test(cell)).length > cells.length / 2) : undefined;
    if (!hit) return null;
    taken.add(hit[0]);
    return hit[0];
  });
  // What is left is words: the name comes first, then the job, then the company.
  for (const field of ["name", "title", "company"] as const) {
    const free = found.findIndex((meaning, column) => meaning === null && rows.some((row) => (row[column] ?? "").trim()));
    if (free >= 0) found[free] = field;
  }
  return found;
}

export interface ReadTeam {
  team: Team;
  /** Columns that match no detail of a card, by their name or number. */
  ignored: string[];
  /** Rows without a name or any other detail. */
  empty: number;
  /** Rows beyond the most this app takes. */
  tooMany: number;
}

/** One name from up to three columns. "Name" beside a first name is the family name, unless it holds both already. */
function wholeName(name: string, given: string, family: string): string {
  if (given && family) return `${given} ${family}`;
  const other = given || family;
  if (!name || !other || name.toLowerCase().includes(other.toLowerCase())) return name || other;
  return given ? `${given} ${name}` : `${name} ${family}`;
}

/** Turns a table into people. The first row counts as names of the columns when it reads like that. */
export function readTeam(rows: readonly Row[]): ReadTeam {
  const filled = rows.filter((row) => row.some((cell) => cell.trim()));
  const header = filled.length ? readHeader(filled[0]) : [];
  const named = header.filter(Boolean).length >= Math.min(2, header.length) && header.some((meaning) => meaning === "name" || meaning === "first" || meaning === "email" || meaning === "title") && !filled[0].some((cell) => looks[0][1].test(cell.trim()));
  const meanings = named ? header : guessColumns(filled);
  const body = named ? filled.slice(1) : filled;
  const ignored = meanings.flatMap((meaning, column) => (meaning === null && filled.some((row) => (row[column] ?? "").trim()) ? [(named && filled[0][column]?.trim()) || String(column + 1)] : []));
  const has = (meaning: Meaning) => meanings.includes(meaning);
  const columns = FIELD_KEYS.filter((key) => has(key) || (key === "name" && (has("first") || has("last"))));
  let empty = 0;
  const people: Person[] = [];
  for (const row of body.slice(0, MOST_PEOPLE)) {
    const cell = (meaning: Meaning) => (row[meanings.indexOf(meaning)] ?? "").trim().slice(0, 400);
    const details: Partial<Details> = {};
    for (const key of columns) details[key] = has(key) ? cell(key) : "";
    if (has("first") || has("last")) details.name = wholeName(has("name") ? cell("name") : "", has("first") ? cell("first") : "", has("last") ? cell("last") : "");
    if (!Object.values(details).some(Boolean)) {
      empty += 1;
      continue;
    }
    const count = Number.parseInt(cell("copies"), 10);
    people.push({ id: uid("p"), copies: Number.isFinite(count) ? Math.min(MOST_COPIES, Math.max(0, count)) : 1, details });
  }
  return { team: { columns, people }, ignored, empty, tooMany: Math.max(0, body.length - MOST_PEOPLE) };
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

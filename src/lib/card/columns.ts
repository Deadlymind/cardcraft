import type { Row } from "./table";
import type { FieldKey } from "./types";

/**
 * What the columns of somebody's table are about. Three things decide: the exact name of the column, in the
 * languages of the site; the words in a longer name ("Work Email", "Téléphone de l'entreprise"); and what stands
 * in its cells. A column of numbers is nobody's name, whatever it is called.
 */

/** Parts of an address in columns of their own. */
export const PLACE_PARTS = ["street", "more", "zip", "city", "region"] as const;
export type PlacePart = (typeof PLACE_PARTS)[number];
type Known = FieldKey | "first" | "last" | "copies" | PlacePart;
export type Meaning = Known | null;

/** Names that count wherever they stand in the name of a column. The first of a list is the surest. */
const words: Record<Known, string> = {
  linkedin: "linkedin|linked in",
  instagram: "instagram|insta",
  social: "twitter|mastodon|bluesky|threads|tiktok|github|social media|other handle",
  email:
    "email|e mail|mail|emails|courriel|adresse de messagerie|messagerie|correo electronico|correo|posta elettronica|e posta|eposta|почта|пошта|эл почта|البريد الإلكتروني|بريد إلكتروني|بريد الكتروني|البريد|ईमेल|ई मेल|ইমেইল|ই মেইল|surel|メール|이메일|메일|邮箱|邮件|電子郵件|ای میل",
  phone:
    "phone|phone number|telephone|tel|telefono|telefone|telefon|telefonnummer|telefoon|telefoonnummer|телефон|телефона|телефону|telefonu|هاتف|الهاتف|फोन|फ़ोन|ফোন|telepon|dien thoai|電話|전화|电话|فون|direct line|direct dial|durchwahl|mobile|cell|cellphone|handy|mobil|movil|portable|cellulare|celular|gsm|cep|جوال|الجوال|محمول|मोबाइल|মোবাইল|携帯|휴대폰|휴대전화|핸드폰|手机|موبائل|no hp|nomor hp|whatsapp",
  website: "website|web site|web|homepage|home page|site web|sitio web|pagina web|sito web|webseite|web page|strona internetowa|strona www|www|web sitesi|сайт|الموقع الإلكتروني|वेबसाइट|ওয়েবসাইট|situs|trang web|ウェブサイト|ホームページ|웹사이트|홈페이지|网站|网址|ویب سائٹ|url",
  zip: "zip code|zip|postal code|postcode|post code|plz|postleitzahl|code postal|codigo postal|cap|cep|kod pocztowy|почтовый индекс|индекс|поштовий індекс|індекс|posta kodu|郵便番号|邮政编码|邮编|우편번호|kode pos|pin code|pincode|ma buu chinh|الرمز البريدي|پوسٹل کوڈ",
  city: "city|town|ort|stadt|wohnort|ville|ciudad|localidad|citta|comune|cidade|localidade|plaats|woonplaats|stad|miasto|miejscowosc|город|місто|sehir|ilce|市区町村|城市|도시|kota|thanh pho|المدينة|शहर|শহর|شہر",
  region: "state or province|state|province|county|region|bundesland|provincia|estado|provincie|wojewodztwo|область|都道府県|省份|provinsi|राज्य|صوبہ",
  more: "address line 2|address 2|address line 3|street 2|street 3|adresszusatz|complement d adresse|complement|complemento",
  street: "street address|street|address line 1|address 1|address line|strasse und hausnummer|strasse|str|rue|calle|via|rua|straat|ulica|улица|вулиця|sokak|cadde|jalan|duong",
  address: "address|postal address|office location|work location|job location|adresse|direccion|indirizzo|endereco|morada|adres|adresi|anschrift|адрес|адреса|العنوان|عنوان|पता|ঠিকানা|alamat|dia chi|住所|주소|地址|پتہ",
  title:
    "job title|business title|position title|job name|position name|position|role|function|poste|fonction|cargo|puesto|ruolo|mansione|funzione|qualifica|funcao|jobtitel|berufsbezeichnung|funktion|functie|functietitel|stanowisko|unvan|gorev|pozisyon|должность|посада|المسمى الوظيفي|الوظيفة|المنصب|पदनाम|पद|পদবি|jabatan|chuc danh|chuc vu|役職|肩書き|肩書|職種|직함|직책|직위|职位|职务|职称|عہدہ|occupation|profession|designation|title|titre|titel|titolo|titulo",
  company: "company|company name|organisation|organization|firm|employer|entreprise|societe|empresa|azienda|societa|firma|unternehmen|arbeitgeber|bedrijf|sirket|компания|название компании|организация|компанія|назва компанії|організація|الشركة|شركة|कंपनी|কোম্পানি|perusahaan|cong ty|会社|会社名|회사|회사명|公司|单位|کمپنی",
  tagline: "tagline|slogan|motto|eslogan|haslo|слоган|キャッチコピー|슬로건|标语",
  first: "first name|firstname|given name|given names|forename|prenom|nombre de pila|primer nombre|vorname|voornaam|imie|primeiro nome|nome proprio|имя|ім я|nama depan|الاسم الأول",
  last: "last name|lastname|surname|family name|nom de famille|apellido|apellidos|primer apellido|cognome|sobrenome|apelido|nachname|familienname|achternaam|nazwisko|soyad|soyadi|фамилия|прізвище|nama belakang|اسم العائلة",
  name:
    "full name|display name|preferred name|name|nom complet|nom|nombre completo|nombre|nome completo|nome|vollstandiger name|naam|volledige naam|ad soyad|adi soyadi|isim|fio|фио|піб|الاسم الكامل|الاسم|اسم|पूरा नाम|नाम|নাম|nama lengkap|nama|ho va ten|ho ten|氏名|名前|이름|성명|姓名|名字|پورا نام|نام|" +
    // Both names in one column.
    "first and last name|vor und nachname|vorname und nachname|prenom et nom|nom et prenom|nome e cognome|cognome e nome|nombre y apellido|nombre y apellidos|apellidos y nombre|imie i nazwisko|nazwisko i imie|имя и фамилия|фамилия и имя",
  copies: "copies|quantity|qty|number of cards|no of cards|exemplaires|cantidad|copias|copie|anzahl|menge|stuckzahl|aantal|liczba|liczba sztuk|adet|количество|кількість|العدد|jumlah|so luong|枚数|部数|수량|数量",
};

/** Names that only count when nothing else stands there: "Employee" is a name, "Employee ID" is none. */
const only: Partial<Record<Known, string>> = {
  name: "person|employee|staff|contact|contact person|contact name|member|mitarbeiter|mitarbeitende|kontakt|ansprechpartner|collaborateur|salarie|empleado|dipendente|medewerker|pracownik|сотрудник|працівник|personel|karyawan|担当者|직원|员工|联系人",
  title: "job|beruf",
  company: "studio|business|brand|store|shop",
  address: "location|office|standort|sede|oficina|bureau",
  website: "site|sito|strona|link|webpage",
  social: "handle|social|x",
  instagram: "ig",
  first: "first|given|nombres|ad|adi|ten|名",
  last: "last|family|ho|姓|성",
  copies: "count|amount|number|cards",
  street: "line 1",
  more: "line 2",
};

const setOf = (list: string): ReadonlySet<string> => new Set(list.split(" "));
/** For work, and so the first choice for a business card. */
const work = setOf("work business office company corporate geschaftlich dienstlich beruflich firma professionnel professionnelle travail bureau trabajo laboral empresa oficina lavoro ufficio aziendale trabalho comercial werk zakelijk praca sluzbowy рабочий рабочая робочий");
/** What can stand beside a name without changing what it is about. */
const neutral = setOf("main primary direct official staff team member employee emp mitarbeiter contact person s your the of my a in full 1 value formatted required no nr number num de del la du des d l da do della dell di der im el le pro и");
/** Somebody else, something private, or something about the thing instead of the thing itself. */
const foreign = setOf(
  "home private privat privee prive personal personnel personale particular casa домашний личный fax telefax pager manager managers supervisor assistant assistants spouse partner emergency referred boss vorgesetzter notfall " +
    "type typ tipo label kind code level grade status date datum fecha start end since size industry family group category kategorie opt consent verified password login user nick nickname maiden middle prefix suffix salutation anrede civilite initials phonetic yomi pronouns gender previous former old recovery birth birthday extension ext country " +
    "department abteilung departement departamento reparto afdeling photo picture image avatar logo bild foto video calendar booking map",
);
const numbers = setOf("id ids key uid guid uuid");
/** Written without spaces, so they are looked for anywhere: numbers of staff, how a name is read, fax, at home. */
const foreignSigns = /编号|工号|番号|사번|번호|フリガナ|ふりがな|カナ|ファックス|传真|팩스|自宅/u;
const second = /(^| )([2-9]|other|alternative|alternate|secondary|andere|autre|otro|altro|legal|shipping|billing)( |$)/;

/** "E-Mail" and "é_mail" become "e mail", "Straße" and "Điện thoại" what a keyboard without such letters writes. */
export const plain = (text: string): string =>
  text
    .replace(/\[[^\]]*\]/g, " ")
    .normalize("NFD")
    .replace(/(?<=[a-z])\p{Mark}+/giu, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/đ/g, "d")
    .replace(/ł/g, "l")
    .replace(/ø/g, "o")
    .replace(/ı/g, "i")
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, " ")
    .trim();

/** Of two things in one name the first of these is what the column holds: "Company email" is an email, "Company name" a company. */
const order = ["linkedin", "instagram", "social", "email", "phone", "website", "zip", "city", "region", "more", "street", "address", "title", "company", "tagline", "first", "last", "name", "copies"] as const satisfies readonly Known[];
/** From here on nobody guesses: the name stands in the list above, and without doubt. */
const EXACT = 100;
const SURE = 90;
const known = new Map<string, { meaning: Known; sure: number }>();
for (const [lists, from] of [[words, 300], [only, 150]] as const)
  for (const meaning of order) (lists[meaning] ?? "").split("|").forEach((name, place) => name && !known.has(name) && known.set(name, { meaning, sure: from - place }));
const strong = order.flatMap((meaning) => words[meaning].split("|").map((name) => ({ meaning, name, dense: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(name) })));

type Hint = { meaning: Known; sure: number };

/** What the name of a column says, and how surely. */
function hear(name: string): Hint | null {
  const exact = known.get(name);
  if (exact || !name) return exact ?? null;
  const found = strong.filter((one) => (one.dense ? name.includes(one.name) : ` ${name} `.includes(` ${one.name} `)));
  // "First name" holds "name", and only the longer one counts.
  const whole = found.filter((one) => !found.some((other) => other.name.length > one.name.length && other.name.includes(one.name)));
  if (!whole.length) return null;
  const has = (...meanings: Known[]) => whole.some(({ meaning }) => meanings.includes(meaning));
  let [{ meaning }] = whole;
  // "Last name, First name" is a whole name, and "Street, ZIP, City" a whole address.
  if (has("first") && has("last", "name")) meaning = "name";
  if (whole.some((one) => one.meaning === "street" && !one.name.startsWith("address")) && has("zip", "city")) meaning = "address";
  let rest = ` ${name} `;
  for (const one of whole) rest = one.dense ? rest.replace(one.name, " ") : rest.replace(` ${one.name} `, "  ");
  const others = rest.split(" ").filter(Boolean);
  if (others.some((word) => foreign.has(word))) return null;
  // An "Email ID" is an email address in India. A "Position ID" is a number.
  if (others.some((word) => numbers.has(word)) && !["email", "linkedin", "instagram", "social"].includes(meaning)) return null;
  if (foreignSigns.test(name) && meaning !== "phone" && meaning !== "zip") return null;
  if (second.test(rest)) return meaning === "street" || meaning === "address" ? { meaning: "more", sure: 40 } : { meaning, sure: 10 };
  const strange = others.filter((word) => !neutral.has(word) && !work.has(word)).length;
  return { meaning, sure: Math.max(20, SURE + (others.some((word) => work.has(word)) ? 5 : 0) - strange * 12) };
}

const greeting = /^(mr|mrs|ms|miss|mx|dr|prof|prof dr|herr|frau|m|mme|mlle|sr|sra|srta|sig|sig ra|dhr|mevr|mw|pan|pani|bay|bayan|г н|г жа)$/;
const spoken = (cell: string): boolean => /\p{Letter}/u.test(cell);
/** What at least one cell of a column must look like. */
const fits: Partial<Record<Known, (cell: string) => boolean>> = {
  email: (cell) => cell.includes("@"),
  phone: (cell) => (cell.match(/\p{Number}/gu) ?? []).length > 2,
  website: (cell) => /[^\s.]\.[^\s.]/.test(cell),
  copies: (cell) => /\d/.test(cell),
  title: (cell) => spoken(cell) && !greeting.test(plain(cell)),
  name: spoken,
  first: spoken,
  last: spoken,
  company: spoken,
  city: spoken,
};
const cellsOf = (rows: readonly Row[], column: number): string[] => rows.map((row) => (row[column] ?? "").trim()).filter(Boolean);

/** What the columns of a table mean, from their names and from what stands below. No two columns mean the same. */
export function readHeader(header: readonly string[], rows: readonly Row[] = []): Meaning[] {
  const heard = header.map((name, column): Hint | null => {
    const hint = hear(plain(name));
    if (!hint) return null;
    const cells = cellsOf(rows, column);
    // An empty column gives way to another one with the same meaning.
    if (!cells.length) return { ...hint, sure: hint.sure / 1000 };
    const fit = fits[hint.meaning];
    return fit && !cells.some(fit) ? null : hint;
  });
  const best = new Map<Known, number>();
  heard.forEach((one, column) => {
    if (one && one.sure > (heard[best.get(one.meaning) ?? -1]?.sure ?? -1)) best.set(one.meaning, column);
  });
  const meanings = heard.map((one, column): Meaning => (one && best.get(one.meaning) === column ? one.meaning : null));
  // A town alone is no address.
  const parts: readonly Meaning[] = PLACE_PARTS;
  return meanings.includes("street") || meanings.includes("address") ? meanings : meanings.map((meaning) => (parts.includes(meaning) ? null : meaning));
}

/** What spreadsheets write when there is nothing to write. */
export const nothing = /^(#(n\/a|ref!|value!|name\?|null!|num!|div\/0!)|null|n\/a|[-\u2013\u2014]+)$/i;
/** What people write where an address or a number is missing. */
export const missing = /^(none|no|unknown|tb[acd]|pending|private|keine?r?|ohne|aucune?|sans|ninguno|no tiene|nessuna?|geen|brak|yok|нет)$/i;

/** True when a row reads like names of columns and not like somebody's details. */
export function isHeader(row: Row, below: readonly Row[]): boolean {
  if (row.some((cell) => /\S@\S|^\+?[\d\s().\/-]{6,}$|^https?:/i.test(cell.trim()))) return false;
  // A word above nothing but addresses or numbers names them, in whatever language.
  const names = (cell: string, cells: readonly string[]) => spoken(cell) && !missing.test(cell) && !nothing.test(cell) && cells.length > 0 && [isEmail, isPhone].some((look) => cells.every(look));
  if (row.some((cell, column) => names(cell.trim(), cellsOf(below, column)))) return true;
  const meanings = readHeader(row, below);
  const heard = row.flatMap((cell, column) => (meanings[column] ? (hear(plain(cell)) ?? []) : []));
  // One is enough when nobody would write it on a card: "Name", "Employee". "Office" and "Count" need a second one.
  return heard.filter(({ sure }) => sure >= SURE).length > 1 || heard.some(({ meaning, sure }) => sure > EXACT && meaning !== "copies" && (sure > 150 || meaning === "name" || row.filter((cell) => cell.trim()).length === 1));
}

const isDate = /^\d{4}-\d\d?-\d\d?$|^\d\d?[./-]\d\d?[./-]\d{2,4}$/;
/** A bare "100234" is the number of an employee, not one to call. */
const isPhone = (cell: string): boolean => /^\+?[\d\s().\/-]{6,}$/.test(cell) && !isDate.test(cell) && (/^[+0(]|\d[\s().\/-]+\d/.test(cell) || cell.length > 8);
const isEmail = (cell: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cell);
const looks: [FieldKey, (cell: string) => boolean][] = [
  ["email", isEmail],
  ["linkedin", (cell) => /linkedin\.com\//i.test(cell)],
  ["instagram", (cell) => /instagram\.com\//i.test(cell)],
  ["website", (cell) => /^(https?:\/\/|www\.)\S+$|^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(cell)],
  ["phone", isPhone],
];

/** What the columns mean when nothing names them, from what is in the cells. `known` are those that are clear already. */
export function guessColumns(rows: readonly Row[], known: readonly Meaning[] = []): Meaning[] {
  const width = Math.max(known.length, ...rows.map((row) => row.length));
  const taken = new Set<Meaning>(known);
  const most = (column: number, look: (cell: string) => boolean) => {
    const cells = cellsOf(rows, column);
    return cells.length > 0 && cells.filter(look).length > cells.length / 2;
  };
  const found: Meaning[] = Array.from({ length: width }, (_, column) => {
    if (known[column]) return known[column];
    const hit = looks.find(([field, look]) => !taken.has(field) && most(column, look));
    if (!hit) return null;
    taken.add(hit[0]);
    return hit[0];
  });
  // What is left is words: the name comes first, then the job, then the company. Numbers are none of them.
  for (const field of ["name", "title", "company"] as const) {
    if (taken.has(field)) continue;
    const free = found.findIndex((meaning, column) => meaning === null && most(column, spoken));
    if (free >= 0) found[free] = field;
  }
  return found;
}

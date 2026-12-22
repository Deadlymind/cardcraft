import { t } from "@/i18n";
import { FIELD_KEYS, type Details, type FieldKey } from "./types";

/** Escapes a value for a vCard 3.0 text property. */
export function vcardEscape(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Adds a scheme to a bare web address so phones open it as a link. */
export function normalizeUrl(value: string): string {
  // A web address has no spaces: a line break typed into it must not end up inside the link.
  const v = value.replace(/\s+/g, "");
  if (!v) return "";
  // No dot in the scheme, or "example.com:8080" would count as having one.
  return /^[a-z][a-z0-9+-]*:/i.test(v) ? v : `https://${v}`;
}

function socialUrl(network: "linkedin" | "instagram", value: string): string {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^([a-z0-9-]+\.)*(linkedin|instagram)\.com\//i.test(v)) return `https://${v}`;
  const handle = v.replace(/^@/, "");
  if (network === "instagram") return `https://instagram.com/${handle}`;
  return /^(in|company)\//.test(handle) ? `https://www.linkedin.com/${handle}` : `https://www.linkedin.com/in/${handle}`;
}

/** Splits a display name into the family and given parts of the vCard N property. */
function splitName(name: string): { family: string; given: string; suffix: string } {
  // "Jane Doe, CPA": what follows the comma is a suffix, not the family name.
  const comma = name.indexOf(",");
  const suffix = comma < 0 ? "" : name.slice(comma + 1).trim();
  const parts = (comma < 0 ? name : name.slice(0, comma)).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { family: "", given: parts[0] ?? "", suffix };
  return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(" "), suffix };
}

/** Folds lines longer than 75 bytes, as RFC 2426 asks. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const chunks: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (chunks.length === 0 ? 75 : 74)) {
      chunks.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  chunks.push(current);
  return chunks.join("\r\n ");
}

/** What somebody gets who reads the QR code with the contact, whether it stands on the card or not. */
export const inCode = (details: Details): FieldKey[] => FIELD_KEYS.filter((key) => key !== "tagline" && details[key].trim());

/**
 * Builds a vCard 3.0 from the card details. `compact` skips line folding and the note, which
 * keeps the QR code as small as possible.
 */
export function buildVCard(details: Details, options: { compact?: boolean } = {}): string {
  // A line break typed into a detail on the card must not break a vCard property in two.
  const oneLine = (v: string) => v.trim().replace(/\s*[\r\n]+\s*/g, " ");
  const d = Object.fromEntries(Object.entries(details).map(([k, v]) => [k, k === "address" ? (v ?? "").trim() : oneLine(v ?? "")])) as Details;
  const { family, given, suffix } = splitName(d.name);
  const displayName = d.name || d.company || t("Contact");
  const lines: string[] = ["BEGIN:VCARD", "VERSION:3.0"];
  lines.push(`N:${vcardEscape(family)};${vcardEscape(given)};;;${vcardEscape(suffix)}`);
  lines.push(`FN:${vcardEscape(displayName)}`);
  if (d.company) lines.push(`ORG:${vcardEscape(d.company)}`);
  if (d.title) lines.push(`TITLE:${vcardEscape(d.title)}`);
  // The compact form drops the optional TYPE parameters; every byte saved makes the QR code coarser and easier to scan.
  const compact = Boolean(options.compact);
  if (d.phone) lines.push(`${compact ? "TEL" : "TEL;TYPE=WORK,VOICE"}:${vcardEscape(d.phone)}`);
  if (d.email) lines.push(`${compact ? "EMAIL" : "EMAIL;TYPE=INTERNET,WORK"}:${vcardEscape(d.email)}`);
  if (d.website) lines.push(`URL:${normalizeUrl(d.website)}`);
  if (d.address) lines.push(`${compact ? "ADR" : "ADR;TYPE=WORK"}:;;${vcardEscape(d.address.replace(/\s*[\r\n]+\s*/g, ", "))};;;;`);
  if (d.linkedin) lines.push(`X-SOCIALPROFILE;TYPE=linkedin:${socialUrl("linkedin", d.linkedin)}`);
  if (d.instagram) lines.push(`X-SOCIALPROFILE;TYPE=instagram:${socialUrl("instagram", d.instagram)}`);
  if (d.social) lines.push(`X-SOCIALPROFILE:${vcardEscape(d.social)}`);
  if (d.tagline && !options.compact) lines.push(`NOTE:${vcardEscape(d.tagline)}`);
  lines.push("END:VCARD");
  return (options.compact ? lines : lines.map(fold)).join("\r\n") + "\r\n";
}

/** A safe file name stem made from the name on the card. */
export function fileStem(text: string, fallback = "business-card"): string {
  // Keep letters and their marks together, including scripts with combining vowels.
  // Remove path separators, control characters and punctuation before truncation.
  const slug = (s: string) => s.normalize("NFC").toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\p{Mark}]+/gu, "-")
    .replace(/^[\p{Mark}-]+|-+$/gu, "");
  const source = slug(text) || slug(fallback) || "cardcraft";
  const stem = Array.from(source).slice(0, 48).join("").replace(/-+$/, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem) ? `_${stem}` : stem;
}

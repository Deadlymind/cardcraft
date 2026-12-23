/** What a name consists of, for address books that sort by the family name. */
export interface NameParts {
  given: string;
  family: string;
  /** "Jr.", "PhD, CPA": what stands behind a name. */
  suffix: string;
}

const titles = new Set(
  ("jr sr dr prof ii iii iv phd md do dds dmd dvm od jd llb llm ba bsc bs bfa bba beng btech bed ma msc ms mba meng mtech mfa med mph mpa mpp msw mphil dphil edd psyd lcsw lmft lpc " +
    "cpa cfa cfp ca cma cia acca fcca aca acma cgma pe peng ceng eit pmp csm rn bsn msn np fnp aprn crna pa pt dpt ot otr slp rd rdn esq esquire ret faia aia riba arb leedap cissp cism cisa " +
    "shrmcp shrmscp sphr phr gphr frcp frcs mrcp mrcs obe mbe cbe kbe qc kc frsa dipling diplkfm diplinf diplpsych mag").split(" "),
);

/** "CPA", "Ph.D." and "Jr." stand behind a name. "Ada" does not. In a list in capitals only the known ones count. */
function isTitle(word: string, shouting: boolean): boolean {
  const bare = word.replace(/[.\s-]/g, "");
  const loud = bare === bare.toUpperCase();
  if (titles.has(bare.toLowerCase())) return bare.length > 2 || /^(jr|sr|dr|ii|iv)$/i.test(bare) || (loud && !shouting);
  return !shouting && /^[A-Z]{2,6}$/.test(bare) && !word.includes(".");
}

const pieces = (text: string): string[] => text.split(",").map((piece) => piece.trim()).filter(Boolean);
const shouts = (text: string): boolean => text === text.toUpperCase() && text !== text.toLowerCase();

/** "Byron, Ada" has the family name in front. "Ada Byron, CPA" has not. */
export function isTurned(name: string): boolean {
  const [before, after] = pieces(name);
  if (!before || !after || isTitle(after, shouts(before))) return false;
  return !/[\d/@&|]/.test(name) && after.split(/\s+/).length < 4 && after.split(/\s+/).every((word) => word[0] === word[0].toUpperCase());
}

/** "Byron, Ada, PhD" as it stands on a card: "Ada Byron, PhD". */
export function turned(name: string): string {
  if (!isTurned(name)) return name;
  const [family, given, ...rest] = pieces(name);
  return [`${given} ${family}`, ...rest].join(", ");
}

const eastern = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}]/u;
/** Chinese, Japanese and Korean names begin with the family. Names in Katakana only are foreign ones. */
export const familyFirst = (name: string): boolean => eastern.test(name);

export function nameParts(name: string): NameParts {
  const [whole = "", ...rest] = pieces(turned(name));
  const suffix = rest.join(", ");
  const words = whole.split(/\s+/);
  if (words.length < 2) return { given: whole, family: "", suffix };
  if (isTurned(name)) {
    // Two family names and two given names stay together: "García Márquez, Gabriel José".
    const [family, given] = pieces(name);
    return { given, family, suffix };
  }
  return familyFirst(whole) ? { given: words.slice(1).join(" "), family: words[0], suffix } : { given: words.slice(0, -1).join(" "), family: words[words.length - 1], suffix };
}

/** One name from its two halves, in the order in which such names are written. */
export function joinName(given: string, family: string, turn = false): string {
  if (!given || !family) return given || family;
  if (familyFirst(given + family)) return `${family}${/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(given + family) ? " " : ""}${given}`;
  return turn ? `${family} ${given}` : `${given} ${family}`;
}

import { listOf, locale, t } from "@/i18n";
import { type Finding, type FixKind, LEAST } from "./check";
import { elementName } from "./ops";
import { formatLength, mm, type Unit } from "./sizes";
import { resolveText } from "./text";
import { FIELD_LABELS, type CardElement, type Design } from "./types";

const number = (value: number, digits: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, numberingSystem: "latn" }).format(value);

const usualBleed = (unit: Unit) => (unit === "mm" ? formatLength(mm(3), unit) : "1/8 in");

/** "“Mira Okafor”" for a text, "Ellipse" for a shape. */
export function shortName(el: CardElement | undefined, design: Design): string {
  if (!el) return t("Background");
  if (el.type !== "text") return elementName(el, design.details);
  const [line] = resolveText(el, design.details).split("\n");
  const signs = Array.from(line);
  // The marks keep a name that runs the other way in one piece.
  return t("“{text}”", { text: `\u2068${signs.length > 26 ? `${signs.slice(0, 25).join("").trimEnd()}…` : line}\u2069` });
}

/** One sentence that says what is wrong and why it matters. */
export function findingText(finding: Finding, design: Design, unit: Unit): string {
  const elements = [...design.front.elements, ...design.back.elements];
  const [name, second] = [0, 1].map((i) => shortName(elements.find((el) => el.id === finding.ids[i]), design));
  const value = finding.value ?? 0;
  switch (finding.kind) {
    case "bleed":
      return value < 0.01 ? t("The card has no bleed. A cut that is slightly off leaves a white line.") : t("The bleed is only {length}. Most printers ask for {usual}.", { length: formatLength(value, unit), usual: usualBleed(unit) });
    case "cut":
      return t("{name} is cut off at the edge.", { name });
    case "safe":
      return t("{name} stands {length} from the edge. The safe margin is {margin}.", { name, length: formatLength(Math.round(value * 10) / 10, unit), margin: formatLength(design.safe, unit) });
    case "covered":
      return t("{name} lies under {other}.", { name, other: shortName(elements.find((el) => el.id === finding.other), design) });
    case "overlap":
      return t("{name} runs into {other}.", { name, other: second });
    case "small":
      return t("{name} is set in {size} pt. Letters under {least} pt fill in with ink.", { name, size: number(value, 1), least: number(LEAST.text, 1) });
    case "contrast":
      return t("{name} is hard to read here. Its contrast is {ratio} to 1.", { name, ratio: number(value, 1) });
    case "dpi":
      return t("{name} has {dpi} DPI at this size. Print needs {least}.", { name, dpi: number(Math.floor(value), 0), least: number(LEAST.dpi, 0) });
    case "edge":
      return t("{name} stops at the cutting line. It should run out into the bleed.", { name });
    case "thin":
      return t("{name} is {size} pt thin. Lines under {least} pt may break up.", { name, size: number(value, 2), least: number(LEAST.line, 2) });
    case "qr-empty":
      return t("The QR code has nothing to say yet.");
    case "qr-size":
      return t("The squares of the QR code are only {size} mm wide. Phones need {least} mm.", { size: number(Math.floor(value * 100) / 100, 2), least: number(LEAST.module, 2) });
    case "qr-colour":
      return t("Phones read a QR code best when it is dark on a light ground.");
    case "qr-quiet":
      return t("The QR code needs an empty edge around it.");
    case "sample":
      return t("Still from the sample: {list}", { list: listOf((finding.fields ?? []).map((field) => t(FIELD_LABELS[field]))) });
  }
}

/** What the button beside a finding does. */
export function fixText(kind: FixKind, unit: Unit): string {
  switch (kind) {
    case "bleed":
      return t("Add {length} bleed", { length: usualBleed(unit) });
    case "inside":
      return t("Move it inside");
    case "front":
      return t("Bring it to the front");
    case "one-line":
      return t("Fit it on one line");
    case "larger":
      return t("Make it larger");
    case "smaller":
      return t("Make it smaller");
    case "darker":
      return t("Make it darker");
    case "lighter":
      return t("Make it lighter");
    case "extend":
      return t("Extend it into the bleed");
    case "thicker":
      return t("Make it thicker");
    case "simpler":
      return t("Use a simpler code");
    case "dark-on-white":
      return t("Print it dark on white");
    case "quiet":
      return t("Add the empty edge");
  }
}

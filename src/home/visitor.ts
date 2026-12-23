"use client";
import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { onStock, STOCKS } from "@/lib/card/papers";
import { PLACE } from "@/lib/card/places";
import { resizeDesign } from "@/lib/card/resize";
import { mm } from "@/lib/card/sizes";
import { templateDesign } from "@/lib/card/templates";
import { EMPTY_DETAILS, FIELD_KEYS, type Design, type Details } from "@/lib/card/types";

/** What a visitor has written on the card of the home page. All sections of the page show it. */
export interface Visitor {
  name: string;
  title: string;
  /** The id of a paper. */
  paper: string;
}

const nobody: Visitor = { name: "", title: "", paper: "white" };
let now: Visitor | null = null;
const listeners = new Set<() => void>();

function read(): Visitor {
  if (now) return now;
  now = nobody;
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(PLACE.home) ?? "null");
    if (kept && typeof kept === "object") {
      const { name, title, paper } = kept as Partial<Record<keyof Visitor, unknown>>;
      now = {
        name: typeof name === "string" ? name.slice(0, 60) : "",
        title: typeof title === "string" ? title.slice(0, 60) : "",
        paper: STOCKS.some((stock) => stock.id === paper) ? String(paper) : "white",
      };
    }
  } catch {
    // Nothing is kept, and the card starts empty.
  }
  return now;
}

export function writeVisitor(change: Partial<Visitor>): void {
  now = { ...read(), ...change };
  try {
    sessionStorage.setItem(PLACE.home, JSON.stringify(now));
  } catch {
    // It still works until the page is left.
  }
  for (const listener of listeners) listener();
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useVisitor(): Visitor {
  return useSyncExternalStore(listen, read, () => nobody);
}

/** "Zoë Müller" becomes "zoemuller", for an address that can only be an example. */
function slug(name: string): string {
  return name.normalize("NFKD").toLowerCase().replaceAll("ß", "ss").replaceAll("æ", "ae").replaceAll("ø", "o").replaceAll("ł", "l").replaceAll("đ", "d").replace(/[^a-z0-9]/g, "").slice(0, 24);
}

/** The details of the visitor. What was not asked for is filled in with addresses that belong to nobody. */
export function visitorDetails(visitor: Visitor): Details {
  const host = `${slug(visitor.name) || "yourname"}.example`;
  return {
    ...EMPTY_DETAILS,
    name: visitor.name.trim() || t("Your name"),
    title: visitor.title.trim() || t("What you do"),
    phone: "+1 (555) 010-0108",
    email: `hello@${host}`,
    website: host,
  };
}

export const HOME_TEMPLATE = "engraved";

/** The card of the visitor, in the size that is usual where the mat has centimetres. */
export function visitorDesign(visitor: Visitor): Design {
  const base = resizeDesign(templateDesign(HOME_TEMPLATE), mm(85), mm(55), "eu");
  const stock = STOCKS.find((one) => one.id === visitor.paper) ?? STOCKS[0];
  const written = { name: visitor.name.trim(), title: visitor.title.trim() };
  // What the visitor wrote is no sample any more.
  return { ...onStock(base, stock.color), details: visitorDetails(visitor), sampleFields: FIELD_KEYS.filter((key) => !((key === "name" || key === "title") && written[key])) };
}

export type Handed = Visitor & { at: number };

/** The card waits in the storage while the browser goes from the home page to the editor. */
export function handOver(visitor: Visitor): void {
  try {
    localStorage.setItem(PLACE.hand, JSON.stringify({ ...visitor, at: Date.now() } satisfies Handed));
  } catch {
    // The editor opens with a sample instead.
  }
}

/** Takes the card out of the visitor's hand, once. */
export function takeOver(): Visitor | null {
  try {
    const held: unknown = JSON.parse(localStorage.getItem(PLACE.hand) ?? "null");
    localStorage.removeItem(PLACE.hand);
    if (!held || typeof held !== "object") return null;
    const { name, title, paper } = held as Partial<Record<keyof Visitor, unknown>>;
    if (typeof name !== "string" || typeof title !== "string") return null;
    return { name: name.slice(0, 60), title: title.slice(0, 60), paper: STOCKS.some((stock) => stock.id === paper) ? String(paper) : "white" };
  } catch {
    return null;
  }
}

const sameAs = ({ name, title, paper }: Visitor): string => JSON.stringify([name.trim(), title.trim(), paper]);

/** Notes which card came from the home page last. The way back and forth leads to the same one. */
export function rememberCard(visitor: Visitor, id: string): void {
  try {
    localStorage.setItem(PLACE.came, JSON.stringify([sameAs(visitor), id]));
  } catch {
    // The next time it is a new card.
  }
}

/** The card that was made from the same words before. Whatever was changed on it since then is still there. */
export function cardBefore(visitor: Visitor): string | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(PLACE.came) ?? "null");
    return Array.isArray(kept) && kept[0] === sameAs(visitor) && typeof kept[1] === "string" ? kept[1] : null;
  } catch {
    return null;
  }
}

/** Forgets what was written on the card of the home page. */
export function forgetVisitor(): void {
  now = nobody;
  try {
    sessionStorage.removeItem(PLACE.home);
    localStorage.removeItem(PLACE.hand);
    localStorage.removeItem(PLACE.came);
  } catch {
    // There was nothing to forget.
  }
  for (const listener of listeners) listener();
}

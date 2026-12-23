"use client";
import { t } from "@/i18n";
import { Keeper } from "@/kit/keep";
import { classicCurrent } from "@/lib/card/classic";
import { hasLinkedImages, inlineImages } from "@/lib/card/image";
import { picturesOf } from "@/lib/card/pocket";
import { displayDesign } from "@/lib/card/presentation";
import { cardShelf, deleteDesigns, getCurrentId, hearCards, listDesigns, readDesign, saveDesigns, setCurrentId, takeClassic } from "@/lib/card/storage";
import { createDesign, TEMPLATES } from "@/lib/card/templates";
import { FIELD_KEYS, uid, type Design, type Side } from "@/lib/card/types";
import { cardBefore, rememberCard, takeOver, visitorDesign } from "@/home/visitor";
import { toast } from "@/kit";
import { showAll } from "./camera";
import { desk, keepWith, lay, put, theCard } from "./store";

/**
 * Keeps the card on the mat in this browser. The rules for when to write come from the kit; where to,
 * from the storage that CardCraft has had since its first version.
 */

let keeper: Keeper<Design> | null = null;

/** Goes on with a card: its changes are written from now on. `at` says when it was stored last. */
function follow(design: Design, at: number | null, touched: boolean): void {
  keeper?.leave();
  // The keeper takes a change in the first second for one of the page itself. Here every change comes from a person.
  // So the card opens at the beginning of time, and the bar says "Saving…" from the first letter on.
  let begun = false;
  const mine = new Keeper<Design>({
    name: design.id,
    version: 1,
    wait: 700,
    now: () => (begun ? Date.now() : 0),
    shelf: cardShelf,
    tell: ({ savedAt, pending, refused }) => {
      // Another card may lie there by now. The same one may have been left for another page and still gets its answer.
      if (theCard().id !== design.id) return;
      const { saved } = desk();
      const next = { at: savedAt === undefined ? saved.at : savedAt, pending: pending ?? saved.pending, refused: refused ?? false };
      put({ saved: next });
      if (next.refused && !saved.refused) toast.error(t("This browser does not keep the card"), { id: "refused", description: t("Its storage is full or switched off. Save the card as a file from My cards.") });
    },
  });
  keeper = mine;
  let pictures = new Set(picturesOf(design));
  keepWith((now) => {
    mine.change(now);
    setCurrentId(now.id);
    // A new picture is stored without a pause: it may be too large for the last moment of a page.
    const next = new Set(picturesOf(now));
    if ([...next].some((picture) => !pictures.has(picture))) void mine.write();
    pictures = next;
  });
  put({ saved: { at, pending: false, refused: false }, touched });
  // The card was just read, so the keeper finds nothing to give back. It only has to know that it may begin.
  void mine.open().finally(() => {
    begun = true;
  });
  void settlePictures();
}

export function layDown(design: Design, stored: boolean): void {
  showAll();
  lay(design, { opened: true });
  follow(design, stored ? design.updatedAt : null, stored);
  if (stored) setCurrentId(design.id);
}

/** Writes what is still waiting, before another card takes the place. */
export const flush = async (): Promise<void> => {
  await keeper?.write();
};

/**
 * Bundled sample pictures are referenced by path in the templates. Once a template is in use they
 * are stored inside the card, so that a card is complete by itself.
 */
async function settlePictures(): Promise<void> {
  const before = theCard();
  if (!hasLinkedImages(before)) return;
  const inlined = await inlineImages(before).catch(() => null);
  if (!inlined) return;
  const found = new Map<string, string>();
  for (const key of ["front", "back"] as const) {
    const [a, b] = [before[key], inlined[key]];
    if (a.background.type === "image" && b.background.type === "image") found.set(a.background.src, b.background.src);
    a.elements.forEach((el, i) => {
      const other = b.elements[i];
      if (el.type === "image" && other?.type === "image") found.set(el.src, other.src);
    });
  }
  const swap = (side: Side): Side => ({
    background: side.background.type === "image" && found.has(side.background.src) ? { ...side.background, src: found.get(side.background.src)! } : side.background,
    elements: side.elements.map((el) => (el.type === "image" && found.has(el.src) ? { ...el, src: found.get(el.src)! } : el)),
  });
  const { line } = desk();
  const change = (design: Design) => (hasLinkedImages(design) ? { ...design, front: swap(design.front), back: swap(design.back) } : design);
  // Also in the past, or Undo would bring the address back.
  put({ line: { ...line, past: line.past.map(change), now: change(line.now), future: line.future.map(change) } });
}
export { settlePictures };

interface First {
  design: Design;
  stored: boolean;
  /** Another card, on which somebody has worked in the classic design since the last visit. */
  other?: Design | null;
}
const sample = ({ sampleName, sampleFields }: Design): boolean => Boolean(sampleName) && sampleFields?.length === FIELD_KEYS.length;

/** The card to begin with: what the address asks for, or what was open last, or a sample. */
async function choose(): Promise<First> {
  const address = new URL(location.href);
  const template = address.searchParams.get("template");
  const mine = address.searchParams.has("card");
  if (template !== null || mine) {
    for (const key of ["template", "card"]) address.searchParams.delete(key);
    history.replaceState(history.state, "", address);
  }
  if (mine) {
    const visitor = takeOver();
    if (visitor) {
      const before = cardBefore(visitor);
      const known = before && (await readDesign(before));
      if (known) return { design: known, stored: true };
      const design: Design = { ...visitorDesign(visitor), id: uid("d"), updatedAt: Date.now() };
      const named = visitor.name.trim() ? { ...design, name: visitor.name.trim().slice(0, 80), sampleName: undefined } : design;
      await saveDesigns([named]).catch(() => undefined);
      rememberCard(visitor, named.id);
      return { design: named, stored: true };
    }
  }
  if (template && TEMPLATES.some(({ id }) => id === template)) return { design: createDesign(template), stored: false };
  // What was saved in the classic design in the meantime is a card here before one is opened.
  const news = await takeClassic().catch(() => new Map<string, string>());
  const there = classicCurrent() ?? "";
  const current = getCurrentId() ?? there;
  const last = (current && (await readDesign(current))) || (await listDesigns())[0];
  if (!last) return { design: createDesign("engraved"), stored: false };
  const id = news.get(there);
  const other = id && id !== last.id ? await readDesign(id) : null;
  return { design: last, stored: true, other: other && !sample(other) ? other : null };
}

/** The work in the classic design lies under My cards. One click brings it onto the mat. */
function offer(card: Design): void {
  const open = async () => {
    await flush();
    const design = await readDesign(card.id);
    if (design) layDown(design, true);
  };
  toast(t("You worked on “{name}” in the classic design", { name: displayDesign(card).name }), { id: "classic", duration: 20_000, description: t("It is under My cards now."), action: { label: t("Open it"), onClick: () => void open() } });
}

let ready: Promise<void> | null = null;
/** Resolves when the card that was open last lies on the mat. */
export const whenOpen = (): Promise<void> => ready ?? Promise.resolve();

/** Opens the desk. The answer closes it again and writes what is still waiting. */
export function openDesk(): () => void {
  let active = true;
  const wanted = /[?&](template|card)[=&]?/.test(location.search);
  if (desk().opened && !wanted) {
    // Back from another page of the site: the card still lies there, with everything that can be undone.
    const { saved, touched } = desk();
    follow(theCard(), saved.at, touched);
    ready = Promise.resolve();
    // Another tab may have changed it in the meantime.
    queueMicrotask(() => void refresh());
  } else {
    ready = choose().then(({ design, stored, other }) => {
      if (!active) return;
      layDown(design, stored);
      if (other) offer(other);
    });
  }

  const leave = () => keeper?.leave();
  const hide = () => {
    if (document.visibilityState === "hidden") leave();
    else void refresh();
  };
  /** The same card in two tabs stays the same card: the other one's changes arrive here. */
  const refresh = async (news?: { at: number | null }) => {
    const { saved, line, touched } = desk();
    const { id } = line.now;
    if (!touched) return;
    if (saved.pending) {
      // Both have changes. The next writing puts the other version aside as a card of its own.
      if (news?.at) keeper?.heard(id);
      return;
    }
    const theirs = await readDesign(id);
    if (!active || !theirs || desk().line !== line || desk().saved.pending || theirs.updatedAt <= (saved.at ?? 0)) return;
    put({ line: { past: [...line.past, line.now].slice(-120), now: theirs, future: [], at: 0 }, saved: { ...desk().saved, at: theirs.updatedAt } });
  };
  const silence = hearCards((news) => {
    if (news.id !== theCard().id) return;
    if (news.at !== null) void refresh(news);
    else if (desk().touched) toast(t("This card was deleted in another tab"), { id: "gone", description: t("It comes back as soon as you change it here.") });
  });
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("pagehide", leave);
  return () => {
    active = false;
    leave();
    keeper = null;
    keepWith(null);
    silence();
    document.removeEventListener("visibilitychange", hide);
    window.removeEventListener("pagehide", leave);
  };
}

export { deleteDesigns, listDesigns, saveDesigns };

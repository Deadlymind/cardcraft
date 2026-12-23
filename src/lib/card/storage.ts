import { t } from "@/i18n";
import { fromClassic } from "@/kit/classic";
import { asideOf, earlyOf, type Kept, type Shelf } from "@/kit/keep";
import { classicCards, clearClassic } from "./classic";
import { normalizeDesign } from "./ops";
import { PLACE } from "./places";
import { dropCopy, lastCopy, leaveCopy, leftBehind } from "./pocket";
import type { Design } from "./types";

/**
 * Saved cards live in IndexedDB in this browser only, one record for each card. A browser that keeps nothing
 * (some private windows) still shows the cards of this visit.
 */

const STORE = "designs";
/** What the storage would hold, for browsers that refuse to store. */
const memory = new Map<string, Design>();
/** Cards that the storage did not take, because it is full. They stay as long as the page does. */
const refused = new Set<string>();
let base: IDBDatabase | null = null;
let opening: Promise<IDBDatabase> | undefined;

/** Cards that the storage has not confirmed yet. */
const running = new Set<readonly Design[]>();
/** The page is closing or in the background, where the browser may end it at any time. */
let leaving = false;
if (typeof window !== "undefined") {
  const leave = () => {
    leaving = true;
    for (const designs of running) designs.forEach(leaveCopy);
  };
  const turn = () => {
    if (document.visibilityState === "hidden") leave();
    else leaving = false;
  };
  // In the capture phase: the desk, which stores its last change at this moment, finds `leaving` set already.
  window.addEventListener("pagehide", leave, true);
  window.addEventListener("pageshow", turn, true);
  document.addEventListener("visibilitychange", turn, true);
}

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(PLACE.cards, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => {
      base = request.result;
      const gone = () => {
        base = null;
        opening = undefined;
      };
      // The browser or another tab wants the storage back.
      base.onversionchange = () => {
        base?.close();
        gone();
      };
      base.onclose = gone;
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("The storage on this device is busy."));
  });
  // A refusal should not stick for the whole visit.
  opening.catch(() => {
    opening = undefined;
  });
  return opening;
}

/** Everything in one transaction, or nothing. With an open database it begins before this returns. */
function change(work: (store: IDBObjectStore, commit: () => void) => void): Promise<void> {
  const run = (db: IDBDatabase) =>
    new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      // Without commit the browser waits for the page before it stores anything, and a page that is closing never answers.
      work(transaction.objectStore(STORE), () => transaction.commit?.());
    });
  return base ? run(base) : openDb().then(run);
}

async function ask<T>(question: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = base ?? (await openDb());
  return new Promise((resolve, reject) => {
    const request = question(db.transaction(STORE, "readonly").objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function lookUp(id: string): Promise<Design | null> {
  const raw = refused.has(id) ? memory.get(id) : await ask<unknown>((store) => store.get(id) as IDBRequest<unknown>).catch(() => memory.get(id));
  return normalizeDesign(raw, true);
}

async function lookThrough(): Promise<Design[]> {
  const raw = await ask<unknown[]>((store) => store.getAll() as IDBRequest<unknown[]>).catch(() => [...memory.values()]);
  const all = new Map((raw as { id: string }[]).map((one) => [one.id, one]));
  for (const id of refused) all.set(id, memory.get(id)!);
  return [...all.values()].map((one) => normalizeDesign(one, true)).filter((one): one is Design => one !== null);
}

/** What closed pages have left behind is stored now, before any card is read. */
async function collect(): Promise<void> {
  const ids = leftBehind();
  if (!ids.length) return;
  const cards = await lookThrough();
  const have = new Map(cards.map((card) => [card.id, card]));
  for (const id of ids) {
    const copy = lastCopy(id, cards);
    const stored = have.get(id);
    if (copy && copy.updatedAt !== stored?.updatedAt) {
      // Another tab may have stored its own changes since. Neither version is lost.
      const card = stored && stored.updatedAt > copy.updatedAt ? second(copy, otherTab) : copy;
      try {
        if (card === copy || !have.has(card.id)) await saveDesigns([card]);
      } catch {
        continue;
      }
    }
    dropCopy(id, copy?.updatedAt);
  }
}

const stampOf = ({ id, updatedAt }: Design): string => `${id} ${updatedAt}`;

/**
 * What was made or changed in the classic design since the last look becomes a card here, under the same id. Over
 * there nothing changes. A card that was changed on both sides is kept in both versions. The answer says under which
 * id each of the new ones is here.
 */
export async function takeClassic(): Promise<Map<string, string>> {
  const { news, taken } = fromClassic("cards", await classicCards(), stampOf);
  if (!news.length) return new Map();
  await collect();
  const mine = await lookThrough();
  const known = new Set(mine.map(({ id }) => id));
  // A card that still is what was taken over then, or already is what is new now, has not been touched here.
  const same = new Set(news.map(stampOf));
  const touched = new Set(fromClassic("cards", mine, stampOf).news.filter((card) => !same.has(stampOf(card))).map(({ id }) => id));
  const all = news.map((card) => (touched.has(card.id) ? second(card, classic) : card));
  const cards = all.filter((card, i) => card === news[i] || !known.has(card.id));
  await saveDesigns(cards);
  taken();
  // The desk may have one of them on the mat.
  for (const { id, updatedAt } of cards) for (const listener of listeners) listener({ id, at: updatedAt });
  return new Map(all.map(({ id }, i) => [news[i].id, id]));
}

/** All saved cards, the latest first. */
export async function listDesigns(): Promise<Design[]> {
  await collect();
  // A full storage keeps them from being stored here, but not from being seen.
  await takeClassic().catch(() => undefined);
  return (await lookThrough()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function readDesign(id: string): Promise<Design | null> {
  await collect();
  return lookUp(id);
}

// ---------------------------------------------------------------------------------------------
// Other tabs
// ---------------------------------------------------------------------------------------------

export interface CardNews {
  id: string;
  /** When it was saved, or null when it was deleted. */
  at: number | null;
}

let wire: BroadcastChannel | null | undefined;
const channel = () => {
  if (wire === undefined) wire = typeof BroadcastChannel === "function" ? new BroadcastChannel(PLACE.cards) : null;
  return wire;
};

const listeners = new Set<(news: CardNews) => void>();
/** Hears of every card that another tab saves or deletes, or that comes from the classic design. */
export function hearCards(listener: (news: CardNews) => void): () => void {
  const hear = (event: MessageEvent<CardNews>) => listener(event.data);
  const line = channel();
  line?.addEventListener("message", hear);
  listeners.add(listener);
  return () => {
    line?.removeEventListener("message", hear);
    listeners.delete(listener);
  };
}

const announce = (news: CardNews[]) => {
  for (const one of news) channel()?.postMessage(one);
};

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------

/** Stores cards, also when the page closes right after the call. `work` puts them into the storage. */
async function keep(designs: readonly Design[], work: (store: IDBObjectStore, commit: () => void) => void): Promise<void> {
  for (const design of designs) memory.set(design.id, design);
  running.add(designs);
  if (leaving) designs.forEach(leaveCopy);
  try {
    await change(work);
    for (const { id, updatedAt } of designs) {
      refused.delete(id);
      dropCopy(id, updatedAt);
    }
  } catch (error) {
    // A page that is leaving has left a copy, and the next visit puts that in place.
    if (!leaving) for (const { id } of designs) refused.add(id);
    throw error;
  } finally {
    running.delete(designs);
  }
  announce(designs.map(({ id, updatedAt }) => ({ id, at: updatedAt })));
}

export const saveDesigns = (designs: readonly Design[]): Promise<void> =>
  keep(designs, (store, commit) => {
    for (const design of designs) store.put(design);
    commit();
  });

export async function deleteDesigns(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    memory.delete(id);
    refused.delete(id);
    dropCopy(id);
  }
  await change((store, commit) => {
    for (const id of ids) store.delete(id);
    commit();
  });
  announce(ids.map((id) => ({ id, at: null })));
}

/** Deletes every card in this browser, also those of the classic design. The answer brings all of them back. */
export async function clearCards(): Promise<() => Promise<void>> {
  const mine = await listDesigns();
  const giveBack = await clearClassic();
  await deleteDesigns(mine.map(({ id }) => id));
  return async () => {
    await giveBack();
    await saveDesigns(mine);
  };
}

const otherTab = (name: string): string => t("{name} (other tab)", { name });
const classic = (name: string): string => t("{name} (classic design)", { name });
/** The version from somewhere else becomes a card of its own, and the same version only one. */
const second = (design: Design, called: (name: string) => string): Design => ({ ...design, id: `${design.id.slice(0, 40)}-${design.updatedAt.toString(36)}`, name: called(design.name).slice(0, 80), sampleName: undefined, sampleCopy: undefined });
/** What the keeper wants to put beside a card, under one of these endings. */
const besides = [asideOf(""), earlyOf("")];
const cardOf = (key: string, value: unknown): Design => {
  const { at, value: design } = value as Kept<Design>;
  const card = { ...design, updatedAt: at };
  return besides.some((end) => key.endsWith(end)) ? second(card, otherTab) : card;
};

/** Lets the keeper of the kit write cards into this storage. Its key is the id of the card. */
export const cardShelf: Shelf = {
  // The desk has read the card itself before it asks the keeper to look after it.
  read: () => Promise.resolve(undefined),
  // An entry without a value would remove a card. Only the window My cards does that.
  write: (entries) => saveDesigns(entries.flatMap(([key, value]) => (value === undefined ? [] : [cardOf(key, value)]))),
  replace(key, value) {
    const mine = cardOf(key, value);
    return keep([mine], (store, commit) => {
      const before = store.get(key) as IDBRequest<unknown>;
      before.onsuccess = () => {
        const theirs = normalizeDesign(before.result, true);
        store.put(mine);
        if (theirs) store.put(second(theirs, otherTab));
        commit();
      };
    });
  },
};

/** The card to go on with: the one of this tab, or the one that was open last. */
export function getCurrentId(): string | null {
  try {
    return sessionStorage.getItem(PLACE.current) ?? localStorage.getItem(PLACE.current);
  } catch {
    return null;
  }
}

export function setCurrentId(id: string): void {
  try {
    sessionStorage.setItem(PLACE.current, id);
    localStorage.setItem(PLACE.current, id);
  } catch {
    // The card still opens for this visit.
  }
}

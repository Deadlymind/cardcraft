import { t } from "@/i18n";
import type { Kept, Shelf } from "@/kit/keep";
import { normalizeDesign } from "./ops";
import { cardPocket, lastCopy, leftBehind } from "./pocket";
import type { Design } from "./types";

/**
 * Saved cards live in IndexedDB in this browser only, one record for each card, the same way since the first
 * version. A browser that keeps nothing (some private windows) still shows the cards of this visit.
 */

const DB_NAME = "cardcraft";
const STORE = "designs";
const CURRENT_KEY = "cardcraft:current";
/** What the storage would hold, for browsers that refuse to store. */
const memory = new Map<string, Design>();
let base: IDBDatabase | null = null;
let opening: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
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
  const raw = await ask<unknown>((store) => store.get(id) as IDBRequest<unknown>).catch(() => memory.get(id));
  return normalizeDesign(raw, true);
}

/** What a page changed while it closed is stored now, before any card is read. */
async function collect(): Promise<void> {
  for (const id of leftBehind()) {
    const stored = await lookUp(id);
    const copy = lastCopy(id, stored);
    const design = copy && normalizeDesign({ ...copy.value, updatedAt: copy.at }, true);
    if (copy && design && design.updatedAt !== stored?.updatedAt) {
      // Another tab may have stored its own changes since. Neither version is lost.
      const card = copy.beside || (stored && stored.updatedAt > copy.at) ? second(design) : design;
      try {
        if (card === design || !(await lookUp(card.id))) await saveDesigns([card]);
      } catch {
        continue;
      }
    }
    cardPocket.remove(id, copy?.at);
  }
}

/** All saved cards, the latest first. */
export async function listDesigns(): Promise<Design[]> {
  await collect();
  const raw = await ask<unknown[]>((store) => store.getAll() as IDBRequest<unknown[]>).catch(() => [...memory.values()]);
  return raw
    .map((one) => normalizeDesign(one, true))
    .filter((one): one is Design => one !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);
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
  if (wire === undefined) wire = typeof BroadcastChannel === "function" ? new BroadcastChannel("cardcraft") : null;
  return wire;
};

/** Hears of every card that another tab saves or deletes. */
export function hearCards(listener: (news: CardNews) => void): () => void {
  const hear = (event: MessageEvent<CardNews>) => listener(event.data);
  const line = channel();
  line?.addEventListener("message", hear);
  return () => line?.removeEventListener("message", hear);
}

const announce = (news: CardNews[]) => {
  for (const one of news) channel()?.postMessage(one);
};

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------

export async function saveDesigns(designs: readonly Design[]): Promise<void> {
  for (const design of designs) memory.set(design.id, design);
  await change((store, commit) => {
    for (const design of designs) store.put(design);
    commit();
  });
  announce(designs.map(({ id, updatedAt }) => ({ id, at: updatedAt })));
}

export async function deleteDesigns(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    memory.delete(id);
    cardPocket.remove(id);
  }
  await change((store, commit) => {
    for (const id of ids) store.delete(id);
    commit();
  });
  announce(ids.map((id) => ({ id, at: null })));
}

const ASIDE = "~other";
/** The version of another tab becomes a card of its own, and the same version only one. */
const second = (design: Design): Design => ({ ...design, id: `${design.id.slice(0, 40)}-${design.updatedAt.toString(36)}`, name: t("{name} (other tab)", { name: design.name }).slice(0, 80), sampleName: undefined, sampleCopy: undefined });
const stamped = (kept: Kept<Design>): Design => ({ ...kept.value, updatedAt: kept.at });

/** Lets the keeper of the kit write cards into this storage. Its key is the id of the card. */
export const cardShelf: Shelf = {
  async read(key) {
    if (key.endsWith(ASIDE)) return undefined;
    const design = await readDesign(key);
    return design ? ({ version: 1, at: design.updatedAt, value: design } satisfies Kept<Design>) : undefined;
  },
  write: (entries) => saveDesigns(entries.map(([key, value]) => (key.endsWith(ASIDE) ? second(stamped(value as Kept<Design>)) : stamped(value as Kept<Design>)))),
  async replace(key, value) {
    const theirs = await readDesign(key);
    await saveDesigns([stamped(value as Kept<Design>), ...(theirs ? [second(theirs)] : [])]);
  },
  remove: (keys) => deleteDesigns(keys.filter((key) => !key.endsWith(ASIDE))),
};

/** The card to go on with: the one of this tab, or the one that was open last. */
export function getCurrentId(): string | null {
  try {
    return sessionStorage.getItem(CURRENT_KEY) ?? localStorage.getItem(CURRENT_KEY);
  } catch {
    return null;
  }
}

export function setCurrentId(id: string): void {
  try {
    sessionStorage.setItem(CURRENT_KEY, id);
    localStorage.setItem(CURRENT_KEY, id);
  } catch {
    // The card still opens for this visit.
  }
}

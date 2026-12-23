import { normalizeDesign } from "./ops";
import { CLASSIC } from "./places";
import type { Design } from "./types";

/**
 * What the classic design of CardCraft has saved in this browser. It stands at the same address, and people go back
 * and forth between the two. Its cards belong to it: they are only read here, and storage.ts makes cards of its own
 * from what is new. Nothing but "Clear saved cards" on the privacy page deletes there, because it says so.
 */
const STORE = "designs";
/** For a browser whose storage does not answer. The editor has to open all the same. */
const PATIENCE = 3000;

/** Names of parts that only its cards have. They stand here so that nobody drops their translations as unused. */
export const CLASSIC_PARTS = ["Logo diamond", "QR tile"];

const nameOf = (name: string): string | null => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
};
/** The card that is open in the classic design. */
export const classicCurrent = (): string | null => nameOf(CLASSIC.current);
/** Its units and guides, for somebody who has not chosen any here. */
export const classicPrefs = (): string | null => nameOf(CLASSIC.prefs);

/** Its storage as it is, or nothing. Looking does not make one: the version of an empty one would be decided here. */
const openClassic = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    try {
      const request = indexedDB.open(CLASSIC.cards);
      request.onupgradeneeded = () => request.transaction?.abort();
      request.onsuccess = () => resolve(request.result);
      request.onerror = (event) => {
        event.preventDefault();
        resolve(null);
      };
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

/** Works in its storage for as long as `work` takes, and leaves it again. */
async function visit<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await openClassic();
  if (!db) return null;
  try {
    if (!db.objectStoreNames.contains(STORE)) return null;
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const readRecords = async (): Promise<unknown[]> =>
  (await Promise.race([visit("readonly", (store) => store.getAll() as IDBRequest<unknown[]>).catch(() => null), new Promise<null>((resolve) => setTimeout(resolve, PATIENCE, null))])) ?? [];

/** Its cards in the shape of this design. */
export async function classicCards(): Promise<Design[]> {
  return (await readRecords()).flatMap((raw) => {
    const card = normalizeDesign(raw, true);
    // The clock is no mark for a card without a time: it would be news on every visit.
    return card ? [{ ...card, updatedAt: Number((raw as Partial<Design>).updatedAt) || 0 }] : [];
  });
}

/** Deletes its cards too. The answer puts them back exactly as they were. */
export async function clearClassic(): Promise<() => Promise<void>> {
  const records = await readRecords();
  const current = classicCurrent();
  if (records.length) await visit("readwrite", (store) => store.clear());
  return async () => {
    if (!records.length) return;
    await visit("readwrite", (store) => records.map((one) => store.put(one)).at(-1)!);
    if (current) localStorage.setItem(CLASSIC.current, current);
  };
}

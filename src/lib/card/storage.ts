import { normalizeDesign } from "./ops";
import type { Design } from "./types";

/**
 * Saved cards live in IndexedDB in this browser only (they can hold pictures, which would not
 * fit in localStorage). If IndexedDB is unavailable, for example in some private windows, the
 * cards are kept in memory for the session instead.
 */

const DB_NAME = "cardcraft";
const STORE = "designs";
const CURRENT_KEY = "cardcraft:current";
const memory = new Map<string, Design>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        if (!db) return resolve(undefined);
        try {
          const tx = db.transaction(STORE, mode);
          const request = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(request.result);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        } catch (error) {
          reject(error);
        }
      }),
  );
}

/** Whether cards survive a reload in this browser. */
export async function isPersistent(): Promise<boolean> {
  return (await openDb()) !== null;
}

export async function listDesigns(): Promise<Design[]> {
  let raw: unknown[] = [];
  try {
    raw = (await run<unknown[]>("readonly", (s) => s.getAll())) ?? [...memory.values()];
  } catch {
    raw = [...memory.values()];
  }
  return raw
    .map((raw) => normalizeDesign(raw, true))
    .filter((d): d is Design => d !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveDesign(design: Design): Promise<void> {
  memory.set(design.id, design);
  await run("readwrite", (s) => s.put(design));
}

export async function deleteDesign(id: string): Promise<void> {
  memory.delete(id);
  await run("readwrite", (s) => s.delete(id));
}

export function getCurrentId(): string | null {
  try {
    return localStorage.getItem(CURRENT_KEY);
  } catch {
    return null;
  }
}

export function setCurrentId(id: string) {
  try {
    localStorage.setItem(CURRENT_KEY, id);
  } catch {
    // Private mode: the card still opens for this visit.
  }
}

/**
 * A small stand-in for the storage of a browser, for tests that run without one. It answers at once, or, while
 * it is `busy`, only when it is told to. Then a page can close before its cards have arrived.
 */

interface Card {
  id: string;
}
/** All or nothing, as in a real one. */
interface Change {
  error: Error;
  oncomplete: (() => void) | null;
  onabort: (() => void) | null;
  objectStore: () => unknown;
  commit: () => void;
}

export function fakeDisk() {
  const cards = new Map<string, unknown>();
  let busy = false;
  let waiting: { arrive: () => void; fail: () => void }[] = [];

  const request = <T>(result: T) => {
    const one = { result, onsuccess: null as (() => void) | null };
    queueMicrotask(() => one.onsuccess?.());
    return one;
  };
  const transaction = () => {
    const work: (() => void)[] = [];
    const own: Change = {
      error: new Error("The page was closed."),
      oncomplete: null,
      onabort: null,
      objectStore: () => ({
        get: (id: string) => request(structuredClone(cards.get(id))),
        getAll: () => request([...cards.values()].map((card) => structuredClone(card))),
        put(card: Card) {
          const copy = structuredClone(card);
          work.push(() => cards.set(copy.id, copy));
        },
        delete: (id: string) => work.push(() => cards.delete(id)),
      }),
      commit() {
        const arrive = () => {
          for (const step of work) step();
          own.oncomplete?.();
        };
        if (busy) waiting.push({ arrive, fail: () => own.onabort?.() });
        else queueMicrotask(arrive);
      },
    };
    return own;
  };
  const end = (how: "arrive" | "fail") => {
    busy = false;
    const all = waiting;
    waiting = [];
    for (const one of all) one[how]();
  };

  return {
    cards,
    factory: { open: () => request({ objectStoreNames: { contains: () => true }, transaction, close: () => undefined }) },
    /** Nothing arrives from now on. */
    sleep: () => {
      busy = true;
    },
    /** All that was waiting arrives. */
    wake: () => end("arrive"),
    /** None of it ever does. */
    lose: () => end("fail"),
  };
}

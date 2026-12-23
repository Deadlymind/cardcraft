/**
 * A small stand-in for the storage of a browser, for tests that run without one. It answers at once, or, while
 * it is `busy`, only when it is told to. Then a page can close before its cards have arrived. The storage of the
 * classic design is beside it, if there is one.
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
  const classic = { cards: null as Map<string, unknown> | null };
  let full = false;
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
        if (full && work.length) queueMicrotask(() => own.onabort?.());
        else if (busy) waiting.push({ arrive, fail: () => own.onabort?.() });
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

  /** The storage of the classic design completes by itself, like every real one that nobody hurries. */
  const elsewhere = (kept: Map<string, unknown>) => () => {
    const own = { error: null, oncomplete: null as (() => void) | null, objectStore: () => store };
    const store = {
      getAll: () => request([...kept.values()].map((card) => structuredClone(card))),
      put: (card: Card) => request(kept.set(card.id, structuredClone(card)) && card.id),
      clear: () => request(kept.clear()),
    };
    setTimeout(() => own.oncomplete?.(), 0);
    return own;
  };
  /** Opening one that is not there makes it, unless whoever opens it says no. */
  const none = () => {
    let refused = false;
    const one = { transaction: { abort: () => (refused = true) }, onupgradeneeded: null as (() => void) | null, onsuccess: null as (() => void) | null, onerror: null as ((event: { preventDefault: () => void }) => void) | null, result: null as unknown };
    queueMicrotask(() => {
      one.onupgradeneeded?.();
      if (refused) return one.onerror?.({ preventDefault: () => undefined });
      classic.cards = new Map();
      one.onsuccess?.();
    });
    return one;
  };
  const database = (work: unknown) => request({ objectStoreNames: { contains: () => true }, transaction: work, close: () => undefined });

  return {
    cards,
    /** What the classic design has saved. Null as long as nobody has opened it. */
    classic,
    factory: { open: (name: string) => (name !== "cardcraft" ? database(transaction) : classic.cards ? database(elsewhere(classic.cards)) : none()) },
    /** There is no room for another card. */
    fill: (on: boolean) => {
      full = on;
    },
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

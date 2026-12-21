"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useLocale } from "@/use-locale";
import { displayDesign } from "@/lib/card/presentation";
import { hasLinkedImages, inlineImages } from "@/lib/card/image";
import { addElements, cloneElements, patchElements, removeElements } from "@/lib/card/ops";
import type { Unit } from "@/lib/card/sizes";
import { createDesign } from "@/lib/card/templates";
import type { CardElement, Design, Side, SideKey } from "@/lib/card/types";

export interface EditorState {
  design: Design;
  side: SideKey;
  selection: string[];
  /** The text element being edited in place. */
  editingId: string | null;
  past: Design[];
  future: Design[];
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 900;

function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next: T) {
      if (next === state) return;
      state = next;
      for (const l of listeners) l();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const initial: EditorState = { design: createDesign("minimal"), side: "front", selection: [], editingId: null, past: [], future: [] };
const store = createStore<EditorState>(initial);
let lastTag: string | null = null;
let lastTime = 0;
let clipboard: CardElement[] = [];

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

function pruneSelection(state: EditorState): EditorState {
  const ids = new Set(state.design[state.side].elements.map((e) => e.id));
  const selection = state.selection.filter((id) => ids.has(id));
  const editingId = state.editingId && ids.has(state.editingId) ? state.editingId : null;
  return selection.length === state.selection.length && editingId === state.editingId ? state : { ...state, selection, editingId };
}

export const editor = {
  get: store.get,
  subscribe: store.subscribe,

  /** Opens a design and clears the undo history. */
  load(design: Design) {
    lastTag = null;
    store.set({ design, side: "front", selection: [], editingId: null, past: [], future: [] });
    void editor.settleImages();
  },

  /**
   * Changes the design as one undoable step. Consecutive changes with the same tag (typing,
   * dragging a slider, nudging) are merged into a single step.
   */
  commit(fn: (design: Design) => Design, tag?: string) {
    const state = store.get();
    const design = fn(state.design);
    if (design === state.design) return;
    const t = now();
    const merge = tag !== undefined && tag === lastTag && t - lastTime < COALESCE_MS && state.past.length > 0;
    lastTag = tag ?? null;
    lastTime = t;
    store.set(pruneSelection({ ...state, design, past: merge ? state.past : [...state.past, state.design].slice(-HISTORY_LIMIT), future: [] }));
  },

  /** Marks the current design as an undo point before a pointer gesture. */
  checkpoint() {
    const state = store.get();
    lastTag = null;
    store.set({ ...state, past: [...state.past, state.design].slice(-HISTORY_LIMIT), future: [] });
  },

  /** Changes the design without adding an undo step (during a gesture, after `checkpoint`). */
  apply(fn: (design: Design) => Design) {
    const state = store.get();
    const design = fn(state.design);
    if (design !== state.design) store.set({ ...state, design });
  },

  undo() {
    const state = store.get();
    const previous = state.past[state.past.length - 1];
    if (!previous) return;
    lastTag = null;
    store.set(pruneSelection({ ...state, design: previous, past: state.past.slice(0, -1), future: [state.design, ...state.future], editingId: null }));
  },

  redo() {
    const state = store.get();
    const next = state.future[0];
    if (!next) return;
    lastTag = null;
    store.set(pruneSelection({ ...state, design: next, past: [...state.past, state.design], future: state.future.slice(1), editingId: null }));
  },

  select(ids: string[]) {
    const state = store.get();
    store.set({ ...state, selection: ids, editingId: state.editingId && ids.includes(state.editingId) ? state.editingId : null });
  },

  toggleSelect(id: string) {
    const state = store.get();
    editor.select(state.selection.includes(id) ? state.selection.filter((s) => s !== id) : [...state.selection, id]);
  },

  setSide(side: SideKey) {
    const state = store.get();
    if (state.side !== side) store.set({ ...state, side, selection: [], editingId: null });
  },

  setEditing(id: string | null) {
    const state = store.get();
    store.set({ ...state, editingId: id, selection: id ? [id] : state.selection });
  },

  // ---- element helpers -------------------------------------------------------------------

  selected(): CardElement[] {
    const { design, side, selection } = store.get();
    return design[side].elements.filter((e) => selection.includes(e.id));
  },

  patch(ids: string[], patch: (el: CardElement) => Partial<CardElement>, tag?: string) {
    const { side } = store.get();
    editor.commit((d) => patchElements(d, side, ids, patch), tag);
  },

  add(elements: CardElement[]) {
    const { side } = store.get();
    editor.commit((d) => addElements(d, side, elements));
    editor.select(elements.map((e) => e.id));
  },

  remove(ids: string[]) {
    const { side } = store.get();
    if (ids.length) editor.commit((d) => removeElements(d, side, ids));
  },

  duplicate() {
    const copies = cloneElements(editor.selected());
    if (copies.length) editor.add(copies);
  },

  copy() {
    clipboard = editor.selected();
    return clipboard.length;
  },

  paste() {
    if (!clipboard.length) return 0;
    const copies = cloneElements(clipboard);
    clipboard = copies;
    editor.add(copies);
    return copies.length;
  },

  setBackground(background: Side["background"], tag?: string) {
    const { side } = store.get();
    editor.commit((d) => ({ ...d, [side]: { ...d[side], background } }), tag);
  },

  /**
   * Bundled sample pictures are referenced by path in the templates. Once a template is in use,
   * fetch them and store them inside the design so it is self-contained.
   */
  async settleImages() {
    const before = store.get().design;
    if (!hasLinkedImages(before)) return;
    try {
      const inlined = await inlineImages(before);
      const map = new Map<string, string>();
      for (const key of ["front", "back"] as const) {
        const a = before[key];
        const b = inlined[key];
        if (a.background.type === "image" && b.background.type === "image") map.set(a.background.src, b.background.src);
        a.elements.forEach((el, i) => {
          const other = b.elements[i];
          if (el.type === "image" && other?.type === "image") map.set(el.src, other.src);
        });
      }
      const swap = (s: Side): Side => ({
        background: s.background.type === "image" && map.has(s.background.src) ? { ...s.background, src: map.get(s.background.src)! } : s.background,
        elements: s.elements.map((el) => (el.type === "image" && map.has(el.src) ? { ...el, src: map.get(el.src)! } : el)),
      });
      editor.apply((d) => (hasLinkedImages(d) ? { ...d, front: swap(d.front), back: swap(d.back) } : d));
    } catch {
      // Offline before the sample was cached: the path keeps working once the network is back.
    }
  },
};

export function useDisplayDesign(): Design {
  const lang = useLocale();
  const source = useEditor((s) => s.design);
  return useMemo(() => displayDesign(source, lang), [source, lang]);
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.get()),
    () => selector(initial),
  );
}

// ---- saved cards -----------------------------------------------------------------------------

const libraryStore = createStore<Design[]>([]);
const EMPTY: Design[] = [];

export const library = {
  get: libraryStore.get,
  set: (designs: Design[]) => libraryStore.set(designs),
  upsert(design: Design) {
    const rest = libraryStore.get().filter((d) => d.id !== design.id);
    libraryStore.set([design, ...rest]);
  },
  remove(id: string) {
    libraryStore.set(libraryStore.get().filter((d) => d.id !== id));
  },
};

export function useLibrary(): Design[] {
  return useSyncExternalStore(libraryStore.subscribe, libraryStore.get, () => EMPTY);
}

// ---- view preferences ------------------------------------------------------------------------

export interface Prefs {
  unit: Unit;
  showBleed: boolean;
  showSafe: boolean;
  snap: boolean;
}

const PREFS_KEY = "cardcraft:prefs";
const defaultPrefs: Prefs = { unit: "mm", showBleed: true, showSafe: true, snap: true };
const prefsStore = createStore<Prefs>(defaultPrefs);
let prefsLoaded = false;

function loadPrefs() {
  if (prefsLoaded || typeof window === "undefined") return;
  prefsLoaded = true;
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    if (raw && typeof raw === "object") {
      prefsStore.set({
        unit: raw.unit === "in" ? "in" : "mm",
        showBleed: raw.showBleed !== false,
        showSafe: raw.showSafe !== false,
        snap: raw.snap !== false,
      });
    }
  } catch {
    // Keep the defaults.
  }
}

export function setPrefs(patch: Partial<Prefs>) {
  const next = { ...prefsStore.get(), ...patch };
  prefsStore.set(next);
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Not saved; still applies to this visit.
  }
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (listener) => {
      loadPrefs();
      return prefsStore.subscribe(listener);
    },
    prefsStore.get,
    () => defaultPrefs,
  );
}

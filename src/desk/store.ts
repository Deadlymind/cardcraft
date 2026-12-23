"use client";
import { useSyncExternalStore } from "react";
import { edited } from "@/kit";
import { back, begin, change, forward, type Timeline } from "@/kit/history";
import { addElements, cloneElements, patchElements, removeElements } from "@/lib/card/ops";
import { cardOf } from "@/lib/card/team";
import { templateDesign } from "@/lib/card/templates";
import type { Measure } from "@/lib/card/text";
import type { CardElement, Design, FieldKey, Person, SideKey } from "@/lib/card/types";
import { freePlace } from "./gestures";

/**
 * What lies on the desk. One small store instead of state in components: the mat, the panels, the
 * commands and the messages all work on the same card. Every change of the design goes through
 * `edit` or a gesture, so nothing can be changed without Undo.
 */

export type Panel = "details" | "templates" | "add" | "layers" | "team";
export type Pane = "cards" | "export" | "preview" | "screen";

export interface Saved {
  at: number | null;
  pending: boolean;
  refused: boolean;
}

export interface DeskState {
  line: Timeline<Design>;
  side: SideKey;
  /** The chosen elements of this side. */
  picked: readonly string[];
  /** The text that is being written on the card itself. */
  writing: string | null;
  /** The person of the team whose card is on the mat. */
  person: string | null;
  panel: Panel;
  /** Where there is room for one column only, the properties take the place of the panel. */
  props: boolean;
  /** On a phone the sheet below the mat can be folded away. */
  folded: boolean;
  /** The list of the print check instead of the properties. */
  checking: boolean;
  /** The detail that somebody is writing. The mat shows where it stands. */
  hint: FieldKey | null;
  window: Pane | null;
  /** A table from a file whose columns somebody has to look at first. */
  table: { text: string; name: string } | null;
  saved: Saved;
  /** The card that was open last has been read, or there was none. */
  opened: boolean;
  /** The card is worth keeping: it was stored before, or somebody has changed it. */
  touched: boolean;
}

/** The same on the server and in the first moment in the browser. */
const first: DeskState = {
  line: begin(templateDesign("engraved")),
  side: "front",
  picked: [],
  writing: null,
  person: null,
  panel: "details",
  props: false,
  folded: false,
  checking: false,
  hint: null,
  window: null,
  table: null,
  saved: { at: null, pending: false, refused: false },
  opened: false,
  touched: false,
};

let state = first;
const listeners = new Set<() => void>();
/** Hears of every new version of the card, to keep it. */
let keep: ((design: Design) => void) | null = null;
export const keepWith = (next: ((design: Design) => void) | null): void => {
  keep = next;
};

export const desk = (): DeskState => state;

export function put(next: Partial<DeskState>): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useDesk<T>(select: (state: DeskState) => T): T {
  return useSyncExternalStore(
    listen,
    () => select(state),
    () => select(first),
  );
}

export const theCard = (): Design => state.line.now;
export const thePerson = (): Person | null => theCard().team?.people.find(({ id }) => id === state.person) ?? null;
/** The card as it lies on the mat, with the details of the person who is on show. */
export const theirCard = (): Design => cardOf(theCard(), thePerson());

// ---------------------------------------------------------------------------------------------
// Changes and Undo
// ---------------------------------------------------------------------------------------------

/** Drops from the choice what is no longer there. */
function tidy(next: DeskState): DeskState {
  const here = new Set(next.line.now[next.side].elements.map(({ id }) => id));
  const picked = next.picked.filter((id) => here.has(id));
  const { people } = next.line.now.team ?? { people: [] };
  return {
    ...next,
    picked: picked.length === next.picked.length ? next.picked : picked,
    writing: next.writing && here.has(next.writing) ? next.writing : null,
    person: people.some(({ id }) => id === next.person) ? next.person : null,
  };
}

function settle(line: Timeline<Design>, more: Partial<DeskState> = {}): void {
  put(tidy({ ...state, ...more, line, touched: true }));
  edited();
  keep?.(line.now);
}

/** Changes the card in one step. The same label within a moment joins typing or a slider into one. */
export function edit(how: (design: Design) => Design, label?: string): void {
  const line = change(state.line, how(state.line.now), Date.now(), label, 120);
  if (line !== state.line) settle(line);
}

/** Whose card lies on the mat after a step back or forward. A list that comes back begins with its first person, as when it was read. */
function onShow(before: Design, { team }: Design): string | null {
  if (!team || (before.team && !state.person)) return null;
  return team.people.some(({ id }) => id === state.person) ? state.person : (team.people[0]?.id ?? null);
}

function travel(line: Timeline<Design>): void {
  if (line === state.line) return;
  const [before, after] = [state.line.now, line.now];
  // The mat turns to the side where something happens, so nothing changes out of sight.
  const other: SideKey = state.side === "front" ? "back" : "front";
  const side = before[state.side] === after[state.side] && before[other] !== after[other] ? other : state.side;
  settle(line, { side, person: onShow(before, after), picked: side === state.side ? state.picked : [], writing: null });
}
export const undo = (): void => travel(back(state.line));
export const redo = (): void => travel(forward(state.line));

/** A drag is one step from its beginning to its end, however long it takes. */
let held: DeskState | null = null;
export function grab(): void {
  held = state;
}
export function drag(how: (design: Design) => Design): void {
  if (!held) return;
  const { line } = held;
  const next = how(state.line.now);
  if (next === state.line.now) return;
  put({ line: { past: [...line.past, line.now].slice(-120), now: next, future: [], at: 0 }, touched: true });
}
export function drop(): void {
  if (!held) return;
  const { line } = held;
  held = null;
  if (state.line === line) return;
  edited();
  keep?.(state.line.now);
}
/** Escape puts everything back where it was. */
export function letGo(): void {
  if (!held) return;
  const { line, touched } = held;
  held = null;
  put({ line, touched });
}

/** Lays another card on the mat, with nothing to undo. */
export function lay(design: Design, more: Partial<DeskState> = {}): void {
  held = null;
  put({ line: begin(design), side: "front", picked: [], writing: null, person: null, checking: false, hint: null, table: null, ...more });
}

// ---------------------------------------------------------------------------------------------
// Choosing
// ---------------------------------------------------------------------------------------------

export const pickedElements = (): CardElement[] => theCard()[state.side].elements.filter(({ id }) => state.picked.includes(id));

export function pick(ids: readonly string[], more: Partial<DeskState> = {}): void {
  put({ picked: ids, writing: state.writing && ids.includes(state.writing) ? state.writing : null, ...more });
}
export const pickAlso = (id: string): void => pick(state.picked.includes(id) ? state.picked.filter((one) => one !== id) : [...state.picked, id], { checking: false });
export const pickAll = (): void => pick(theirCard()[state.side].elements.filter((el) => !el.locked && !el.hidden).map(({ id }) => id), { checking: false });

export function turn(side: SideKey): void {
  if (side !== state.side) put({ side, picked: [], writing: null });
}

export function write(id: string | null): void {
  put(id ? { writing: id, picked: [id] } : { writing: null });
}

// ---------------------------------------------------------------------------------------------
// Working on elements
// ---------------------------------------------------------------------------------------------

export const patch = (ids: readonly string[], how: (el: CardElement) => Partial<CardElement>, label?: string): void => {
  const { side } = state;
  edit((design) => patchElements(design, side, [...ids], how), label);
};

/** Puts something new on the side that is on show, where it covers nothing. */
export function addNew(make: (design: Design, side: SideKey) => CardElement, measure: Measure | null): string {
  const card = theirCard();
  const el = freePlace(make(card, state.side), { design: card, side: state.side, measure });
  add([el]);
  return el.id;
}

export function add(elements: CardElement[]): void {
  const { side } = state;
  edit((design) => addElements(design, side, elements));
  pick(elements.map(({ id }) => id), { checking: false });
}

/** Takes the chosen elements away. Locked ones stay. */
export function remove(ids: readonly string[] = state.picked): void {
  const { side } = state;
  const free = theCard()[side].elements.filter((el) => ids.includes(el.id) && !el.locked).map(({ id }) => id);
  if (free.length) edit((design) => removeElements(design, side, free));
}

export function duplicate(): void {
  const copies = cloneElements(pickedElements());
  if (copies.length) add(copies);
}

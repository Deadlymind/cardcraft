"use client";
import { useEffect } from "react";
import { t } from "@/i18n";
import { isWriting, toast, useCommands } from "@/kit";
import { round2 } from "@/lib/card/geometry";
import { restack, type StackMove } from "@/lib/card/ops";
import { isRendered } from "@/lib/card/text";
import { showAll, zoomStep } from "./camera";
import { copyParts, cutParts, pasteParts } from "./clipboard";
import { readPrefs, setPrefs } from "./prefs";
import type { Purpose } from "./files";
import { newCard } from "./shelf";
import { desk, duplicate, edit, type Panel, patch, pick, pickAll, pickedElements, put, redo, remove, theirCard, turn, undo, useDesk, write } from "./store";
import { useView } from "./view";

/** Somebody tries to move a part that is fixed. Silence would look like a fault. */
export function sayLocked(): void {
  const ids = desk().picked;
  toast(t("This part is locked"), { id: "locked", action: { label: t("Unlock"), onClick: () => patch(ids, () => ({ locked: undefined })) } });
}

export function nudge(dx: number, dy: number): void {
  const parts = pickedElements();
  const free = parts.filter((el) => !el.locked).map(({ id }) => id);
  if (free.length) patch(free, (el) => ({ x: round2(el.x + dx), y: round2(el.y + dy) }), `nudge-${free.join()}`);
  else if (parts.length) sayLocked();
}

/** The next part of this side, and after the last one the first again. */
function pickNext(back: boolean): void {
  const card = theirCard();
  const { side, picked } = desk();
  const parts = card[side].elements.filter((el) => isRendered(el, card.details)).map(({ id }) => id);
  if (!parts.length) return;
  const at = parts.indexOf(picked[picked.length - 1] ?? "");
  const next = at < 0 ? (back ? parts.length - 1 : 0) : (at + (back ? -1 : 1) + parts.length) % parts.length;
  pick([parts[next]], { checking: false, props: true });
}

const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Things that use the arrow keys themselves. */
const moved = "input, select, textarea, [role=slider], [role=listbox], [data-arrows]";

export function DeskCommands({ onFile }: { onFile: (purpose: Purpose) => void }) {
  const { shown, measure } = useView();
  const past = useDesk((s) => s.line.past.length > 0);
  const future = useDesk((s) => s.line.future.length > 0);
  const some = useDesk((s) => s.picked.length > 0);
  const side = useDesk((s) => s.side);
  const text = useDesk((s) => {
    const [id] = s.picked;
    const el = s.picked.length === 1 ? s.line.now[s.side].elements.find((one) => one.id === id) : undefined;
    return el?.type === "text" && !el.initials && !el.locked ? el.id : null;
  });

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || isWriting(event.target) || document.querySelector("dialog:modal, [popover]:popover-open:not([data-kit])")) return;
      const { picked, checking } = desk();
      if (event.key === "Escape") {
        if (!picked.length && !checking) return;
        event.preventDefault();
        if (picked.length) pick([]);
        else put({ checking: false });
        return;
      }
      const way = arrows[event.key];
      if (!way || !picked.length || event.ctrlKey || event.metaKey || (event.target instanceof Element && event.target.closest(moved))) return;
      event.preventDefault();
      const by = event.altKey ? 0.25 : event.shiftKey ? 10 : 1;
      nudge(way[0] * by, way[1] * by);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => pasteParts(event, measure);
    const copy = (event: ClipboardEvent) => void copyParts(event);
    document.addEventListener("copy", copy);
    document.addEventListener("cut", cutParts);
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("copy", copy);
      document.removeEventListener("cut", cutParts);
      document.removeEventListener("paste", paste);
    };
  }, [measure]);

  const order = (move: StackMove) => () => edit((design) => restack(design, desk().side, [...desk().picked], move));
  const show = (panel: Panel) => () => put({ panel, props: false, folded: false });
  const card = "Card";
  const mat = "On the mat";
  const part = "The chosen part";
  useCommands([
    { id: "export", title: "Export", group: card, keys: "mod+s", run: () => put({ window: "export" }), also: t("download pdf png print sheet vcard zip") },
    { id: "open", title: "Open a file", group: card, keys: "mod+o", run: () => onFile("any"), also: t("import csv vcf json picture logo") },
    { id: "undo", title: "Undo", group: card, keys: "mod+z", run: undo, when: past },
    { id: "redo", title: "Redo", group: card, keys: ["mod+shift+z", "mod+y"], run: redo, when: future },
    { id: "check", title: "Print check", group: card, run: () => put({ checking: true, props: true, folded: false }), also: t("problems dpi bleed contrast") },
    { id: "cards", title: "My cards", group: card, run: () => put({ window: "cards" }), also: t("open files") },
    { id: "new", title: "New card", group: card, run: () => void newCard() },
    { id: "preview", title: "3D preview", group: card, run: () => put({ window: "preview" }), also: t("foil thickness edge varnish") },
    { id: "details", title: "Your details", group: card, run: show("details"), also: t("name phone email") },
    { id: "contact", title: "Fill in from a contact file", group: card, run: () => onFile("contact"), also: t("vcf vcard address book") },
    { id: "templates", title: "Templates", group: card, run: show("templates") },
    { id: "add", title: "Add to the card", group: card, run: show("add"), also: t("text picture logo qr icon shape") },
    { id: "layers", title: "Layers", group: card, run: show("layers") },
    { id: "team", title: "Cards for a team", group: card, run: show("team"), also: t("csv list people") },

    { id: "turn", title: "Turn the card over", group: mat, keys: "f", run: () => turn(side === "front" ? "back" : "front") },
    { id: "whole", title: "Show the whole card", group: mat, keys: "0", run: showAll },
    { id: "closer", title: "Zoom in", group: mat, keys: "plus", run: () => zoomStep(shown, true) },
    { id: "further", title: "Zoom out", group: mat, keys: "-", run: () => zoomStep(shown, false) },
    { id: "guides", title: "Show or hide the guides", group: mat, run: () => setPrefs({ showBleed: !readPrefs().showBleed, showSafe: !readPrefs().showBleed }), also: t("bleed safe margin") },
    { id: "next", title: "Choose the next part", group: mat, keys: "n", run: () => pickNext(false) },
    { id: "previous", title: "Choose the part before", group: mat, keys: "shift+n", run: () => pickNext(true) },
    { id: "all", title: "Choose everything on this side", group: mat, keys: "mod+a", whileWriting: false, run: pickAll },
    { id: "nothing", title: "Choose nothing", group: mat, keys: "esc" },
    { id: "paste", title: "Paste", group: mat, keys: "mod+v" },

    { id: "write", title: "Write in the chosen text", group: part, keys: "enter", when: Boolean(text), run: () => write(text) },
    { id: "move", title: "Move by 1 pt", group: part, keys: ["left", "right", "up", "down"] },
    { id: "far", title: "Move by 10 pt", group: part, keys: ["shift+left", "shift+right"] },
    { id: "little", title: "Move by a quarter of a point", group: part, keys: ["alt+left", "alt+right"] },
    { id: "copy", title: "Copy", group: part, keys: "mod+c" },
    { id: "cut", title: "Cut", group: part, keys: "mod+x" },
    { id: "duplicate", title: "Duplicate", group: part, keys: "mod+d", whileWriting: false, when: some, run: duplicate },
    { id: "delete", title: "Delete", group: part, keys: ["delete", "backspace"], when: some, run: () => (pickedElements().every((el) => el.locked) ? sayLocked() : remove()) },
    { id: "forward", title: "Bring forward", group: part, keys: ["mod+up", "]"], whileWriting: false, when: some, run: order("forward") },
    { id: "backward", title: "Send backward", group: part, keys: ["mod+down", "["], whileWriting: false, when: some, run: order("backward") },
    { id: "front", title: "Bring to front", group: part, keys: "mod+shift+up", whileWriting: false, when: some, run: order("front") },
    { id: "back", title: "Send to back", group: part, keys: "mod+shift+down", whileWriting: false, when: some, run: order("back") },
  ]);
  return null;
}

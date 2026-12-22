"use client";
import { CopyPlus, FileDown, FileInput, Plus, Trash2 } from "lucide-react";
import { type MouseEvent, useCallback, useEffect, useMemo, useState } from "react";
import { plural, region, t } from "@/i18n";
import { displayDesign } from "@/lib/card/presentation";
import { sizeLabel } from "@/lib/card/sizes";
import { hearCards } from "@/lib/card/storage";
import type { Design } from "@/lib/card/types";
import { Dialog } from "@/ui/dialog";
import { Mini } from "@/ui/mini";
import { TextField } from "@/ui/field";
import { useLocale } from "@/use-locale";
import { flush, listDesigns } from "./keeping";
import { deleteCard, duplicateCard, hearShelf, newCard, openCard, saveAllCards, saveCardFile } from "./shelf";
import { put, useDesk } from "./store";
import { useView } from "./view";

const steps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["minute", 60_000],
  ["hour", 3_600_000],
  ["day", 86_400_000],
];
/** "3 hours ago", and the date once it is longer than a week. */
function ago(at: number, now: number): string {
  const past = Math.max(0, now - at);
  if (past < 60_000) return t("just now");
  if (past > 7 * 86_400_000) return new Intl.DateTimeFormat(region(), { dateStyle: "medium" }).format(at);
  const [unit, size] = steps.findLast(([, size]) => past >= size)!;
  return new Intl.RelativeTimeFormat(region(), { numeric: "auto" }).format(-Math.floor(past / size), unit);
}

/** A second click right after the first is a slip. Another card may lie in that place by then. */
const once = (work: () => unknown) => (event: MouseEvent) => void (event.detail < 2 && work());

/** Every card that is kept in this browser. */
export function Cards({ onFile }: { onFile: () => void }) {
  const lang = useLocale();
  const { design, measure, unit } = useView();
  const touched = useDesk((s) => s.touched);
  const refused = useDesk((s) => s.saved.refused);
  const [kept, setKept] = useState<{ cards: Design[]; now: number } | null>(null);
  const [wanted, setWanted] = useState("");
  const read = useCallback(async () => {
    await flush();
    const cards = await listDesigns();
    setKept({ cards, now: Date.now() });
  }, []);
  useEffect(() => {
    let timer = setTimeout(() => void read(), 0);
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void read(), 60);
    };
    const silence = [hearCards(again), hearShelf(again)];
    return () => {
      clearTimeout(timer);
      for (const stop of silence) stop();
    };
  }, [read]);

  // The card on the mat is part of the list even before it was written for the first time.
  const cards = useMemo(() => {
    const list = kept?.cards ?? [];
    const here = list.find(({ id }) => id === design.id);
    return [{ ...design, updatedAt: here?.updatedAt ?? 0 }, ...list.filter(({ id }) => id !== design.id)].map((card) => displayDesign(card, lang));
  }, [kept, design, lang]);
  const words = wanted.trim().toLowerCase();
  const found = words ? cards.filter((card) => [card.name, ...Object.values(card.details)].join(" ").toLowerCase().includes(words)) : cards;
  return (
    <Dialog
      title="My cards"
      className="cards"
      onClose={() => put({ window: null })}
      foot={
        <>
          {cards.length > 1 && (
            <button type="button" className="plain" onClick={once(saveAllCards)}>
              <FileDown size={18} aria-hidden="true" />
              Save all as one file
            </button>
          )}
          <button type="button" className="plain" onClick={onFile}>
            <FileInput size={18} aria-hidden="true" />
            Open a card file
          </button>
          <button type="button" className="btn" onClick={once(newCard)}>
            <Plus size={19} aria-hidden="true" />
            New card
          </button>
        </>
      }
    >
      <div className="cards-head">
        <p role="status">
          {refused
            ? t("This browser does not store anything here. Save your cards as files before you close the page.")
            : kept
              ? plural(kept.cards.length, "{count} card is kept in this browser, and nowhere else.", "{count} cards are kept in this browser, and nowhere else.")
              : t("Looking for your cards…")}
        </p>
        {cards.length > 8 && <TextField label="Find a card" type="search" value={wanted} onChange={setWanted} />}
      </div>
      <ul className="cards-list">
        {found.map((card) => {
          const open = card.id === design.id;
          const source = open ? design : (kept?.cards.find(({ id }) => id === card.id) ?? card);
          return (
            <li key={card.id} data-open={open || undefined}>
              <button type="button" className="cards-card" aria-label={open ? t("{name}, on the mat now", { name: card.name }) : t("Open {name}", { name: card.name })} onClick={() => void openCard(card.id)}>
                <span data-user-content="">
                  <Mini design={card} side="front" measure={measure} />
                </span>
              </button>
              <div className="cards-words">
                <b data-user-content="" dir="auto">
                  {card.name}
                </b>
                <small>
                  <span data-user-content="">{sizeLabel(card.width, card.height, unit)}</span>
                  <span data-user-content="">{open && !touched ? t("Not changed yet") : card.updatedAt && kept ? ago(card.updatedAt, kept.now) : ""}</span>
                </small>
                {card.team && card.team.people.length > 0 && <small>{plural(card.team.people.length, "{count} person on the list", "{count} people on the list")}</small>}
              </div>
              <div className="cards-tools">
                <button type="button" className="sign" aria-label={t("Duplicate {name}", { name: card.name })} title={t("Duplicate")} onClick={once(() => duplicateCard(source))}>
                  <CopyPlus size={18} aria-hidden="true" />
                </button>
                <button type="button" className="sign" aria-label={t("Save {name} as a file", { name: card.name })} title={t("Save as a file")} onClick={once(() => saveCardFile(source))}>
                  <FileDown size={18} aria-hidden="true" />
                </button>
                <button type="button" className="sign" aria-label={t("Delete {name}", { name: card.name })} title={open && !touched ? t("There is nothing to delete yet") : t("Delete")} disabled={open && !touched} onClick={once(() => deleteCard(source))}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {!found.length && <p>No card matches that.</p>}
    </Dialog>
  );
}

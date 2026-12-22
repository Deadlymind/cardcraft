"use client";
import { plural, t } from "@/i18n";
import { save, toast } from "@/kit";
import { parseCards, serializeCards, serializeDesign } from "@/lib/card/ops";
import { readDesign } from "@/lib/card/storage";
import { createDesign } from "@/lib/card/templates";
import { uid, type Design } from "@/lib/card/types";
import { fileStem } from "@/lib/card/vcard";
import { deleteDesigns, flush, layDown, listDesigns, saveDesigns } from "./keeping";
import { desk, put, theCard } from "./store";

/** What can be done with whole cards. The one on the mat is always written before another takes its place. */

const listeners = new Set<() => void>();
/** Hears when cards come or go in this tab. */
export const hearShelf = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const changed = (): void => {
  for (const listener of listeners) listener();
};

/** Writes the card on the mat, and says which one it was if it is worth coming back to. */
async function leaveCard(): Promise<string | null> {
  await flush();
  return desk().touched ? theCard().id : null;
}
const wayBack = (id: string | null) => (id ? { label: t("Back to the last card"), onClick: () => void openCard(id) } : undefined);

export async function openCard(id: string): Promise<void> {
  if (id !== theCard().id) {
    await flush();
    const card = await readDesign(id);
    if (!card) {
      toast.error(t("That card is gone"), { id: "card", description: t("It was deleted in another tab.") });
      return;
    }
    layDown(card, true);
  }
  put({ window: null });
}

export async function newCard(): Promise<void> {
  const before = await leaveCard();
  layDown(createDesign("engraved"), false);
  put({ window: null, panel: "templates", props: false, folded: false });
  toast(t("New card created"), { id: "card", description: t("Choose a template, or begin with your details."), action: wayBack(before) });
}

export const copyOf = (card: Design): Design => ({
  ...card,
  id: uid("d"),
  name: `${card.name} copy`.slice(0, 80),
  // The word for it follows the language of the page.
  sampleCopy: { base: card.sampleCopy?.base ?? card.name, count: Math.min(80, (card.sampleCopy?.count ?? 0) + 1) },
  updatedAt: Date.now(),
});

const failed = () => toast.error(t("This browser does not keep the card"), { id: "card", description: t("Its storage is full or switched off. Save the card as a file from My cards.") });

/** A second card with the same contents. It lies on the mat afterwards. */
export async function duplicateCard(card: Design): Promise<void> {
  const before = await leaveCard();
  const copy = copyOf(card.id === theCard().id ? theCard() : card);
  await saveDesigns([copy]).catch(failed);
  changed();
  layDown(copy, true);
  put({ window: null });
  toast(t("Card duplicated"), { id: "card", description: t("The copy lies on the mat."), action: wayBack(before) });
}

export async function deleteCard(card: Design): Promise<void> {
  const open = card.id === theCard().id;
  await flush();
  const gone = open ? theCard() : card;
  if (open) {
    // Another card has to lie there before this one goes, or it would be written again.
    const next = (await listDesigns()).find(({ id }) => id !== card.id);
    layDown(next ?? createDesign("engraved"), Boolean(next));
  }
  try {
    await deleteDesigns([card.id]);
  } catch {
    toast.error(t("The card could not be deleted"), { id: "card", description: t("The storage of the browser did not answer.") });
    return;
  }
  changed();
  toast(t("Card deleted"), {
    id: "card",
    duration: 12_000,
    action: {
      label: t("Undo"),
      onClick: () =>
        void saveDesigns([gone])
          .catch(failed)
          .then(async () => {
            changed();
            if (!open) return;
            await flush();
            layDown(gone, true);
          }),
    },
  });
}

const without = (card: Design): string => serializeDesign({ ...card, updatedAt: 0 });

/** Opens the cards of a file. One that is here already is not laid beside itself. */
export async function openFile(file: File): Promise<void> {
  const cards = file.size > 400_000_000 ? [] : parseCards(await file.text().catch(() => ""));
  if (!cards.length) {
    toast.error(t("That is not a CardCraft card file"), { id: "card", description: file.name });
    return;
  }
  const before = await leaveCard();
  const fresh: Design[] = [];
  const all: Design[] = [];
  for (const card of cards) {
    const known = await readDesign(card.id);
    if (known && without(known) === without(card)) all.push(known);
    else {
      const taken = { ...card, id: known ? uid("d") : card.id, updatedAt: Date.now() - all.length };
      fresh.push(taken);
      all.push(taken);
    }
  }
  if (fresh.length) await saveDesigns(fresh).catch(failed);
  const [first] = all;
  layDown(first, true);
  put({ window: null });
  toast.success(all.length > 1 ? plural(all.length, "{count} card opened", "{count} cards opened") : t("Imported “{name}”", { name: first.name }), {
    id: "card",
    description: all.length > 1 ? t("The first one lies on the mat. The others are under My cards.") : fresh.length ? undefined : t("It was among your cards already."),
    action: before === first.id ? undefined : wayBack(before),
  });
}

const json = (text: string): Blob => new Blob([text], { type: "application/json" });
export const saveCardFile = (card: Design): void => save(json(serializeDesign(card)), `${fileStem(card.name, t("Card"))}.cardcraft.json`);
export async function saveAllCards(): Promise<void> {
  await flush();
  save(json(serializeCards(await listDesigns())), `${fileStem(t("My cards"))}-${new Date().toISOString().slice(0, 10)}.cardcraft.json`);
}

"use client";
import { plural, t } from "@/i18n";
import { type How, toast } from "@/kit";
import { newImage } from "@/lib/card/factory";
import { readContacts } from "@/lib/card/contacts";
import { fileToImage, IMAGE_TYPES, type LoadedImage } from "@/lib/card/image";
import { addElements, patchElements, withSide } from "@/lib/card/ops";
import { cardError } from "@/lib/card/presentation";
import { decodeText } from "@/lib/card/table";
import type { Measure } from "@/lib/card/text";
import type { CardElement, ImageElement } from "@/lib/card/types";
import { freePlace } from "./gestures";
import { whenOpen } from "./keeping";
import { openFile } from "./shelf";
import { add, desk, edit, pickedElements, theirCard, undo } from "./store";
import { takeContacts, takeList } from "./team";

/** What somebody wants to do with the file they are about to choose. */
export type Purpose = "add" | "replace" | "ground" | "list" | "contact" | "card" | "any";

const LISTS = ".csv,.tsv,.txt,text/csv,text/tab-separated-values";
const CONTACTS = ".vcf,text/vcard,text/x-vcard";
const CARDS = ".json,application/json";
export const EVERYTHING = [IMAGE_TYPES, LISTS, CONTACTS, CARDS].join(",");
export const TAKES: Record<Purpose, string> = { add: IMAGE_TYPES, replace: IMAGE_TYPES, ground: IMAGE_TYPES, list: `${LISTS},${CONTACTS}`, contact: CONTACTS, card: CARDS, any: EVERYTHING };
/** Purposes that take more than one file at once. A phone writes a file for each contact. */
export const SEVERAL: readonly Purpose[] = ["add", "list", "contact", "any"];
const MOST_PICTURES = 20;

const isList = ({ name, type }: File) => /\.(csv|tsv|txt)$/i.test(name) || /^text\/(csv|tab-separated-values|plain)$/.test(type);
const isContact = ({ name, type }: File) => /\.vcf$/i.test(name) || /^text\/(x-)?vcard$/.test(type);
const isCard = ({ name, type }: File) => /\.json$/i.test(name) || type === "application/json";

async function load(file: File): Promise<LoadedImage | null> {
  // A photo from a good camera takes a moment.
  const slow = setTimeout(() => toast(t("Opening the picture…"), { id: "opening", description: file.name, duration: Infinity }), 500);
  try {
    return await fileToImage(file);
  } catch (error) {
    toast.error(cardError(error, "Could not open that image"), { id: `picture-${file.name}`, description: file.name });
    return null;
  } finally {
    clearTimeout(slow);
    toast.dismiss("opening");
  }
}

/** Puts pictures on the side that is on show, one beside the other. Together they are one step to undo. */
async function addPictures(files: readonly File[], how: How, measure: Measure | null): Promise<void> {
  const { side } = desk();
  const made: CardElement[] = [];
  let card = theirCard();
  for (const file of files.slice(0, MOST_PICTURES)) {
    const image = await load(file);
    if (!image) continue;
    const el = freePlace(newImage(card, image), { design: card, side, measure });
    made.push(el);
    card = addElements(card, side, [el]);
  }
  if (!made.length) return;
  add(made);
  const left = files.length - MOST_PICTURES;
  if (how === "picked" && left <= 0) return;
  toast.success(plural(made.length, "{count} picture is on the card", "{count} pictures are on the card"), {
    id: "picture",
    description: left > 0 ? plural(left, "{count} more was left out: {most} fit at once.", "{count} more were left out: {most} fit at once.", { most: MOST_PICTURES }) : made.length === 1 ? files[0].name : undefined,
    action: { label: t("Undo"), onClick: undo },
  });
}

/** Another picture in the same frame. */
async function replacePicture(file: File, side: "front" | "back", id: string): Promise<void> {
  const image = await load(file);
  if (image) edit((design) => patchElements(design, side, [id], () => ({ ...image }) as Partial<ImageElement>));
}

async function groundPicture(file: File, side: "front" | "back"): Promise<void> {
  const image = await load(file);
  if (!image) return;
  edit((design) =>
    withSide(design, side, (s) => {
      const { tint, tintOpacity } = s.background.type === "image" ? s.background : { tint: "#000000", tintOpacity: 0 };
      return { ...s, background: { type: "image", ...image, tint, tintOpacity } };
    }),
  );
}

const wordsOf = async (file: File): Promise<string> => decodeText(new Uint8Array(await file.arrayBuffer()));

/** The first table becomes the list. More than one would each replace the one before. */
async function openLists(files: readonly File[]): Promise<void> {
  const [file] = files;
  if (!file) return;
  takeList(await wordsOf(file), file.name);
  if (files.length > 1) toast(t("Only {name} was used", { name: file.name }), { id: "lists", description: t("A card has one list of people.") });
}

/** All contacts of all files together. */
async function openContacts(files: readonly File[], asList: boolean): Promise<void> {
  if (!files.length) return;
  const found = (await Promise.all(files.map(wordsOf))).flatMap(readContacts);
  takeContacts(found, files.length > 1 ? plural(files.length, "{count} file", "{count} files") : files[0].name, asList);
}

/** Files that were chosen for something. */
export async function takeFor(purpose: Purpose, files: File[], measure: Measure | null): Promise<void> {
  const [file] = files;
  if (!file) return;
  const { side } = desk();
  const chosen = pickedElements().find((el) => el.type === "image");
  if (purpose === "any") return takeAny(files, "picked", measure);
  if (purpose === "contact") return openContacts(files, false);
  if (purpose === "list") return files.some(isContact) ? openContacts(files.filter(isContact), true) : openLists(files);
  if (purpose === "card") return openFile(file);
  if (purpose === "ground") return groundPicture(file, side);
  if (purpose === "replace" && chosen) return replacePicture(file, side, chosen.id);
  return addPictures(files, "picked", measure);
}

/** Files that were dropped, pasted, or sent by another app: what they are says what happens. */
export async function takeAny(files: File[], how: How, measure: Measure | null): Promise<void> {
  await whenOpen();
  const cards = files.filter(isCard);
  const contacts = files.filter((file) => !isCard(file) && isContact(file));
  const lists = files.filter((file) => !isCard(file) && !isContact(file) && isList(file));
  const pictures = files.filter((file) => !isCard(file) && !isContact(file) && !isList(file));
  for (const file of cards) await openFile(file);
  await openContacts(contacts, false);
  await openLists(lists);
  if (pictures.length) await addPictures(pictures, how, measure);
}

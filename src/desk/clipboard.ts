"use client";
import { t } from "@/i18n";
import { isWriting, toast } from "@/kit";
import { newText } from "@/lib/card/factory";
import { cleanElements, cloneElements, elementName } from "@/lib/card/ops";
import { type Measure, resolveText } from "@/lib/card/text";
import type { CardElement, TextElement } from "@/lib/card/types";
import { add, addNew, desk, pickedElements, remove, theCard, theirCard, undo } from "./store";

/**
 * Copy, cut and paste with the real clipboard: parts go from card to card and from tab to tab, words go to
 * other programs, and words from there become a text on the card. Pictures are taken by the intake.
 */
const KIND = "application/x-cardcraft";

const mine = (event: ClipboardEvent): boolean => !event.defaultPrevented && !isWriting(event.target) && !document.querySelector("dialog:modal");

/** Copies lie beside what they were copied from, and never exactly on another part. */
export function beside(parts: CardElement[], there: readonly CardElement[]): CardElement[] {
  const taken = (by: number) => parts.some((part) => there.some((el) => el.type === part.type && Math.abs(el.x - part.x - by) < 0.5 && Math.abs(el.y - part.y - by) < 0.5));
  let by = 0;
  while (by < 120 && taken(by)) by += 6;
  return cloneElements(parts, by);
}

export function copyParts(event: ClipboardEvent): boolean {
  const parts = pickedElements();
  if (!event.clipboardData || !parts.length || !mine(event) || getSelection()?.isCollapsed === false) return false;
  const { details } = theirCard();
  event.preventDefault();
  event.clipboardData.setData(KIND, JSON.stringify(parts));
  event.clipboardData.setData("text/plain", parts.map((el) => (el.type === "text" ? resolveText(el, details) : elementName(el, details))).join("\n"));
  return true;
}

export function cutParts(event: ClipboardEvent): void {
  if (copyParts(event)) remove();
}

export function pasteParts(event: ClipboardEvent, measure: Measure | null): void {
  if (!event.clipboardData || !mine(event)) return;
  const own = event.clipboardData.getData(KIND);
  if (own) {
    let parts: CardElement[] = [];
    try {
      parts = cleanElements(JSON.parse(own));
    } catch {
      // Something else calls itself the same. It is left alone.
    }
    if (!parts.length) return;
    event.preventDefault();
    add(beside(parts, theCard()[desk().side].elements));
    return;
  }
  const words = event.clipboardData.getData("text/plain").trim();
  if (!words || event.clipboardData.files.length) return;
  event.preventDefault();
  addNew((design, side) => ({ ...(newText(design, side, "body") as TextElement), text: words.slice(0, 2000), sampleText: undefined }), measure);
  toast(t("The words from the clipboard are on the card"), { id: "paste", action: { label: t("Undo"), onClick: undo } });
}

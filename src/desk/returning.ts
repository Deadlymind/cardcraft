import { CLASSIC, PLACE } from "@/lib/card/places";

const own = `localStorage.getItem("${PLACE.current}")||localStorage.getItem("${CLASSIC.current}")`;
/**
 * Every visitor gets the same page from the server, with a sample on the mat. For somebody whose own card is
 * about to appear, the sample would be a flash of something foreign. These few lines run before the first paint
 * and leave a mark, and desk.css shows an empty card until the right one is there.
 */
export const MARK_VISITOR = `try{if(${own}||/[?&](template|card|receive|shared)\\b/.test(location.search))document.documentElement.dataset.card="mine"}catch{}`;

/** The same when the editor opens from another page of the site, where no page is loaded. */
export function markVisitor(): void {
  try {
    if (localStorage.getItem(PLACE.current) || localStorage.getItem(CLASSIC.current) || /[?&](template|card|receive|shared)\b/.test(location.search)) document.documentElement.dataset.card = "mine";
  } catch {
    // The sample is fine.
  }
}

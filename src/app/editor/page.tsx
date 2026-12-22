import type { Viewport } from "next";
import { Desk } from "@/desk/desk";
import { MARK_VISITOR } from "@/desk/returning";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/editor/", "Editor", "Design a business card on a mat with real rulers: templates, a print check, cards for a team, and a PDF that is ready for the printer.");
// The keyboard of a phone makes the page smaller instead of covering the lower half, so the card stays in sight.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: MARK_VISITOR }} />
      <Desk />
    </>
  );
}

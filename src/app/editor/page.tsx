import { Desk } from "@/desk/desk";
import { pageMetadata } from "@/site/product";

export const metadata = pageMetadata("/editor/", "Editor", "Design a business card on a mat with real rulers: templates, a print check, cards for a team, and a PDF that is ready for the printer.");
export default function Page() {
  return <Desk />;
}

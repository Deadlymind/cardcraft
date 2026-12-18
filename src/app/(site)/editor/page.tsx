import type { Metadata } from "next";
import { Suspense } from "react";
import { Editor } from "@/components/editor/editor";

export const metadata: Metadata = {
  title: "Business card editor",
  description:
    "Design the front and back of a business card on a canvas with bleed and safe-margin guides, then export a print-ready PDF, a print sheet, 300 DPI PNGs or a vCard.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <Suspense>
      <Editor />
    </Suspense>
  );
}

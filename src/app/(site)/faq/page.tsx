import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers about CardCraft, the free in-browser business card maker: privacy, card sizes, bleed and crop marks, print-ready PDF, printing at home, QR codes, fonts and saving designs.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <p className="text-sm font-medium text-brand">FAQ</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Frequently asked questions</h1>
      <p className="mt-4 text-lg text-muted-foreground">What to know about designing, exporting and printing a business card with CardCraft.</p>
      <Accordion type="single" collapsible defaultValue="item-0" className="mt-10 rounded-2xl border bg-card px-5">
        {faqs.map((f, i) => (
          <AccordionItem key={f.q} value={`item-${i}`}>
            <AccordionTrigger className="text-base">{f.q}</AccordionTrigger>
            <AccordionContent className="text-[15px] leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="mt-12 flex flex-col items-start gap-3 rounded-2xl border bg-muted/40 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-medium">Ready to try it?</div>
          <div className="text-sm text-muted-foreground">Pick a template and have a print-ready card in a few minutes.</div>
        </div>
        <Button asChild>
          <Link href="/editor/">
            Open the editor <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

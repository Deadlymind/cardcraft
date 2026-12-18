import Link from "next/link";
import {
  ArrowRight,
  Contact,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Magnet,
  Palette,
  QrCode,
  Ruler,
  Save,
  ShieldCheck,
  Type,
  type LucideIcon,
} from "lucide-react";
import { CardSvg } from "@/components/card/card-svg";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { TEMPLATES, templateDesign } from "@/lib/card/templates";
import { siteConfig } from "@/lib/site";

const features: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: LayoutTemplate, title: "Eight original templates", body: "Minimal, bold, classic, creative, corporate, dark, photo and vertical, each with a front and a back." },
  { icon: Contact, title: "Fill in once", body: "Type your details in a form and they flow into linked text on both sides, the QR code and the contact file." },
  { icon: Magnet, title: "A real canvas editor", body: "Drag, resize and rotate with snapping and alignment guides. Undo, redo, duplicate, lock and nudge with the arrow keys." },
  { icon: Type, title: "Twelve bundled fonts", body: "Sans, serif, display, mono and script families with size, weight, colour, letter spacing and alignment controls." },
  { icon: QrCode, title: "QR code that saves you", body: "A vCard or link QR code generated on your device, with colour, size and error-correction controls." },
  { icon: Ruler, title: "Print sizes and guides", body: "US, European, ISO and square cards or any custom size, with bleed and safe-margin guides in the editor." },
  { icon: FileText, title: "Print-ready PDF", body: "Exact physical size, optional bleed and crop marks, front and back as two pages, live text in embedded fonts." },
  { icon: Grid2x2, title: "Print sheets", body: "Ten cards on A4 or US Letter with cut marks, and the backs on a second page for double-sided printing." },
  { icon: ImageIcon, title: "300 DPI images", body: "PNG front and back at 150, 300 or 600 DPI, with the resolution written into the file." },
  { icon: Palette, title: "Brand colour swap", body: "Recolour a whole template in one step. Tints and shades follow; neutrals stay put." },
  { icon: Layers, title: "Layers, shapes and images", body: "Add text, shapes, lines, icons, a logo or a photo, and set a colour, gradient or picture as the background." },
  { icon: Save, title: "Saved in your browser", body: "Cards save automatically on your device. Keep several, and move them between devices as JSON files." },
];

const steps = [
  { n: "1", title: "Pick a template", body: "Choose one of eight starting points, or strip one back and build your own layout." },
  { n: "2", title: "Make it yours", body: "Enter your details, swap the brand colour, add a logo and adjust anything on the canvas." },
  { n: "3", title: "Export and print", body: "Download a print-ready PDF for a print shop, or a sheet of ten to print and cut yourself." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern browser with JavaScript",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

function TemplateCard({ id, side, className }: { id: string; side: "front" | "back"; className?: string }) {
  return <CardSvg design={templateDesign(id)} side={side} aria-hidden="true" className={`rounded-[3px] shadow-card ${className ?? ""}`} />;
}

/** Crop marks drawn around a box, like the ones in the exported PDF. */
function CropMarks() {
  const corner = "absolute size-4 border-foreground/40";
  return (
    <>
      <span className={`${corner} -top-6 -left-px border-l`} />
      <span className={`${corner} -top-px -left-6 border-t`} />
      <span className={`${corner} -top-6 -right-px border-r`} />
      <span className={`${corner} -top-px -right-6 border-t`} />
      <span className={`${corner} -bottom-6 -left-px border-l`} />
      <span className={`${corner} -bottom-px -left-6 border-b`} />
      <span className={`${corner} -right-px -bottom-6 border-r`} />
      <span className={`${corner} -right-6 -bottom-px border-b`} />
    </>
  );
}

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section className="relative overflow-hidden border-b border-border/60">
        <div className="absolute inset-0 bg-cutting-mat mask-[radial-gradient(ellipse_at_70%_40%,black,transparent_75%)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand-soft/60 px-3 py-1 text-xs font-medium text-brand">
              <ShieldCheck className="size-3.5" /> Free · No sign-up · Nothing is uploaded
            </p>
            <h1 className="mt-5 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
              Business cards, ready for the <span className="text-brand italic">print shop</span>.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground text-pretty">
              Start from a template, edit the front and back on a canvas with bleed and safe-margin guides, add a QR code that saves your contact, and export a PDF at the exact
              physical size. It all runs in your browser.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90">
                <Link href="/editor/">
                  Start designing <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/#templates">Browse templates</Link>
              </Button>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-border/60 pt-6 text-sm">
              <div>
                <dt className="text-muted-foreground">Sizes</dt>
                <dd className="mt-0.5 font-medium">US, EU, ISO, square, custom</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Exports</dt>
                <dd className="mt-0.5 font-medium">PDF, print sheet, PNG, vCard</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Cost</dt>
                <dd className="mt-0.5 font-medium">Free, no watermark</dd>
              </div>
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-md py-8" aria-hidden="true">
            <div className="relative ml-auto w-[78%] rotate-[5deg]">
              <TemplateCard id="bold" side="front" className="w-full" />
            </div>
            <div className="relative z-10 -mt-[26%] w-[82%] -rotate-[4deg]">
              <CropMarks />
              <TemplateCard id="minimal" side="front" className="w-full" />
            </div>
            <div className="relative z-20 -mt-[14%] ml-auto w-[70%] rotate-[2deg]">
              <TemplateCard id="classic" side="back" className="w-full" />
            </div>
          </div>
        </div>
      </section>

      <section id="templates" className="scroll-mt-16 border-b border-border/60 bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-medium text-brand">Templates</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Eight starting points, front and back</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">Every template is original, fully editable and recolours to your brand in one step. The people and companies on them are made up.</p>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TEMPLATES.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/editor/?template=${t.id}`}
                  className="group flex h-full flex-col rounded-2xl border bg-card p-4 outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="relative flex h-40 items-center justify-center rounded-xl bg-pasteboard">
                    {t.vertical ? (
                      <>
                        <TemplateCard id={t.id} side="back" className="h-[78%] translate-x-3 rotate-6" />
                        <TemplateCard id={t.id} side="front" className="relative h-[78%] -translate-x-3 -rotate-3" />
                      </>
                    ) : (
                      <div className="relative w-[72%]">
                        <TemplateCard id={t.id} side="back" className="absolute top-0 left-0 w-full translate-x-[14%] -translate-y-[22%] rotate-3" />
                        <TemplateCard id={t.id} side="front" className="relative w-full -translate-x-[6%] translate-y-[12%] -rotate-2" />
                      </div>
                    )}
                  </div>
                  <h3 className="mt-4 flex items-center justify-between font-sans text-sm font-semibold">
                    {t.name}
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="features" className="scroll-mt-16 border-b border-border/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-medium text-brand">Features</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Everything between a blank card and the printer</h2>
          <div className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <f.icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-sans text-[15px] font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-border/60 bg-muted/30">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-brand">Print-ready means</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">The file your printer asks for</h2>
            <p className="mt-4 text-muted-foreground">
              A card is printed slightly larger than its final size and then cut down. CardCraft shows the three lines that matter while you design, and writes them into the PDF.
            </p>
            <ul className="mt-6 space-y-4 text-sm">
              <li className="flex gap-3">
                <span className="mt-1.5 h-0.5 w-6 shrink-0 border-t-2 border-dashed border-red-500" />
                <span>
                  <strong className="font-semibold">Bleed.</strong> Artwork runs 3 mm past the edge, so an off-centre cut never leaves a white sliver.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-0.5 w-6 shrink-0 bg-sky-500" />
                <span>
                  <strong className="font-semibold">Trim.</strong> The exact card size. Crop marks in the PDF show the cutter where it is.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="mt-1.5 h-0.5 w-6 shrink-0 border-t-2 border-dashed border-green-500" />
                <span>
                  <strong className="font-semibold">Safe margin.</strong> Keep names, numbers and logos inside it and they are never clipped.
                </span>
              </li>
            </ul>
          </div>
          <div className="mx-auto w-full max-w-md" aria-hidden="true">
            <svg viewBox="-40 -40 332 224" className="w-full">
              <rect x="-9" y="-9" width="270" height="162" fill="#2443ff" />
              <rect x="-9" y="-9" width="270" height="162" fill="none" stroke="#ef4444" strokeWidth="1" strokeDasharray="4 3" />
              <rect x="0" y="0" width="252" height="144" fill="none" stroke="#38bdf8" strokeWidth="1" />
              <rect x="9" y="9" width="234" height="126" fill="none" stroke="#4ade80" strokeWidth="1" strokeDasharray="3 3" />
              <rect x="24" y="52" width="120" height="14" rx="2" fill="#ffffff" />
              <rect x="24" y="74" width="70" height="6" rx="2" fill="#ffd60a" />
              <rect x="24" y="112" width="52" height="5" rx="2" fill="#ffffff" opacity="0.8" />
              <path
                d="M0 -14v-12M-14 0h-12M252 -14v-12M266 0h12M0 158v12M-14 144h-12M252 158v12M266 144h12"
                className="stroke-foreground"
                strokeWidth="0.75"
                fill="none"
              />
              <text x="126" y="-22" textAnchor="middle" className="fill-muted-foreground" fontSize="8">
                crop marks
              </text>
            </svg>
          </div>
        </div>
      </section>

      <section className="border-b border-border/60">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="text-sm font-medium text-brand">How it works</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">From template to print in three steps</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <li key={s.n} className="rounded-2xl border bg-card p-6">
                <span className="font-heading text-4xl font-semibold text-brand">{s.n}</span>
                <h3 className="mt-3 font-sans text-base font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-border/60 bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <p className="text-sm font-medium text-brand">Questions</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Good to know</h2>
            <p className="mt-4 text-muted-foreground">Short answers to the things people ask first.</p>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/faq/">
                Read the full FAQ <ArrowRight />
              </Link>
            </Button>
          </div>
          <dl className="space-y-6">
            {faqs.slice(0, 4).map((f) => (
              <div key={f.q} className="rounded-2xl border bg-card p-5">
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-14 text-center text-primary-foreground sm:px-12">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Your next card is a few minutes away</h2>
            <p className="mx-auto mt-3 max-w-xl text-primary-foreground/75">No account, no watermark and no upload. Open the editor and start with your name.</p>
            <Button asChild size="lg" className="mt-8 h-11 bg-brand px-6 text-base text-brand-foreground hover:bg-brand/90">
              <Link href="/editor/">
                Design a card <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

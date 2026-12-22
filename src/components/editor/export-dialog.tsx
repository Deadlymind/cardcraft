"use client";

import { locale, plural, t } from "@/i18n";
import { cardError } from "@/lib/card/presentation";

import { useState } from "react";
import { toast } from "sonner";
import { Contact, Download, FileText, Grid2x2, Image as ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { downloadBlob, downloadText } from "@/lib/card/export/download";
import { buildCardPdf, buildSheetPdf, pdfPageSize, sheetLayout, type SheetOptions } from "@/lib/card/export/pdf";
import { pngSize, renderPng } from "@/lib/card/export/png";
import { PAPERS, formatLength, sizeLabel } from "@/lib/card/sizes";
import type { SideKey } from "@/lib/card/types";
import { buildVCard, fileStem } from "@/lib/card/vcard";
import { Field, Segmented } from "./controls";
import { useDisplayDesign, usePrefs } from "./store";

type Sides = "both" | "front" | "back";
const sideList = (s: Sides): SideKey[] => (s === "both" ? ["front", "back"] : [s]);
const SIDE_OPTIONS = [
  { value: "both" as const, label: "Front and back" },
  { value: "front" as const, label: "Front" },
  { value: "back" as const, label: "Back" },
];

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4 text-sm">
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} className="mt-0.5" />
    </label>
  );
}

function warnMissing({ missing, rasterizedText }: { missing: string[]; rasterizedText: boolean }) {
  if (rasterizedText) toast.message(t("Some text was saved as an image to preserve its appearance. Check the PDF before printing."), { duration: 9000 });
  if (missing.length === 0) return;
  toast.warning(<span translate="no">{t("Some characters are not in the chosen font and may print as empty boxes:")} {missing.slice(0, 12).join(" ")}</span>, { duration: 9000 });
}

export function ExportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const design = useDisplayDesign();
  const { unit } = usePrefs();
  const [busy, setBusy] = useState<string | null>(null);
  const [pdf, setPdf] = useState({ sides: "both" as Sides, bleed: true, marks: true });
  const [sheet, setSheet] = useState<SheetOptions>({ paper: "a4", backs: true, marks: true, gutter: false });
  const [png, setPng] = useState({ sides: "both" as Sides, dpi: 300, bleed: false });
  const stem = fileStem(design.details.name || design.name, locale() === "en" ? "business-card" : t("Untitled card"));
  const cardSuffix = fileStem(t("Card"));
  const sheetSuffix = locale() === "en" ? "sheet" : fileStem(t("Print sheet"));
  const sideSuffix = { front: fileStem(t("Front")), back: fileStem(t("Back")) };

  const run = async (id: string, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    try {
      await job();
    } catch (error) {
      toast.error(cardError(error, "The export failed"));
    } finally {
      setBusy(null);
    }
  };

  const page = pdfPageSize(design, pdf);
  const layout = sheetLayout(design, sheet);
  const pixels = pngSize(design, png);
  const hasBleed = design.bleed > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Export your card</DialogTitle>
          <DialogDescription>Files are generated in your browser and saved straight to your device.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="pdf" className="gap-4">
          <TabsList className="grid h-auto w-full grid-cols-2 group-data-horizontal/tabs:h-auto sm:grid-cols-4">
            <TabsTrigger value="pdf">
              <FileText /> Print PDF
            </TabsTrigger>
            <TabsTrigger value="sheet">
              <Grid2x2 /> Print sheet
            </TabsTrigger>
            <TabsTrigger value="png">
              <ImageIcon /> PNG
            </TabsTrigger>
            <TabsTrigger value="vcf">
              <Contact /> Contact
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pdf" className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              Each side has its own page at the exact card size. The PDF includes embedded fonts, vector shapes and QR codes.
            </p>
            <Field label="Pages">
              <Segmented label="Pages" value={pdf.sides} onChange={(sides) => setPdf({ ...pdf, sides })} options={SIDE_OPTIONS} className="w-full" />
            </Field>
            <Toggle
              label="Include bleed"
              hint={hasBleed ? t("Adds {amount} on every edge so colour runs past the cut.", { amount: formatLength(design.bleed, unit) }) : "This card has no bleed set. Add one in the Card tab."}
              checked={pdf.bleed && hasBleed}
              onChange={(bleed) => setPdf({ ...pdf, bleed })}
            />
            <Toggle label="Crop marks" hint="Fine lines outside the artwork that show where to cut." checked={pdf.marks} onChange={(marks) => setPdf({ ...pdf, marks })} />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground tabular" data-testid="pdf-summary">
              {t("Trim size {trim}. Page size {page} ({points} pt).", {
                trim: sizeLabel(design.width, design.height, unit),
                page: sizeLabel(page.width, page.height, unit),
                points: `${+page.width.toFixed(2)} × ${+page.height.toFixed(2)}`,
              })}
            </p>
            <Button
              disabled={busy !== null}
              onClick={() =>
                run("pdf", async () => {
                  const result = await buildCardPdf(design, { sides: sideList(pdf.sides), bleed: pdf.bleed && hasBleed, marks: pdf.marks });
                  downloadBlob(new Blob([result.bytes as BlobPart], { type: "application/pdf" }), `${stem}-${cardSuffix}.pdf`);
                  toast.success("Print PDF downloaded");
                  warnMissing(result);
                })
              }
            >
              {busy === "pdf" ? <Loader2 className="animate-spin" /> : <Download />} Download PDF
            </Button>
          </TabsContent>

          <TabsContent value="sheet" className="grid gap-4">
            <p className="text-sm text-muted-foreground">Several cards on one page with cut marks, for printing at home or at a copy shop and cutting by hand.</p>
            <Field label="Paper" htmlFor="sheet-paper">
              <Select value={sheet.paper} onValueChange={(paper) => setSheet({ ...sheet, paper: paper as SheetOptions["paper"] })}>
                <SelectTrigger id="sheet-paper" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAPERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Toggle label="Backs on a second page" hint="For double-sided printing. The grid is centred, so backs line up with fronts." checked={sheet.backs} onChange={(backs) => setSheet({ ...sheet, backs })} />
            <Toggle label="Cut marks" checked={sheet.marks} onChange={(marks) => setSheet({ ...sheet, marks })} />
            <Toggle
              label="Bleed gutters between cards"
              hint="Each card keeps its own bleed. Fewer cards fit, but small cutting errors will not show."
              checked={sheet.gutter && hasBleed}
              onChange={(gutter) => setSheet({ ...sheet, gutter })}
            />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground tabular" data-testid="sheet-summary">
              {layout.count > 0
                ? plural(
                    layout.count,
                    '{count} card per sheet ({cols} × {rows}), paper {orientation}. Print at 100% scale, not "fit to page".',
                    '{count} cards per sheet ({cols} × {rows}), paper {orientation}. Print at 100% scale, not "fit to page".',
                    { cols: layout.cols, rows: layout.rows, orientation: t(layout.landscape ? "on its side" : "upright") },
                  )
                : "This card is too large for the chosen paper."}
            </p>
            <Button
              disabled={busy !== null || layout.count === 0}
              onClick={() =>
                run("sheet", async () => {
                  const result = await buildSheetPdf(design, { ...sheet, gutter: sheet.gutter && hasBleed });
                  downloadBlob(new Blob([result.bytes as BlobPart], { type: "application/pdf" }), `${stem}-${sheetSuffix}-${sheet.paper}.pdf`);
                  toast.success(plural(result.layout.count, "Print sheet downloaded ({count} card per page)", "Print sheet downloaded ({count} cards per page)"));
                  warnMissing(result);
                })
              }
            >
              {busy === "sheet" ? <Loader2 className="animate-spin" /> : <Download />} Download print sheet
            </Button>
          </TabsContent>

          <TabsContent value="png" className="grid gap-4">
            <p className="text-sm text-muted-foreground">High-resolution images for online printers that ask for pictures, or for sharing a preview.</p>
            <Field label="Sides">
              <Segmented label="Sides" value={png.sides} onChange={(sides) => setPng({ ...png, sides })} options={SIDE_OPTIONS} className="w-full" />
            </Field>
            <Field label="Resolution" htmlFor="png-dpi">
              <Select value={String(png.dpi)} onValueChange={(dpi) => setPng({ ...png, dpi: Number(dpi) })}>
                <SelectTrigger id="png-dpi" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="150">150 DPI: screen preview</SelectItem>
                  <SelectItem value="300">300 DPI: print standard</SelectItem>
                  <SelectItem value="600">600 DPI: extra sharp</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Toggle label="Include bleed" checked={png.bleed && hasBleed} onChange={(bleed) => setPng({ ...png, bleed })} />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground tabular" data-testid="png-summary">
              {t("{width} × {height} px per side at {dpi} DPI.", { width: pixels.width, height: pixels.height, dpi: png.dpi })}
            </p>
            <Button
              disabled={busy !== null}
              onClick={() =>
                run("png", async () => {
                  const current = design;
                  const sides = sideList(png.sides);
                  for (const side of sides) {
                    const blob = await renderPng(current, side, { dpi: png.dpi, bleed: png.bleed && hasBleed });
                    downloadBlob(blob, `${stem}-${sideSuffix[side]}-${png.dpi}dpi.png`);
                    if (sides.length > 1) await new Promise((r) => setTimeout(r, 350));
                  }
                  toast.success(sides.length > 1 ? "Front and back PNG downloaded" : "PNG downloaded");
                })
              }
            >
              {busy === "png" ? <Loader2 className="animate-spin" /> : <Download />} Download PNG
            </Button>
          </TabsContent>

          <TabsContent value="vcf" className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              A .vcf contact file built from your details. Attach it to an email signature or send it to someone so they can add you to their contacts.
            </p>
            <pre dir="ltr" className="max-h-48 overflow-auto rounded-lg bg-muted/60 p-3 font-mono text-xs whitespace-pre-wrap" data-testid="vcf-preview">
              {buildVCard(design.details)}
            </pre>
            <Button
              onClick={() => {
                downloadText(buildVCard(design.details), `${stem}.vcf`, "text/vcard;charset=utf-8");
                toast.success("Contact file downloaded");
              }}
            >
              <Download /> Download .vcf
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

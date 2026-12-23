"use client";
import { type KeyboardEvent, type PointerEvent, useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { CardSvg } from "@/lib/card/card-svg";
import { cutLines, sheetLayout } from "@/lib/card/export/sheet";
import { cardError } from "@/lib/card/presentation";
import { TEMPLATES } from "@/lib/card/templates";
import type { Design } from "@/lib/card/types";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import { useVisitor, visitorDesign } from "./visitor";
import "@/ui/controls.css";
import "./sheet.css";

const MARK = 9;
const GAP = 3;

/** The sheet of cards as it leaves the printer, from the same numbers as the PDF. */
export function Sheet() {
  const lang = useLocale();
  const visitor = useVisitor();
  const measure = useMeasure();
  const [team, setTeam] = useState(false);
  const [gutter, setGutter] = useState(false);
  const [safe, setSafe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [eye, setEye] = useState({ x: 0.5, y: 0.229 });
  const paper = useRef<HTMLDivElement>(null);
  const art = useId().replace(/[^a-zA-Z0-9]/g, "");

  // The words on an empty card are in the language of the page, so a new language draws all of them anew.
  const { design } = useDeferredValue(useMemo(() => ({ lang, design: visitorDesign(visitor) }), [visitor, lang]));
  const cards = useMemo<Design[]>(() => {
    if (!team) return [design];
    // The visitor, and nine colleagues from the templates.
    return [design, ...TEMPLATES.slice(1, 10).map(({ details }) => ({ ...design, details: { ...design.details, name: details.name, title: t(details.title), email: details.email, phone: details.phone } }))];
  }, [design, team]);
  const layout = sheetLayout(design, { paper: "a4", gutter });
  const { xs, ys } = cutLines(layout);
  // The paper leaves the printer upright. A layout that needs it sideways lies sideways on it.
  const { pageWidth, pageHeight, landscape } = layout;
  const [wide, high] = landscape ? [pageHeight, pageWidth] : [pageWidth, pageHeight];
  const [left, right] = [layout.originX, layout.originX + layout.cols * layout.cellWidth];
  const [top, bottom] = [layout.originY, layout.originY + layout.rows * layout.cellHeight];

  const place = (x: number, y: number) => setEye({ x: Math.min(0.97, Math.max(0.03, x)), y: Math.min(0.97, Math.max(0.03, y)) });
  const follow = (event: PointerEvent<HTMLElement>) => {
    const box = paper.current?.getBoundingClientRect();
    if (box) place((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  };
  const step = (event: KeyboardEvent) => {
    const by = event.shiftKey ? 0.05 : 0.012;
    const way = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[event.key];
    if (!way) return;
    event.preventDefault();
    place(eye.x + way[0], eye.y + way[1]);
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { buildSheetPdf } = await import("@/lib/card/export/sheet");
      const list = cards.map((card) => ({ design: card, copies: team ? 1 : layout.count }));
      const { bytes } = await buildSheetPdf(list, { paper: "a4", backs: true, marks: true, gutter });
      save(new Blob([bytes as BlobPart], { type: "application/pdf" }), fileName(t("Card sheet"), "pdf"));
    } catch (error) {
      toast.error(t("The sheet could not be made"), { description: cardError(error, "Please try again.") });
    } finally {
      setBusy(false);
    }
  };

  // The loupe enlarges four times.
  const span = { w: wide * 0.085, h: wide * 0.085 };
  return (
    <section className="sheet" aria-labelledby="sheet-title">
      <div className="sheet-words">
        <h2 id="sheet-title" aria-live="polite">
          {plural(layout.count, "{count} card on one sheet of A4", "{count} cards on one sheet of A4")}
        </h2>
        <p>This is what leaves your printer: the card you wrote, as often as it fits, with marks for the knife in the margin.</p>
        <div className="sheet-choices">
          <fieldset className="either">
            <legend className="unseen">Who is on the sheet</legend>
            <label>
              <input type="radio" name="who" checked={!team} onChange={() => setTeam(false)} />
              <span>One person</span>
            </label>
            <label>
              <input type="radio" name="who" checked={team} onChange={() => setTeam(true)} />
              <span>A team</span>
            </label>
          </fieldset>
          <label className="switch">
            <input type="checkbox" role="switch" checked={gutter} onChange={(event) => setGutter(event.target.checked)} />
            <span>
              <b>Bleed around every card</b>
              <small>The colour runs on past the cut, so a slip of the knife leaves no white line. One card fewer fits.</small>
            </span>
          </label>
          <label className="switch">
            <input type="checkbox" role="switch" checked={safe} onChange={(event) => setSafe(event.target.checked)} />
            <span>
              <b>Show the safe area</b>
              <small>Words inside the dashed line survive a cut that is 3 mm off.</small>
            </span>
          </label>
        </div>
        <button type="button" className="btn" onClick={(event) => event.detail < 2 && void download()} aria-busy={busy}>
          {busy ? "Making the PDF…" : "Download this sheet"}
        </button>
        <p className="sheet-note">The PDF has a second page with the backs in mirrored order. Print on both sides and turn the paper like the page of a book.</p>
      </div>

      <div className="sheet-table">
        <div
          className="sheet-paper"
          ref={paper}
          onPointerDown={(event) => {
            follow(event);
            if (event.pointerType !== "touch") event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event);
          }}
        >
          <svg viewBox={`0 0 ${wide} ${high}`} role="img" aria-label={t("A sheet of A4 with your cards")} direction="ltr">
            <g id={art} transform={landscape ? `translate(${wide} 0) rotate(90)` : undefined}>
              {Array.from({ length: layout.count }, (_, i) => {
                const x = layout.originX + (i % layout.cols) * layout.cellWidth;
                const y = layout.originY + Math.floor(i / layout.cols) * layout.cellHeight;
                return (
                  <g key={i}>
                    <CardSvg design={cards[i % cards.length]} side="front" measure={measure} bleed={layout.bleed} x={x} y={y} width={layout.cellWidth} height={layout.cellHeight} />
                    {safe && <rect className="sheet-safe" x={x + layout.bleed + design.safe} y={y + layout.bleed + design.safe} width={design.width - design.safe * 2} height={design.height - design.safe * 2} />}
                  </g>
                );
              })}
              <path
                className="sheet-marks"
                d={[
                  ...xs.map((x) => `M${x} ${top - GAP}v${-MARK}M${x} ${bottom + GAP}v${MARK}`),
                  // The numbers of the PDF count from below.
                  ...ys.map((y) => `M${left - GAP} ${pageHeight - y}h${-MARK}M${right + GAP} ${pageHeight - y}h${MARK}`),
                ].join("")}
              />
            </g>
          </svg>
          <button type="button" className="loupe" style={{ left: `${eye.x * 100}%`, top: `${eye.y * 100}%` }} aria-label={t("Loupe. Move it with the arrow keys.")} onKeyDown={step} onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}>
            <svg viewBox={`${eye.x * wide - span.w / 2} ${eye.y * high - span.h / 2} ${span.w} ${span.h}`} aria-hidden="true">
              <rect width={wide} height={high} fill="#ffffff" />
              <use href={`#${art}`} />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

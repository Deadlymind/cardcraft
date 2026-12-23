"use client";
import { ChevronLeft, ChevronRight, CircleCheck, Contact, Copy, Download, FileText, Grid2x2, Image as Picture, Info, TriangleAlert } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { copy, save, SendMenu, toast } from "@/kit";
import { CardSvg } from "@/lib/card/card-svg";
import { runsOff } from "@/lib/card/check";
import { findingText, fixText } from "@/lib/card/check-words";
import { pdfPageSize, plateParts } from "@/lib/card/export/pdf";
import { pngSize } from "@/lib/card/export/png";
import { fillSheets, sheetLayout, turnsAt } from "@/lib/card/export/sheet";
import { cardError } from "@/lib/card/presentation";
import { formatLength, PAPERS, sizeLabel } from "@/lib/card/sizes";
import { personName } from "@/lib/card/team";
import { DEFAULT_LOOK, type SideKey } from "@/lib/card/types";
import { buildVCard } from "@/lib/card/vcard";
import { Dialog } from "@/ui/dialog";
import { Choice, figure, Switch } from "@/ui/field";
import { useLocale } from "@/use-locale";
import { cardsFor, type Format, keepSettings, makeFiles, readSettings, type Settings, sidesOf } from "./exporting";
import { PageView, SheetView } from "./pages";
import { showFinding } from "./props/findings";
import { edit, put, thePerson, useDesk } from "./store";
import { useTeamCheck } from "./team";
import { useView } from "./view";
import "./export.css";

const formats: { value: Format; title: string; text: string; icon: typeof FileText }[] = [
  { value: "pdf", title: "Print-ready PDF", text: "For a print shop. Every side has its own page.", icon: FileText },
  { value: "sheet", title: "Print sheet", text: "For your own printer: many cards on a sheet, with cut marks.", icon: Grid2x2 },
  { value: "png", title: "Pictures", text: "PNG for online printers, websites and messages.", icon: Picture },
  { value: "contact", title: "Contact file", text: "A .vcf that others add to their address book.", icon: Contact },
];
const sideOptions = [
  { value: "both", label: "Front and back" },
  { value: "front", label: "Front" },
  { value: "back", label: "Back" },
] as const;

/** What the print check says about the cards that are about to leave. */
function Ready({ everyone }: { everyone: boolean }) {
  const { design, shown, measure, findings, unit } = useView();
  const team = useTeamCheck(design, measure);
  const real = findings.filter(({ note, kind }) => !note && kind !== "sample").length;
  const sample = findings.find(({ kind }) => kind === "sample");
  const letters = findings.filter(({ kind }) => kind === "typeface" || kind === "device");
  const troubled = everyone && team ? [...team.counts.values()].filter(Boolean).length : 0;
  const waiting = !measure || (everyone && !team?.fresh);
  const bad = !waiting && (everyone ? troubled > 0 : real > 0);
  return (
    <div className="ready">
      <p data-good={(!bad && !waiting) || undefined} role="status">
        {bad ? <TriangleAlert size={20} aria-hidden="true" /> : waiting ? null : <CircleCheck size={20} aria-hidden="true" />}
        <span>
          {waiting
            ? everyone ? t("Looking at every card…") : t("Looking at the card…")
            : !bad
              ? t("The print check found nothing to ask about.")
              : everyone
                ? plural(troubled, "The print check has something to say about {count} card.", "The print check has something to say about {count} cards.")
                : plural(real, "The print check found {count} thing a printer would ask about.", "The print check found {count} things a printer would ask about.")}
        </span>
        {bad && (
          <button type="button" className="words" onClick={() => put(everyone ? { window: null, panel: "team", props: false, folded: false } : { window: null, checking: true, props: true, folded: false })}>
            {everyone ? "Look at the list" : "Look at it first"}
          </button>
        )}
      </p>
      {sample && (
        <p>
          <TriangleAlert size={20} aria-hidden="true" />
          <span data-user-content="">{findingText(sample, shown, unit)}</span>
          <button
            type="button"
            className="words"
            onClick={() => {
              put({ window: null });
              showFinding(sample);
            }}
          >
            Write your details
          </button>
          {sample.fix && (
            <button type="button" className="words" onClick={() => edit(sample.fix!.apply)}>
              {fixText(sample.fix.kind, unit)}
            </button>
          )}
        </p>
      )}
      {everyone
        ? team && team.letters > 0 && (
            <p>
              <Info size={20} aria-hidden="true" />
              <span>{plural(team.letters, "{count} card has letters that its typeface does not have. They are set in the nearest one that has them.", "{count} cards have letters that their typeface does not have. They are set in the nearest one that has them.")}</span>
            </p>
          )
        : letters.map((finding) => (
            <p key={finding.id}>
              <Info size={20} aria-hidden="true" />
              <span data-user-content="">{findingText(finding, shown, unit)}</span>
            </p>
          ))}
    </div>
  );
}

/** Leafs through people or sheets. */
function Pager({ at, count, text, onMove }: { at: number; count: number; text: string; onMove: (at: number) => void }) {
  return (
    <div className="pager">
      <button type="button" className="sign" aria-label="Previous" disabled={at === 0} title={at === 0 ? t("This is the first one") : t("Previous")} onClick={() => onMove(at - 1)}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span role="status" data-user-content="" dir="auto">
        {text}
      </span>
      <button type="button" className="sign" aria-label="Next" disabled={at >= count - 1} title={at >= count - 1 ? t("This is the last one") : t("Next")} onClick={() => onMove(at + 1)}>
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

const Leaf = ({ children, words }: { children: ReactNode; words: string }) => (
  <figure>
    {children}
    <figcaption>{words}</figcaption>
  </figure>
);

export function Export() {
  const lang = useLocale();
  const { design, measure, unit } = useView();
  const personId = useDesk((s) => s.person);
  const people = design.team?.people ?? [];
  const person = people.find(({ id }) => id === personId) ?? null;
  const [settings, setSettings] = useState(readSettings);
  const [at, setAt] = useState(() => Math.max(0, people.findIndex(({ id }) => id === personId)));
  const [work, setWork] = useState<{ done: number; all: number } | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const set = (next: Partial<Settings>) => {
    const all = { ...settings, ...next };
    setSettings(all);
    keepSettings(all);
  };
  const { format } = settings;
  const everyone = settings.everyone && people.length > 0;
  const cards = useMemo(() => cardsFor(design, person, everyone, lang), [design, person, everyone, lang]);
  const many = cards.length > 1;
  const look = design.look ?? DEFAULT_LOOK;
  const bleed = settings.bleed && design.bleed > 0;
  const sides = sidesOf(settings.sides);
  const foiled = (["front", "back"] as const).some((side) => plateParts(design, side).size > 0);
  const plate = settings.plate && foiled;
  const coloured = (["front", "back"] as const).some((side) => design[side].background.type === "color" && design[side].background.color !== "#ffffff");

  // ---------------------------------------------------------------- what comes out
  const page = pdfPageSize(design, { bleed, marks: settings.marks });
  const layout = sheetLayout(design, { paper: settings.paper, gutter: settings.gutter && design.bleed > 0 });
  const copies = many ? cards.map((card) => card.copies) : [layout.count];
  const wanted = copies.reduce((sum, count) => sum + count, 0);
  const sheets = format === "sheet" && layout.count ? fillSheets(copies, layout.count) : [];
  const pixels = pngSize(design, { dpi: settings.dpi, bleed });
  const count = format === "sheet" ? sheets.length : cards.length;
  const now = Math.min(at, Math.max(0, count - 1));
  const card = cards[Math.min(now, cards.length - 1)];
  const plates = plate ? sides.filter((side) => plateParts(card.design, side).size > 0) : [];
  const reason = format !== "sheet" ? "" : layout.count === 0 ? t("This card is too large for the chosen paper.") : wanted === 0 ? t("Nobody on the list has a card on the sheet. The number of cards stands in the Team panel.") : "";
  const zipped = many && (format === "png" || format === "contact" || (format === "pdf" && settings.apart));
  const action = zipped ? "Download ZIP" : format === "pdf" ? "Download PDF" : format === "sheet" ? "Download print sheet" : format === "png" ? "Download PNG" : "Download .vcf";

  const pages = cards.reduce((sum, one) => sum + sides.length + (plate ? sides.filter((side) => plateParts(one.design, side).size > 0).length : 0), 0);
  const summary =
    format === "pdf"
      ? `${plural(pages, "{count} page.", "{count} pages.")} ${t("Trim size {trim}. Page size {page} ({points} pt).", { trim: sizeLabel(design.width, design.height, unit), page: sizeLabel(page.width, page.height, unit), points: `${figure(page.width, 2)} × ${figure(page.height, 2)}` })}`
      : format === "sheet"
        ? reason || [many ? plural(sheets.length, "{count} sheet.", "{count} sheets.") : "", plural(layout.count, '{count} card per sheet ({cols} × {rows}), paper {orientation}. Print at 100% scale, not "fit to page".', '{count} cards per sheet ({cols} × {rows}), paper {orientation}. Print at 100% scale, not "fit to page".', { cols: layout.cols, rows: layout.rows, orientation: t(layout.landscape ? "on its side" : "upright") })].filter(Boolean).join(" ")
        : format === "png"
          ? t("{width} × {height} px per side at {dpi} DPI.", { width: pixels.width, height: pixels.height, dpi: settings.dpi })
          : many
            ? plural(cards.length, "{count} contact file.", "{count} contact files.")
            : t("The same details as on the card.");

  const start = async () => {
    // A second click while the file is made neither stops it nor makes another one.
    if (running.current || reason) return;
    const control = new AbortController();
    running.current = control;
    setWork({ done: 0, all: cards.length });
    try {
      const files = await makeFiles(design, person, { ...settings, everyone }, { signal: control.signal, progress: (done, all) => setWork({ done, all }) });
      for (const [i, file] of files.entries()) {
        // Browsers drop the second of two downloads that begin at once.
        if (i) await new Promise((next) => setTimeout(next, 350));
        save(file, file.name, { quiet: files.length > 1 });
      }
      if (files.length > 1) toast.success(t("Front and back PNG downloaded"), { id: "saved" });
    } catch (error) {
      if (!control.signal.aborted) toast.error(t("The export failed"), { id: "saved", description: cardError(error, "Please try again.") });
    } finally {
      running.current = null;
      setWork(null);
    }
  };

  const nameOf = (one: (typeof cards)[number]) => (one.person && personName(one.person)) || t("Nobody yet");
  const label = (side: SideKey) => t(side === "front" ? "Front" : "Back");
  const upright = design.height > design.width;
  return (
    <Dialog
      title="Export your card"
      className="export"
      onClose={() => put({ window: null })}
      foot={
        <>
          <p className="export-sum" role="status">
            {work ? (
              <>
                <progress value={work.done} max={Math.max(1, work.all)} aria-label={t("Progress")} />
                {many ? t("Card {number} of {count}", { number: Math.min(work.done + 1, work.all), count: work.all }) : t("Making the file…")}
              </>
            ) : (
              summary
            )}
          </p>
          {work && many && (
            <button type="button" className="plain" onClick={() => running.current?.abort()}>
              Stop
            </button>
          )}
          <SendMenu
            className="plain"
            iconSize={18}
            disabled={Boolean(work)}
            idle={reason || undefined}
            like={zipped ? { name: "cards.zip", type: "application/zip" } : format === "png" ? { name: "card.png", type: "image/png" } : format === "contact" ? { name: "card.vcf", type: "text/vcard" } : { name: "card.pdf", type: "application/pdf" }}
            make={() => makeFiles(design, thePerson(), { ...settings, everyone })}
          />
          <button type="button" className="btn" aria-busy={Boolean(work)} aria-disabled={Boolean(work || reason)} title={reason || undefined} onClick={(event) => event.detail < 2 && void start()}>
            <Download size={19} aria-hidden="true" />
            {action}
          </button>
        </>
      }
    >
      <fieldset className="formats">
        <legend className="unseen">What you need</legend>
        {formats.map(({ value, title, text, icon: Sign }) => (
          <label key={value}>
            <input type="radio" name="format" checked={format === value} onChange={() => set({ format: value })} />
            <Sign size={24} aria-hidden="true" />
            <span>
              <b>{title}</b>
              <small>{text}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="export-parts">
        <div className="export-view mat" data-format={format} data-upright={upright || undefined}>
          {format === "contact" ? (
            <pre dir="ltr" tabIndex={0} aria-label={t("What stands in the contact file")} data-user-content="">
              {buildVCard(card.design.details)}
            </pre>
          ) : format === "sheet" ? (
            sheets.length > 0 && (
              <div className="leaves" data-count={settings.backs ? 2 : 1} data-landscape={layout.landscape || undefined}>
                {(settings.backs ? (["front", "back"] as const) : (["front"] as const)).map((side) => (
                  <Leaf key={side} words={label(side)}>
                    <SheetView layout={layout} cards={sheets[now].map((i) => cards[i].design)} side={side} measure={measure} marks={settings.cuts} label={t(side === "front" ? "Print sheet with the fronts" : "Print sheet with the backs")} />
                  </Leaf>
                ))}
              </div>
            )
          ) : (
            <div className="leaves" data-count={sides.length + (format === "pdf" ? plates.length : 0)}>
              {sides.map((side) => (
                <Leaf key={side} words={label(side)}>
                  {format === "pdf" ? (
                    <PageView design={card.design} side={side} measure={measure} options={{ bleed, marks: settings.marks }} label={label(side)} />
                  ) : (
                    <CardSvg className="page" style={{ "--ratio": pixels.width / pixels.height } as CSSProperties} design={card.design} side={side} measure={measure} bleed={bleed ? design.bleed : 0} role="img" aria-label={label(side)} />
                  )}
                </Leaf>
              ))}
              {format === "pdf" &&
                plates.map((side) => (
                  <Leaf key={`plate-${side}`} words={look.finish === "foil" ? t(side === "front" ? "Foil on the front" : "Foil on the back") : t(side === "front" ? "Varnish on the front" : "Varnish on the back")}>
                    <PageView design={card.design} side={side} measure={measure} options={{ bleed, marks: settings.marks }} plate label={label(side)} />
                  </Leaf>
                ))}
            </div>
          )}
          {count > 1 && <Pager at={now} count={count} onMove={setAt} text={format === "sheet" ? t("Sheet {number} of {count}", { number: now + 1, count }) : t("{name}, {number} of {count}", { name: nameOf(card), number: now + 1, count })} />}
        </div>

        <div className="export-set">
          {format !== "contact" && <Ready everyone={everyone} />}
          {people.length > 0 && (
            <Choice
              legend="Whose cards"
              value={everyone ? "all" : "one"}
              onChange={(who) => set({ everyone: who === "all" })}
              options={[
                { value: "all", label: plural(people.length, "All {count} on the list", "All {count} on the list") },
                { value: "one", label: person ? nameOf({ design, person, copies: 1 }) : t("The design itself"), plain: Boolean(person) },
              ]}
            />
          )}
          {many && format === "pdf" && (
            <Choice
              legend="Files"
              value={settings.apart ? "apart" : "one"}
              onChange={(how) => set({ apart: how === "apart" })}
              options={[
                { value: "one", label: "One PDF" },
                { value: "apart", label: "One for each person" },
              ]}
            />
          )}
          {(format === "pdf" || format === "png") && <Choice legend={format === "pdf" ? "Pages" : "Sides"} value={settings.sides} onChange={(next) => set({ sides: next })} options={sideOptions} />}
          {format === "png" && (
            <Choice
              legend="Resolution"
              value={settings.dpi}
              onChange={(dpi) => set({ dpi })}
              options={[
                { value: 150, label: "150 DPI" },
                { value: 300, label: "300 DPI" },
                { value: 600, label: "600 DPI" },
              ]}
            />
          )}
          {format === "sheet" && <Choice legend="Paper" value={settings.paper} onChange={(paper) => set({ paper })} options={PAPERS.map((paper) => ({ value: paper.id as Settings["paper"], label: paper.name }))} />}
          {format === "sheet" && many && <p className="fine">Everybody gets as many cards as the Team panel says.</p>}

          {(format === "pdf" || format === "png") && (
            <Switch label="Include bleed" help={design.bleed === 0 ? t("This card has no bleed. Set one with the size of the card.") : !bleed && format === "pdf" && runsOff(design, sides) ? t("Colour runs to the edge of this card. Without bleed, a cut that is slightly off leaves a white line.") : t("Adds {amount} on every edge so colour runs past the cut.", { amount: formatLength(design.bleed, unit) })} disabled={design.bleed === 0} checked={bleed} onChange={(on) => set({ bleed: on })} />
          )}
          {format === "pdf" && <Switch label="Crop marks" help={t("Fine lines outside the artwork that show where to cut.")} checked={settings.marks} onChange={(marks) => set({ marks })} />}
          {format === "pdf" && foiled && (
            <Switch label={look.finish === "foil" ? t("Page for the foil") : t("Page for the varnish")} help={t("An extra page in solid black with everything that gets it. The printer makes the plate from it.")} checked={settings.plate} onChange={(on) => set({ plate: on })} />
          )}
          {format === "sheet" && (
            <>
              <Switch label="Backs on a second page" help={turnsAt(layout) === "long" ? t("In mirrored order. Print on both sides and choose “Flip on long edge”.") : t("In mirrored order. Print on both sides and choose “Flip on short edge”.")} checked={settings.backs} onChange={(backs) => set({ backs })} />
              <Switch label="Cut marks" checked={settings.cuts} onChange={(cuts) => set({ cuts })} />
              <Switch label="Bleed gutters between cards" help={t("Each card keeps its own bleed. Fewer cards fit, but small cutting errors will not show.")} disabled={design.bleed === 0} checked={settings.gutter && design.bleed > 0} onChange={(gutter) => set({ gutter })} />
            </>
          )}
          {(format === "pdf" || format === "sheet") && coloured && (
            <Switch label="The paper has this colour" help={t("Leaves the ground out of the file, so the paper shows instead of ink.")} checked={Boolean(look.stock)} onChange={(on) => edit((next) => ({ ...next, look: { ...(next.look ?? DEFAULT_LOOK), stock: on || undefined } }))} />
          )}
          {format === "png" && !many && (
            <button
              type="button"
              className="plain"
              onClick={() => void copy(import("@/lib/card/export/png").then(({ renderPng }) => renderPng(card.design, sides[0], { dpi: settings.dpi, bleed })), sides[0] === "front" ? t("The front is copied") : t("The back is copied"))}
            >
              <Copy size={18} aria-hidden="true" />
              {sides[0] === "front" ? "Copy the front" : "Copy the back"}
            </button>
          )}
          {format === "contact" && <p className="fine">Attach it to an email or send it as a message. Phones offer to add it to the address book.</p>}
        </div>
      </div>
    </Dialog>
  );
}
